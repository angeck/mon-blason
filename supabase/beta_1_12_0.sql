-- mypocketclub · bêta 1.12.0 (Gaël, 2 décembre 2026, 0 h 46 : « Go pour coder » ; chantier claude/70)
--   Scores et classements des équipes, repris des fédérations :
--   · volley : la base lit elle-même, chaque nuit, la page publique de la poule sur le site de la FFVolley (pg_net), sans IA ;
--   · basket : l'administrateur dépose des captures de la page FFBB ; l'IA les lit (fonction « lire-classement »),
--     l'application vérifie les chiffres et l'administrateur enregistre (standings_save).
--   Jamais un nom de joueur ni d'arbitre. Le classement se voit dans l'application et sur la vitrine publique ; les résultats,
--   seulement connecté (comme avant). Relançable sans risque ; n'efface rien.

create table if not exists team_standings (
  team_id uuid primary key references teams(id) on delete cascade,
  club_id uuid not null references clubs(id) on delete cascade,
  sport text not null default 'basket' check (sport in ('basket', 'volley')),
  source text not null default 'ffbb' check (source in ('ffbb', 'ffvolley')),
  src_url text check (src_url is null or (length(src_url) <= 400 and src_url ~ '^https://www\.ffvbbeach\.org/ffvbapp/resu/vbspo_calendrier\.php\?')),
  src_team text not null default '' check (length(src_team) <= 120),  -- le nom de l'équipe tel que l'écrit la fédération
  comp text not null default '' check (length(comp) <= 160),
  poule text not null default '' check (length(poule) <= 80),
  rows jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array' and length(rows::text) < 20000),
  results jsonb not null default '[]'::jsonb check (jsonb_typeof(results) = 'array' and length(results::text) < 40000),
  status text not null default 'vide' check (status in ('vide', 'ok', 'a_verifier', 'erreur')),
  status_msg text not null default '' check (length(status_msg) <= 300),
  updated_at timestamptz,   -- dernière mise à jour réussie
  tried_at timestamptz      -- dernier essai (volley)
);
create index if not exists team_standings_club on team_standings(club_id);
alter table team_standings enable row level security;
revoke all on team_standings from public, anon, authenticated;
grant select on team_standings to authenticated;
drop policy if exists standings_read on team_standings;
create policy standings_read on team_standings for select to authenticated using (is_member(club_id) or is_app_admin());

-- lectures en cours de la FFVolley (identifiant de la demande pg_net)
create table if not exists standings_fetch (
  team_id uuid primary key references teams(id) on delete cascade,
  req_id bigint not null,
  asked_at timestamptz not null default now()
);
alter table standings_fetch enable row level security;
revoke all on standings_fetch from public, anon, authenticated;

