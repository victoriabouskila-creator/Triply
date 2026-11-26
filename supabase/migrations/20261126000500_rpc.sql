-- =====================================================================
-- TRIPLY — Fonctions appelées par l'app
-- =====================================================================

-- Disponibilité d'un identifiant (avant inscription, donc accessible sans compte).
-- Ne renvoie qu'un booléen : ne révèle aucune donnée de profil.
create or replace function public.username_available(candidate text)
returns boolean language sql stable security definer set search_path = public as $$
  select candidate ~ '^[a-z0-9_.]{3,30}$'
     and not exists (select 1 from public.profiles where username = candidate);
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Recherche d'utilisateurs (nom ou identifiant). Les profils bloqués sont exclus
-- par la règle RLS de la table profiles (security invoker).
create or replace function public.search_profiles(q text, max_results int default 20)
returns setof public.profiles language sql stable security invoker set search_path = public as $$
  select * from public.profiles
  where char_length(trim(q)) >= 2
    and id <> auth.uid()
    and (username ilike '%' || replace(replace(trim(q), '%', ''), '_', '\_') || '%'
         or display_name ilike '%' || replace(trim(q), '%', '') || '%')
  order by (lower(username) = lower(trim(q))) desc, display_name
  limit least(max_results, 50);
$$;
grant execute on function public.search_profiles(text, int) to authenticated;

-- Relation entre moi et un autre utilisateur (pour afficher le bon bouton).
create or replace function public.relationship_with(other uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'friend',          coalesce((select status::text from public.friendships
                                  where (requester_id = auth.uid() and addressee_id = other)
                                     or (requester_id = other and addressee_id = auth.uid())), 'none'),
    'friend_incoming', exists (select 1 from public.friendships
                               where requester_id = other and addressee_id = auth.uid() and status = 'pending'),
    'following',       coalesce((select status::text from public.follows
                                  where follower_id = auth.uid() and followee_id = other), 'none'),
    'blocked',         exists (select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = other)
  );
$$;
grant execute on function public.relationship_with(uuid) to authenticated;
