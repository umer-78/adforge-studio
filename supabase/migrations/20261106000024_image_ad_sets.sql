-- Static image ad sets: one brief (photos, logo, headlines, buttons, colours, layouts, sizes)
-- rendered into every combination. The images are ordinary library assets in the set's folder.
create table public.image_ad_sets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  spec jsonb not null,
  status text not null default 'queued'
    check (status in ('queued', 'rendering', 'ready', 'failed', 'canceled')),
  total integer not null default 0 check (total between 0 and 200),
  done integer not null default 0 check (done >= 0),
  -- One entry per finished image: design key, layout, size, copy indexes, asset id, bytes.
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  error text,
  folder_id uuid references public.folders (id) on delete set null,
  job_id uuid references public.jobs (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.image_ad_sets is 'Static image ad sets: every layout, headline, button and photo combination in every chosen size.';

create index image_ad_sets_workspace_idx on public.image_ad_sets (workspace_id, created_at desc);
create index image_ad_sets_folder_id_idx on public.image_ad_sets (folder_id);
create index image_ad_sets_job_id_idx on public.image_ad_sets (job_id);
create index image_ad_sets_created_by_idx on public.image_ad_sets (created_by);

create trigger image_ad_sets_updated_at before update on public.image_ad_sets
  for each row execute function public.set_updated_at();

alter table public.image_ad_sets enable row level security;
create policy "image_ad_sets: members read" on public.image_ad_sets
  for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "image_ad_sets: editors insert" on public.image_ad_sets
  for insert to authenticated with check (private.can_edit_workspace(workspace_id));
create policy "image_ad_sets: editors update" on public.image_ad_sets
  for update to authenticated using (private.can_edit_workspace(workspace_id)) with check (private.can_edit_workspace(workspace_id));
create policy "image_ad_sets: editors delete" on public.image_ad_sets
  for delete to authenticated using (private.can_edit_workspace(workspace_id));
