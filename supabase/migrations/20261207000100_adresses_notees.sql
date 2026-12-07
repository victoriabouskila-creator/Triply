-- Voyages racontés : chaque adresse (hôtel, restaurant, activité…) est notée par le voyageur.
alter table public.activities
  add column if not exists category text check (category in ('hotel','restaurant','cafe','bar','activity','visit','nature','beach','shopping','transport','other')),
  add column if not exists verdict text check (verdict in ('yes','meh','no')),
  add column if not exists pros text check (char_length(pros) <= 600),
  add column if not exists cons text check (char_length(cons) <= 600),
  add column if not exists link text check (char_length(link) <= 500 and link ~* '^https?://');

alter table public.trips
  add column if not exists pros text check (char_length(pros) <= 1000),
  add column if not exists cons text check (char_length(cons) <= 1000);

alter table public.recommendations
  add column if not exists verdict text check (verdict in ('yes','meh','no'));

alter table public.recommendations
  add column if not exists category text check (category in ('hotel','restaurant','cafe','bar','activity','visit','nature','beach','shopping','transport','other'));
