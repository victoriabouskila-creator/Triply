-- Amis = abonnés l'un à l'autre, et messagerie privée entre amis.

-- ---------- 1. Une amitié acceptée crée l'abonnement mutuel ----------
create or replace function public.friendship_follow_each_other()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    insert into public.follows (follower_id, followee_id) values (new.requester_id, new.addressee_id)
      on conflict (follower_id, followee_id) do nothing;
    insert into public.follows (follower_id, followee_id) values (new.addressee_id, new.requester_id)
      on conflict (follower_id, followee_id) do nothing;
    -- Les deux ont accepté d'être amis : l'abonnement est accepté même si un profil est privé.
    update public.follows set status = 'accepted'
      where (follower_id = new.requester_id and followee_id = new.addressee_id)
         or (follower_id = new.addressee_id and followee_id = new.requester_id);
  end if;
  return new;
end $$;
revoke all on function public.friendship_follow_each_other() from public;

drop trigger if exists friendships_follow_each_other on public.friendships;
create trigger friendships_follow_each_other after insert or update of status on public.friendships
  for each row execute function public.friendship_follow_each_other();

-- Amitiés déjà acceptées avant ce changement.
insert into public.follows (follower_id, followee_id)
  select requester_id, addressee_id from public.friendships where status = 'accepted'
  union select addressee_id, requester_id from public.friendships where status = 'accepted'
  on conflict (follower_id, followee_id) do nothing;
update public.follows fo set status = 'accepted'
  from public.friendships f
  where f.status = 'accepted'
    and ((fo.follower_id = f.requester_id and fo.followee_id = f.addressee_id)
      or (fo.follower_id = f.addressee_id and fo.followee_id = f.requester_id));

-- ---------- 2. Messagerie privée entre deux amis ----------
create table if not exists public.dm_threads (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  a_read_at       timestamptz,
  b_read_at       timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index if not exists dm_threads_a_idx on public.dm_threads (user_a, last_message_at desc);
create index if not exists dm_threads_b_idx on public.dm_threads (user_b, last_message_at desc);

create table if not exists public.dm_messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.dm_threads (id) on delete cascade,
  sender_id  uuid not null references public.profiles (id) on delete cascade,
  body       text check (body is null or char_length(body) between 1 and 2000),
  post_id    uuid references public.posts (id) on delete set null,  -- publication partagée ou à laquelle on répond
  created_at timestamptz not null default now(),
  check (body is not null or post_id is not null)
);
create index if not exists dm_messages_thread_idx on public.dm_messages (thread_id, created_at);

create or replace function public.is_thread_member(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.dm_threads where id = t and auth.uid() in (user_a, user_b));
$$;

alter table public.dm_threads  enable row level security;
alter table public.dm_messages enable row level security;

-- Lecture : seulement les deux participants. Aucune création de fil en direct : passer par start_dm.
create policy dm_threads_read on public.dm_threads for select to authenticated
  using (auth.uid() in (user_a, user_b));
create policy dm_messages_read on public.dm_messages for select to authenticated
  using (public.is_thread_member(thread_id));
-- Envoi : l'expéditeur est soi-même, participant du fil, encore ami et non bloqué.
create policy dm_messages_insert on public.dm_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.dm_threads t
      where t.id = thread_id and auth.uid() in (t.user_a, t.user_b)
        and public.are_friends(t.user_a, t.user_b)
        and not public.is_blocked(t.user_a, t.user_b)
    )
    and (post_id is null or public.can_view_post(auth.uid(), post_id))
  );
-- Suppression de ses propres messages.
create policy dm_messages_delete on public.dm_messages for delete to authenticated
  using (sender_id = auth.uid());

-- Un message horodaté par le serveur ; le fil remonte en tête.
create or replace function public.dm_messages_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  update public.dm_threads set last_message_at = now(),
    a_read_at = case when user_a = new.sender_id then now() else a_read_at end,
    b_read_at = case when user_b = new.sender_id then now() else b_read_at end
  where id = new.thread_id;
  return new;
end $$;
drop trigger if exists dm_messages_before_insert on public.dm_messages;
create trigger dm_messages_before_insert before insert on public.dm_messages
  for each row execute function public.dm_messages_before_insert();

-- Ouvre (ou retrouve) la conversation avec un ami.
create or replace function public.start_dm(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid; tid uuid;
begin
  if auth.uid() is null or other is null or other = auth.uid() then raise exception 'Conversation impossible'; end if;
  if not public.are_friends(auth.uid(), other) then raise exception 'Vous devez être amis pour vous écrire'; end if;
  if public.is_blocked(auth.uid(), other) then raise exception 'Conversation impossible'; end if;
  a := least(auth.uid(), other); b := greatest(auth.uid(), other);
  insert into public.dm_threads (user_a, user_b) values (a, b) on conflict (user_a, user_b) do nothing;
  select id into tid from public.dm_threads where user_a = a and user_b = b;
  return tid;
end $$;
revoke all on function public.start_dm(uuid) from public;
grant execute on function public.start_dm(uuid) to authenticated;

-- Marque une conversation comme lue.
create or replace function public.mark_dm_read(t uuid)
returns void language sql security definer set search_path = public as $$
  update public.dm_threads set
    a_read_at = case when user_a = auth.uid() then now() else a_read_at end,
    b_read_at = case when user_b = auth.uid() then now() else b_read_at end
  where id = t and auth.uid() in (user_a, user_b);
$$;
revoke all on function public.mark_dm_read(uuid) from public;
grant execute on function public.mark_dm_read(uuid) to authenticated;

-- Nombre de conversations avec des messages non lus.
create or replace function public.unread_dm_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.dm_threads t
  where auth.uid() in (t.user_a, t.user_b)
    and exists (
      select 1 from public.dm_messages m
      where m.thread_id = t.id and m.sender_id <> auth.uid()
        and m.created_at > coalesce(case when t.user_a = auth.uid() then t.a_read_at else t.b_read_at end, 'epoch'::timestamptz)
    );
$$;
revoke all on function public.unread_dm_count() from public;
grant execute on function public.unread_dm_count() to authenticated;

-- Messages en direct (Supabase Realtime) : les règles de lecture ci-dessus s'appliquent.
do $$ begin
  alter publication supabase_realtime add table public.dm_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
