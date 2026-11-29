import { imageAdSetCreateSchema, imageAdTotal, IMAGE_AD_MAX } from '@adforge/core';
import { enqueueJob } from '@adforge/core/server';
import * as z from 'zod';
import { badRequest, check, logActivity, route } from '@/lib/server/api';
import { toImageAdSetViews } from '@/lib/server/image-ads';

const query = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().datetime({ offset: true }).optional(),
});

export const GET = route({ query }, async ({ sb, caller, query: q }) => {
  let req = sb.from('image_ad_sets').select('*').eq('workspace_id', caller.workspaceId).order('created_at', { ascending: false }).limit(q.limit + 1);
  if (q.cursor) req = req.lt('created_at', q.cursor);
  const rows = check(await req, 'Could not load image ads');
  const page = rows.slice(0, q.limit);
  return { items: await toImageAdSetViews(sb, caller.workspaceId, page, false), nextCursor: rows.length > q.limit ? page[page.length - 1]!.created_at : null };
});

/** Makes every layout × photo × headline × button combination in every chosen size. No AI cost. */
export const POST = route({ body: imageAdSetCreateSchema, limit: ['image-ads', 30, 3600] }, async ({ sb, caller, body }) => {
  const { spec } = body;
  const total = imageAdTotal(spec);
  if (total > IMAGE_AD_MAX) throw badRequest(`That makes ${total} images. The most one set can make is ${IMAGE_AD_MAX}: drop a layout, size, photo or headline.`);
  const ids = [...new Set([...spec.photoAssetIds, ...(spec.logoAssetId ? [spec.logoAssetId] : [])])];
  const assets = check(await sb.from('assets').select('id, type, status').eq('workspace_id', caller.workspaceId).in('id', ids).is('deleted_at', null), 'Could not check the images');
  if (assets.length !== ids.length) throw badRequest('Some of the chosen images are no longer in the library.');
  if (assets.some((a) => a.type !== 'image')) throw badRequest('Only photos can be used in image ads.');
  if (assets.some((a) => a.status === 'failed')) throw badRequest('One of the images could not be processed. Pick another one.');

  const folder = check(await sb.from('folders').insert({ workspace_id: caller.workspaceId, name: `Image ads: ${body.name}`.slice(0, 120) }).select('id').single(), 'Could not make a folder for the images');
  const set = check(
    await sb
      .from('image_ad_sets')
      .insert({ workspace_id: caller.workspaceId, name: body.name, spec: { ...spec }, total, folder_id: folder.id, created_by: caller.userId })
      .select('*')
      .single(),
    'Could not start the image ads',
  );
  const job = await enqueueJob(sb, { type: 'image.adset', payload: { setId: set.id }, workspaceId: caller.workspaceId, createdBy: caller.userId, priority: 5, idempotencyKey: `image.adset:${set.id}` });
  check(await sb.from('image_ad_sets').update({ job_id: job.id }).eq('id', set.id), 'Could not start the image ads');
  await logActivity(sb, caller, 'image_ads.create', 'image_ad_set', set.id, { total });
  return (await toImageAdSetViews(sb, caller.workspaceId, [{ ...set, job_id: job.id }]))[0];
});
