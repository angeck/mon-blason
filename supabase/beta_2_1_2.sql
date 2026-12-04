-- mypocketclub · bêta 2.1.2 · n° 342 : fermer (et rouvrir) la discussion d'un rendez-vous ; « Annonces de l'organisation »
-- À lancer après beta_2_1_0.sql. Rejouable.

-- la discussion fermée par l'organisation : lecture seule, gardée jusqu'à la suppression du rendez-vous
alter table groups add column if not exists closed_at timestamptz;
alter table groups add column if not exists closed_by uuid references auth.users(id) on delete set null;

create or replace function group_closed(gid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select g.closed_at is not null or event_ends_at(g.event_id) + interval '2 days' < now()
                   from groups g where g.id = gid and g.event_id is not null), false);
$$;
revoke execute on function group_closed(uuid) from public, anon;
grant execute on function group_closed(uuid) to authenticated;

-- qui gère la discussion : comme pour l'ouvrir (créateur, ceux qui gèrent le rendez-vous, fonction Événements)
create or replace function event_chat_manager(p_event uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists(select 1 from events e where e.id = p_event
    and (can_manage_event(p_event) or e.created_by = auth.uid() or has_area(e.club_id, 'evenements')));
$$;
revoke execute on function event_chat_manager(uuid) from public, anon, authenticated;

-- ouvrir la discussion ; si elle a été fermée par l'organisation, la rouvrir
create or replace function event_chat_open(p_event uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare e events; g uuid; me uuid := auth.uid();
begin
  if me is null then raise exception 'Connexion demandée'; end if;
  select * into e from events where id = p_event;
  if e.id is null or not coalesce(event_chat_manager(p_event), false) then
    raise exception 'Seuls ceux qui gèrent ce rendez-vous ouvrent sa discussion';
  end if;
  if e.type = 'Entraînement' then raise exception 'Pas de discussion pour un entraînement'; end if;
  if e.audience = 'people' then
    raise exception 'Pas de discussion pour des personnes choisies : il faut au moins un groupe (une équipe, tout le club, le bureau ou les coachs).';
  end if;
  select id into g from groups where event_id = p_event;
  if g is null then
    insert into groups(club_id, name, created_by, event_id) values (e.club_id, left(e.title, 80), me, p_event) returning id into g;
  else
    update groups set closed_at = null, closed_by = null where id = g and closed_at is not null;
  end if;
  insert into group_members(group_id, user_id)
    select g, x from (select me as x union select e.created_by union select p from event_chat_people(p_event) p) z
    where x is not null and exists(select 1 from auth.users au where au.id = z.x)
    on conflict do nothing;
  return g;
end $$;

-- fermer la discussion (lecture seule) : mêmes droits que pour l'ouvrir
create or replace function event_chat_close(p_event uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid; me uuid := auth.uid();
begin
  if me is null then raise exception 'Connexion demandée'; end if;
  if not coalesce(event_chat_manager(p_event), false) then raise exception 'Seuls ceux qui gèrent ce rendez-vous ferment sa discussion'; end if;
  select id into g from groups where event_id = p_event;
  if g is null then raise exception 'Pas de discussion pour ce rendez-vous'; end if;
  update groups set closed_at = coalesce(closed_at, now()), closed_by = coalesce(closed_by, me) where id = g;
  return g;
end $$;

-- seule l'organisation change l'état « fermée » (le créateur du groupe le peut aussi par la règle des groupes : il gère le rendez-vous)
create or replace function groups_closed_lock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.closed_at is distinct from old.closed_at or new.closed_by is distinct from old.closed_by)
     and (old.event_id is null or not coalesce(event_chat_manager(old.event_id), false)) and auth.uid() is not null then
    raise exception 'Seule l''organisation du rendez-vous ferme ou rouvre sa discussion';
  end if;
  return new;
end $$;
drop trigger if exists groups_closed_lock on groups;
create trigger groups_closed_lock before update of closed_at, closed_by on groups for each row execute function groups_closed_lock();
revoke execute on function groups_closed_lock() from public, anon, authenticated;

-- les discussions des rendez-vous que l'on voit, avec l'état « fermée par l'organisation »
drop function if exists event_chats(uuid);
create function event_chats(p_club uuid) returns table(event_id uuid, group_id uuid, member boolean, closed boolean)
language sql stable security definer set search_path = public as $$
  select g.event_id, g.id, is_group_member(g.id), g.closed_at is not null from groups g
  where g.club_id = p_club and g.event_id is not null and sees_event(g.event_id);
$$;
revoke execute on function event_chat_open(uuid), event_chat_close(uuid), event_chats(uuid) from public, anon;
grant execute on function event_chat_open(uuid), event_chat_close(uuid), event_chats(uuid) to authenticated;

-- « Annonces de l'organisation » : le titre de la notification suit le nouveau nom
create or replace function push_on_event_info() returns trigger
language plpgsql security definer set search_path = public as $$
declare e events; u uuid;
begin
  select * into e from events where id = new.event_id;
  if e.id is null or e.cancelled then return null; end if;
  for u in select * from push_event_targets(new.event_id, auth.uid(), true, true) loop
    perform push_enqueue(u, 'Annonce · ' || e.title, new.body, 'ev:' || e.id, 'evinfo:' || new.id);
  end loop;
  return null;
end $$;

select close_visitor_functions();
