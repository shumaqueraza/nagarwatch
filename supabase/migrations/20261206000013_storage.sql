-- NagarWatch migration 13: private image storage.
-- ONE private bucket for report evidence. Objects are always JPEG:
--   {user_id}/{report_id}/before.jpg   (citizen photo)
--   {user_id}/{report_id}/after.jpg    (admin resolution photo)
-- The bucket is never public; authorized viewing uses short-lived signed
-- URLs that still require the storage RLS SELECT policies below.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-images',
  'report-images',
  false,
  5242880, -- 5 MB per object (compressed uploads only)
  array['image/jpeg']::text[]
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg']::text[];

-- First path segment must be the caller's own user id: citizens can upload,
-- read, and (until attached) delete objects only inside their own folder.
create policy report_images_owner_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'report-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ '[0-9a-f-]{36}/[0-9a-f-]{36}/(before|after)\.jpg$'
  );

create policy report_images_owner_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'report-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy report_images_owner_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'report-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Administrators may add resolution evidence and review all report images.
create policy report_images_admin_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'report-images'
    and public.is_admin()
    and name ~ '[0-9a-f-]{36}/[0-9a-f-]{36}/(before|after)\.jpg$'
  );

create policy report_images_admin_select
  on storage.objects for select to authenticated
  using (bucket_id = 'report-images' and public.is_admin());

create policy report_images_admin_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'report-images' and public.is_admin());
