-- « Vu » en direct : les mises à jour de lecture des conversations sont diffusées (règles de lecture inchangées : seuls les deux participants).
do $$ begin
  alter publication supabase_realtime add table public.dm_threads;
exception when duplicate_object then null; when undefined_object then null; end $$;
