-- Notification push : quand un ami enregistre une adresse (recommandation) visible par ses amis,
-- chacun de ses amis la reçoit. Les adresses privées ne notifient personne.
create or replace function public.trg_push_reco() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; pn text; f record;
begin
  if new.visibility::text = 'private' then return new; end if;
  select username into u from profiles where id = new.author_id;
  select name into pn from places where id = new.place_id;
  for f in
    select case when requester_id = new.author_id then addressee_id else requester_id end as friend_id
    from friendships
    where status = 'accepted' and (requester_id = new.author_id or addressee_id = new.author_id)
  loop
    perform push_notify(f.friend_id, 'Nouvelle adresse de @' || coalesce(u, 'un ami'),
      coalesce(pn, 'Un nouveau lieu') || ' est recommandé', '/user/' || new.author_id, 'reco-' || new.id);
  end loop;
  return new;
end $$;

drop trigger if exists push_reco on public.recommendations;
create trigger push_reco after insert on public.recommendations for each row execute function public.trg_push_reco();
revoke execute on function public.trg_push_reco() from public, anon, authenticated;
