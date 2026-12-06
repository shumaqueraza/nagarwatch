-- NagarWatch migration 04: report_images.
-- Metadata for every stored photograph (report evidence). One row per
-- (report, kind): 'before' = original citizen photo, 'after' = admin
-- resolution photo. Objects live in the private report-images bucket at
-- "{owner_id}/{report_id}/before.jpg" / "after.jpg"; this table records the
-- path plus MIME type, size, dimensions, owner and upload time so that
-- reconciliation/cleanup can compare storage objects against the database.
create table public.report_images (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  kind text not null check (kind in ('before', 'after')),
  storage_path text not null,
  mime_type text not null default 'image/jpeg' check (mime_type = 'image/jpeg'),
  byte_size integer not null check (byte_size between 1 and 5242880),
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  constraint report_images_report_kind_unique unique (report_id, kind),
  constraint report_images_path_matches_object check (
    storage_path = owner_id::text || '/' || report_id::text || '/'
    || kind || '.jpg'
  )
);

comment on table public.report_images is
  'Image evidence metadata. Rows are written only by the attach_report_image RPC in the same transaction that updates reports.photo_path / resolution_photo_path.';

create index report_images_owner_idx on public.report_images (owner_id, created_at desc);
create index report_images_report_idx on public.report_images (report_id);

alter table public.report_images enable row level security;

revoke all privileges on public.report_images from anon, authenticated;
grant select on public.report_images to authenticated;

create policy report_images_select_own
  on public.report_images for select to authenticated
  using (owner_id = auth.uid());

create policy report_images_select_all_admin
  on public.report_images for select to authenticated
  using (public.is_admin());
