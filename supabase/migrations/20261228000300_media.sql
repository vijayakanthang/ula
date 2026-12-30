-- Private, server-proxied JPEG variants. Never reuse a colliding bucket.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ula-media','ula-media',false,8388608,array['image/jpeg']);

-- Restrictive even in projects with existing permissive storage policies.
-- Other buckets retain their existing privileges.
create policy ula_media_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id is distinct from 'ula-media')
  with check (bucket_id is distinct from 'ula-media');
create policy ula_media_bucket_server_only on storage.buckets
  as restrictive for all to anon, authenticated
  using (id is distinct from 'ula-media')
  with check (id is distinct from 'ula-media');
commit;
