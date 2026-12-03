-- Avis après le voyage : note et avis du voyage, des activités et des hébergements recommandés.
alter table public.trips
  add column if not exists rating smallint check (rating between 1 and 5),
  add column if not exists review text check (char_length(review) <= 2000),
  add column if not exists reviewed_at timestamptz;

alter table public.activities
  add column if not exists done boolean,
  add column if not exists rating smallint check (rating between 1 and 5),
  add column if not exists review text check (char_length(review) <= 1000);

alter table public.recommendations
  add column if not exists rating smallint check (rating between 1 and 5);
-- Les règles d'accès existantes s'appliquent : seul le propriétaire du voyage / l'auteur peut écrire.
