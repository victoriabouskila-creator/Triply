-- =====================================================================
-- TRIPLY — Stockage des photos (Supabase Storage)
-- Convention de chemins :
--   avatars/<user_id>/<fichier>                 (lecture publique)
--   trip-covers/<trip_id>/<fichier>             (lecture = droits du voyage)
--   post-photos/<post_id>/<fichier>             (lecture = droits de la publication)
-- Photos PERSONNELLES uniquement ; les photos de fournisseurs externes
-- ne sont jamais copiées ici (droits / attributions).
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',     'avatars',     true,  5242880,  array['image/jpeg','image/png','image/webp']),
  ('trip-covers', 'trip-covers', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('post-photos', 'post-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Avatars : chacun ne modifie que SA photo
create policy avatars_read on storage.objects for select
  using (bucket_id = 'avatars');
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Couvertures : lisibles si le voyage l'est ; écrites par le propriétaire
create or replace function public.safe_uuid(t text)
returns uuid language plpgsql immutable as $$
begin return t::uuid; exception when others then return null; end $$;

create policy covers_read on storage.objects for select to authenticated
  using (bucket_id = 'trip-covers'
         and public.can_view_trip(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
create policy covers_write on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-covers'
              and public.is_trip_owner(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
create policy covers_update on storage.objects for update to authenticated
  using (bucket_id = 'trip-covers'
         and public.is_trip_owner(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
create policy covers_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-covers'
         and public.is_trip_owner(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));

-- Photos de publications
create policy post_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'post-photos'
         and public.can_view_post(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
create policy post_photos_write on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos'
              and exists (select 1 from public.posts p
                          where p.id = public.safe_uuid((storage.foldername(name))[1])
                            and p.author_id = auth.uid()));
create policy post_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos'
         and exists (select 1 from public.posts p
                     where p.id = public.safe_uuid((storage.foldername(name))[1])
                       and p.author_id = auth.uid()));
