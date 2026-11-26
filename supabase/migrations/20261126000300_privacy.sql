-- =====================================================================
-- TRIPLY — Règles de confidentialité (RLS)
--
-- Principe : UNE seule logique de visibilité, réutilisée partout
-- (fil, Explorer, favoris, tableaux, IA, liens partagés).
--
--   can_see_owner_content(lecteur, propriétaire, visibilité)
--     - le propriétaire voit toujours son contenu ;
--     - un blocage (dans un sens ou l'autre) masque tout ;
--     - 'private' : personne d'autre ;
--     - 'friends' : amis acceptés uniquement ;
--     - 'public'  : tout le monde, SAUF si le profil est privé →
--                   alors seulement amis et abonnés acceptés
--                   (la règle la plus stricte l'emporte).
-- =====================================================================

-- ---------- Fonctions d'autorisation ---------------------------------
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

create or replace function public.is_accepted_follower(viewer uuid, owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.follows
    where follower_id = viewer and followee_id = owner and status = 'accepted'
  );
$$;

create or replace function public.can_see_owner_content(viewer uuid, owner uuid, vis public.visibility)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if viewer is null or owner is null then return false; end if;
  if viewer = owner then return true; end if;
  if public.is_blocked(viewer, owner) then return false; end if;
  if vis = 'private' then return false; end if;
  if vis = 'friends' then return public.are_friends(viewer, owner); end if;
  -- public
  if exists (select 1 from public.profiles p where p.id = owner and p.is_private) then
    return public.are_friends(viewer, owner) or public.is_accepted_follower(viewer, owner);
  end if;
  return true;
end $$;

create or replace function public.can_view_trip(viewer uuid, trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.can_see_owner_content(viewer, t.owner_id, t.visibility)
    from public.trips t where t.id = trip
  ), false);
$$;

create or replace function public.is_trip_owner(viewer uuid, trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer is not null and exists (select 1 from public.trips t where t.id = trip and t.owner_id = viewer);
$$;

create or replace function public.can_view_post(viewer uuid, post uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.can_see_owner_content(viewer, p.author_id, p.visibility)
    from public.posts p where p.id = post
  ), false);
$$;

-- Une recommandation n'est visible que si son auteur la partage avec le lecteur
-- ET que le voyage d'origine (s'il existe) lui est encore accessible.
create or replace function public.can_view_recommendation(viewer uuid, rec uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.can_see_owner_content(viewer, r.author_id, r.visibility)
       and (r.source_trip_id is null or public.can_view_trip(viewer, r.source_trip_id))
    from public.recommendations r where r.id = rec
  ), false);
$$;

-- Un tableau public n'ouvre JAMAIS l'accès aux voyages qu'il contient :
-- chaque élément est revérifié avec can_view_trip au moment de l'affichage.
create or replace function public.can_view_board(viewer uuid, board uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select b.owner_id = viewer
        or (b.visibility = 'public' and public.can_see_owner_content(viewer, b.owner_id, 'public'))
    from public.boards b where b.id = board
  ), false);
$$;

