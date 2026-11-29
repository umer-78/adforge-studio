import 'server-only';
import { imageAdSpecSchema, type ImageAdItem, type ImageAdSetRow } from '@adforge/core';
import type { ServiceClient } from '@adforge/core/server';
import type { ImageAdSetView } from '@/lib/types';
import { toAssetViews } from './assets';


/** Sets with their finished images resolved to library assets (with signed thumbnails). */
export async function toImageAdSetViews(sb: ServiceClient, workspaceId: string, rows: ImageAdSetRow[], withItems = true): Promise<ImageAdSetView[]> {
  const parsed = rows.map((r) => ({ row: r, items: (Array.isArray(r.items) ? (r.items as unknown as ImageAdItem[]) : []).filter((i) => i && typeof i.assetId === 'string') }));
  const ids = withItems ? [...new Set(parsed.flatMap((p) => p.items.map((i) => i.assetId)))] : [...new Set(parsed.flatMap((p) => p.items.slice(0, 4).map((i) => i.assetId)))];
  const { data: assets } = ids.length ? await sb.from('assets').select('*').eq('workspace_id', workspaceId).in('id', ids).is('deleted_at', null) : { data: [] };
  const views = new Map((await toAssetViews(assets ?? [])).map((a) => [a.id, a]));
  return parsed.map(({ row, items }) => {
    const spec = imageAdSpecSchema.safeParse(row.spec);
    return {
      id: row.id,
      name: row.name,
      status: row.status,
      total: row.total,
      done: row.done,
      error: row.error,
      folderId: row.folder_id,
      jobId: row.job_id,
      createdAt: row.created_at,
      spec: spec.success ? spec.data : null,
      items: (withItems ? items : items.slice(0, 4)).map((i) => ({ ...i, asset: views.get(i.assetId) ?? null })),
    };
  });
}
