-- mypocketclub · bêta 2.9.6 · créneaux d'entraînement saisis par le bureau (Gaël, 7 décembre 2026, 23 h 34 ; réponses du questionnaire)
-- À lancer après beta_2_9_4.sql. Rejouable. Aucune donnée effacée.
-- Le président, le vice-président et les fonctions qui ont l'accès Technique (directeur technique, gestionnaire de l'appli) saisissent,
-- dans Réglages de l'équipe, les créneaux de chaque équipe : jour, heure de début, heure de fin, gymnase (gymnases du club, et du club
-- partenaire pour une entente). La vitrine et l'onglet Club les affichent. Une équipe sans créneaux garde les entraînements de l'agenda.
-- Les coachs créent toujours leurs entraînements dans l'agenda (des écarts sont possibles : choix de Gaël).
-- L'ancien texte libre « Créneaux et gymnase » (teams.slots) est gardé dans la base, affiché en gris tant que les créneaux ne sont pas saisis.

alter table teams add column if not exists train_slots jsonb not null default '[]'::jsonb;

-- les créneaux ne changent que par team_slots_save (contrôle des droits et des valeurs)
create or replace function teams_train_slots_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('pc.slots', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' then new.train_slots := '[]'::jsonb; return new; end if;
  if new.train_slots is distinct from old.train_slots then raise exception 'Les créneaux se règlent dans Réglages de l''équipe'; end if;
  return new;
end $$;
drop trigger if exists teams_train_slots_guard on teams;
create trigger teams_train_slots_guard before insert or update on teams for each row execute function teams_train_slots_guard();

create or replace function team_slots_save(p_team uuid, p_slots jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t teams; x jsonb; out jsonb := '[]'::jsonb; d int; a text; b text; g uuid; gn text;
begin
  select * into t from teams where id = p_team and deleted_at is null;
  if t.id is null then raise exception 'Équipe introuvable'; end if;
  if not has_area(t.club_id, 'technique') then raise exception 'Réservé au président, au vice-président et à la Technique du club'; end if;
  if jsonb_typeof(coalesce(p_slots, '[]'::jsonb)) <> 'array' then raise exception 'Créneaux illisibles'; end if;
  if jsonb_array_length(coalesce(p_slots, '[]'::jsonb)) > 14 then raise exception '14 créneaux au plus par équipe'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_slots, '[]'::jsonb)) loop
    d := case when (x->>'day') ~ '^[1-7]$' then (x->>'day')::int end;
    a := x->>'start'; b := x->>'end';
    if d is null then raise exception 'Choisis le jour de chaque créneau'; end if;
    if coalesce(a, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(b, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Indique l''heure de début et de fin de chaque créneau'; end if;
    if b::time <= a::time then raise exception 'L''heure de fin doit venir après l''heure de début'; end if;
    g := null; gn := null;
    if coalesce(x->>'gym', '') <> '' then
      select gy.id, gy.name into g, gn from club_gyms gy
        where gy.id::text = x->>'gym' and (gy.club_id = t.club_id or (t.partner_state = 'acceptee' and gy.club_id = t.partner_club_id));
      if g is null then raise exception 'Ce gymnase n''est pas dans la liste du club'; end if;
    end if;
    out := out || jsonb_build_array(jsonb_build_object('day', d, 'start', a, 'end', b, 'gym', g, 'gym_name', gn));
  end loop;
  select coalesce(jsonb_agg(z order by (z->>'day')::int, z->>'start'), '[]'::jsonb) into out from jsonb_array_elements(out) z;
  perform set_config('pc.slots', 'on', true);
  update teams set train_slots = out where id = t.id;
  perform set_config('pc.slots', '', true);
  return out;
end $$;
revoke all on function team_slots_save(uuid, jsonb) from public, anon;
grant execute on function team_slots_save(uuid, jsonb) to authenticated;

-- vitrine (et onglet Club) : créneaux du bureau d'abord, agenda pour les équipes sans créneaux
CREATE OR REPLACE FUNCTION public.vitrine_payload_base(p_club uuid, p_logged boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v club_vitrines; c clubs; s text; slots jsonb; fixed jsonb; w0 timestamptz := now() - interval '7 days'; w1 timestamptz := now() + interval '42 days';
  hid uuid[];
begin
  select * into c from clubs where id = p_club;
  if c.id is null or c.deleted_at is not null then return null; end if;
  select * into v from club_vitrines where club_id = c.id;
  hid := coalesce(v.slots_hidden, '{}');
  s := coalesce(v.season, vitrine_latest_season(c.id));
  -- bêta 2.9.6 : créneaux saisis par le bureau (Réglages de l'équipe) ; les entraînements de l'agenda seulement pour les équipes sans créneaux
  select coalesce(jsonb_agg(x order by x->>'day', x->>'start'), '[]'::jsonb) into fixed from (
    select jsonb_build_object('team', t.id, 'day', (sl->>'day')::int, 'start', sl->>'start',
      'min', greatest(15, (extract(epoch from ((sl->>'end')::time - (sl->>'start')::time)) / 60)::int),
      'gym', coalesce(g.name, nullif(sl->>'gym_name', ''))) x
    from teams t cross join jsonb_array_elements(t.train_slots) sl
    left join club_gyms g on g.id = nullif(sl->>'gym', '')::uuid
    where t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s and not (t.id = any(hid))) z;
  for i in 1..2 loop
    select coalesce(jsonb_agg(x order by x->>'day', x->>'start'), '[]'::jsonb) into slots from (
      select distinct jsonb_build_object('team', tid, 'day', extract(isodow from e.starts_at at time zone 'Europe/Paris')::int,
        'start', to_char(e.starts_at at time zone 'Europe/Paris', 'HH24:MI'), 'min', coalesce(e.duration_min, 90),
        'gym', nullif(trim(split_part(e.place, ',', 1)), '')) x
      from events e cross join unnest(e.team_ids) tid
      join teams t on t.id = tid and t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s and jsonb_array_length(t.train_slots) = 0
      where e.club_id = c.id and e.type = 'Entraînement' and not e.cancelled and e.audience = 'team' and not coalesce(e.all_day, false)
        and e.starts_at between w0 and w1 and not (tid = any(hid))) z;
    exit when jsonb_array_length(slots) > 0;
    w0 := now(); w1 := now() + interval '150 days';
  end loop;
  select coalesce(jsonb_agg(x order by x->>'day', x->>'start'), '[]'::jsonb) into slots
    from (select jsonb_array_elements(fixed) x union all select jsonb_array_elements(slots)) z;
  return jsonb_build_object(
    'club', jsonb_build_object('id', c.id, 'name', c.name, 'city', c.city, 'sport', c.sport, 'postal_code', c.postal_code,
      'logo', c.logo, 'color1', case when c.logo is null then '#2F5BFF' else c.color1 end, 'color2', case when c.logo is null then '#FFC93C' else c.color2 end,
      'crest_bg', c.crest_bg, 'crest_outline', c.crest_outline, 'mpc', c.logo is null),
    'slug', v.slug, 'enabled', coalesce(v.enabled, false), 'season', s, 'logged', p_logged,
    'can_edit', p_logged and has_area(c.id, 'vitrine'),
    'content', coalesce(v.content, '{}'::jsonb), 'layout', coalesce(v.layout, '{}'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category,
        'players', (select count(*) from players p where p.team_id = t.id and p.deleted_at is null),
        'status', coalesce(v.team_status->>(t.id::text), 'recrute'), 'slots_hidden', t.id = any(hid),
        'fee', coalesce((select g.amount from fee_grid g where g.club_id = c.id and g.team_id = t.id order by g.created_at desc limit 1),
                        (select g.amount from fee_grid g where g.club_id = c.id and g.team_id is null and g.season = t.season and g.category = coalesce(nullif(t.category, ''), t.name) order by g.created_at desc limit 1))) order by t.category, t.name)
      from teams t where t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s), '[]'::jsonb),
    'slots', slots,
    'counts', jsonb_build_object(
      'teams', (select count(*) from teams t where t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s),
      'players', (select count(*) from players p where p.club_id = c.id and p.deleted_at is null and not p.from_partner),
      'gyms', (select count(*) from club_gyms g where g.club_id = c.id)),
    'gyms', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'address', g.address) order by g.position, g.name) from club_gyms g where g.club_id = c.id), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('at', e.starts_at, 'type', e.type, 'opponents', e.opponents, 'home', true, 'team_ids', e.team_ids,
        'teams', (select string_agg(t.name, ' · ') from teams t where t.id = any(e.team_ids)), 'gym', nullif(trim(split_part(e.place, ',', 1)), '')) order by e.starts_at)
      from (select * from events e where e.club_id = c.id and e.type in ('Match','Plateau','Tournoi') and e.at_home and not e.cancelled and e.audience = 'team'
              and e.starts_at between now() and now() + interval '31 days' order by e.starts_at limit 6) e), '[]'::jsonb),
    'team_matches', coalesce((select jsonb_agg(jsonb_build_object('at', e.starts_at, 'type', e.type, 'opponents', e.opponents, 'home', e.at_home, 'team_ids', e.team_ids,
        'teams', (select string_agg(t.name, ' · ') from teams t where t.id = any(e.team_ids)),
        'gym', case when e.at_home then nullif(trim(split_part(e.place, ',', 1)), '') end) order by e.starts_at)
      from (select * from events e where e.club_id = c.id and e.type in ('Match','Plateau','Tournoi') and not e.cancelled and e.audience = 'team'
              and e.starts_at between now() - interval '3 hours' and now() + interval '60 days' order by e.starts_at limit 120) e), '[]'::jsonb),
    'standings', vitrine_standings(c.id, p_logged),
    'results', case when p_logged then coalesce((select jsonb_agg(jsonb_build_object('at', e.starts_at, 'type', e.type, 'home', e.at_home, 'team_ids', e.team_ids,
        'teams', (select string_agg(t.name, ' · ') from teams t where t.id = any(e.team_ids)), 'scores', e.scores) order by e.starts_at desc)
      from (select * from events e where e.club_id = c.id and e.scores is not null and jsonb_array_length(e.scores) > 0 and not e.cancelled and e.starts_at < now()
              order by e.starts_at desc limit 30) e), '[]'::jsonb) end);
end $function$;

-- « Archiver et reconduire » : la nouvelle équipe garde les créneaux de l'ancienne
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
  insert into memberships(club_id, user_id, role, team_id, status, assistant)
    select club_id, user_id, 'coach', nid, 'active', assistant from memberships where team_id = p_team and role = 'coach' and status = 'active';
  update teams set state = 'Archivée' where id = p_team;
  return nid;
end $function$;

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
      insert into memberships(club_id, user_id, role, team_id, status, assistant)
        select club_id, user_id, 'coach', nid, 'active', assistant from memberships where team_id = t.id and role = 'coach' and status = 'active';
      made := made + 1;
    end if;
    update teams set state = 'Archivée' where id = t.id;
  end loop;
  update profiles set volunteer = true where volunteer = false
    and id in (select user_id from memberships where club_id = p_club and status = 'active' and role <> 'supporteur');
  get diagnostics vol = row_count;
  perform log_action(p_club, null, null, 'passage de saison du club', jsonb_build_object('saison', p_season, 'equipes', made, 'deja_creees', kept, 'benevoles', vol));
  return jsonb_build_object('teams', made, 'kept', kept, 'volunteers', vol);
end $function$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.6', 'script', 'beta_2_9_6.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
