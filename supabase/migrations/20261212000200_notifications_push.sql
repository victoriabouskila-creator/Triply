create extension if not exists pg_net with schema extensions;

-- Clés privées des notifications (créées par la fonction « push ») : jamais lisibles par l'appli.
create table if not exists public.push_private (
  id int primary key default 1 check (id = 1),
  vapid_public text not null,
  vapid_private text not null,
  hook_secret text not null
);
alter table public.push_private enable row level security;
revoke all on public.push_private from anon, authenticated;

-- Un abonnement = un téléphone (ou navigateur) qui accepte les notifications.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subs_read on public.push_subscriptions;
create policy push_subs_read on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists push_subs_delete on public.push_subscriptions;
create policy push_subs_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Enregistre l'abonnement de cet appareil pour la personne connectée
-- (si quelqu'un d'autre s'était connecté avant sur ce téléphone, l'appareil passe à la personne actuelle).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  insert into push_subscriptions(endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Demande à la fonction « push » d'envoyer une notification (n'empêche jamais l'action d'origine).
create or replace function public.push_notify(p_user uuid, p_title text, p_body text, p_url text, p_tag text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  if not exists (select 1 from push_subscriptions where user_id = p_user) then return; end if;
  select hook_secret into s from push_private where id = 1;
  if s is null then return; end if;
  perform net.http_post(
    url := 'https://exqqbteuekzkmrteaert.supabase.co/functions/v1/push',
    body := jsonb_build_object('user_id', p_user, 'title', p_title, 'body', p_body, 'url', p_url, 'tag', p_tag),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', s)
  );
exception when others then
  raise warning 'push_notify: %', sqlerrm;
end $$;
revoke execute on function public.push_notify(uuid, text, text, text, text) from public, anon, authenticated;

-- 1) Demande d'abonnement (profil privé).
create or replace function public.trg_push_follow() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  if new.status::text <> 'pending' then return new; end if;
  select username into u from profiles where id = new.follower_id;
  perform push_notify(new.followee_id, 'Nouvelle demande', '@' || coalesce(u, 'quelqu’un') || ' a demandé à vous suivre', '/requests', 'follow-' || new.follower_id);
  return new;
end $$;
drop trigger if exists push_follow on public.follows;
create trigger push_follow after insert on public.follows for each row execute function public.trg_push_follow();

-- 2) Nouveau message privé.
create or replace function public.trg_push_dm() returns trigger
language plpgsql security definer set search_path = public as $$
declare t dm_threads; dest uuid; u text; txt text;
begin
  select * into t from dm_threads where id = new.thread_id;
  if t.id is null then return new; end if;
  dest := case when new.sender_id = t.user_a then t.user_b else t.user_a end;
  select username into u from profiles where id = new.sender_id;
  txt := case
    when coalesce(btrim(new.body), '') <> '' then left(new.body, 120)
    when new.photo_path is not null then '📷 Photo'
    when new.post_id is not null then 'vous a partagé une publication'
    else 'Nouveau message' end;
  perform push_notify(dest, '@' || coalesce(u, 'quelqu’un'), txt, '/messages/' || new.thread_id, 'dm-' || new.thread_id);
  return new;
end $$;
drop trigger if exists push_dm on public.dm_messages;
create trigger push_dm after insert on public.dm_messages for each row execute function public.trg_push_dm();

-- 3) Invitation de voyage (« vous étiez du voyage »).
create or replace function public.trg_push_companion() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; ti text;
begin
  if new.status <> 'invite' then return new; end if;
  select username into u from profiles where id = new.added_by;
  select title into ti from trips where id = new.trip_id;
  perform push_notify(new.user_id, 'Invitation de voyage',
    '@' || coalesce(u, 'quelqu’un') || ' dit que vous étiez du voyage' || coalesce(' « ' || ti || ' »', ''),
    '/trips', 'trip-' || new.trip_id);
  return new;
end $$;
drop trigger if exists push_companion on public.trip_companions;
create trigger push_companion after insert on public.trip_companions for each row execute function public.trg_push_companion();

revoke execute on function public.trg_push_follow() from public, anon, authenticated;
revoke execute on function public.trg_push_dm() from public, anon, authenticated;
revoke execute on function public.trg_push_companion() from public, anon, authenticated;
