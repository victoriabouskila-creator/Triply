-- Sécurité (14/12/2026) : retire l'accès des visiteurs non connectés à des fonctions qui
-- ne servent qu'aux comptes connectés ou aux déclencheurs internes.
-- Déjà appliqué sur la base de production ; le fichier garde la trace de la modification.
-- Gardées volontairement accessibles aux visiteurs : username_available (inscription),
-- is_thread_member, is_trip_companion, is_travel_mate_version (utilisées par les règles de lecture).

revoke execute on function public.confirm_place(uuid) from anon;
revoke execute on function public.friendship_follow_each_other() from anon;
revoke execute on function public.mark_dm_read(uuid) from anon;
revoke execute on function public.start_dm(uuid) from anon;
revoke execute on function public.unread_dm_count() from anon;

-- Déclencheur de messages privés : aucun utilisateur ne l'appelle directement.
revoke execute on function public.dm_messages_before_insert() from public, anon, authenticated;
