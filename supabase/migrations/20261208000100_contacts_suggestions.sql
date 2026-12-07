-- Suggestions d'amis (contacts du téléphone + voyageurs publics). Appliquée le 08/12/2026.
-- Le numéro n'est jamais stocké en clair : le téléphone calcule son SHA-256 (format international),
-- le serveur le chiffre avec un secret (« poivre ») avant de le garder. Uniquement si la personne accepte d'être trouvée.
create extension if not exists pgcrypto with schema extensions;

alter table public.private_profile_info
  add column if not exists phone_hash text check (phone_hash ~ '^[0-9a-f]{64}$'),
  add column if not exists findable_by_phone boolean not null default false;
create unique index if not exists private_profile_phone_hash_uidx on public.private_profile_info (phone_hash) where phone_hash is not null;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.secrets (name text primary key, value text not null);
revoke all on private.secrets from public, anon, authenticated;
insert into private.secrets (name, value) values ('phone_pepper', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

create or replace function private.phone_key(sha text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(lower(sha), (select value from private.secrets where name = 'phone_pepper'), 'sha256'), 'hex');
$$;
revoke all on function private.phone_key(text) from public, anon, authenticated;

create or replace function public.set_my_phone(p_sha text, p_findable boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  if p_sha is not null and p_sha !~ '^[0-9a-fA-F]{64}$' then raise exception 'Numéro invalide'; end if;
  insert into public.private_profile_info (id) values (auth.uid()) on conflict (id) do nothing;
  update public.private_profile_info
     set phone_hash = case when p_sha is null then null else private.phone_key(p_sha) end,
         findable_by_phone = coalesce(p_findable, false) and p_sha is not null,
         updated_at = now()
   where id = auth.uid();
exception when unique_violation then
  raise exception 'Ce numéro est déjà utilisé par un autre compte.';
end $$;
revoke all on function public.set_my_phone(text, boolean) from public, anon;
grant execute on function public.set_my_phone(text, boolean) to authenticated;

create or replace function public.match_contact_hashes(hashes text[])
returns table (id uuid, display_name text, username text, avatar_path text, is_creator boolean)
language sql stable security definer set search_path = public as $$
  with keys as (
    select private.phone_key(h) k from unnest(hashes[1:2000]) h where h ~ '^[0-9a-fA-F]{64}$'
  )
  select p.id, p.display_name, p.username, p.avatar_path, p.is_creator
  from public.private_profile_info i
  join public.profiles p on p.id = i.id
  where auth.uid() is not null and i.findable_by_phone and i.phone_hash in (select k from keys)
    and p.id <> auth.uid() and not public.is_blocked(auth.uid(), p.id) and not public.are_friends(auth.uid(), p.id)
  limit 50;
$$;
revoke all on function public.match_contact_hashes(text[]) from public, anon;
grant execute on function public.match_contact_hashes(text[]) to authenticated;

create or replace function public.suggest_people(max_results int default 12)
returns table (id uuid, display_name text, username text, avatar_path text, is_creator boolean, trips_count bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.username, p.avatar_path, p.is_creator,
    (select count(*) from public.trips t where t.owner_id = p.id and t.visibility = 'public' and t.status <> 'draft') as trips_count
  from public.profiles p
  where auth.uid() is not null and p.id <> auth.uid() and not p.is_private
    and not public.is_blocked(auth.uid(), p.id) and not public.are_friends(auth.uid(), p.id)
    and not exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.id)
  order by p.is_creator desc, trips_count desc, p.created_at desc
  limit least(greatest(max_results, 1), 30);
$$;
revoke all on function public.suggest_people(int) from public, anon;
grant execute on function public.suggest_people(int) to authenticated;

-- L'empreinte ne s'écrit que par set_my_phone.
revoke update on public.private_profile_info from authenticated;
grant update (age_range, updated_at) on public.private_profile_info to authenticated;

create or replace function public.set_phone_findable(p_findable boolean)
returns void language sql security definer set search_path = public as $$
  update public.private_profile_info
     set findable_by_phone = coalesce(p_findable, false) and phone_hash is not null, updated_at = now()
   where id = auth.uid();
$$;
revoke all on function public.set_phone_findable(boolean) from public, anon;
grant execute on function public.set_phone_findable(boolean) to authenticated;
