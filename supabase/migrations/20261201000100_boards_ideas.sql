-- Tableaux « Mes idées » (façon Pinterest) : un tableau par défaut + sous-tableaux (un seul niveau).

alter table public.boards add column if not exists parent_id uuid references public.boards (id) on delete cascade;
alter table public.boards add column if not exists is_default boolean not null default false;

-- Un seul tableau par défaut par personne.
create unique index if not exists boards_one_default_per_owner
  on public.boards (owner_id) where is_default and parent_id is null;

-- Un sous-tableau : même propriétaire, parent de premier niveau, jamais le tableau par défaut.
create or replace function public.boards_check_parent()
returns trigger language plpgsql as $$
begin
  if new.parent_id is not null then
    if new.is_default then
      raise exception 'Le tableau par défaut ne peut pas être un sous-tableau';
    end if;
    if not exists (
      select 1 from public.boards p
      where p.id = new.parent_id and p.owner_id = new.owner_id and p.parent_id is null
    ) then
      raise exception 'Sous-tableau invalide : un seul niveau, dans un tableau à vous';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists boards_check_parent on public.boards;
create trigger boards_check_parent before insert or update on public.boards
  for each row execute function public.boards_check_parent();
