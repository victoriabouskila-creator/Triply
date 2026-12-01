-- Prix : prix indicatif d'une recommandation (saisi par l'auteur) et prix réel payé sur une activité.
-- recommendations.price : { amount: total saisi, unit: 'night' | 'total', group_size: voyageurs du voyage source }
-- activities.actual_cost : { amount: total payé par le groupe } saisi par le propriétaire du voyage.
-- Les droits restent ceux des policies existantes (recos_insert/update : auteur + propriétaire du voyage source ; acts_write : propriétaire).

alter table public.recommendations add column if not exists price jsonb;
alter table public.activities add column if not exists actual_cost jsonb;