create or replace function public.is_board_owner(viewer uuid, board uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer is not null and exists (select 1 from public.boards b where b.id = board and b.owner_id = viewer);
$$;

-- ---------- Garde-fous sur les relations -----------------------------
-- Abonnement : en attente si le profil suivi est privé (impossible de forcer 'accepted').
create or replace function public.follows_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.status := case when exists (select 1 from public.profiles where id = new.followee_id and is_private)
                     then 'pending' else 'accepted' end;
  new.created_at := now();
  return new;
end $$;
create trigger follows_before_insert before insert on public.follows
  for each row execute function public.follows_before_insert();

-- Demande d'ami : toujours créée 'pending' ; seul le destinataire peut l'accepter.
create or replace function public.friendships_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.accepted_at := null;
    new.created_at := now();
  elsif tg_op = 'UPDATE' then
    if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
      raise exception 'Relation non modifiable';
    end if;
    if new.status = 'accepted' and old.status = 'pending' then
      new.accepted_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger friendships_guard before insert or update on public.friendships
  for each row execute function public.friendships_guard();

-- Abonnement : seul le statut peut changer (impossible de réattribuer un abonné).
create or replace function public.follows_guard_update()
returns trigger language plpgsql as $$
begin
  if new.follower_id <> old.follower_id or new.followee_id <> old.followee_id then
    raise exception 'Abonnement non modifiable';
  end if;
  return new;
end $$;
create trigger follows_guard_update before update on public.follows
  for each row execute function public.follows_guard_update();

-- Blocage : supprime amitiés, abonnements dans les deux sens.
create or replace function public.blocks_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.friendships
   where (requester_id = new.blocker_id and addressee_id = new.blocked_id)
      or (requester_id = new.blocked_id and addressee_id = new.blocker_id);
  delete from public.follows
   where (follower_id = new.blocker_id and followee_id = new.blocked_id)
      or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end $$;
create trigger blocks_after_insert after insert on public.blocks
  for each row execute function public.blocks_after_insert();

-- Couverture personnelle : jamais écrasée par une mise à jour automatique.
create or replace function public.trips_protect_cover()
returns trigger language plpgsql as $$
begin
  if old.cover_source = 'user' and new.cover_source = 'auto' and current_setting('triply.allow_cover_reset', true) is distinct from 'on' then
    new.cover_source := old.cover_source;
    new.cover_path   := old.cover_path;
    new.cover_credit := old.cover_credit;
  end if;
  return new;
end $$;
create trigger trips_protect_cover before update on public.trips
  for each row execute function public.trips_protect_cover();

-- ---------- Activation RLS -------------------------------------------
alter table public.countries          enable row level security;
alter table public.profiles           enable row level security;
alter table public.friendships        enable row level security;
alter table public.follows            enable row level security;
alter table public.blocks             enable row level security;
alter table public.reports            enable row level security;
alter table public.trips              enable row level security;
alter table public.trip_stops         enable row level security;
alter table public.trip_days          enable row level security;
alter table public.places             enable row level security;
alter table public.recommendations    enable row level security;
alter table public.activities         enable row level security;
alter table public.posts              enable row level security;
alter table public.post_photos        enable row level security;
alter table public.likes              enable row level security;
alter table public.comments           enable row level security;
alter table public.saved_trips        enable row level security;
alter table public.saved_places       enable row level security;
alter table public.boards             enable row level security;
alter table public.board_items        enable row level security;
alter table public.ai_conversations   enable row level security;
alter table public.ai_messages        enable row level security;
alter table public.itinerary_versions enable row level security;
alter table public.formalities        enable row level security;
alter table public.usage_events       enable row level security;

-- ---------- Politiques -----------------------------------------------
-- Référentiels
create policy countries_read   on public.countries   for select using (true);
create policy formalities_read on public.formalities for select to authenticated using (true);

-- Profils : visibles (nom, photo) sauf blocage ; modifiables par soi uniquement
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or not public.is_blocked(auth.uid(), id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Amitiés
create policy friendships_read on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id));
create policy friendships_insert on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and not public.is_blocked(requester_id, addressee_id));
create policy friendships_accept on public.friendships for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (addressee_id = auth.uid());
create policy friendships_delete on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id));

-- Abonnements
create policy follows_read on public.follows for select to authenticated
  using (auth.uid() in (follower_id, followee_id)
         or (status = 'accepted' and public.can_see_owner_content(auth.uid(), followee_id, 'public')));
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and not public.is_blocked(follower_id, followee_id));
create policy follows_accept on public.follows for update to authenticated
  using (followee_id = auth.uid()) with check (followee_id = auth.uid());
create policy follows_delete on public.follows for delete to authenticated
  using (auth.uid() in (follower_id, followee_id));

-- Blocages & signalements
create policy blocks_read   on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker_id = auth.uid());
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_read   on public.reports for select to authenticated using (reporter_id = auth.uid());

