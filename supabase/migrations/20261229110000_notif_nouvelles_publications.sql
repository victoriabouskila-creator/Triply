-- Notifications : seulement pour les nouvelles publications (récits) et les messages, demandes et invitations.
-- On ne notifie plus chaque nouvelle adresse enregistrée (cela faisait trop de notifications).

-- 1. Plus de notification pour chaque adresse recommandée.
drop trigger if exists push_reco on public.recommendations;

-- 2. Notification des amis quand quelqu'un publie un récit (sauf les publications privées).
create or replace function public.trg_push_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text; f record;
begin
  if new.visibility::text = 'private' then return new; end if;
  select username into u from profiles where id = new.author_id;
  for f in
    select case when requester_id = new.author_id then addressee_id else requester_id end as friend_id
    from friendships
    where status = 'accepted' and (requester_id = new.author_id or addressee_id = new.author_id)
  loop
    perform push_notify(f.friend_id, 'Nouvelle publication de @' || coalesce(u, 'un ami'),
      left(new.body, 80), '/user/' || new.author_id, 'post-' || new.id);
  end loop;
  return new;
end $$;

drop trigger if exists push_post on public.posts;
create trigger push_post after insert on public.posts for each row execute function public.trg_push_post();
revoke execute on function public.trg_push_post() from public, anon, authenticated;
