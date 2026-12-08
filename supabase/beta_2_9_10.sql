-- mypocketclub · bêta 2.9.10 · n° 358 : le « Référent » d'une équipe.
-- Un adulte nommé pour une équipe sans coach : il a les droits du coach (planifier, réponses, relances, convocations, appel,
-- effectif, coordonnées des familles, statistiques) mais pas le Carnet du coach (exercices, tactiques, séances, IA) ni « Mes heures ».
-- En base : une adhésion de coach avec referent = true (jamais assistant en même temps). Nommé par le président, le vice-président
-- ou la Technique (« Nommer un coach ou un assistant ») ; majeur obligatoire, comme le coach.
-- À passer sur mpc-test, puis sur mpc avec l'accord de Gaël.

alter table memberships add column if not exists referent boolean not null default false;
alter table trashed_memberships add column if not exists referent boolean not null default false;
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'memberships_referent_coach') then
    alter table memberships add constraint memberships_referent_coach check (not referent or (role = 'coach' and not assistant));
  end if;
end $$;

drop function if exists set_team_coach(uuid, uuid, boolean);
CREATE OR REPLACE FUNCTION public.set_team_coach(p_team uuid, p_user uuid, p_assistant boolean, p_referent boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c uuid;
begin
  select club_id into c from teams where id = p_team and deleted_at is null;
  if c is null or not (has_area(c, 'technique') or (p_assistant and not coalesce(p_referent, false) and coaches_team(p_team))) then raise exception 'Droit insuffisant'; end if;
  -- bêta 2.9.10 · n° 358 : référent (jamais assistant en même temps)
  if coalesce(p_referent, false) then p_assistant := false; end if;
  if not exists(select 1 from memberships where club_id = c and user_id = p_user and status = 'active') then raise exception 'Cette personne n''est pas membre du club'; end if;
  -- n° 136 (décision de Gaël, 5 novembre 2026) : coach et coach assistant réservés aux adultes
  if not account_is_adult(c, p_user) then raise exception 'Coach et coach assistant : réservé aux adultes (fiche joueur mineure ou sans date de naissance)'; end if;
  if exists(select 1 from memberships where club_id = c and user_id = p_user and role = 'coach' and team_id = p_team) then
    update memberships set assistant = p_assistant, referent = coalesce(p_referent, false), status = 'active' where club_id = c and user_id = p_user and role = 'coach' and team_id = p_team;
  else
    insert into memberships(club_id, user_id, role, team_id, status, assistant, referent) values (c, p_user, 'coach', p_team, 'active', p_assistant, coalesce(p_referent, false));
  end if;
end $function$
;
revoke all on function set_team_coach(uuid, uuid, boolean, boolean) from public, anon;
grant execute on function set_team_coach(uuid, uuid, boolean, boolean) to authenticated;

drop function if exists club_roster(uuid);
CREATE OR REPLACE FUNCTION public.club_roster(p_club uuid)
 RETURNS TABLE(kind text, ref uuid, user_id uuid, first_name text, last_name text, role text, team_id uuid, assistant boolean, since timestamp with time zone, referent boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare staff boolean := is_board(p_club);
begin
  if not is_member(p_club) then return; end if;
  return query
    select 'membre', m.id, m.user_id, p.first_name,
      case when staff or coaches_team(m.team_id) or m.user_id = auth.uid() then p.last_name else case when p.last_name = '' then '' else left(p.last_name, 1) || '.' end end,
      m.role, m.team_id, m.assistant, m.created_at, m.referent
    from memberships m join profiles p on p.id = m.user_id
    where m.club_id = p_club and m.status = 'active' and m.role in ('president','bureau','coach')
      and (staff or m.user_id = auth.uid() or (m.team_id is not null and (coaches_team(m.team_id) or in_team(m.team_id))))
  union all
    select 'joueur', x.id, x.user_id, x.first_name,
      case when staff or can_see_player(x.id) then x.last_name else case when x.last_name = '' then '' else left(x.last_name, 1) || '.' end end,
      'joueur', x.team_id, false, x.created_at, false
    from players x where x.club_id = p_club and x.deleted_at is null and (staff or can_see_player(x.id) or in_team(x.team_id))
  union all
    select 'joueur', x.id, x.user_id, x.first_name,
      case when staff or can_see_player(x.id) then x.last_name else case when x.last_name = '' then '' else left(x.last_name, 1) || '.' end end,
      'joueur', pt.team_id, false, x.created_at, false
    from players x join player_teams pt on pt.player_id = x.id where x.club_id = p_club and x.deleted_at is null and (staff or can_see_player(x.id) or in_team(pt.team_id));
end $function$
;
revoke all on function club_roster(uuid) from public, anon;
grant execute on function club_roster(uuid) to authenticated;

drop function if exists helper_roster(uuid);
CREATE OR REPLACE FUNCTION public.helper_roster(p_team uuid)
 RETURNS TABLE(kind text, ref uuid, user_id uuid, first_name text, last_name text, role text, team_id uuid, assistant boolean, since timestamp with time zone, referent boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t teams;
begin
  select * into t from teams where id = p_team and deleted_at is null;
  if t.id is null or not exists(select 1 from team_helpers h where h.team_id = p_team and h.user_id = auth.uid()) or not team_helper_eligible(t.club_id, auth.uid()) then return; end if;
  return query
    select 'membre'::text, m.id, m.user_id, p.first_name, p.last_name, m.role, m.team_id, m.assistant, m.created_at, m.referent
      from memberships m join profiles p on p.id = m.user_id where m.club_id = t.club_id and m.team_id = p_team and m.role = 'coach' and m.status = 'active'
    union all
    select 'joueur'::text, x.id, null::uuid, x.first_name, case when x.last_name = '' then '' else left(x.last_name, 1) || '.' end, 'joueur'::text, p_team, false, x.created_at, false
      from players x where x.club_id = t.club_id and x.deleted_at is null and (x.team_id = p_team or exists(select 1 from player_teams pt where pt.player_id = x.id and pt.team_id = p_team));
end $function$
;
revoke all on function helper_roster(uuid) from public, anon;
grant execute on function helper_roster(uuid) to authenticated;

drop function if exists club_teams(uuid);
CREATE OR REPLACE FUNCTION public.club_teams(p_club uuid)
 RETURNS TABLE(id uuid, name text, category text, gender text, state text, season text, slots text, coach text, coaches integer, players integer, followed boolean, coach_ref boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_member(p_club) then return; end if;
  return query
    select t.id, t.name, t.category, t.gender, t.state, t.season, t.slots,
      (select p.first_name || case when p.last_name = '' then '' else ' ' || left(p.last_name, 1) || '.' end from memberships m join profiles p on p.id = m.user_id
         where m.team_id = t.id and m.role = 'coach' and m.status = 'active' order by m.referent, m.assistant, m.created_at limit 1),
      case when is_board(p_club) or coaches_team(t.id) or in_team(t.id) then (select count(distinct m.user_id)::int from memberships m where m.team_id = t.id and m.role = 'coach' and m.status = 'active') end,
      case when is_board(p_club) or coaches_team(t.id) or in_team(t.id) then (select count(*)::int from players x where x.deleted_at is null and (x.team_id = t.id or exists(select 1 from player_teams pt where pt.player_id = x.id and pt.team_id = t.id))) end,
      exists(select 1 from team_follows f where f.team_id = t.id and f.user_id = auth.uid()),
      -- bêta 2.9.10 · n° 358 : la personne nommée est un référent (aucun coach dans l'équipe)
      exists(select 1 from memberships m where m.team_id = t.id and m.role = 'coach' and m.status = 'active')
        and not exists(select 1 from memberships m where m.team_id = t.id and m.role = 'coach' and m.status = 'active' and not m.referent)
    from teams t where t.deleted_at is null and (t.club_id = p_club or (t.partner_state = 'acceptee' and t.partner_club_id = p_club))
      and (t.state <> 'Fantôme' or is_board(p_club) or coaches_team(t.id))
    order by t.name;
end $function$
;
revoke all on function club_teams(uuid) from public, anon;
grant execute on function club_teams(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.renew_team(p_team uuid, p_season text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t teams; nid uuid;
begin
  select * into t from teams where id = p_team and deleted_at is null;
  if t.id is null or not has_area(t.club_id, 'technique') then raise exception 'Droit insuffisant'; end if;
  perform set_config('pc.slots', 'on', true); insert into teams(club_id, name, category, gender, state, season, slots, train_slots) values (t.club_id, t.name, t.category, t.gender, 'Fantôme', p_season, t.slots, t.train_slots) returning id into nid; perform set_config('pc.slots', '', true);
  insert into memberships(club_id, user_id, role, team_id, status, assistant, referent)
    select club_id, user_id, 'coach', nid, 'active', assistant, referent from memberships where team_id = p_team and role = 'coach' and status = 'active';
  update teams set state = 'Archivée' where id = p_team;
  return nid;
end $function$
;

CREATE OR REPLACE FUNCTION public.renew_club_season(p_club uuid, p_season text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t teams; nid uuid; made int := 0; kept int := 0; vol int;
begin
  if auth.uid() is null or not is_president(p_club) then raise exception 'Seul le président fait le passage de saison du club'; end if;
  if coalesce(p_season, '') !~ '^\d{4}-\d{4}$' then raise exception 'Saison illisible (ex. 2027-2028)'; end if;
  for t in select * from teams where club_id = p_club and deleted_at is null and state <> 'Archivée' and coalesce(season, '') <> p_season order by name loop
    if exists(select 1 from teams n where n.club_id = p_club and n.deleted_at is null and n.season = p_season and n.name = t.name
              and n.category is not distinct from t.category and n.gender is not distinct from t.gender) then
      kept := kept + 1;
    else
      perform set_config('pc.slots', 'on', true); insert into teams(club_id, name, category, gender, state, season, slots, train_slots) values (t.club_id, t.name, t.category, t.gender, 'Fantôme', p_season, t.slots, t.train_slots) returning id into nid; perform set_config('pc.slots', '', true);
      insert into memberships(club_id, user_id, role, team_id, status, assistant, referent)
        select club_id, user_id, 'coach', nid, 'active', assistant, referent from memberships where team_id = t.id and role = 'coach' and status = 'active';
      made := made + 1;
    end if;
    update teams set state = 'Archivée' where id = t.id;
  end loop;
  update profiles set volunteer = true where volunteer = false
    and id in (select user_id from memberships where club_id = p_club and status = 'active' and role <> 'supporteur');
  get diagnostics vol = row_count;
  perform log_action(p_club, null, null, 'passage de saison du club', jsonb_build_object('saison', p_season, 'equipes', made, 'deja_creees', kept, 'benevoles', vol));
  return jsonb_build_object('teams', made, 'kept', kept, 'volunteers', vol);
end $function$
;

CREATE OR REPLACE FUNCTION public.restore_trashed_memberships()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.deleted_at is not null and new.deleted_at is null then
    insert into memberships(club_id, user_id, role, team_id, assistant, referent, status)
      select t.club_id, t.user_id, t.role, t.team_id, t.assistant, t.referent, 'active' from trashed_memberships t
       where t.player_id = new.id and not exists(select 1 from memberships m where m.club_id = t.club_id and m.user_id = t.user_id);
    delete from trashed_memberships where player_id = new.id;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.trash_player_account(p_player uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare pl players;
begin
  select * into pl from players where id = p_player and deleted_at is null;
  if pl.id is null or not is_president(pl.club_id) then raise exception 'Seul le président supprime le compte d''un joueur'; end if;
  if pl.user_id is null then raise exception 'Ce joueur n''a pas de compte : mets simplement sa fiche à la corbeille'; end if;
  if pl.user_id = auth.uid() then raise exception 'Tu ne peux pas supprimer ton propre compte ici'; end if;
  if exists(select 1 from memberships where club_id = pl.club_id and user_id = pl.user_id and role in ('president','bureau')) then
    raise exception 'Cette personne a une fonction au bureau : retire-la d''abord';
  end if;
  insert into trashed_memberships(player_id, club_id, user_id, role, team_id, assistant, referent)
    select pl.id, m.club_id, m.user_id, m.role, m.team_id, m.assistant, m.referent from memberships m
     where m.club_id = pl.club_id and m.user_id = pl.user_id and m.status = 'active'
  on conflict do nothing;
  delete from group_members where user_id = pl.user_id and group_id in (select id from groups where club_id = pl.club_id);
  delete from memberships where club_id = pl.club_id and user_id = pl.user_id;
  perform set_config('pc.trash', 'on', true);
  update players set deleted_at = now(), deleted_by = auth.uid() where id = pl.id;
  perform set_config('pc.trash', 'off', true);
  insert into action_log(club_id, actor, action, detail) values (pl.club_id, auth.uid(), 'compte joueur supprimé du club (corbeille 30 jours)', jsonb_build_object('player', pl.id));
end $function$
;

CREATE OR REPLACE FUNCTION public.cancel_account_deletion()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s jsonb; r jsonb;
begin
  select deleted_snapshot into s from profiles where id = auth.uid() and deleted_at is not null;
  if s is null then raise exception 'Aucune suppression en cours'; end if;
  for r in select * from jsonb_array_elements(s->'memberships') loop
    begin
      insert into memberships(id, club_id, user_id, role, team_id, player_id, child_first, child_last, assistant, referent, status, created_at)
        select (r->>'id')::uuid, (r->>'club_id')::uuid, auth.uid(), r->>'role',
          (select id from teams where id = (r->>'team_id')::uuid), (select id from players where id = (r->>'player_id')::uuid),
          r->>'child_first', r->>'child_last', coalesce((r->>'assistant')::boolean, false), coalesce((r->>'referent')::boolean, false), r->>'status', (r->>'created_at')::timestamptz
        where exists(select 1 from clubs where id = (r->>'club_id')::uuid);
    exception when others then null; end;
  end loop;
  insert into player_parents(player_id, user_id) select (x->>'player_id')::uuid, auth.uid() from jsonb_array_elements(s->'parents') x
    where exists(select 1 from players where id = (x->>'player_id')::uuid) on conflict do nothing;
  insert into group_members(group_id, user_id, muted) select (x->>'group_id')::uuid, auth.uid(), coalesce((x->>'muted')::boolean, false) from jsonb_array_elements(s->'groups') x
    where exists(select 1 from groups where id = (x->>'group_id')::uuid) on conflict do nothing;
  update profiles set deleted_at = null, deleted_snapshot = null where id = auth.uid();
end $function$
;

-- n° 358 : pas de relevé d'heures pour un référent
CREATE OR REPLACE FUNCTION public.ask_hours_check(p_club uuid, p_month date, p_users uuid[] DEFAULT NULL::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m date := date_trunc('month', p_month)::date; k uuid; u uuid; t uuid; n int := 0; nt int; lbl text;
begin
  if not hours_manager(p_club) then raise exception 'Réservé au président et à la trésorerie'; end if;
  if m > date_trunc('month', current_date)::date then raise exception 'Choisis un mois passé ou en cours'; end if;
  if exists(select 1 from hours_checks where club_id = p_club and month = m) then raise exception 'La vérification de ce mois est déjà demandée'; end if;
  insert into hours_checks(club_id, month, created_by) values (p_club, m, auth.uid()) returning id into k;
  lbl := (array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month from m)::int];
  for u in select distinct ms.user_id from memberships ms where ms.club_id = p_club and ms.status = 'active' and ms.role = 'coach' and not ms.referent
           and (p_users is null or cardinality(p_users) = 0 or ms.user_id = any(p_users)) loop
    nt := 0;
    for t in select distinct ms.team_id from memberships ms join teams x on x.id = ms.team_id
             where ms.club_id = p_club and ms.user_id = u and ms.status = 'active' and ms.role = 'coach' and not ms.referent and x.deleted_at is null loop
      insert into hours_confirms(check_id, user_id, team_id, minutes) values (k, u, t, month_minutes_team(p_club, u, m, t));
      nt := nt + 1;
    end loop;
    if nt = 0 then insert into hours_confirms(check_id, user_id, team_id, minutes) values (k, u, null, month_minutes(p_club, u, m)); nt := 1; end if;
    perform push_enqueue(u, 'Heures à vérifier', 'As-tu vérifié tes heures de ' || lbl || ' ? ' || replace(trim(to_char(month_minutes(p_club, u, m) / 60.0, 'FM9990.0')), '.', ',') || ' h déclarées' || case when nt > 1 then ' (' || nt || ' équipes)' else '' end, 'hours:' || k, 'hours:' || k);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Aucun coach à qui demander'; end if;
  perform log_action(p_club, null, null, 'Vérification des heures demandée', jsonb_build_object('mois', lbl || ' ' || extract(year from m), 'coachs', n));
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.convocation_data(p_event uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e events; c clubs; d date; d0 date; d1 date; dw int; ren uuid;
begin
  select * into e from events where id = p_event;
  if e.id is null then raise exception 'Rendez-vous introuvable'; end if;
  if not has_area(e.club_id, 'evenements') then raise exception 'La convocation est réservée au correspondant rencontres, au vice-président et au président'; end if;
  if e.type not in ('Match','Plateau','Tournoi') then raise exception 'La convocation vaut pour un match, un plateau ou un tournoi'; end if;
  d := (e.starts_at at time zone 'Europe/Paris')::date; dw := extract(isodow from d)::int;
  if dw >= 6 then d0 := d - (dw - 6); d1 := d0 + 1; else d0 := d; d1 := d; end if;
  select * into c from clubs where id = e.club_id;
  ren := contact_holder(c.id, 'rencontres');
  return jsonb_build_object(
    'club', jsonb_build_object('id', c.id, 'name', c.name, 'city', c.city, 'sport', c.sport, 'color1', c.color1, 'color2', c.color2, 'logo', c.logo, 'crest_bg', c.crest_bg, 'crest_outline', c.crest_outline),
    'from', d0, 'to', d1,
    'president', is_president(c.id),
    'gyms', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'address', g.address) order by g.position, g.created_at) from club_gyms g where g.club_id = c.id), '[]'::jsonb),
    'gym_asked_at', (select max(a.asked_at) from gym_asks a where a.club_id = c.id),
    'correspondent', case when ren is null then null else (select jsonb_build_object('name', x->>'name', 'phone', x->>'phone', 'email', x->>'email') from (select contact_person(c.id, ren, 'Correspondant rencontres') x) z) end,
    'sender', (select jsonb_build_object('name', trim(p.first_name || ' ' || p.last_name), 'email', u.email) from profiles p join auth.users u on u.id = p.id where p.id = auth.uid()),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'type', x.type, 'title', x.title, 'starts_at', x.starts_at, 'place', x.place, 'opponents', x.opponents, 'cancelled', x.cancelled,
        'team', (select jsonb_build_object('name', t.name, 'category', t.category, 'gender', t.gender) from teams t where t.id = any(x.team_ids) and t.deleted_at is null order by t.name limit 1),
        'coach', (select jsonb_build_object('name', p.full_name, 'id', m.user_id, 'referent', m.referent,
                    'phone', case when coalesce(k.show_phone, false) or coalesce(k.show_sms, false) then nullif(p.phone, '') end,
                    'sms_only', coalesce(k.show_sms, false) and not coalesce(k.show_phone, false),
                    'email', case when coalesce(k.show_email, false) then u.email::text end,
                    'answered', coach_answered(m.club_id, m.user_id),
                    'refused', coalesce(k.refused, false),
                    'skip', exists(select 1 from coach_contact_skips s where s.event_id = x.id and s.user_id = m.user_id),
                    'asked_at', (select min(a.asked_at) from coach_contact_asks a where a.club_id = m.club_id and a.user_id = m.user_id),
                    'last_at', (select max(a.asked_at) from coach_contact_asks a where a.club_id = m.club_id and a.user_id = m.user_id),
                    'asks', (select count(*) from coach_contact_asks a where a.club_id = m.club_id and a.user_id = m.user_id))
                  from memberships m join profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
                  left join coach_contacts k on k.club_id = m.club_id and k.user_id = m.user_id
                  where m.role = 'coach' and m.status = 'active' and m.team_id = any(x.team_ids)
                    and (m.club_id = x.club_id or exists(select 1 from unnest(x.team_ids) tt where entente_club(tt) = m.club_id))
                  order by (m.club_id = x.club_id) desc, m.referent, (coalesce(k.show_phone, false) or coalesce(k.show_sms, false) or coalesce(k.show_email, false)) desc,
                    (k.answered_at is not null) desc, p.full_name limit 1))
        order by x.starts_at, x.title)
      from events x where x.club_id = e.club_id and x.at_home and x.type in ('Match','Plateau','Tournoi') and x.audience = 'team'
        and (x.starts_at at time zone 'Europe/Paris')::date between d0 and d1), '[]'::jsonb));
end $function$
;

-- les fonctions recréées gardent l'accès du rôle de service, comme avant
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function set_team_coach(uuid, uuid, boolean, boolean), club_roster(uuid), helper_roster(uuid), club_teams(uuid) to service_role;
  end if;
end $$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.10', 'script', 'beta_2_9_10.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
