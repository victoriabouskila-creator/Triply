-- Photos personnelles d'un voyage, rattachées ou non à une adresse. Visibles comme le voyage.
create table if not exists public.trip_photos (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips (id) on delete cascade,
  activity_id uuid references public.activities (id) on delete cascade,
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  path        text not null unique,
  width       int, height int,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists trip_photos_trip_idx on public.trip_photos (trip_id, position);
create index if not exists trip_photos_activity_idx on public.trip_photos (activity_id);
alter table public.trip_photos enable row level security;

create policy trip_photos_read on public.trip_photos for select to authenticated
  using (public.can_view_trip(auth.uid(), trip_id));
create policy trip_photos_insert on public.trip_photos for insert to authenticated
  with check (owner_id = auth.uid() and public.is_trip_owner(auth.uid(), trip_id)
    and (activity_id is null or exists (select 1 from public.activities a where a.id = activity_id and a.trip_id = trip_photos.trip_id))
    and split_part(path, '/', 1) = trip_id::text);
create policy trip_photos_update on public.trip_photos for update to authenticated
  using (public.is_trip_owner(auth.uid(), trip_id))
  with check (public.is_trip_owner(auth.uid(), trip_id)
    and (activity_id is null or exists (select 1 from public.activities a where a.id = activity_id and a.trip_id = trip_photos.trip_id)));
create policy trip_photos_delete on public.trip_photos for delete to authenticated
  using (public.is_trip_owner(auth.uid(), trip_id));
grant select, insert, update, delete on public.trip_photos to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy trip_photos_obj_read on storage.objects for select to authenticated
  using (bucket_id = 'trip-photos' and public.can_view_trip(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
create policy trip_photos_obj_write on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-photos' and public.is_trip_owner(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
create policy trip_photos_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and public.is_trip_owner(auth.uid(), public.safe_uuid((storage.foldername(name))[1])));
