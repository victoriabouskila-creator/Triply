-- Confirmation d'une adresse par son créateur (places.verified_at).
-- Pas de policy UPDATE sur places : la fonction vérifie que l'appelant est bien le créateur du lieu.
-- Il s'agit d'une confirmation par le voyageur, pas d'une vérification par une source officielle.

create or replace function public.confirm_place(p_place uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;
  update public.places
     set verified_at = coalesce(verified_at, now())
   where id = p_place and created_by = auth.uid()
  returning verified_at into v;
  if v is null then
    raise exception 'Seul le créateur du lieu peut confirmer son adresse.';
  end if;
  return v;
end;
$$;

revoke all on function public.confirm_place(uuid) from public;
grant execute on function public.confirm_place(uuid) to authenticated;
