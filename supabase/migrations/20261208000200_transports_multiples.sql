-- Plusieurs moyens de transport, dans l'ordre, entre deux étapes (ex. avion puis bateau).
alter table public.trip_stops add column if not exists transports_to_next text[]
  check (transports_to_next is null or (cardinality(transports_to_next) <= 6 and transports_to_next <@ array['plane','car','train','bus','boat','walk']::text[]));
update public.trip_stops set transports_to_next = array[transport_to_next] where transport_to_next is not null and transports_to_next is null;
