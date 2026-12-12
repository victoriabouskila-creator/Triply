-- Compagnons de voyage : « avec qui je suis parti ». Chaque compagnon peut reprendre le voyage
-- (copie à lui, liée à l'original) et y mettre ses propres avis. Appliquée le 12/12/2026.
alter table public.trips add column if not exists source_trip_id uuid references public.trips(id) on delete set null;
create index if not exists trips_source_idx on public.trips(source_trip_id);

create table if not exists public.trip_companions (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invite' check (status in ('invite','accepte','refuse')),
  copy_trip_id uuid references public.trips(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index if not exists trip_companions_user_idx on public.trip_companions(user_id);
alter table public.trip_companions enable row level security;

create or replace function public.is_trip_companion(viewer uuid, trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer is not null
     and (auth.uid() is null or viewer = auth.uid())
     and exists (
       select 1 from public.trip_companions c join public.trips t on t.id = c.trip_id
       where c.trip_id = trip and c.user_id = viewer and c.status in ('invite','accepte')
         and not public.is_blocked(viewer, t.owner_id));
$$;

-- Les gens partis ensemble voient la version de chacun (sauf si elle est privée).
create or replace function public.is_travel_mate_version(viewer uuid, trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select viewer is not null
     and (auth.uid() is null or viewer = auth.uid())
     and exists (
       select 1 from public.trip_companions c
       join public.trips copy on copy.id = c.copy_trip_id
       join public.trips src on src.id = c.trip_id
       where c.copy_trip_id = trip and c.status = 'accepte' and copy.visibility <> 'private'
         and not public.is_blocked(viewer, copy.owner_id)
         and (src.owner_id = viewer or exists (
           select 1 from public.trip_companions o where o.trip_id = c.trip_id and o.user_id = viewer and o.status in ('invite','accepte'))));
$$;
revoke execute on function public.is_trip_companion(uuid, uuid) from anon;
revoke execute on function public.is_travel_mate_version(uuid, uuid) from anon;

create or replace function public.can_view_trip(viewer uuid, trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.can_see_owner_content(viewer, t.owner_id, t.visibility)
    from public.trips t where t.id = trip
  ), false) or public.is_trip_companion(viewer, trip) or public.is_travel_mate_version(viewer, trip);
$$;

drop policy if exists trips_read on public.trips;
create policy trips_read on public.trips for select using (
  public.can_see_owner_content(auth.uid(), owner_id, visibility)
  or public.is_trip_companion(auth.uid(), id)
  or public.is_travel_mate_version(auth.uid(), id)
);

create policy companions_read on public.trip_companions for select using (
  user_id = auth.uid() or public.is_trip_owner(auth.uid(), trip_id)
  or (status = 'accepte' and public.can_view_trip(auth.uid(), trip_id))
);
create policy companions_insert on public.trip_companions for insert with check (
  added_by = auth.uid() and public.is_trip_owner(auth.uid(), trip_id) and user_id <> auth.uid()
  and status = 'invite' and copy_trip_id is null and not public.is_blocked(auth.uid(), user_id)
);
create policy companions_delete on public.trip_companions for delete using (
  user_id = auth.uid() or public.is_trip_owner(auth.uid(), trip_id)
);
create policy companions_update on public.trip_companions for update
  using (user_id = auth.uid()) with check (user_id = auth.uid() and status = 'refuse' and copy_trip_id is null);

create or replace function public.reprendre_voyage(p_trip uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  src public.trips;
  comp public.trip_companions;
  v_trip uuid;
begin
  if me is null then raise exception 'Connexion requise'; end if;
  select * into comp from public.trip_companions where trip_id = p_trip and user_id = me for update;
  if not found or comp.status = 'refuse' then raise exception 'Vous n’êtes pas indiqué comme compagnon de ce voyage'; end if;
  if comp.copy_trip_id is not null and exists (select 1 from public.trips where id = comp.copy_trip_id and owner_id = me) then
    return comp.copy_trip_id;
  end if;
  select * into src from public.trips where id = p_trip;
  if not found or public.is_blocked(me, src.owner_id) then raise exception 'Voyage introuvable'; end if;

  insert into public.trips (owner_id, title, summary, start_date, end_date, date_flexibility, travelers, visibility, status, kind, source_trip_id, hide_scene)
  values (me, src.title, null, src.start_date, src.end_date, src.date_flexibility, src.travelers,
          case when src.visibility = 'private' then 'private'::visibility else 'friends'::visibility end,
          src.status, src.kind, src.id, false)
  returning id into v_trip;

  drop table if exists _stops; drop table if exists _days;
  create temp table _stops on commit drop as
    select s.id as old_id, gen_random_uuid() as nid from public.trip_stops s where s.trip_id = src.id;
  insert into public.trip_stops (id, trip_id, position, label, country_code, timezone, lat, lng, arrive_on, leave_on, transport_to_next, transports_to_next)
    select m.nid, v_trip, s.position, s.label, s.country_code, s.timezone, s.lat, s.lng, s.arrive_on, s.leave_on, s.transport_to_next, s.transports_to_next
    from public.trip_stops s join _stops m on m.old_id = s.id;

  create temp table _days on commit drop as
    select d.id as old_id, gen_random_uuid() as nid from public.trip_days d where d.trip_id = src.id;
  insert into public.trip_days (id, trip_id, day_index, date, stop_id, title, notes)
    select m.nid, v_trip, d.day_index, d.date, ms.nid, d.title, null
    from public.trip_days d join _days m on m.old_id = d.id left join _stops ms on ms.old_id = d.stop_id;

  insert into public.activities (trip_id, day_id, place_id, slot, position, title, description, start_time, duration_min, origin, category, link, place_hint)
    select v_trip, md.nid, a.place_id, a.slot, a.position, a.title, a.description, a.start_time, a.duration_min, a.origin, a.category, a.link, a.place_hint
    from public.activities a left join _days md on md.old_id = a.day_id
    where a.trip_id = src.id;

  update public.trip_companions set status = 'accepte', copy_trip_id = v_trip where trip_id = p_trip and user_id = me;
  return v_trip;
end $$;
revoke all on function public.reprendre_voyage(uuid) from public, anon;
grant execute on function public.reprendre_voyage(uuid) to authenticated;
