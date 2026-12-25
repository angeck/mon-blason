-- mypocketclub · bêta 2.9.22 (Gaël, 25 décembre 2026, 22 h 02 : « Je valide. Tu peux coder » ; chantier claude/85 et 85b)
--   n° 379 · rugby sans Carnet du coach : le sport et ses catégories (FFR 2026-2027, article 239) ; un renfort monte sans blocage, avec un rappel.
--   n° 380 · une équipe nouvelle prend une catégorie de son sport (tous les sports) ; les équipes déjà créées ne changent pas.
--   Relançable sans risque ; n'efface rien.

-- 1. Le rugby : rang = âge croissant (M15 et M18 : surtout les filles)
create or replace function sport_rules() returns jsonb language sql immutable parallel safe set search_path = public as $$
  select '{
    "Basket-ball": {"U7 (baby)": 1, "U9": 2, "U11": 3, "U13": 4, "U15": 5, "U17": 6, "U18": 6, "U20": 7, "U21": 7, "Seniors": 8, "Loisirs": null, "Vétérans": null},
    "Volley-ball": {"M7": 1, "M9": 2, "M11": 3, "M13": 4, "M15": 5, "M18": 6, "M21": 7, "Seniors": 8, "Loisirs": null, "Masters": null},
    "Handball": {"Baby hand": 0, "U7": 1, "U9": 2, "U11": 3, "U13": 4, "U15": 5, "U17": 6, "U18": 6, "Seniors": 7, "Loisirs": null},
    "Football": {"U7": 1, "U9": 3, "U10": 4, "U11": 5, "U12": 6, "U13": 7, "U14": 8, "U15": 9, "U16": 10, "U17": 11, "U18": 12, "U19": 13, "Seniors": 14, "Vétérans": null, "Loisirs": null},
    "Rugby": {"Baby rugby": 0, "M6": 1, "M8": 2, "M10": 3, "M12": 4, "M14": 5, "M15": 6, "M16": 7, "M18": 8, "M19": 9, "Seniors": 10, "Loisirs": null}
  }'::jsonb;
$$;
-- sans le sport : l'échelle d'avant ; le football et le rugby ont leurs rangs à eux
create or replace function category_rank(c text) returns int language sql immutable as $$
  select max((r.value->>c)::int) from jsonb_each(public.sport_rules()) r where r.key not in ('Football', 'Rugby');
$$;
create or replace function category_rank(c text, p_sport text) returns int language sql immutable set search_path = public as $$
  select case when p_sport in ('Football', 'Rugby') then (sport_rules()->p_sport->>c)::int else coalesce((sport_rules()->p_sport->>c)::int, category_rank(c)) end;
$$;

-- 2. Renforts au football et au rugby : même catégorie ou plus jeune, sans limite ; jamais vers le bas
create or replace function reinforcement_category_ok(team_cat text, player_cat text, p_sport text) returns boolean language sql immutable set search_path = public as $$
  select coalesce(team_cat, '') <> '' and (team_cat = player_cat or coalesce(case when p_sport in ('Football', 'Rugby')
    then category_rank(player_cat, p_sport) <= category_rank(team_cat, p_sport)
    else category_rank(player_cat, p_sport) = category_rank(team_cat, p_sport) - 1 end, false));
