-- Fonctions déclencheurs : jamais appelables via l'API
revoke execute on function public.handle_new_user()       from public, anon, authenticated;
revoke execute on function public.follows_before_insert() from public, anon, authenticated;
revoke execute on function public.blocks_after_insert()   from public, anon, authenticated;
