-- mypocketclub · bêta 2.1.0 (Gaël, 4 décembre 2026, 11 h 58 : « Go pour codage de cette version sur le test » ; chantier claude/78)
--   n° 339 · image d'un rendez-vous (sauf entraînement) : colonne events.image_path, espace privé « event-images »
--            (<club>/<rendez-vous>/<nom>.jpg, 1 Mo au plus), lu par ceux qui voient le rendez-vous, changé par ceux qui le gèrent.
--   n° 340 · discussion d'un rendez-vous = un groupe de Messages rattaché (groups.event_id) ; jamais pour un entraînement
--            ni pour « Personnes choisies » (au moins un groupe) ; membres : les personnes prévenues (sans les supporteurs),
--            le créateur et le bureau « Événements » ; collective, donc règle des groupes d'équipe pour les mineurs (Gaël, 11 h 31) ;
--            lecture seule 2 jours après la fin ; effacée avec le rendez-vous.
--            Infos de l'organisation (event_infos) : publiées par ceux qui gèrent le rendez-vous, une notification chacune.
--   n° 341 · relance des sans-réponse d'une seule équipe (remind_event_team), une toutes les 12 heures par équipe.
--   Relançable sans risque ; n'efface rien.

-- =====================================================================
-- n° 339 · image
-- =====================================================================
alter table events add column if not exists image_path text;
alter table events drop constraint if exists events_image_ok;
alter table events add constraint events_image_ok check (image_path is null or (type <> 'Entraînement'
  and image_path ~ ('^' || club_id::text || '/' || id::text || '/[a-z0-9]{6,40}\.jpg$')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- le rendez-vous d'un fichier : <club>/<rendez-vous>/<nom>.jpg, et le club doit être celui du rendez-vous
create or replace function event_of_image(p text) returns uuid language sql stable security definer set search_path = public as $$
  select e.id from events e
  where split_part(p, '/', 1) ~ '^[0-9a-f-]{36}$' and split_part(p, '/', 2) ~ '^[0-9a-f-]{36}$' and split_part(p, '/', 3) ~ '^[a-z0-9]{6,40}\.jpg$'
    and e.id = split_part(p, '/', 2)::uuid and e.club_id = split_part(p, '/', 1)::uuid;
$$;
create or replace function can_edit_event_image(eid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select eid is not null and auth.uid() is not null and exists(select 1 from events e where e.id = eid and e.type <> 'Entraînement'
    and (can_manage_event(eid) or e.created_by = auth.uid() or has_area(e.club_id, 'evenements')));
$$;
revoke execute on function event_of_image(text), can_edit_event_image(uuid) from public, anon;
grant execute on function event_of_image(text), can_edit_event_image(uuid) to authenticated;

drop policy if exists "image de rendez-vous lisible" on storage.objects;
create policy "image de rendez-vous lisible" on storage.objects for select to authenticated
  using (bucket_id = 'event-images' and sees_event(event_of_image(name)));
drop policy if exists "image de rendez-vous ajoutee" on storage.objects;
create policy "image de rendez-vous ajoutee" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-images' and can_edit_event_image(event_of_image(name)));
drop policy if exists "image de rendez-vous remplacee" on storage.objects;
create policy "image de rendez-vous remplacee" on storage.objects for update to authenticated
  using (bucket_id = 'event-images' and can_edit_event_image(event_of_image(name)));
drop policy if exists "image de rendez-vous retiree" on storage.objects;
create policy "image de rendez-vous retiree" on storage.objects for delete to authenticated
  using (bucket_id = 'event-images' and can_edit_event_image(event_of_image(name)));

-- =====================================================================
-- n° 340 · discussion d'un rendez-vous
-- =====================================================================
alter table groups add column if not exists event_id uuid references events(id) on delete cascade;
create unique index if not exists groups_event_once on groups(event_id) where event_id is not null;

-- fin d'un rendez-vous (durée, ou toute la journée), puis 2 jours : la discussion passe en lecture seule
create or replace function event_ends_at(eid uuid) returns timestamptz language sql stable security definer set search_path = public as $$
  select case when e.all_day then ((date_trunc('day', e.starts_at at time zone 'Europe/Paris') + interval '1 day') at time zone 'Europe/Paris')
              else e.starts_at + make_interval(mins => coalesce(e.duration_min, 120)) end
  from events e where e.id = eid;
$$;
create or replace function group_closed(gid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select event_ends_at(g.event_id) + interval '2 days' < now() from groups g where g.id = gid and g.event_id is not null), false);
$$;
revoke execute on function event_ends_at(uuid), group_closed(uuid) from public, anon;
grant execute on function event_ends_at(uuid), group_closed(uuid) to authenticated;

drop policy if exists "messages écrits par le groupe" on messages;
create policy "messages écrits par le groupe" on messages for insert
  with check (is_group_member(group_id) and user_id = auth.uid() and not group_closed(group_id));
drop policy if exists "sondages créés par le groupe" on polls;
create policy "sondages créés par le groupe" on polls for insert
  with check (is_group_member(group_id) and created_by = auth.uid() and deleted_at is null and not group_closed(group_id));

-- on n'invite pas à la main dans le groupe d'un rendez-vous : ses membres viennent du rendez-vous
drop policy if exists "le créateur invite des membres du club" on group_members;
create policy "le créateur invite des membres du club" on group_members for insert
  with check ((exists(select 1 from groups g where g.id = group_members.group_id and g.created_by = auth.uid() and g.event_id is null))
    and (exists(select 1 from groups g where g.id = group_members.group_id
      and ((active_in_club(g.club_id, group_members.user_id) and (g.team_id is not null or can_contact(g.club_id, group_members.user_id)))
        or (g.team_id is not null and entente_team_person(g.team_id, group_members.user_id))))));

-- personne liée à une équipe (profil d'équipe, sa fiche, la fiche de son enfant, renfort accepté), sans compter le bureau entier
create or replace function team_person(c uuid, t uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from memberships m where m.club_id = c and m.user_id = u and m.status = 'active' and m.team_id = t)
      or exists(select 1 from players p where p.club_id = c and p.deleted_at is null and p.user_id = u and (p.team_id = t
                or exists(select 1 from player_teams x where x.player_id = p.id and x.team_id = t)
                or exists(select 1 from team_reinforcements r where r.player_id = p.id and r.team_id = t and r.state = 'accepte')))
      or exists(select 1 from player_parents pp join players p on p.id = pp.player_id
                where pp.user_id = u and p.club_id = c and p.deleted_at is null and (p.team_id = t
                or exists(select 1 from player_teams x where x.player_id = p.id and x.team_id = t)
                or exists(select 1 from team_reinforcements r where r.player_id = p.id and r.team_id = t and r.state = 'accepte')));
$$;

-- les personnes de la discussion : prévenues du rendez-vous (sans les supporteurs), son créateur, le bureau « Événements »
create or replace function event_chat_people(eid uuid) returns setof uuid
language plpgsql security definer set search_path = public as $$
declare e events; u uuid; c uuid; sub0 text := current_setting('request.jwt.claim.sub', true); uid0 text := current_setting('request.uid', true);
begin
  select * into e from events where id = eid; if e.id is null then return; end if;
  for u, c in select distinct on (m.user_id) m.user_id, m.club_id from memberships m
           where m.status = 'active'
             and (m.club_id = e.club_id or (e.audience = 'team' and exists(select 1 from unnest(e.team_ids) t where entente_club(t) = m.club_id)))
           order by m.user_id, (m.club_id = e.club_id) desc loop
    perform push_as(u);
    if sees_event(eid) and has_real_role(c, u)
       and (u = e.created_by or 'evenements' = any(areas_of(e.club_id, u))
            or e.audience in ('club', 'board', 'board_coaches', 'coaches')
            or (e.audience = 'team' and (exists(select 1 from unnest(e.team_ids) t where team_person(c, t, u)) or reinforcement_invited(eid)))) then
      return next u;
    end if;
  end loop;
  perform push_restore(sub0, uid0);
end $$;
revoke execute on function team_person(uuid, uuid, uuid), event_chat_people(uuid) from public, anon, authenticated;

-- ouvrir la discussion (créateur, ou ceux qui gèrent le rendez-vous) : crée le groupe s'il n'existe pas, puis y met les personnes
create or replace function event_chat_open(p_event uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare e events; g uuid; me uuid := auth.uid();
begin
  if me is null then raise exception 'Connexion demandée'; end if;
  select * into e from events where id = p_event;
  if e.id is null or not coalesce(can_manage_event(p_event) or e.created_by = me or has_area(e.club_id, 'evenements'), false) then
    raise exception 'Seuls ceux qui gèrent ce rendez-vous ouvrent sa discussion';
  end if;
  if e.type = 'Entraînement' then raise exception 'Pas de discussion pour un entraînement'; end if;
  if e.audience = 'people' then
    raise exception 'Pas de discussion pour des personnes choisies : il faut au moins un groupe (une équipe, tout le club, le bureau ou les coachs).';
  end if;
  select id into g from groups where event_id = p_event;
  if g is null then
    insert into groups(club_id, name, created_by, event_id) values (e.club_id, left(e.title, 80), me, p_event) returning id into g;
  end if;
  insert into group_members(group_id, user_id)
    select g, x from (select me as x union select e.created_by union select p from event_chat_people(p_event) p) z
    where x is not null and exists(select 1 from auth.users au where au.id = z.x)
    on conflict do nothing;
  return g;
end $$;

-- rejoindre la discussion (arrivé dans l'équipe après son ouverture, ou sorti par erreur)
create or replace function event_chat_join(p_event uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid; me uuid := auth.uid(); ok boolean;
begin
  if me is null then raise exception 'Connexion demandée'; end if;
  select id into g from groups where event_id = p_event;
  if g is null then raise exception 'Pas de discussion pour ce rendez-vous'; end if;
  if group_closed(g) then raise exception 'Cette discussion est fermée'; end if;
  ok := exists(select 1 from event_chat_people(p_event) x where x = me);
  if not ok then raise exception 'Cette discussion est réservée aux personnes prévenues du rendez-vous'; end if;
  insert into group_members(group_id, user_id) values (g, me) on conflict do nothing;
  return g;
end $$;

-- les discussions des rendez-vous que l'on voit (pour le lien depuis la page du rendez-vous)
create or replace function event_chats(p_club uuid) returns table(event_id uuid, group_id uuid, member boolean)
language sql stable security definer set search_path = public as $$
  select g.event_id, g.id, is_group_member(g.id) from groups g
  where g.club_id = p_club and g.event_id is not null and sees_event(g.event_id);
$$;
revoke execute on function event_chat_open(uuid), event_chat_join(uuid), event_chats(uuid) from public, anon;
grant execute on function event_chat_open(uuid), event_chat_join(uuid), event_chats(uuid) to authenticated;

-- règle des mineurs : le groupe d'un rendez-vous est collectif et éphémère, comme un groupe d'équipe (Gaël, 4 décembre, 11 h 31) ;
-- jamais de supporteur avec un mineur
create or replace function group_minor_problem(gid uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare g groups;
begin
  select * into g from groups where id = gid;
  if not found then return null; end if;
  if not exists(select 1 from group_members gm where gm.group_id = gid and minor_account(g.club_id, gm.user_id)) then return null; end if;
  if exists(select 1 from group_members gm where gm.group_id = gid and supporter_only(g.club_id, gm.user_id)) then
    return 'Un supporteur ne peut pas être dans un groupe avec un mineur.';
  end if;
  if g.event_id is not null then return null; end if;   -- bêta 2.1.0 · n° 340
  if g.team_id is not null then
    if exists(select 1 from group_members gm where gm.group_id = gid and not user_in_team(g.club_id, g.team_id, gm.user_id)
              and not entente_team_person(g.team_id, gm.user_id)) then -- n° 78 : l'équipe du club partenaire compte
      return 'Un groupe d''équipe ne réunit que les personnes de cette équipe, du bureau et de ses coachs.';
    end if;
    return null;
  end if;
  if exists(select 1 from group_members a where a.group_id = gid and not minor_account(g.club_id, a.user_id))
     and exists(select 1 from group_members mn where mn.group_id = gid and minor_account(g.club_id, mn.user_id)
                and not exists(select 1 from players p join player_parents pp on pp.player_id = p.id
                               join group_members par on par.group_id = gid and par.user_id = pp.user_id
                               where p.user_id = mn.user_id and p.club_id = g.club_id and p.deleted_at is null)) then
    return 'Une conversation avec un mineur n''est pas possible sans un de ses parents.';
  end if;
  return null;
end $$;
revoke execute on function group_minor_problem(uuid) from public, anon, authenticated;

-- le lien d'un groupe avec un rendez-vous ne se change pas
create or replace function groups_event_lock() returns trigger language plpgsql as $$
begin
  if new.event_id is distinct from old.event_id then raise exception 'Le lien d''un groupe avec un rendez-vous ne se change pas'; end if;
  return new;
end $$;
drop trigger if exists groups_event_lock on groups;
create trigger groups_event_lock before update of event_id on groups for each row execute function groups_event_lock();
-- un groupe de rendez-vous ne se crée que par event_chat_open (jamais directement)
drop policy if exists "tout membre actif crée un groupe" on groups;
create policy "tout membre actif crée un groupe" on groups for insert
  with check (created_by = auth.uid() and event_id is null
    and (is_member(club_id) or (team_id is not null and entente_team_person(team_id, auth.uid()) and coaches_team(team_id))));

-- =====================================================================
-- n° 340 · infos de l'organisation
-- =====================================================================
create table if not exists event_infos(
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  author uuid references auth.users(id) on delete set null default auth.uid(),
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create index if not exists event_infos_event on event_infos(event_id, created_at);
alter table event_infos enable row level security;
revoke all on event_infos from anon;
grant select, insert, update, delete on event_infos to authenticated;

create or replace function can_post_event_info(eid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists(select 1 from events e where e.id = eid
    and (can_manage_event(eid) or e.created_by = auth.uid() or has_area(e.club_id, 'evenements')));
$$;
revoke execute on function can_post_event_info(uuid) from public, anon;
grant execute on function can_post_event_info(uuid) to authenticated;

drop policy if exists "infos lues par les destinataires" on event_infos;
create policy "infos lues par les destinataires" on event_infos for select using (sees_event(event_id));
drop policy if exists "infos publiées par l'organisation" on event_infos;
create policy "infos publiées par l'organisation" on event_infos for insert with check (author = auth.uid() and can_post_event_info(event_id));
drop policy if exists "infos changées par l'organisation" on event_infos;
create policy "infos changées par l'organisation" on event_infos for update using (can_post_event_info(event_id)) with check (can_post_event_info(event_id));
drop policy if exists "infos retirées par l'organisation" on event_infos;
create policy "infos retirées par l'organisation" on event_infos for delete using (can_post_event_info(event_id));

create or replace function event_infos_touch() returns trigger language plpgsql as $$
begin
  if new.event_id is distinct from old.event_id then raise exception 'Une info reste sur son rendez-vous'; end if;
  new.updated_at := now(); new.author := old.author; new.created_at := old.created_at; return new;
end $$;
drop trigger if exists event_infos_touch on event_infos;
create trigger event_infos_touch before update on event_infos for each row execute function event_infos_touch();

-- une info publiée = une notification aux personnes prévenues (même à qui a masqué le rendez-vous en répondant « oui »)
create or replace function push_on_event_info() returns trigger
language plpgsql security definer set search_path = public as $$
declare e events; u uuid;
begin
  select * into e from events where id = new.event_id;
  if e.id is null or e.cancelled then return null; end if;
  for u in select * from push_event_targets(new.event_id, auth.uid(), true, true) loop
    perform push_enqueue(u, 'Info · ' || e.title, new.body, 'ev:' || e.id, 'evinfo:' || new.id);
  end loop;
  return null;
end $$;
drop trigger if exists push_event_info on event_infos;
create trigger push_event_info after insert on event_infos for each row execute function push_on_event_info();

-- =====================================================================
-- n° 341 · relancer une seule équipe (stats par équipe)
-- =====================================================================
create table if not exists event_team_reminders(
  event_id uuid not null references events(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (event_id, team_id));
alter table event_team_reminders enable row level security;
revoke all on event_team_reminders from anon, authenticated;

create or replace function remind_event_team(p_event uuid, p_team uuid) returns int
language plpgsql security definer set search_path = public as $$
declare e events; who uuid[]; last timestamptz; nm text;
begin
  if auth.uid() is null then raise exception 'Connexion demandée'; end if;
  select * into e from events where id = p_event;
  if e.id is null then raise exception 'Rendez-vous introuvable'; end if;
  if not (p_team = any(e.team_ids) or (e.audience = 'club' and exists(select 1 from teams t where t.id = p_team and t.club_id = e.club_id and t.deleted_at is null))) then
    raise exception 'Cette équipe n''est pas invitée à ce rendez-vous';
  end if;
  if not coalesce(can_manage_event(p_event) or e.created_by = auth.uid() or has_area(e.club_id, 'evenements') or coaches_team(p_team), false) then
    raise exception 'Seuls l''organisateur et le coach de l''équipe relancent';
  end if;
  if e.cancelled or e.starts_at < now() then raise exception 'Ce rendez-vous est passé ou annulé'; end if;
  select at into last from event_team_reminders where event_id = p_event and team_id = p_team;
  if last > now() - interval '12 hours' or e.reminded_at > now() - interval '12 hours' then
    raise exception 'Relance déjà faite il y a moins de 12 heures';
  end if;
  select coalesce(array_agg(u), '{}') into who from unnest(event_missing(p_event)) u where team_person(e.club_id, p_team, u);
  if cardinality(who) = 0 then return 0; end if;
  select name into nm from teams where id = p_team;
  perform set_config('pc.announce', 'on', true);
  insert into announcements(club_id, audience, people, kind, event_id, title, body)
    values (e.club_id, 'people', who, 'relance', e.id, 'Rappel : ta réponse est attendue',
            e.title || ' · ' || to_char(e.starts_at at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI') || '. Réponds « Je viens » ou « Je ne viens pas ».');
  perform set_config('pc.announce', 'off', true);
  insert into event_team_reminders(event_id, team_id, at) values (p_event, p_team, now())
    on conflict (event_id, team_id) do update set at = excluded.at;
  return cardinality(who);
end $$;
revoke execute on function remind_event_team(uuid, uuid) from public, anon;
grant execute on function remind_event_team(uuid, uuid) to authenticated;

-- les dernières relances par équipe d'un rendez-vous (pour griser le bouton)
create or replace function event_team_reminded(p_event uuid) returns table(team_id uuid, at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.team_id, r.at from event_team_reminders r where r.event_id = p_event and sees_event(p_event);
$$;
revoke execute on function event_team_reminded(uuid) from public, anon;
grant execute on function event_team_reminded(uuid) to authenticated;

select close_visitor_functions();
