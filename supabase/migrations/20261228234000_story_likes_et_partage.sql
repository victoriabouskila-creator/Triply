-- « J'aime » sur les stories (une seule fois par personne) et envoi d'une story à un ami par message privé.
create table public.story_likes (
  story_id   uuid not null references public.stories(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);
alter table public.story_likes enable row level security;

create policy story_likes_read on public.story_likes for select to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id and s.expires_at > now()
    and public.can_see_owner_content(auth.uid(), s.author_id, s.visibility)));
create policy story_likes_insert on public.story_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.stories s where s.id = story_id
    and s.author_id <> auth.uid() and s.expires_at > now() and public.can_see_owner_content(auth.uid(), s.author_id, s.visibility)));
create policy story_likes_delete on public.story_likes for delete to authenticated
  using (user_id = auth.uid());

-- Message privé : peut porter une story partagée.
alter table public.dm_messages add column story_id uuid references public.stories(id) on delete set null;
alter table public.dm_messages drop constraint dm_messages_content_check;
alter table public.dm_messages add constraint dm_messages_content_check
  check (body is not null or post_id is not null or photo_path is not null or story_id is not null);
