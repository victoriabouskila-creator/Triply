-- =====================================================================
-- TRIPLY — Compléments validés avec les maquettes v2 (27/11/2026)
--   • créateurs certifiés (badge vert, attribué côté serveur uniquement)
--   • voyages « à venir » ou « réalisés » (deux parcours de création)
--   • adresses dans les tableaux (pas seulement des voyages)
--   • compteurs de profil et suggestions d'amis
-- =====================================================================

-- ---------- Créateurs certifiés ---------------------------------------
alter table public.profiles
  add column is_creator boolean not null default false,
  add column creator_verified_at timestamptz;

-- Un utilisateur ne peut pas se certifier lui-même : seul le serveur
-- (auth.uid() vide, ex. tableau de bord Supabase) modifie ces colonnes.
create or replace function public.profiles_guard_creator()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and (
       new.is_creator is distinct from old.is_creator
    or new.creator_verified_at is distinct from old.creator_verified_at) then
    raise exception 'La certification est attribuée par Triply';
  end if;
  return new;
end $$;
create trigger profiles_guard_creator before update on public.profiles
  for each row execute function public.profiles_guard_creator();

-- ---------- Voyage à venir ou réalisé ---------------------------------
alter table public.trips
  add column kind text not null default 'future' check (kind in ('future', 'past'));

-- ---------- Adresses dans les tableaux --------------------------------
create table public.board_place_items (
  board_id   uuid not null references public.boards (id) on delete cascade,
  place_id   uuid not null references public.places (id) on delete cascade,
  position   int not null default 0,
  created_at timestamptz not null default now(),
  primary key (board_id, place_id)
);
alter table public.board_place_items enable row level security;
create policy board_places_read on public.board_place_items for select to authenticated
  using (public.can_view_board(auth.uid(), board_id));
create policy board_places_write on public.board_place_items for all to authenticated
  using (public.is_board_owner(auth.uid(), board_id))
  with check (public.is_board_owner(auth.uid(), board_id));
revoke all on public.board_place_items from anon;
grant select, insert, update, delete on public.board_place_items to authenticated;

-- ---------- Compteurs d'un profil -------------------------------------
-- Nombres seulement (comme sur les réseaux sociaux), jamais les listes.
-- « carnets » = voyages que le LECTEUR a le droit de voir.
create or replace function public.profile_counts(target uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or public.is_blocked(auth.uid(), target) then null else
    jsonb_build_object(
      'friends',   (select count(*) from public.friendships
                     where status = 'accepted' and target in (requester_id, addressee_id)),
      'followers', (select count(*) from public.follows where followee_id = target and status = 'accepted'),
      'following', (select count(*) from public.follows where follower_id = target and status = 'accepted'),
      'trips',     (select count(*) from public.trips t
                     where t.owner_id = target and t.status <> 'draft'
                       and public.can_see_owner_content(auth.uid(), t.owner_id, t.visibility))
    ) end;
$$;
revoke all on function public.profile_counts(uuid) from public, anon;
grant execute on function public.profile_counts(uuid) to authenticated;

-- ---------- Suggestions d'amis (amis de mes amis) ---------------------
create or replace function public.suggest_friends(max_results int default 10)
returns table (id uuid, username text, display_name text, avatar_path text,
               is_private boolean, is_creator boolean, mutual_count bigint)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  my_friends as (
    select case when f.requester_id = me.uid then f.addressee_id else f.requester_id end as fid
    from public.friendships f, me
    where f.status = 'accepted' and me.uid in (f.requester_id, f.addressee_id)
  ),
  fof as (
    select case when f.requester_id = mf.fid then f.addressee_id else f.requester_id end as cid
    from public.friendships f join my_friends mf on mf.fid in (f.requester_id, f.addressee_id)
    where f.status = 'accepted'
  )
  select p.id, p.username, p.display_name, p.avatar_path, p.is_private, p.is_creator, count(*) as mutual_count
  from fof join public.profiles p on p.id = fof.cid, me
  where me.uid is not null
    and p.id <> me.uid
    and p.id not in (select fid from my_friends)
    and not exists (select 1 from public.friendships f
                    where (f.requester_id = me.uid and f.addressee_id = p.id)
                       or (f.requester_id = p.id and f.addressee_id = me.uid))
    and not public.is_blocked(me.uid, p.id)
  group by p.id, p.username, p.display_name, p.avatar_path, p.is_private, p.is_creator
  order by count(*) desc, p.display_name
  limit least(max_results, 30);
$$;
revoke all on function public.suggest_friends(int) from public, anon;
grant execute on function public.suggest_friends(int) to authenticated;

-- Créateurs certifiés à découvrir (profils publics uniquement)
create or replace function public.suggest_creators(max_results int default 10)
returns setof public.profiles language sql stable security invoker set search_path = public as $$
  select p.* from public.profiles p
  where p.is_creator and not p.is_private and p.id <> auth.uid()
    and not exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.id)
  order by p.creator_verified_at desc nulls last
  limit least(max_results, 30);
$$;
revoke all on function public.suggest_creators(int) from public, anon;
grant execute on function public.suggest_creators(int) to authenticated;
revoke execute on function public.profiles_guard_creator() from public, anon, authenticated;
