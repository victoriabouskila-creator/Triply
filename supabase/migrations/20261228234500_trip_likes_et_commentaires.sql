-- « J'aime » et commentaires sur les voyages (comme sur les publications), même règles d'accès que le voyage.
create table public.trip_likes (
  trip_id    uuid not null references public.trips(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
alter table public.trip_likes enable row level security;
create policy trip_likes_read on public.trip_likes for select to authenticated
  using (public.can_view_trip(auth.uid(), trip_id));
create policy trip_likes_insert on public.trip_likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_trip(auth.uid(), trip_id));
create policy trip_likes_delete on public.trip_likes for delete to authenticated
  using (user_id = auth.uid());

create table public.trip_comments (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index trip_comments_trip_idx on public.trip_comments (trip_id, created_at);
alter table public.trip_comments enable row level security;
create policy trip_comments_read on public.trip_comments for select to authenticated
  using (public.can_view_trip(auth.uid(), trip_id) and not public.is_blocked(auth.uid(), author_id));
create policy trip_comments_insert on public.trip_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_view_trip(auth.uid(), trip_id));
create policy trip_comments_delete on public.trip_comments for delete to authenticated
  using (author_id = auth.uid());
