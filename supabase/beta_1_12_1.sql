-- mypocketclub · bêta 1.12.1 (Gaël, 2 décembre 2026, 15 h 11 : « on fait la maj » ; claude/20 n° 326)
-- Basket : les noms coupés du classement (« BOISSY BASKETBA ») sont complétés avec le nom des matchs qui commence pareil (un seul possible),
-- et le classement est contrôlé avec les matchs. Remise en ordre des classements déjà enregistrés.

-- le nom complet d'une équipe d'après les matchs : un seul nom (à l'écriture près) qui commence par les mêmes lettres, sinon le nom tel quel
create or replace function standings_full(p_name text, p_results jsonb) returns text language sql immutable as $$
  select case when length(standings_norm(p_name)) < 4 then coalesce(p_name, '') else coalesce((
    select min(n) from (select distinct x->>k n from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) x cross join unnest(array['home', 'away']) k) z
    where standings_norm(n) <> standings_norm(p_name) and standings_norm(n) like standings_norm(p_name) || '%'
    having count(distinct standings_norm(n)) = 1), p_name) end;
$$;
create or replace function standings_fill(p_rows jsonb, p_results jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_set(x, '{team}', to_jsonb(standings_full(x->>'team', p_results))) order by (x->>'r')::int), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x;
$$;
-- contrôle avec les matchs : notre équipe joue dans au moins un match ; ses victoires et défaites ne dépassent pas ce que dit le classement
create or replace function standings_check_me(p_sport text, p_rows jsonb, p_results jsonb, p_me text) returns text language plpgsql immutable as $$
declare w int; l int; n int; r jsonb;
begin
  if coalesce(btrim(p_me), '') = '' or jsonb_array_length(coalesce(p_results, '[]'::jsonb)) = 0 then return ''; end if;
  select count(*) filter (where (standings_same(x->>'home', p_me) and (x->>'sh')::int > (x->>'sa')::int) or (standings_same(x->>'away', p_me) and (x->>'sa')::int > (x->>'sh')::int)),
         count(*) filter (where (standings_same(x->>'home', p_me) and (x->>'sh')::int < (x->>'sa')::int) or (standings_same(x->>'away', p_me) and (x->>'sa')::int < (x->>'sh')::int)),
         count(*) filter (where standings_same(x->>'home', p_me) or standings_same(x->>'away', p_me))
    into w, l, n from jsonb_array_elements(p_results) x;
  if n = 0 then return 'Notre équipe (' || p_me || ') n''apparaît dans aucun match lu : vérifie le nom choisi.'; end if;
  select x into r from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x where standings_same(x->>'team', p_me) limit 1;
  if r is null then return ''; end if;
  if r ? 'g' and r ? 'p' then
    if w > (r->>'g')::int or l > (r->>'p')::int then return format('Les matchs donnent %s victoire(s) et %s défaite(s) : plus que le classement de %s.', w, l, p_me); end if;
  elsif p_sport = 'basket' and (r->>'pts')::int < 2 * w + l then
    return format('Les matchs donnent %s victoire(s) et %s défaite(s), donc au moins %s points ; le classement en donne %s.', w, l, 2 * w + l, r->>'pts');
  end if;
  return '';
end $$;

create or replace function standings_save(p_team uuid, p_comp text, p_poule text, p_rows jsonb, p_results jsonb, p_me text) returns jsonb language plpgsql security definer set search_path = public as $$
declare t teams; s team_standings; chk text; m record; clean_rows jsonb; clean_res jsonb; old_res jsonb; all_res jsonb; me text;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  select * into t from teams where id = p_team and deleted_at is null; if t.id is null then raise exception 'Équipe introuvable'; end if;
  -- on ne garde que les champs connus, en nombres entiers (jamais un nom de joueur ou d'arbitre)
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('r', standings_int(x->>'r'), 'team', left(btrim(x->>'team'), 120), 'pts', standings_int(x->>'pts'),
      'j', case when x ? 'j' then standings_int(x->>'j') end, 'g', case when x ? 'g' then standings_int(x->>'g') end, 'p', case when x ? 'p' then standings_int(x->>'p') end,
      'bp', case when x ? 'bp' then standings_int(x->>'bp') end, 'bc', case when x ? 'bc' then standings_int(x->>'bc') end))), '[]')
    into clean_rows from jsonb_array_elements(coalesce(p_rows, '[]')) x;
  if jsonb_array_length(clean_rows) = 0 then
    select rows into clean_rows from team_standings where team_id = p_team;   -- une capture sans classement : on garde l'ancien
    clean_rows := coalesce(clean_rows, '[]');
  end if;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('at', (x->>'at')::timestamptz, 'home', left(btrim(x->>'home'), 120), 'away', left(btrim(x->>'away'), 120),
      'sh', standings_int(x->>'sh'), 'sa', standings_int(x->>'sa')))), '[]')
    into clean_res from jsonb_array_elements(coalesce(p_results, '[]')) x
    where (x->>'at') ~ '^\d{4}-\d{2}-\d{2}' and btrim(coalesce(x->>'home', '')) <> '' and btrim(coalesce(x->>'away', '')) <> '';
  -- bêta 1.12.1 · n° 326 : noms coupés du classement complétés avec ceux des matchs (lus maintenant ou déjà enregistrés), notre nom aussi,
  -- puis contrôle avec les matchs (notre équipe y joue ; victoires et défaites lues cohérentes avec ses points)
  select results into old_res from team_standings where team_id = p_team;
  all_res := clean_res || coalesce(old_res, '[]'::jsonb);
  clean_rows := standings_fill(clean_rows, all_res);
  me := standings_full(left(btrim(coalesce(p_me, '')), 120), all_res);
  chk := case when jsonb_array_length(clean_rows) > 0 then standings_check('basket', clean_rows) else '' end;
  if chk = '' then chk := standings_check_me('basket', clean_rows, standings_merge(coalesce(old_res, '[]'::jsonb), clean_res), me); end if;
  if chk <> '' then return jsonb_build_object('ok', false, 'msg', chk); end if;
  select * into m from standings_mark(clean_rows, clean_res, me);
  select * into s from team_standings where team_id = p_team;
  insert into team_standings(team_id, club_id, sport, source, src_team, comp, poule, rows, results, status, status_msg, updated_at)
    values (p_team, t.club_id, 'basket', 'ffbb', me, left(btrim(coalesce(p_comp, '')), 160), left(btrim(coalesce(p_poule, '')), 80),
            m.rows, standings_merge('[]', m.results), 'ok', '', now())
  on conflict (team_id) do update set sport = 'basket', source = 'ffbb', src_url = null, src_team = excluded.src_team,
    comp = case when excluded.comp <> '' then excluded.comp else team_standings.comp end, poule = case when excluded.poule <> '' then excluded.poule else team_standings.poule end,
    rows = excluded.rows, results = (select results from standings_mark('[]', standings_merge(team_standings.results, m.results), excluded.src_team)),
    status = 'ok', status_msg = '', updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function standings_save(uuid, text, text, jsonb, jsonb, text) from public, anon;
grant execute on function standings_save(uuid, text, text, jsonb, jsonb, text) to authenticated;

-- remise en ordre des classements de basket déjà enregistrés (noms complets, notre équipe marquée dans les matchs)
update team_standings set rows = standings_fill(rows, results), src_team = standings_full(src_team, results) where source = 'ffbb';
update team_standings s set rows = m.rows, results = m.results
  from (select team_id, (standings_mark(rows, results, src_team)).* from team_standings where source = 'ffbb') m where m.team_id = s.team_id;

select close_visitor_functions();
