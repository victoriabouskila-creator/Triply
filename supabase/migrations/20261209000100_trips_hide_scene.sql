-- Le voyageur peut retirer l'image Triply de son voyage : ses photos passent en premier (fil, profil, page du voyage).
alter table public.trips add column if not exists hide_scene boolean not null default false;
