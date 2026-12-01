-- Moyen de transport entre une étape et la suivante (road trip).
alter table public.trip_stops add column if not exists transport_to_next text
  check (transport_to_next in ('plane','car','train','bus','boat','walk'));