-- ---------- outils ----------
create or replace function standings_txt(h text) returns text language sql immutable as $$
  select btrim(regexp_replace(replace(replace(replace(regexp_replace(coalesce(h, ''), '<[^>]*>', ' ', 'g'), '&nbsp;', ' '), '&amp;', '&'), '&#039;', ''''), '\s+', ' ', 'g'));
$$;
create or replace function standings_int(t text) returns int language sql immutable as $$
  select case when btrim(coalesce(t, '')) ~ '^-?\d{1,4}$' then btrim(t)::int else 0 end;
$$;
create or replace function standings_norm(t text) returns text language sql immutable as $$
  select btrim(regexp_replace(upper(translate(coalesce(t, ''), 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ''’-', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC   ')), '[^A-Z0-9]+', ' ', 'g'));
$$;

-- ---------- lecture d'une page de poule de la FFVolley (sans IA) ----------
-- Rend { ok, msg, poule, rows: [{ r, team, pts, j, g, p, f, sp, sc, bp, bc }], results: [{ code, at, home, away, sh, sa, sets }], calendar: [...] }
create or replace function ffvolley_parse(p_html text) returns jsonb language plpgsql immutable as $$
declare h text := regexp_replace(regexp_replace(coalesce(p_html, ''), '<script.*?</script>', '', 'gis'), '\s+', ' ', 'g');
  tr text[]; td text[]; c text[]; rows jsonb := '[]'; res jsonb := '[]'; cal jsonb := '[]'; head_ok boolean := false; poule text := ''; d text; at timestamptz;
begin
  poule := coalesce((regexp_match(h, 'class=''titreblanc''[^>]*>([^<]{2,80})</td>', 'i'))[1], '');
  for tr in select regexp_matches(h, '<tr[^>]*?>(.*?)</tr>', 'gi') loop
    select coalesce(array_agg(standings_txt(m[1]) order by o), '{}') into c from regexp_matches(tr[1], '<td[^>]*?>(.*?)</td>', 'gi') with ordinality x(m, o);
    if array_length(c, 1) is null then continue; end if;
    -- en-tête du classement : les colonnes attendues, dans l'ordre
    if c[3] = 'Points' and c[4] = 'Jou.' and c[5] = 'Gag.' and c[6] = 'Per.' and c[14] = 'Set.P' and c[17] = 'Pts.P' then head_ok := true; continue; end if;
    -- ligne du classement : « 1. » puis le nom
    if head_ok and c[1] ~ '^\d{1,2}\.$' and array_length(c, 1) >= 19 then
      rows := rows || jsonb_build_object('r', standings_int(rtrim(c[1], '.')), 'team', left(c[2], 120), 'pts', standings_int(c[3]), 'j', standings_int(c[4]),
        'g', standings_int(c[5]), 'p', standings_int(c[6]), 'f', standings_int(c[7]), 'sp', standings_int(c[14]), 'sc', standings_int(c[15]),
        'bp', standings_int(c[17]), 'bc', standings_int(c[18]));
      continue;
    end if;
    -- match : « BF6001 », date jj/mm/aa, heure, domicile, (ballon), extérieur, sets, sets, détail, total (l'arbitre n'est jamais repris)
    if c[1] ~ '^[A-Z0-9]{2,5}\d{3}$' and c[2] ~ '^\d{2}/\d{2}/\d{2}$' and array_length(c, 1) >= 8 then
      d := '20' || substr(c[2], 7, 2) || '-' || substr(c[2], 4, 2) || '-' || substr(c[2], 1, 2) || ' ' || case when c[3] ~ '^\d{2}:\d{2}$' then c[3] else '12:00' end;
      begin at := (d::timestamp at time zone 'Europe/Paris'); exception when others then continue; end;
      if c[7] ~ '^\d$' and c[8] ~ '^\d$' then
        res := res || jsonb_build_object('code', c[1], 'at', at, 'home', left(c[4], 120), 'away', left(c[6], 120), 'sh', c[7]::int, 'sa', c[8]::int,
          'sets', left(case when c[9] ~ '^[0-9:, ]+$' then c[9] else '' end, 80));
      else
        cal := cal || jsonb_build_object('code', c[1], 'at', at, 'home', left(c[4], 120), 'away', left(c[6], 120));
      end if;
    end if;
  end loop;
  if not head_ok then return jsonb_build_object('ok', false, 'msg', 'Page non reconnue : le tableau du classement est introuvable (la FFVolley a peut-être changé sa page).'); end if;
  if jsonb_array_length(rows) < 2 then return jsonb_build_object('ok', false, 'msg', 'Classement vide ou illisible.'); end if;
  return jsonb_build_object('ok', true, 'msg', '', 'poule', poule, 'rows', rows, 'results', res, 'calendar', cal);
end $$;

-- ---------- contrôles des chiffres (communs au volley et aux captures du basket) ----------
-- Rend '' si tout va bien, sinon la raison (la mise à jour est alors « à vérifier »).
create or replace function standings_check(p_sport text, p_rows jsonb) returns text language plpgsql immutable as $$
declare x jsonb; prev_r int := 0; prev_pts int := 100000; sg int := 0; sp int := 0; full_ boolean := true; n int := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) < 2 then return 'Moins de deux équipes dans le classement.'; end if;
  if jsonb_array_length(p_rows) > 24 then return 'Plus de 24 équipes : ce n''est pas une poule.'; end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    if coalesce(btrim(x->>'team'), '') = '' then return 'Une équipe sans nom (ligne ' || n || ').'; end if;
    if (x->>'r') !~ '^\d+$' or (x->>'pts') !~ '^-?\d+$' then return 'Rang ou points illisibles pour ' || (x->>'team') || '.'; end if;
    if (x->>'r')::int < prev_r then return 'Les rangs ne se suivent pas (' || (x->>'team') || ').'; end if;
    if (x->>'pts')::int > prev_pts then return 'Les points ne descendent pas avec le rang (' || (x->>'team') || ').'; end if;
    prev_r := (x->>'r')::int; prev_pts := (x->>'pts')::int;
    if x ? 'j' and x ? 'g' and x ? 'p' then
      if (x->>'j')::int <> (x->>'g')::int + (x->>'p')::int then return 'Joués ≠ gagnés + perdus pour ' || (x->>'team') || '.'; end if;
      -- basket : 2 points la victoire, 1 la défaite (0 par forfait, d'où « au plus »)
      if p_sport = 'basket' and (x->>'pts')::int > 2 * (x->>'g')::int + (x->>'p')::int then return 'Trop de points pour ' || (x->>'team') || ' (2 par victoire, 1 par défaite).'; end if;
      sg := sg + (x->>'g')::int; sp := sp + (x->>'p')::int;
    else full_ := false; end if;
  end loop;
  if full_ and sg <> sp then return 'Le total des victoires (' || sg || ') n''égale pas celui des défaites (' || sp || ').'; end if;
  return '';
end $$;

-- résultats : on garde les anciens (une capture ne montre que la dernière journée), sans doublon, 40 au plus ;
-- « added_at » = moment où mypocketclub a appris le résultat (l'Accueil le montre 36 h)
create or replace function standings_merge(p_old jsonb, p_new jsonb) returns jsonb language plpgsql stable as $$
declare out jsonb := '[]'; x jsonb; k text; seen jsonb := '{}'; o jsonb;
begin
  for x in select * from jsonb_array_elements(coalesce(p_new, '[]')) loop
    k := left(x->>'at', 10) || '|' || standings_norm(x->>'home') || '|' || standings_norm(x->>'away');
    if seen ? k then continue; end if;
    select y into o from jsonb_array_elements(coalesce(p_old, '[]')) y
      where left(y->>'at', 10) || '|' || standings_norm(y->>'home') || '|' || standings_norm(y->>'away') = k limit 1;
    out := out || jsonb_set(x, '{added_at}', to_jsonb(coalesce(o->>'added_at', now()::text)));
    seen := seen || jsonb_build_object(k, true);
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_old, '[]')) loop
    k := left(x->>'at', 10) || '|' || standings_norm(x->>'home') || '|' || standings_norm(x->>'away');
    if not seen ? k then out := out || x; seen := seen || jsonb_build_object(k, true); end if;
  end loop;
  return coalesce((select jsonb_agg(y order by y->>'at' desc) from (select y from jsonb_array_elements(out) y order by y->>'at' desc limit 40) z), '[]');
end $$;

-- même équipe ? égalité des noms, ou nom coupé (« BOISSY BASKETBALL » dans le classement, « BOISSY BASKETBALL 91 - 1 » dans les matchs)
create or replace function standings_same(a text, b text) returns boolean language sql immutable as $$
  select standings_norm(a) <> '' and standings_norm(b) <> '' and (standings_norm(a) = standings_norm(b)
    or (least(length(standings_norm(a)), length(standings_norm(b))) >= 8 and (standings_norm(a) like standings_norm(b) || ' %' or standings_norm(b) like standings_norm(a) || ' %')));
$$;
-- « me » : la ligne et les matchs de notre équipe (nom donné par la fédération)
create or replace function standings_mark(p_rows jsonb, p_results jsonb, p_me text, out rows jsonb, out results jsonb) language sql immutable as $$
  select coalesce((select jsonb_agg(x - 'me' || case when standings_same(x->>'team', p_me) then '{"me":true}'::jsonb else '{}'::jsonb end order by (x->>'r')::int) from jsonb_array_elements(p_rows) x), '[]'),
         coalesce((select jsonb_agg(x - 'me' || case when standings_same(x->>'home', p_me) then '{"me":"home"}'::jsonb
                    when standings_same(x->>'away', p_me) then '{"me":"away"}'::jsonb else '{}'::jsonb end order by x->>'at' desc) from jsonb_array_elements(p_results) x), '[]');
$$;

-- notre équipe dans un classement, d'après le nom du club (mots courants ignorés : club, volley, basket, AS, US…) ; '' si ambigu
create or replace function standings_guess(p_rows jsonb, p_club text) returns text language plpgsql immutable as $$
declare stop text[] := array['CLUB','CLUBS','VOLLEY','BALL','VB','VBC','BASKET','BASKETBALL','BC','BB','AS','US','ES','CS','SC','CO','AC','FC','SPORT','SPORTS','SPORTIVE','SPORTIF',
  'ASSOCIATION','AMICALE','ENTENTE','UNION','OLYMPIQUE','DE','DU','DES','LA','LE','LES','ET','L','D','EN','SUR','SOUS','OMNISPORTS','OMNISPORT','SECTION','91','92','93','94','95','77','78','75'];
  toks text[]; x jsonb; sc int; best int := 0; who text := ''; tie boolean := false;
begin
  select coalesce(array_agg(w), '{}') into toks from unnest(string_to_array(standings_norm(p_club), ' ')) w where w <> '' and not (w = any(stop)) and length(w) > 1;
  if array_length(toks, 1) is null then return ''; end if;
  for x in select * from jsonb_array_elements(coalesce(p_rows, '[]')) loop
    select count(*) into sc from unnest(toks) w where w = any(string_to_array(standings_norm(x->>'team'), ' '));
    if sc > best then best := sc; who := x->>'team'; tie := false; elsif sc = best and sc > 0 then tie := true; end if;
  end loop;
  return case when best > 0 and not tie then who else '' end;
end $$;

-- ---------- volley : lecture automatique ----------
create or replace function standings_volley_ask(p_team uuid default null) returns int language plpgsql security definer set search_path = public as $$
declare s team_standings; n int := 0; rid bigint;
begin
  for s in select * from team_standings where source = 'ffvolley' and src_url is not null and (p_team is null or team_id = p_team) loop
    begin
      rid := net.http_get(url := s.src_url, timeout_milliseconds := 20000);
      insert into standings_fetch(team_id, req_id) values (s.team_id, rid) on conflict (team_id) do update set req_id = excluded.req_id, asked_at = now();
      n := n + 1;
    exception when others then
      update team_standings set status = 'erreur', status_msg = left('Demande impossible : ' || sqlerrm, 300), tried_at = now() where team_id = s.team_id;
    end;
  end loop;
  return n;
end $$;
revoke execute on function standings_volley_ask(uuid) from public, anon, authenticated;

create or replace function standings_volley_apply(p_team uuid, p_html text) returns text language plpgsql security definer set search_path = public as $$
declare s team_standings; p jsonb; chk text; m record; me text;
begin
  select * into s from team_standings where team_id = p_team; if s.team_id is null then return 'équipe inconnue'; end if;
  p := ffvolley_parse(p_html);
  if not (p->>'ok')::boolean then
    update team_standings set status = 'erreur', status_msg = left(p->>'msg', 300), tried_at = now() where team_id = p_team; return p->>'msg';
  end if;
  chk := standings_check('volley', p->'rows');
  -- notre équipe : celle choisie par l'administrateur, sinon devinée d'après le nom du club
  me := s.src_team;
  if me = '' then me := standings_guess(p->'rows', (select name from clubs where id = s.club_id)); end if;
  select * into m from standings_mark(p->'rows', p->'results', me);
  update team_standings set rows = m.rows, results = standings_merge(results, m.results), poule = left(coalesce(p->>'poule', ''), 80), src_team = me,
    status = case when chk = '' then 'ok' else 'a_verifier' end, status_msg = chk, updated_at = case when chk = '' then now() else updated_at end, tried_at = now()
    where team_id = p_team;
  return coalesce(nullif(chk, ''), 'ok');
end $$;
revoke execute on function standings_volley_apply(uuid, text) from public, anon, authenticated;

create or replace function standings_volley_collect() returns int language plpgsql security definer set search_path = public as $$
declare f standings_fetch; r record; n int := 0;
begin
  for f in select * from standings_fetch loop
    select status_code, content, error_msg into r from net._http_response where id = f.req_id;
    if found then
      if r.status_code = 200 then perform standings_volley_apply(f.team_id, r.content);
      else update team_standings set status = 'erreur', status_msg = left('Page FFVolley indisponible (' || coalesce(r.status_code::text, r.error_msg, '?') || ')', 300), tried_at = now() where team_id = f.team_id; end if;
      delete from standings_fetch where team_id = f.team_id; n := n + 1;
    elsif f.asked_at < now() - interval '15 minutes' then
      update team_standings set status = 'erreur', status_msg = 'Pas de réponse de la FFVolley.', tried_at = now() where team_id = f.team_id;
      delete from standings_fetch where team_id = f.team_id;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function standings_volley_collect() from public, anon, authenticated;

-- ---------- espace admin ----------
-- toutes les équipes des clubs (pour retrouver le club et l'équipe d'une capture), avec leur classement
create or replace function standings_admin_list() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('team_id', t.id, 'club_id', c.id, 'club', c.name, 'city', c.city, 'sport', c.sport, 'team', t.name,
      'category', t.category, 'gender', t.gender, 'season', t.season,
      'st', (select jsonb_build_object('status', s.status, 'msg', s.status_msg, 'updated_at', s.updated_at, 'tried_at', s.tried_at, 'comp', s.comp, 'poule', s.poule,
               'src_url', s.src_url, 'src_team', s.src_team, 'source', s.source, 'n', jsonb_array_length(s.rows), 'rows', s.rows) from team_standings s where s.team_id = t.id))
      order by c.name, t.category, t.name)
    from teams t join clubs c on c.id = t.club_id
    where t.deleted_at is null and c.deleted_at is null and t.state = 'Visible' and t.season = (select max(season) from teams t2 where t2.club_id = c.id and t2.deleted_at is null)), '[]'::jsonb);
end $$;
revoke execute on function standings_admin_list() from public, anon;
grant execute on function standings_admin_list() to authenticated;

-- volley : adresse de la page de la poule (FFVolley) ; lue tout de suite, puis chaque nuit
create or replace function standings_admin_volley(p_team uuid, p_url text, p_comp text default '') returns void language plpgsql security definer set search_path = public as $$
declare t teams; u text := btrim(coalesce(p_url, ''));
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  select * into t from teams where id = p_team and deleted_at is null; if t.id is null then raise exception 'Équipe introuvable'; end if;
  if u = '' then delete from team_standings where team_id = p_team; return; end if;
  if u !~ '^https://www\.ffvbbeach\.org/ffvbapp/resu/vbspo_calendrier\.php\?' or u !~ '[?&]poule=' then
    raise exception 'Colle l''adresse de la page de la poule sur le site de la FFVolley (ffvbbeach.org/ffvbapp/resu/vbspo_calendrier.php?…&poule=…).';
  end if;
  insert into team_standings(team_id, club_id, sport, source, src_url, comp, status)
    values (p_team, t.club_id, 'volley', 'ffvolley', left(u, 400), left(btrim(coalesce(p_comp, '')), 160), 'vide')
  on conflict (team_id) do update set sport = 'volley', source = 'ffvolley', src_url = excluded.src_url, comp = case when excluded.comp <> '' then excluded.comp else team_standings.comp end,
    src_team = case when team_standings.src_url is distinct from excluded.src_url then '' else team_standings.src_team end;
  perform standings_volley_ask(p_team);
end $$;
revoke execute on function standings_admin_volley(uuid, text, text) from public, anon;
grant execute on function standings_admin_volley(uuid, text, text) to authenticated;

-- notre équipe dans le classement (si le nom n'a pas été deviné), puis « relire maintenant »
create or replace function standings_admin_me(p_team uuid, p_src_team text) returns void language plpgsql security definer set search_path = public as $$
declare s team_standings; m record;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  select * into s from team_standings where team_id = p_team; if s.team_id is null then raise exception 'Pas de classement pour cette équipe'; end if;
  select * into m from standings_mark(s.rows, s.results, left(btrim(coalesce(p_src_team, '')), 120));
  update team_standings set src_team = left(btrim(coalesce(p_src_team, '')), 120), rows = m.rows, results = m.results where team_id = p_team;
end $$;
revoke execute on function standings_admin_me(uuid, text) from public, anon;
grant execute on function standings_admin_me(uuid, text) to authenticated;

create or replace function standings_admin_refresh(p_team uuid default null) returns int language plpgsql security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return standings_volley_ask(p_team);
end $$;
revoke execute on function standings_admin_refresh(uuid) from public, anon;
grant execute on function standings_admin_refresh(uuid) to authenticated;

-- basket : enregistrement d'une capture lue par l'IA et vérifiée à l'écran par l'administrateur
create or replace function standings_save(p_team uuid, p_comp text, p_poule text, p_rows jsonb, p_results jsonb, p_me text) returns jsonb language plpgsql security definer set search_path = public as $$
declare t teams; s team_standings; chk text; m record; clean_rows jsonb; clean_res jsonb;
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
  chk := case when jsonb_array_length(clean_rows) > 0 then standings_check('basket', clean_rows) else '' end;
  if chk <> '' then return jsonb_build_object('ok', false, 'msg', chk); end if;
  select * into m from standings_mark(clean_rows, clean_res, left(btrim(coalesce(p_me, '')), 120));
  select * into s from team_standings where team_id = p_team;
  insert into team_standings(team_id, club_id, sport, source, src_team, comp, poule, rows, results, status, status_msg, updated_at)
    values (p_team, t.club_id, 'basket', 'ffbb', left(btrim(coalesce(p_me, '')), 120), left(btrim(coalesce(p_comp, '')), 160), left(btrim(coalesce(p_poule, '')), 80),
            m.rows, standings_merge('[]', m.results), 'ok', '', now())
  on conflict (team_id) do update set sport = 'basket', source = 'ffbb', src_url = null, src_team = excluded.src_team,
    comp = case when excluded.comp <> '' then excluded.comp else team_standings.comp end, poule = case when excluded.poule <> '' then excluded.poule else team_standings.poule end,
    rows = excluded.rows, results = (select results from standings_mark('[]', standings_merge(team_standings.results, m.results), excluded.src_team)),
    status = 'ok', status_msg = '', updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function standings_save(uuid, text, text, jsonb, jsonb, text) from public, anon;
grant execute on function standings_save(uuid, text, text, jsonb, jsonb, text) to authenticated;

create or replace function standings_admin_clear(p_team uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  delete from team_standings where team_id = p_team; delete from standings_fetch where team_id = p_team;
end $$;
revoke execute on function standings_admin_clear(uuid) from public, anon;
grant execute on function standings_admin_clear(uuid) to authenticated;

-- ---------- vitrine : classements (publics) et résultats (connectés seulement) ----------
create or replace function vitrine_standings(p_club uuid, p_logged boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(s.team_id, jsonb_build_object('comp', s.comp, 'poule', s.poule, 'source', case s.source when 'ffvolley' then 'FFVolley' else 'FFBB' end,
      'sport', s.sport, 'at', s.updated_at, 'rows', s.rows, 'results', case when p_logged then s.results else '[]'::jsonb end)), '{}'::jsonb)
  from team_standings s join teams t on t.id = s.team_id and t.deleted_at is null and t.state = 'Visible'
  where s.club_id = p_club and s.updated_at is not null and jsonb_array_length(s.rows) + jsonb_array_length(s.results) > 0;
$$;
revoke execute on function vitrine_standings(uuid, boolean) from public, anon, authenticated;

-- ---------- la vitrine (et les onglets Club et Équipe) reçoivent les classements ----------
create or replace function vitrine_payload(p_club uuid, p_logged boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v club_vitrines; c clubs; s text; slots jsonb; w0 timestamptz := now() - interval '7 days'; w1 timestamptz := now() + interval '42 days';
  hid uuid[];
begin
  select * into c from clubs where id = p_club;
  if c.id is null or c.deleted_at is not null then return null; end if;
  select * into v from club_vitrines where club_id = c.id;
  hid := coalesce(v.slots_hidden, '{}');
  s := coalesce(v.season, vitrine_latest_season(c.id));
  for i in 1..2 loop
    select coalesce(jsonb_agg(x order by x->>'day', x->>'start'), '[]'::jsonb) into slots from (
      select distinct jsonb_build_object('team', tid, 'day', extract(isodow from e.starts_at at time zone 'Europe/Paris')::int,
        'start', to_char(e.starts_at at time zone 'Europe/Paris', 'HH24:MI'), 'min', coalesce(e.duration_min, 90),
        'gym', nullif(trim(split_part(e.place, ',', 1)), '')) x
      from events e cross join unnest(e.team_ids) tid
      join teams t on t.id = tid and t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s
      where e.club_id = c.id and e.type = 'Entraînement' and not e.cancelled and e.audience = 'team' and not coalesce(e.all_day, false)
        and e.starts_at between w0 and w1 and not (tid = any(hid))) z;
    exit when jsonb_array_length(slots) > 0;
    w0 := now(); w1 := now() + interval '150 days';
  end loop;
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
end $$;
revoke execute on function vitrine_payload(uuid, boolean) from public, anon, authenticated;

-- ---------- programmes automatiques ----------
-- chaque nuit à 5 h 13 (UTC, donc 6 h 13 ou 7 h 13 à Paris) : demande des pages FFVolley ; toutes les 5 minutes : lecture des réponses
do $$ begin
  begin perform cron.unschedule('mpc-classements-volley'); exception when others then null; end;
  begin perform cron.unschedule('mpc-classements-lecture'); exception when others then null; end;
  perform cron.schedule('mpc-classements-volley', '13 5 * * *', 'select public.standings_volley_ask()');
  perform cron.schedule('mpc-classements-lecture', '*/5 * * * *', 'select public.standings_volley_collect()');
exception when others then raise notice 'programmes automatiques non créés ici : %', sqlerrm; end $$;

select close_visitor_functions();