$$;
CREATE OR REPLACE FUNCTION public.add_reinforcement(p_team uuid, p_player uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t teams; pl players; mt teams; rid uuid; cn text; u uuid;
begin
  select * into t from teams where id = p_team and deleted_at is null and state <> 'Archivée';
  if t.id is null then raise exception 'Équipe introuvable'; end if;
  if not (coaches_team(p_team) or is_president(t.club_id) or has_area(t.club_id, 'technique')) then
    raise exception 'Le renfort est ajouté par le coach de l''équipe, la Technique ou le président';
  end if;
  select * into pl from players where id = p_player and deleted_at is null;
  if pl.id is null or pl.club_id <> t.club_id then raise exception 'Joueur introuvable dans ce club'; end if;
  if pl.team_id is null then raise exception 'Ce joueur n''a pas d''équipe : il ne peut pas être renfort'; end if;
  if pl.team_id = p_team or exists(select 1 from player_teams x where x.player_id = p_player and x.team_id = p_team) then
    raise exception 'Ce joueur fait déjà partie de cette équipe';
  end if;
  select * into mt from teams where id = pl.team_id;
  if not reinforcement_category_ok(t.category, mt.category, (select c.sport from clubs c where c.id = t.club_id)) then -- n° 369 : l'échelle du sport du club
    if (select c.sport from clubs c where c.id = t.club_id) in ('Football', 'Rugby') then raise exception 'Un renfort vient de la même catégorie que l''équipe ou d''une catégorie plus jeune'; end if; -- n° 373, n° 379
    raise exception 'Un renfort vient de la même catégorie que l''équipe ou de la catégorie juste en dessous';
  end if;
  if exists(select 1 from team_reinforcements where team_id = p_team and player_id = p_player and state = 'refuse') then
    raise exception 'La famille a refusé ce renfort : pas de nouvelle demande cette saison';
  end if;
  insert into team_reinforcements(club_id, team_id, player_id, season, added_by) values (t.club_id, p_team, p_player, t.season, auth.uid())
    on conflict (team_id, player_id) do nothing returning id into rid;
  if rid is null then raise exception 'Une demande existe déjà pour ce joueur dans cette équipe'; end if;
  select name into cn from clubs where id = t.club_id;
  for u in select distinct x from reinforcement_family(p_player) x where x is distinct from auth.uid() loop
    perform push_enqueue(u, 'Renfort demandé', pl.first_name || ' · renfort de ' || t.name || ' · ' || coalesce(cn, ''), 'renfort', 'renfort:' || rid || ':' || u);
  end loop;
  perform log_action(t.club_id, null, p_player, 'renfort demandé', jsonb_build_object('equipe', t.name));
  return rid;
end $function$;

-- Rappel sous un renfort (l'application n'empêche rien ; l'accord de la fédération est l'affaire du club). Ne rend jamais la date de naissance.
-- Football : inchangé. Rugby : plus jeune que la catégorie de l'équipe, ou Seniors avant 18 ans révolus ; sans date de naissance : la catégorie de son équipe.
create or replace function reinforcement_checks(p_team uuid) returns table(player_id uuid, why text) language plpgsql stable security definer set search_path = public as $$
declare t teams; fin int; n int; sp text; mini int;
begin
  select * into t from teams x where x.id = p_team and x.deleted_at is null;
  if t.id is null or not (coaches_team(p_team) or is_president(t.club_id) or has_area(t.club_id, 'technique')) then raise exception 'Réservé au coach de l''équipe, à la Technique et au président'; end if;
  select c.sport into sp from clubs c where c.id = t.club_id;
  if sp is null or sp not in ('Football', 'Rugby') then return; end if;
  fin := coalesce(substring(t.season from '(\d{4})\s*$')::int, extract(year from now())::int + case when extract(month from now()) >= 7 then 1 else 0 end);
  if sp = 'Rugby' then
    mini := case when t.gender = 'Masculine' and t.category = 'M15' then 15 when t.gender = 'Masculine' and t.category = 'M18' then 17
      else ('{"M6": 5, "M8": 7, "M10": 9, "M12": 11, "M14": 13, "M15": 13, "M16": 15, "M18": 16, "M19": 17}'::jsonb->>t.category)::int end;
    return query select p.id, case when t.category = 'Seniors' then 'avant18' else 'plus_jeune' end
      from reinforcement_candidates(p_team) k join players p on p.id = k.player_id join teams x on x.id = p.team_id
      where (t.category = 'Seniors' and case when p.birth_date is not null then p.birth_date > current_date - interval '18 years' else coalesce(category_rank(x.category, sp), 10) < 8 end)
         or (mini is not null and case when p.birth_date is not null then fin - extract(year from p.birth_date)::int < mini else category_rank(x.category, sp) < category_rank(t.category, sp) end);
    return;
  end if;
  n := substring(t.category from '^U(\d+)')::int;
  return query select q.id, case when t.category = 'Seniors' then 'senior' else 'ecart' end from (
      select p.id, coalesce(fin - extract(year from p.birth_date)::int, substring(x.category from '^U(\d+)')::int) age
      from reinforcement_candidates(p_team) k join players p on p.id = k.player_id join teams x on x.id = p.team_id) q
    where q.age is not null and ((t.category = 'Seniors' and q.age < 18) or (n is not null and n - q.age > 2));
end $$;
revoke all on function reinforcement_checks(uuid) from public, anon;
revoke execute on function category_rank(text, text), reinforcement_category_ok(text, text, text) from public, anon;
grant execute on function reinforcement_checks(uuid), category_rank(text, text), reinforcement_category_ok(text, text, text) to authenticated;

-- 3. Le mot du lieu
CREATE OR REPLACE FUNCTION public.gyms_ask_president(p_event uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare e events; w text; pres uuid; me text; last timestamptz;
begin
  select * into e from events where id = p_event;
  if e.id is null then raise exception 'Rendez-vous introuvable'; end if;
  if not has_area(e.club_id, 'evenements') then raise exception 'Réservé à qui prépare la convocation'; end if;
  if is_president(e.club_id) then raise exception 'Tu es le président : ajoute-les dans Président › Réglages'; end if;
  select max(asked_at) into last from gym_asks where club_id = e.club_id;
  if last >= date_trunc('day', now()) then raise exception 'Président déjà prévenu aujourd''hui (le %)', to_char(last at time zone 'Europe/Paris', 'DD/MM à HH24:MI'); end if;
  select case when c.sport in ('Football', 'Rugby') then 'terrains' else 'gymnases' end into w from clubs c where c.id = e.club_id; -- n° 373
  insert into gym_asks(club_id, asked_by) values (e.club_id, auth.uid());
  select first_name || case when coalesce(last_name, '') <> '' then ' ' || left(last_name, 1) || '.' else '' end into me from profiles where id = auth.uid();
  for pres in select m.user_id from memberships m where m.club_id = e.club_id and m.role = 'president' and m.status = 'active' and m.user_id <> auth.uid() loop
    perform push_enqueue(pres, initcap(w) || ' du club à ajouter',
      coalesce(me, 'Un membre du club') || ' prépare la convocation du ' || to_char(e.starts_at at time zone 'Europe/Paris', 'DD/MM') || ' : ajoute les ' || w || ' du club, le lieu des rencontres se remplira.',
      'gymask', 'gymask:' || e.club_id || ':' || to_char(now(), 'YYYYMMDD'), './#ouvrir=' || e.club_id || '.gyms');
  end loop;
  return now();
end $function$;

-- 4. n° 380 · la catégorie d'une équipe vient de la liste de son sport. Contrôlée seulement quand elle est posée ou changée ;
--    une catégorie déjà portée par une équipe du club passe (reconduite, passage de saison, clubs UFOLEP : n° 226).
create or replace function teams_category_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare sp text;
begin
  if tg_op = 'UPDATE' and new.category is not distinct from old.category then return new; end if;
  select coalesce(nullif(c.sport, ''), 'Basket-ball') into sp from clubs c where c.id = new.club_id;
  if sp is null or not sport_known(sp) or sport_rules()->sp ? coalesce(new.category, '') then return new; end if;
  if exists(select 1 from teams x where x.club_id = new.club_id and x.id is distinct from new.id and x.category = new.category) then return new; end if;
  raise exception '« % » n''est pas une catégorie du sport du club : choisis-la dans la liste', coalesce(nullif(new.category, ''), 'Sans catégorie');
end $$;
revoke all on function teams_category_guard() from public, anon, authenticated;
create or replace trigger teams_category_guard before insert or update of category on teams for each row execute function teams_category_guard();

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.22', 'script', 'beta_2_9_22.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
