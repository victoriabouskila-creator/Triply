-- Lieux Google : un seul enregistrement par identifiant Google (conservable sans limite de durée),
-- position gardée 30 jours au plus (coords_at), distincte de la confirmation par le voyageur (verified_at).
create unique index if not exists places_provider_external_uidx on public.places (provider, external_id) where external_id is not null;
alter table public.places add column if not exists coords_at timestamptz;
