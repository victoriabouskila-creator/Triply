-- Photos dans les messages privés.
-- Fichiers : dm-photos/<thread_id>/<fichier>.jpg — lisibles et ajoutés seulement par les deux participants.

alter table public.dm_messages add column if not exists photo_path text;
alter table public.dm_messages drop constraint if exists dm_messages_check;
alter table public.dm_messages add constraint dm_messages_content_check
  check (body is not null or post_id is not null or photo_path is not null);
alter table public.dm_messages add constraint dm_messages_photo_path_check
  check (photo_path is null or split_part(photo_path, '/', 1) = thread_id::text);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('dm-photos', 'dm-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy dm_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'dm-photos' and public.is_thread_member(public.safe_uuid((storage.foldername(name))[1])));

create policy dm_photos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'dm-photos'
    and exists (
      select 1 from public.dm_threads t
      where t.id = public.safe_uuid((storage.foldername(name))[1])
        and auth.uid() in (t.user_a, t.user_b)
        and public.are_friends(t.user_a, t.user_b)
        and not public.is_blocked(t.user_a, t.user_b)
    )
  );

create policy dm_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'dm-photos' and owner = auth.uid());
