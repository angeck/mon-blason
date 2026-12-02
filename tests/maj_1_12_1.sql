-- mypocketclub · tests ciblés de la base pour la bêta 1.12.1 (claude/20 n° 326 : noms coupés du classement, contrôle avec les matchs)
-- Usage : base locale vierge (prelude.sql + CREER_BASE_NEUVE.sql, qui contient beta_1_12_1.sql), puis psql -f tests/maj_1_12_1.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.as_(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', aal)::text, false) $$;

-- A. compléter un nom coupé
select pg_temp.ok('A · « BOISSY INVENTEBA » complété par le seul nom des matchs qui commence pareil',
  standings_full('BOISSY INVENTEBA', '[{"home":"BOISSY INVENTEBALL 91 - 1","away":"MILLY INVENTE - 1"},{"home":"USO INVENTE - 1","away":"BOISSY INVENTEBALL 91 - 1"}]') = 'BOISSY INVENTEBALL 91 - 1');
select pg_temp.ok('A · coupé entre deux mots aussi (« BASKET CLUB DE »)', standings_full('BASKET CLUB DE', '[{"home":"X","away":"BASKET CLUB DE MILLY INVENTE - 1"}]') = 'BASKET CLUB DE MILLY INVENTE - 1');
select pg_temp.ok('A · deux noms possibles (équipes - 1 et - 2) : le nom reste tel quel', standings_full('BOISSY', '[{"home":"BOISSY INVENTE - 1","away":"BOISSY INVENTE - 2"}]') = 'BOISSY');
select pg_temp.ok('A · aucun match à ce nom : le nom reste tel quel', standings_full('TEAM INVENTE', '[{"home":"A INVENTE","away":"B INVENTE"}]') = 'TEAM INVENTE');
select pg_temp.ok('A · nom trop court : jamais complété', standings_full('AS', '[{"home":"AS INVENTE","away":"B"}]') = 'AS');
select pg_temp.ok('A · tout le classement complété, l''ordre gardé',
  (select x->0->>'team' = 'USO INVENTE - 1' and x->1->>'team' = 'BOISSY INVENTEBALL 91 - 1' and x->2->>'team' = 'TEAM INVENTE'
   from (select standings_fill('[{"r":1,"team":"USO INVENTE","pts":7},{"r":2,"team":"BOISSY INVENTEBA","pts":3},{"r":3,"team":"TEAM INVENTE","pts":2}]',
     '[{"home":"BOISSY INVENTEBALL 91 - 1","away":"USO INVENTE - 1","sh":50,"sa":63}]') x) z));

-- B. contrôle avec les matchs
select pg_temp.ok('B · trois défaites et 3 points : cohérent', standings_check_me('basket', '[{"r":4,"team":"BOISSY INVENTE - 1","pts":3}]',
  '[{"home":"BOISSY INVENTE - 1","away":"A","sh":44,"sa":98},{"home":"BOISSY INVENTE - 1","away":"B","sh":50,"sa":63},{"home":"C","away":"BOISSY INVENTE - 1","sh":135,"sa":31}]', 'BOISSY INVENTE - 1') = '');
select pg_temp.ok('B · deux victoires lues mais 3 points : refusé avec la raison', standings_check_me('basket', '[{"r":4,"team":"BOISSY INVENTE - 1","pts":3}]',
  '[{"home":"BOISSY INVENTE - 1","away":"A","sh":98,"sa":44},{"home":"BOISSY INVENTE - 1","away":"B","sh":63,"sa":50}]', 'BOISSY INVENTE - 1') like 'Les matchs donnent 2 victoire(s)%');
select pg_temp.ok('B · notre équipe dans aucun match lu : refusé', standings_check_me('basket', '[]', '[{"home":"A","away":"B","sh":1,"sa":2}]', 'BOISSY INVENTE') like 'Notre équipe%');
select pg_temp.ok('B · colonnes G et P : plus de victoires que le classement refusé', standings_check_me('basket', '[{"r":1,"team":"BOISSY INVENTE","pts":4,"j":2,"g":1,"p":1}]',
  '[{"home":"BOISSY INVENTE","away":"A","sh":60,"sa":40},{"home":"B","away":"BOISSY INVENTE","sh":40,"sa":60}]', 'BOISSY INVENTE') <> '');

-- C. enregistrement par l'administrateur : capture du classement aux noms coupés, puis capture des matchs
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000003a1','admin1121@exemple.invalid');
insert into app_admins(user_id) values ('00000000-0000-0000-0000-0000000003a1') on conflict do nothing;
insert into clubs(id, name, sport) values ('00000000-0000-0000-0000-00000003c001', 'Boissy Inventé', 'Basket-ball');
insert into teams(id, club_id, name, category, season, state) values ('00000000-0000-0000-0000-00000003e001','00000000-0000-0000-0000-00000003c001','U18 M1','U18', season_label(now()), 'Visible');
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000003a1', 'aal2');
select standings_save('00000000-0000-0000-0000-00000003e001', 'U18 Division 4', '',
  '[{"r":1,"team":"USO INVENTE","pts":7},{"r":2,"team":"BASKET CLUB DE","pts":6},{"r":3,"team":"TEAM INVENTE","pts":5},{"r":4,"team":"BOISSY INVENTEBA","pts":3}]',
  '[{"at":"2026-11-28T19:00:00+01:00","home":"BOISSY INVENTEBALL 91 - 1","away":"BASKET CLUB DE MILLY INVENTE - 1","sh":44,"sa":98},{"at":"2026-11-15T17:30:00+01:00","home":"BOISSY INVENTEBALL 91 - 1","away":"USO INVENTE - 1","sh":50,"sa":63},{"at":"2026-11-08T15:30:00+01:00","home":"BASKET CLUB DE MILLY INVENTE - 1","away":"BOISSY INVENTEBALL 91 - 1","sh":135,"sa":31}]',
  'BOISSY INVENTEBA')->>'ok' as res \gset
select pg_temp.ok('C · capture aux noms coupés enregistrée', :'res' = 'true');
select pg_temp.ok('C · noms complets dans le classement enregistré', (select rows->3->>'team' = 'BOISSY INVENTEBALL 91 - 1' and rows->1->>'team' = 'BASKET CLUB DE MILLY INVENTE - 1' and rows->0->>'team' = 'USO INVENTE - 1' and rows->3->>'me' = 'true'
  from team_standings where team_id = '00000000-0000-0000-0000-00000003e001'));
select pg_temp.ok('C · nos trois matchs marqués (domicile, domicile, extérieur) : donc trois défaites à l''écran', (select string_agg(x->>'me', ',' order by x->>'at' desc) = 'home,home,away'
  from team_standings, jsonb_array_elements(results) x where team_id = '00000000-0000-0000-0000-00000003e001'));
select pg_temp.ok('C · notre nom gardé en entier', (select src_team = 'BOISSY INVENTEBALL 91 - 1' from team_standings where team_id = '00000000-0000-0000-0000-00000003e001'));
select pg_temp.ok('C · classement qui contredit les matchs : refusé avec la raison',
  (standings_save('00000000-0000-0000-0000-00000003e001', '', '', '[{"r":1,"team":"BOISSY INVENTEBA","pts":3},{"r":2,"team":"USO INVENTE","pts":2}]',
    '[{"at":"2026-12-05T15:30:00+01:00","home":"BOISSY INVENTEBALL 91 - 1","away":"USO INVENTE - 1","sh":70,"sa":40},{"at":"2026-12-06T15:30:00+01:00","home":"BOISSY INVENTEBALL 91 - 1","away":"TEAM INVENTE","sh":70,"sa":40}]', 'BOISSY INVENTEBA')->>'msg') like 'Les matchs donnent%');
reset role;

-- D. remise en ordre d'un classement déjà enregistré avec des noms coupés (comme sur mpc-test avant la 1.12.1)
update team_standings set rows = '[{"r":1,"team":"USO INVENTE","pts":7},{"r":2,"team":"BOISSY INVENTEBA","pts":3,"me":true}]', src_team = 'BOISSY INVENTEBA',
  results = (select jsonb_agg(x - 'me') from team_standings, jsonb_array_elements(results) x where team_id = '00000000-0000-0000-0000-00000003e001')
  where team_id = '00000000-0000-0000-0000-00000003e001';
update team_standings set rows = standings_fill(rows, results), src_team = standings_full(src_team, results) where source = 'ffbb';
update team_standings s set rows = m.rows, results = m.results
  from (select team_id, (standings_mark(rows, results, src_team)).* from team_standings where source = 'ffbb') m where m.team_id = s.team_id;
select pg_temp.ok('D · remise en ordre : noms complets et nos matchs marqués', (select rows->1->>'team' = 'BOISSY INVENTEBALL 91 - 1' and rows->1->>'me' = 'true'
  and (select count(*) from jsonb_array_elements(results) x where x ? 'me') = 3 from team_standings where team_id = '00000000-0000-0000-0000-00000003e001'));

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.12.1' as "RÉSULTAT" from r;