-- Voyages
-- (règle écrite « en ligne » : la ligne doit être lisible dès sa création, ex. insert … returning)
create policy trips_read   on public.trips for select to authenticated
  using (public.can_see_owner_content(auth.uid(), owner_id, visibility));
create policy trips_insert on public.trips for insert to authenticated with check (owner_id = auth.uid());
create policy trips_update on public.trips for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy trips_delete on public.trips for delete to authenticated using (owner_id = auth.uid());

-- Contenu d'un voyage : lisible si le voyage l'est, modifiable par le propriétaire
create policy stops_read  on public.trip_stops for select to authenticated using (public.can_view_trip(auth.uid(), trip_id));
create policy stops_write on public.trip_stops for all    to authenticated
  using (public.is_trip_owner(auth.uid(), trip_id)) with check (public.is_trip_owner(auth.uid(), trip_id));
create policy days_read   on public.trip_days  for select to authenticated using (public.can_view_trip(auth.uid(), trip_id));
create policy days_write  on public.trip_days  for all    to authenticated
  using (public.is_trip_owner(auth.uid(), trip_id)) with check (public.is_trip_owner(auth.uid(), trip_id));
create policy acts_read   on public.activities for select to authenticated using (public.can_view_trip(auth.uid(), trip_id));
create policy acts_write  on public.activities for all    to authenticated
  using (public.is_trip_owner(auth.uid(), trip_id))
  with check (public.is_trip_owner(auth.uid(), trip_id)
              and (recommendation_id is null or public.can_view_recommendation(auth.uid(), recommendation_id)));

-- Lieux : faits publics. Les clients ne créent que des lieux « user » ;
-- les lieux vérifiés (Google, OSM, éditorial) sont créés côté serveur.
create policy places_read   on public.places for select to authenticated using (true);
create policy places_insert on public.places for insert to authenticated
  with check (provider = 'user' and created_by = auth.uid() and verified_at is null);

-- Recommandations
create policy recos_read on public.recommendations for select to authenticated
  using (public.can_see_owner_content(auth.uid(), author_id, visibility)
         and (source_trip_id is null or public.can_view_trip(auth.uid(), source_trip_id)));
create policy recos_insert on public.recommendations for insert to authenticated
  with check (author_id = auth.uid() and (source_trip_id is null or public.is_trip_owner(auth.uid(), source_trip_id)));
create policy recos_update on public.recommendations for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid() and (source_trip_id is null or public.is_trip_owner(auth.uid(), source_trip_id)));
create policy recos_delete on public.recommendations for delete to authenticated using (author_id = auth.uid());

-- Publications
create policy posts_read   on public.posts for select to authenticated
  using (public.can_see_owner_content(auth.uid(), author_id, visibility));
create policy posts_insert on public.posts for insert to authenticated
  with check (author_id = auth.uid() and is_sponsored = false
              and (trip_id is null or public.is_trip_owner(auth.uid(), trip_id)));
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid() and is_sponsored = false
              and (trip_id is null or public.is_trip_owner(auth.uid(), trip_id)));
create policy posts_delete on public.posts for delete to authenticated using (author_id = auth.uid());

create policy photos_read  on public.post_photos for select to authenticated using (public.can_view_post(auth.uid(), post_id));
create policy photos_write on public.post_photos for all to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()))
  with check (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));

create policy likes_read   on public.likes for select to authenticated using (public.can_view_post(auth.uid(), post_id));
create policy likes_insert on public.likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_post(auth.uid(), post_id));
create policy likes_delete on public.likes for delete to authenticated using (user_id = auth.uid());

create policy comments_read on public.comments for select to authenticated
  using (public.can_view_post(auth.uid(), post_id) and not public.is_blocked(auth.uid(), author_id));
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_view_post(auth.uid(), post_id));
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid()
         or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));

