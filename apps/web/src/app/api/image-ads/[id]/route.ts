import { badRequest, check, owned, route } from '@/lib/server/api';
import { toImageAdSetViews } from '@/lib/server/image-ads';

export const GET = route({}, async ({ sb, caller, params }) => {
  const row = await owned(sb, 'image_ad_sets', params.id!, caller, 'The image ad set');
  return (await toImageAdSetViews(sb, caller.workspaceId, [row]))[0];
});

/** Removes the set. The images it made stay in the Library folder. */
export const DELETE = route({}, async ({ sb, caller, params }) => {
  const row = await owned(sb, 'image_ad_sets', params.id!, caller, 'The image ad set');
  if (row.status === 'queued' || row.status === 'rendering') throw badRequest('Wait for the images to finish, or cancel the job first.');
  check(await sb.from('image_ad_sets').delete().eq('id', row.id), 'Could not delete the image ad set');
});
