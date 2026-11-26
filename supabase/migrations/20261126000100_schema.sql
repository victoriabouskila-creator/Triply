-- =====================================================================
-- TRIPLY — Schéma de base (phase 1)
-- Toutes les règles d'accès sont appliquées ICI (Row Level Security).
-- Aucune requête de l'app, de l'IA ou d'un lien partagé ne peut les contourner.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Types ----------------------------------------------------
create type public.visibility        as enum ('public', 'friends', 'private');
create type public.board_visibility  as enum ('public', 'private');
create type public.continent         as enum ('europe','asia','africa','north_america','south_america','oceania','antarctica');
create type public.trip_status       as enum ('draft', 'planned', 'archived');
create type public.friendship_status as enum ('pending', 'accepted');
create type public.follow_status     as enum ('pending', 'accepted');
create type public.day_slot          as enum ('morning', 'lunch', 'afternoon', 'dinner', 'evening');
create type public.activity_origin   as enum ('ai', 'friend', 'user');
create type public.place_provider    as enum ('google', 'osm', 'user', 'editorial');
create type public.cover_source      as enum ('auto', 'user');

-- ---------- Pays / continents (référentiel, sans API) ----------------
create table public.countries (
  code      char(2) primary key check (code = upper(code)),
  name_fr   text not null,
  continent public.continent not null
);

-- ---------- Profils --------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null unique
                check (username ~ '^[a-z0-9_.]{3,30}$'),
  display_name  text not null check (char_length(display_name) between 1 and 60),
  bio           text check (char_length(bio) <= 300),
  avatar_path   text,                         -- chemin dans le bucket "avatars"
  is_private    boolean not null default false,  -- confidentialité du PROFIL (distincte des voyages)
  locale        text not null default 'fr',
  home_country  char(2) references public.countries (code),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index profiles_username_lower_idx on public.profiles (lower(username));
create index profiles_display_name_idx on public.profiles (lower(display_name));

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'voyageur'), '[^a-zA-Z0-9_.]', '', 'g'));
  if char_length(base) < 3 then base := base || 'trip'; end if;
  base := left(base, 24);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1;
    candidate := base || n::text;
  end loop;
  insert into public.profiles (id, username, display_name)
  values (new.id, candidate,
          coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), candidate));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Relations sociales ---------------------------------------
-- Ami = demande acceptée par les deux. Donne accès au contenu « amis ».
create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       public.friendship_status not null default 'pending',
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- une seule relation par paire, quel que soit le sens
create unique index friendships_pair_uniq
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- Abonné = suit le contenu PUBLIC. Si le profil est privé, l'abonnement doit être accepté.
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  status      public.follow_status not null default 'accepted',
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('profile','trip','post','comment')),
  target_id   uuid not null,
  reason      text not null check (char_length(reason) between 1 and 1000),
  created_at  timestamptz not null default now()
);

-- ---------- Voyages --------------------------------------------------
create table public.trips (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  summary       text check (char_length(summary) <= 2000),
  start_date    date,
  end_date      date,
  date_flexibility text,                       -- ex. « ± 3 jours », « en juin »
  travelers     jsonb not null default '{}'::jsonb,  -- type, nombre, âges enfants, besoins
  budget        jsonb not null default '{}'::jsonb,  -- montant, devise, par personne, inclus…
  preferences   jsonb not null default '{}'::jsonb,  -- propres à CE voyage (pas imposées aux suivants)
  visibility    public.visibility not null default 'private',
  status        public.trip_status not null default 'draft',
  cover_path    text,
  cover_source  public.cover_source not null default 'auto',
  cover_credit  text,                          -- crédit photo obligatoire pour une photo externe
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index trips_owner_idx on public.trips (owner_id);
create index trips_visibility_idx on public.trips (visibility) where visibility <> 'private';

-- Étapes (une ville = une étape ; plusieurs étapes = road trip)
create table public.trip_stops (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips (id) on delete cascade,
  position     int not null,
  label        text not null,                 -- « Rome », « Algarve »
  country_code char(2) not null references public.countries (code),
  timezone     text,                          -- IANA, ex. Europe/Rome
  lat          double precision,
  lng          double precision,
  arrive_on    date,
  leave_on     date,
  unique (trip_id, position)
);
create index trip_stops_trip_idx on public.trip_stops (trip_id);

create table public.trip_days (
  id        uuid primary key default gen_random_uuid(),
  trip_id   uuid not null references public.trips (id) on delete cascade,
  day_index int not null check (day_index >= 1),
  date      date,
  stop_id   uuid references public.trip_stops (id) on delete set null,
  title     text,
  notes     text,
  unique (trip_id, day_index)
);

-- ---------- Lieux ----------------------------------------------------
create table public.places (
  id            uuid primary key default gen_random_uuid(),
  provider      public.place_provider not null,
  external_id   text,                         -- ex. Google place_id (conservable)
  name          text not null,
  address       text,
  lat           double precision,
  lng           double precision,
  category      text,
  country_code  char(2) references public.countries (code),
  verified_at   timestamptz,                  -- null = non vérifié (à afficher comme tel)
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (provider, external_id)
);

-- ---------- Recommandations (ce que les amis ont réellement partagé) ---
create table public.recommendations (
  id             uuid primary key default gen_random_uuid(),
  author_id      uuid not null references public.profiles (id) on delete cascade,
  place_id       uuid not null references public.places (id) on delete cascade,
  source_trip_id uuid references public.trips (id) on delete set null,
  comment        text check (char_length(comment) <= 2000),
  visibility     public.visibility not null default 'friends',
  created_at     timestamptz not null default now()
);
create index recommendations_author_idx on public.recommendations (author_id);
create index recommendations_place_idx on public.recommendations (place_id);

-- ---------- Activités ------------------------------------------------
create table public.activities (
  id                uuid primary key default gen_random_uuid(),
  trip_id           uuid not null references public.trips (id) on delete cascade,
  day_id            uuid not null references public.trip_days (id) on delete cascade,
  place_id          uuid references public.places (id) on delete set null,
  slot              public.day_slot not null,
  position          int not null default 0,
  title             text not null,
  description       text,
  start_time        time,                     -- heure LOCALE de l'étape
  duration_min      int check (duration_min is null or duration_min between 0 and 1440),
  est_cost          jsonb,                    -- {amount, currency, verified:false}
  travel_from_prev  jsonb,                    -- {mode, minutes, verified:false}
  origin            public.activity_origin not null default 'user',
  recommendation_id uuid references public.recommendations (id) on delete set null,
  notes             text,
  created_at        timestamptz not null default now()
);
create index activities_trip_idx on public.activities (trip_id);
create index activities_day_idx on public.activities (day_id);

-- Cohérence : une activité appartient au même voyage que sa journée
create or replace function public.activities_check_day()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.trip_days d where d.id = new.day_id and d.trip_id = new.trip_id) then
    raise exception 'La journée % n''appartient pas au voyage %', new.day_id, new.trip_id;
  end if;
  return new;