-- Favoris (la ligne reste, mais un voyage devenu privé disparaît des lectures)
create policy saved_trips_read   on public.saved_trips for select to authenticated using (user_id = auth.uid());
create policy saved_trips_insert on public.saved_trips for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_trip(auth.uid(), trip_id));
create policy saved_trips_delete on public.saved_trips for delete to authenticated using (user_id = auth.uid());

create policy saved_places_read   on public.saved_places for select to authenticated using (user_id = auth.uid());
create policy saved_places_insert on public.saved_places for insert to authenticated
  with check (user_id = auth.uid()
              and (recommendation_id is null or public.can_view_recommendation(auth.uid(), recommendation_id)));
create policy saved_places_delete on public.saved_places for delete to authenticated using (user_id = auth.uid());

-- Tableaux
create policy boards_read  on public.boards for select to authenticated
  using (owner_id = auth.uid()
         or (visibility = 'public' and public.can_see_owner_content(auth.uid(), owner_id, 'public')));
create policy boards_write on public.boards for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy board_items_read on public.board_items for select to authenticated
  using (public.can_view_board(auth.uid(), board_id) and public.can_view_trip(auth.uid(), trip_id));
create policy board_items_insert on public.board_items for insert to authenticated
  with check (public.is_board_owner(auth.uid(), board_id) and public.can_view_trip(auth.uid(), trip_id));
create policy board_items_update on public.board_items for update to authenticated
  using (public.is_board_owner(auth.uid(), board_id)) with check (public.is_board_owner(auth.uid(), board_id));
create policy board_items_delete on public.board_items for delete to authenticated
  using (public.is_board_owner(auth.uid(), board_id));

-- IA : uniquement le propriétaire du voyage
create policy ai_conv_all on public.ai_conversations for all to authenticated
  using (user_id = auth.uid() and public.is_trip_owner(auth.uid(), trip_id))
  with check (user_id = auth.uid() and public.is_trip_owner(auth.uid(), trip_id));
create policy ai_msg_read on public.ai_messages for select to authenticated
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid()));
-- (les messages sont écrits par le serveur, pas par le client)

create policy versions_read on public.itinerary_versions for select to authenticated
  using (public.is_trip_owner(auth.uid(), trip_id));
create policy versions_insert on public.itinerary_versions for insert to authenticated
  with check (public.is_trip_owner(auth.uid(), trip_id) and created_by = auth.uid());

-- Consommation : lecture de sa propre conso ; écriture serveur uniquement
create policy usage_read on public.usage_events for select to authenticated using (user_id = auth.uid());

-- ---------- Droits -----------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on public.countries to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.countries, public.formalities, public.usage_events from authenticated;
revoke insert, update, delete on public.ai_messages from authenticated;
revoke update, delete on public.places from authenticated;

-- ---------- Requêtes utiles (exécutées AVEC les droits du lecteur) ----
-- Voyages enregistrés classés par continent. Un voyage multi-continents
-- compte dans chaque continent, sans duplication de données.
create or replace function public.my_saved_trips_by_continent()
returns table (continent public.continent, trip_count bigint, trip_ids uuid[])
language sql stable security invoker set search_path = public as $$
  select c.continent, count(distinct t.id), array_agg(distinct t.id)
  from public.saved_trips st
  join public.trips t       on t.id = st.trip_id          -- RLS : voyages encore accessibles uniquement
  join public.trip_stops s  on s.trip_id = t.id
  join public.countries c   on c.code = s.country_code
  where st.user_id = auth.uid()
  group by c.continent
  order by count(distinct t.id) desc;
$$;

-- Continents d'un voyage (lisible seulement si le voyage l'est)
create or replace function public.trip_continents(trip uuid)
returns public.continent[] language sql stable security invoker set search_path = public as $$
  select coalesce(array_agg(distinct c.continent), '{}')
  from public.trip_stops s join public.countries c on c.code = s.country_code
  where s.trip_id = trip;
$$;

grant execute on function public.my_saved_trips_by_continent() to authenticated;
grant execute on function public.trip_continents(uuid) to authenticated;
