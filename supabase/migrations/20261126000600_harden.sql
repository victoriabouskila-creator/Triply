-- =====================================================================
-- TRIPLY — Durcissement des fonctions de vérification
-- Sur Supabase, toute fonction du schéma public peut être appelée par l'API.
-- Sans ce garde-fou, un utilisateur connecté pourrait demander par exemple
-- « X et Y sont-ils amis ? » à propos d'autres personnes.
-- Règle : une fonction de vérification ne répond que pour l'utilisateur
-- connecté lui-même (auth.uid()). Le serveur (auth.uid() vide) garde l'accès.
-- =====================================================================

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() in (a, b))
     and exists (
       select 1 from public.blocks
       where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
     );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() in (a, b))
     and exists (
       select 1 from public.friendships
       where status = 'accepted'
         and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
     );
$$;

create or replace function public.is_accepted_follower(viewer uuid, owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (auth.uid() is null or auth.uid() in (viewer, owner))
     and exists (
       select 1 from public.follows
       where follower_id = viewer and followee_id = owner and status = 'accepted'
     );
$$;

create or replace function public.can_see_owner_content(viewer uuid, owner uuid, vis public.visibility)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and viewer is distinct from auth.uid() then return false; end if;
  if viewer is null or owner is null then return false; end if;
  if viewer = owner then return true; end if;
  if public.is_blocked(viewer, owner) then return false; end if;
  if vis = 'private' then return false; end if;
  if vis = 'friends' then return public.are_friends(viewer, owner); end if;
  if exists (select 1 from public.profiles p where p.id = owner and p.is_private) then
    return public.are_friends(viewer, owner) or public.is_accepted_follower(viewer, owner);
  end if;
  return true;
end $$;

create or replace function public.is_trip_owner(viewer uuid, trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer is not null
     and (auth.uid() is null or viewer = auth.uid())
     and exists (select 1 from public.trips t where t.id = trip and t.owner_id = viewer);
$$;

create or replace function public.is_board_owner(viewer uuid, board uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer is not null
     and (auth.uid() is null or viewer = auth.uid())
     and exists (select 1 from public.boards b where b.id = board and b.owner_id = viewer);
$$;

-- Les visiteurs non connectés ne peuvent appeler aucune fonction de vérification
do $$
declare f text;
begin
  foreach f in array array[
    'public.is_blocked(uuid,uuid)', 'public.are_friends(uuid,uuid)',
    'public.is_accepted_follower(uuid,uuid)', 'public.can_see_owner_content(uuid,uuid,public.visibility)',
    'public.can_view_trip(uuid,uuid)', 'public.is_trip_owner(uuid,uuid)', 'public.can_view_post(uuid,uuid)',
    'public.can_view_recommendation(uuid,uuid)', 'public.can_view_board(uuid,uuid)', 'public.is_board_owner(uuid,uuid)',
    'public.my_saved_trips_by_continent()', 'public.trip_continents(uuid)',
    'public.search_profiles(text,integer)', 'public.relationship_with(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Chemin de recherche figé pour toutes les fonctions (recommandation de sécurité Supabase)
alter function public.touch_updated_at()      set search_path = public;
alter function public.activities_check_day()  set search_path = public;
alter function public.friendships_guard()     set search_path = public;
alter function public.follows_guard_update()  set search_path = public;
alter function public.trips_protect_cover()   set search_path = public;
alter function public.safe_uuid(text)         set search_path = public;
