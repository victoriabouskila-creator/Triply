-- Tranche d'âge privée (statistiques agrégées seulement, jamais publique).
create table if not exists public.private_profile_info (
  id uuid primary key references auth.users(id) on delete cascade,
  age_range text check (age_range in ('15-17','18-24','25-34','35-44','45-54','55+')),
  updated_at timestamptz not null default now()
);

alter table public.private_profile_info enable row level security;

drop policy if exists ppi_owner_select on public.private_profile_info;
create policy ppi_owner_select on public.private_profile_info
  for select to authenticated using (id = auth.uid());

drop policy if exists ppi_owner_update on public.private_profile_info;
create policy ppi_owner_update on public.private_profile_info
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

revoke all on public.private_profile_info from anon;
grant select, update on public.private_profile_info to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  base text;
  candidate text;
  n int := 0;
  age text;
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

  age := new.raw_user_meta_data->>'age_range';
  if age in ('15-17','18-24','25-34','35-44','45-54','55+') then
    insert into public.private_profile_info (id, age_range) values (new.id, age)
    on conflict (id) do nothing;
  end if;
  return new;
end $$;
