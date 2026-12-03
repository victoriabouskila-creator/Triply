-- Nom officiel et adresse du lieu proposés par l'IA (non vérifiés) : servent à le localiser sur la carte.
alter table public.activities add column if not exists place_hint text check (place_hint is null or char_length(place_hint) <= 300);