end $$;
create trigger activities_check_day before insert or update on public.activities
  for each row execute function public.activities_check_day();

-- ---------- Publications ---------------------------------------------
create table public.posts (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete cascade,
  trip_id      uuid references public.trips (id) on delete set null,
  body         text not null check (char_length(body) between 1 and 10000),
  visibility   public.visibility not null default 'friends',
  is_sponsored boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index posts_author_idx on public.posts (author_id, created_at desc);

create table public.post_photos (
  id        uuid primary key default gen_random_uuid(),
  post_id   uuid not null references public.posts (id) on delete cascade,
  path      text not null,                    -- bucket "post-photos" (photos PERSONNELLES)
  position  int not null default 0,
  width     int,
  height    int
);

create table public.likes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  post_id    uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- ---------- Favoris & tableaux (bibliothèque type Pinterest) ---------
create table public.saved_trips (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  trip_id    uuid not null references public.trips (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);

create table public.saved_places (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  place_id   uuid not null references public.places (id) on delete cascade,
  recommendation_id uuid references public.recommendations (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);

create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 500),
  cover_path  text,
  visibility  public.board_visibility not null default 'private',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.board_items (
  board_id   uuid not null references public.boards (id) on delete cascade,
  trip_id    uuid not null references public.trips (id) on delete cascade,
  position   int not null default 0,
  created_at timestamptz not null default now(),
  primary key (board_id, trip_id)
);

-- ---------- IA : conversations & versions ----------------------------
create table public.ai_conversations (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.ai_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role            text not null check (role in ('user','assistant')),
  content         text not null,
  proposal        jsonb,                      -- modification ciblée proposée (diff)
  proposal_status text check (proposal_status in ('proposed','applied','rejected')),
  created_at      timestamptz not null default now()
);

create table public.itinerary_versions (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  reason     text,
  snapshot   jsonb not null,
  created_at timestamptz not null default now()
);

-- ---------- Formalités (sources officielles + date de vérification) ---
create table public.formalities (
  id                  uuid primary key default gen_random_uuid(),
  destination_country char(2) not null references public.countries (code),
  nationality         char(2) references public.countries (code),
  topic               text not null check (topic in ('passport','visa','travel_authorization','minors','driving_licence','insurance','health')),
  content             text not null,
  source_url          text not null,
  verified_at         date not null
);

-- ---------- Consommation (IA / API) ----------------------------------
create table public.usage_events (
  id             bigint generated always as identity primary key,
  user_id        uuid references public.profiles (id) on delete set null,
  kind           text not null,               -- 'ai.generate', 'ai.edit', 'places.search'…
  units          int not null default 1,
  est_cost_micro bigint,                      -- coût estimé en millionièmes d'euro
  created_at     timestamptz not null default now()
);
create index usage_events_user_day on public.usage_events (user_id, created_at);

-- ---------- updated_at -----------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger t_profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger t_trips_touch    before update on public.trips    for each row execute function public.touch_updated_at();
create trigger t_posts_touch    before update on public.posts    for each row execute function public.touch_updated_at();
create trigger t_boards_touch   before update on public.boards   for each row execute function public.touch_updated_at();
