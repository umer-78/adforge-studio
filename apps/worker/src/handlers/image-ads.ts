import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { asJson, extForMime, imageAdFileName, imageAdSpecSchema, planImageAdSet, type ImageAdItem, type ImageAdSetRow, type ImageAdSpec } from '@adforge/core';
import { storage } from '@adforge/core/server';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { PermanentError } from '../lib/errors';
import { createAssetFromFile, loadAssets } from '../lib/files';
import { serveDirectory } from '../lib/media-server';
import { browserExecutable, chromiumOptions, licenseKey, serveUrl, STATIC_AD_COMPOSITION_ID } from '../lib/remotion';
import { throttle } from '../lib/util';
import { reschedule, type JobContext, type JobHandler } from '../runner';

async function loadSet(ctx: JobContext, id: string): Promise<ImageAdSetRow> {
  const { data, error } = await ctx.sb.from('image_ad_sets').select('*').eq('id', id).eq('workspace_id', ctx.workspaceId).maybeSingle();
  if (error) throw new Error(`Could not load the image ad set: ${error.message}`);
  if (!data) throw new PermanentError('This image ad set no longer exists.');
  return data;
}

/** Renders every image of a static image ad set into its library folder, resuming after a restart. */
export const imageAdset: JobHandler<'image.adset'> = {
  async run(ctx, { setId }) {
    const set = await loadSet(ctx, setId);
    if (set.status === 'ready' || set.status === 'canceled') return { skipped: set.status };
    let spec: ImageAdSpec;
    try {
      spec = imageAdSpecSchema.parse(set.spec);
    } catch {
      throw new PermanentError('The image ad brief is invalid. Make the set again.');
    }
    const plan = planImageAdSet(spec);
    const finished = (Array.isArray(set.items) ? (set.items as unknown as ImageAdItem[]) : []).filter((i) => i && typeof i.assetId === 'string');
    const doneKeys = new Set(finished.map((i) => `${i.designKey}|${i.aspect}`));
    const todo = plan.filter((i) => !doneKeys.has(`${i.designKey}|${i.aspect}`));

    // Photos and logo, downloaded once and served to Chrome locally.
    const ids = [...spec.photoAssetIds, ...(spec.logoAssetId ? [spec.logoAssetId] : [])];
    const rows = await loadAssets(ctx.sb, set.workspace_id, ids);
    const missing = ids.filter((id) => !rows.get(id) || rows.get(id)!.deleted_at);
    if (missing.length) throw new PermanentError(`${missing.length} of the chosen images ${missing.length > 1 ? 'were' : 'was'} deleted. Make the set again with other images.`);
    if ([...rows.values()].some((a) => a.type !== 'image')) throw new PermanentError('Only photos can be used in image ads.');
    if ([...rows.values()].some((a) => a.status === 'failed')) throw new PermanentError('One of the images could not be processed. Pick another one.');
    if ([...rows.values()].some((a) => a.status !== 'ready')) {
      if ((Date.now() - new Date(set.created_at).getTime()) / 1000 > 3600) throw new PermanentError('The images were still processing after an hour. Try again.');
      return reschedule(15, 'Waiting for the images to finish processing');
    }

    await ctx.sb.from('image_ad_sets').update({ status: 'rendering', total: plan.length, done: finished.length, error: null, job_id: ctx.job.id }).eq('id', set.id);
    ctx.progress(2, 'Collecting images');
    const dir = path.join(await ctx.tmp(), 'media');
    const out = path.join(await ctx.tmp(), 'out');
    await mkdir(dir, { recursive: true });
    await mkdir(out, { recursive: true });
    const local = new Map<string, string>();
    for (const a of rows.values()) {
      const file = path.join(dir, `${a.id}.${extForMime(a.mime_type)}`);
      await storage(a.storage_driver).downloadToFile(a.storage_key, file);
      local.set(a.id, file);
    }
    ctx.checkAborted();

    const items = [...finished];
    const save = throttle(async () => {
      await ctx.sb.from('image_ad_sets').update({ done: items.length, items: asJson(items) }).eq('id', set.id);
    }, 1500);
    const server = await serveDirectory(dir);
    const browser = await openBrowser('chrome', { browserExecutable: browserExecutable(), chromiumOptions: chromiumOptions(), logLevel: 'warn' });
    try {
      const url = await serveUrl();
      const logo = spec.logoAssetId ? server.url(local.get(spec.logoAssetId)!) : null;
      for (const [n, item] of todo.entries()) {
        ctx.checkAborted();
        ctx.progress(5 + (90 * (finished.length + n)) / plan.length, `Making image ${finished.length + n + 1} of ${plan.length}`);
        const inputProps = {
          layout: item.layout,
          width: item.width,
          height: item.height,
          photoSrc: server.url(local.get(spec.photoAssetIds[item.photo]!)!),
          logoSrc: logo,
          headline: spec.headlines[item.headline]!,
          subheadline: item.subheadline == null ? null : spec.subheadlines[item.subheadline]!,
          cta: spec.ctas[item.cta]!,
          colors: spec.colors,
          font: spec.font,
        };
        const composition = await selectComposition({ serveUrl: url, id: STATIC_AD_COMPOSITION_ID, inputProps, puppeteerInstance: browser, logLevel: 'warn' });
        const name = imageAdFileName(set.name, item);
        const file = path.join(out, `${name}.jpg`);
        await renderStill({ composition, serveUrl: url, inputProps, output: file, frame: 0, imageFormat: 'jpeg', jpegQuality: 92, puppeteerInstance: browser, overwrite: true, licenseKey: licenseKey(), logLevel: 'warn' });
        const created = await createAssetFromFile(ctx, {
          workspaceId: set.workspace_id,
          filePath: file,
          mime: 'image/jpeg',
          name,
          source: 'derived',
          parentAssetId: spec.photoAssetIds[item.photo]!,
          folderId: set.folder_id,
          isAiGenerated: rows.get(spec.photoAssetIds[item.photo]!)!.is_ai_generated,
          tags: ['image-ad', item.layout, item.aspect],
          meta: { imageAdSetId: set.id, designKey: item.designKey, aspect: item.aspect, layout: item.layout },
        });
        items.push({ ...item, assetId: created.id, bytes: (await stat(file)).size });
        save();
      }
    } finally {
      await browser.close({ silent: true }).catch(() => undefined);
      await server.close().catch(() => undefined);
    }
    ctx.progress(97, 'Saving');
    const order = new Map(plan.map((p, i) => [`${p.designKey}|${p.aspect}`, i]));
    items.sort((a, b) => (order.get(`${a.designKey}|${a.aspect}`) ?? 0) - (order.get(`${b.designKey}|${b.aspect}`) ?? 0));
    await ctx.sb.from('image_ad_sets').update({ status: 'ready', done: items.length, items: asJson(items), error: null }).eq('id', set.id);
    return { setId: set.id, made: todo.length, total: plan.length };
  },
  async onFailure(ctx, { setId }, message) {
    await ctx.sb.from('image_ad_sets').update({ status: 'failed', error: message.slice(0, 500) }).eq('id', setId).neq('status', 'ready');
  },
  async onCancel(ctx, { setId }) {
    await ctx.sb.from('image_ad_sets').update({ status: 'canceled' }).eq('id', setId).neq('status', 'ready');
  },
};
