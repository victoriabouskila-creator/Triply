-- Stories : courtes vidéos ou photos de vacances, avec le lieu, visibles 24 h (appliquée le 03/12/2026).
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  media_path text not null check (char_length(media_path) <= 300),
  media_type text not null check (media_type in ('video', 'photo')),
  duration_s numeric check (duration_s is null or (duration_s > 0 and duration_s <= 61)),
  width int, height int,
  caption text check (char_length(caption) <= 200),
  place_name text check (char_length(place_name) <= 120),
  place_address text check (char_length(place_address) <= 200),
  country_code char(2),
  trip_id uuid references public.trips(id) on delete set null,
  visibility public.visibility not null default 'friends' check (visibility in ('friends', 'public')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  constraint stories_path_owner check (split_part(media_path, '/', 1) = author_id::text)
);
create index stories_author_idx on public.stories (author_id, created_at desc);
create index stories_expires_idx on public.stories (expires_at);
alter table public.stories enable row level security;

create table public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.story_views enable row level security;

create policy stories_read on public.stories for select to authenticated
  using (author_id = auth.uid() or (expires_at > now() and public.can_see_owner_content(auth.uid(), author_id, visibility)));
create policy stories_insert on public.stories for insert to authenticated
  with check (author_id = auth.uid() and (trip_id is null or public.is_trip_owner(auth.uid(), trip_id)));
create policy stories_delete on public.stories for delete to authenticated using (author_id = auth.uid());

create policy story_views_insert on public.story_views for insert to authenticated
  with check (viewer_id = auth.uid() and exists (
    select 1 from public.stories s where s.id = story_id and s.author_id <> auth.uid()
      and s.expires_at > now() and public.can_see_owner_content(auth.uid(), s.author_id, s.visibility)));
create policy story_views_read on public.story_views for select to authenticated
  using (viewer_id = auth.uid() or exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stories', 'stories', false, 52428800, array['video/mp4', 'video/quicktime', 'image/jpeg'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = false;

create policy stories_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy stories_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy stories_files_read on storage.objects for select to authenticated
  using (bucket_id = 'stories' and exists (
    select 1 from public.stories s where s.media_path = name
      and (s.author_id = auth.uid() or (s.expires_at > now() and public.can_see_owner_content(auth.uid(), s.author_id, s.visibility)))));
