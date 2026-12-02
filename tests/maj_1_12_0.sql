-- mypocketclub · tests ciblés de la base pour la bêta 1.12.0 (scores et classements, chantier claude/70)
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql (qui contient beta_1_12_0.sql), puis psql -f tests/maj_1_12_0.sql
-- Données inventées uniquement (page FFVolley imitée, noms de clubs inventés, aucun nom d'arbitre).
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', aal)::text, false) $$;

-- page imitée de la FFVolley (même structure : en-tête, classement, journées ; l'arbitre est dans la dernière colonne)
create temp table page(h text);
insert into page values ($html$<html><body><TABLE><TR><td background='x' class='titreblanc' colspan='10' align='center'>MXA - M13 Mixte 4x4 - Or</td></TR>
<tr><td></td><td></td><td class='lienblanc_pt'>Points</td><td>Jou.</td><td>Gag.</td><td>Per.</td><td>F.</td><td>3-0</td><td>3-1</td><td>3-2</td><td>2-3</td><td>1-3</td><td>0-3</td><td>Set.P</td><td>Set.C</td><td>Coeff.S</td><td>Pts.P</td><td>Pts.C</td><td>Coeff.P</td><td></td></tr>
<tr bgcolor='#EEEEF8'><td class='liengris_pt'>1.</td><td class='liengris_pt'>VOLLEY CLUB DU PLATEAU</td><td class='lienblanc_pt'>14</td><td>5</td><td>5</td><td></td><td></td><td>3</td><td>1</td><td>1</td><td></td><td></td><td></td><td>15</td><td>3</td><td>5.000</td><td>420</td><td>300</td><td>1.400</td><td></td></tr>
<tr bgcolor='#EEEEF8'><td class='liengris_pt'>2.</td><td class='liengris_pt'>CLUB IMAGINAIRE 112 VB</td><td class='lienblanc_pt'>11</td><td>5</td><td>4</td><td>1</td><td></td><td>2</td><td>1</td><td>1</td><td></td><td>1</td><td></td><td>13</td><td>6</td><td>2.167</td><td>400</td><td>330</td><td>1.212</td><td></td></tr>
<tr bgcolor='#EEEEF8'><td class='liengris_pt'>3.</td><td class='liengris_pt'>RIVES DE L'ORGE VB</td><td class='lienblanc_pt'>4</td><td>5</td><td>1</td><td>4</td><td></td><td>1</td><td></td><td></td><td>1</td><td>1</td><td>2</td><td>5</td><td>12</td><td>0.417</td><td>300</td><td>380</td><td>0.789</td><td></td></tr>
<tr bgcolor='#EEEEF8'><td class='liengris_pt'>4.</td><td class='liengris_pt'>AS BOIS-JOLI</td><td class='lienblanc_pt'>1</td><td>5</td><td>0</td><td>5</td><td></td><td></td><td></td><td></td><td>1</td><td>1</td><td>3</td><td>2</td><td>15</td><td>0.133</td><td>280</td><td>390</td><td>0.718</td><td></td></tr>
</TABLE><TABLE><tr><td class='lienblanc_pt' colspan='12'>Journée 05</td></tr>
<tr bgcolor='#EEEEF8'><td class='lienquestion_pt'>MXA013</td><td>28/11/26</td><td>14:30</td><td>CLUB IMAGINAIRE 112 VB</td><td><IMG SRC='b.jpg'></td><td>RIVES DE L'ORGE VB</td><td class='lienblanc_pt'>3</td><td class='lienblanc_pt'>1</td><td>25:18, 22:25, 25:20, 25:16</td><td>097-079</td><td class='liengris_pt'>ARBITRE INVENTE</td></tr>
<tr bgcolor='#EEEEF8'><td class='lienquestion_pt'>MXA014</td><td>29/11/26</td><td>10:00</td><td>AS BOIS-JOLI</td><td><IMG SRC='b.jpg'></td><td>VOLLEY CLUB DU PLATEAU</td><td class='lienblanc_pt'>0</td><td class='lienblanc_pt'>3</td><td>14:25, 17:25, 23:25</td><td>054-075</td><td></td></tr>
<tr bgcolor='#EEEEF8'><td class='lienquestion_pt'>MXA019</td><td>12/12/26</td><td>14:30</td><td>VOLLEY CLUB DU PLATEAU</td><td><IMG SRC='b.jpg'></td><td>CLUB IMAGINAIRE 112 VB</td><td></td><td></td><td></td><td></td><td></td></tr>
</TABLE></body></html>$html$);

-- A. lecture de la page (sans IA)
select pg_temp.ok('A · page FFVolley reconnue : 4 équipes, 2 résultats, 1 match à venir',
  (select (p->>'ok')::boolean and jsonb_array_length(p->'rows') = 4 and jsonb_array_length(p->'results') = 2 and jsonb_array_length(p->'calendar') = 1 from (select ffvolley_parse(h) p from page) z));
select pg_temp.ok('A · titre de la poule lu', (select ffvolley_parse(h)->>'poule' from page) = 'MXA - M13 Mixte 4x4 - Or');
select pg_temp.ok('A · colonnes du classement : points, joués, gagnés, perdus, sets',
  (select x = '{"r":2,"team":"CLUB IMAGINAIRE 112 VB","pts":11,"j":5,"g":4,"p":1,"f":0,"sp":13,"sc":6,"bp":400,"bc":330}'::jsonb from (select ffvolley_parse(h)->'rows'->1 x from page) z));
select pg_temp.ok('A · résultat avec le détail des sets, cases vides = 0', (select x->>'sets' = '25:18, 22:25, 25:20, 25:16' and (x->>'sh')::int = 3 and (x->>'sa')::int = 1 from (select ffvolley_parse(h)->'results'->0 x from page) z));
select pg_temp.ok('A · jamais le nom de l''arbitre', (select ffvolley_parse(h)::text not like '%ARBITRE%' from page));
select pg_temp.ok('A · page changée par la fédération : refus propre (« Page non reconnue »)', (ffvolley_parse('<html><table><tr><td>Rang</td><td>Equipe</td></tr></table></html>')->>'msg') like 'Page non reconnue%');

-- B. contrôles des chiffres
select pg_temp.ok('B · classement du volley cohérent', standings_check('volley', (select ffvolley_parse(h)->'rows' from page)) = '');
select pg_temp.ok('B · basket : joués ≠ gagnés + perdus refusé', standings_check('basket', '[{"r":1,"team":"A","pts":8,"j":4,"g":4,"p":1},{"r":2,"team":"B","pts":4,"j":4,"g":0,"p":4}]') like 'Joués%');
select pg_temp.ok('B · basket : trop de points refusé (2 la victoire, 1 la défaite)', standings_check('basket', '[{"r":1,"team":"A","pts":9,"j":4,"g":4,"p":0},{"r":2,"team":"B","pts":4,"j":4,"g":0,"p":4}]') like 'Trop de points%');
select pg_temp.ok('B · basket : victoires ≠ défaites refusé', standings_check('basket', '[{"r":1,"team":"A","pts":8,"j":4,"g":4,"p":0},{"r":2,"team":"B","pts":5,"j":4,"g":1,"p":3}]') like 'Le total des victoires%');
select pg_temp.ok('B · points qui remontent avec le rang refusés', standings_check('basket', '[{"r":1,"team":"A","pts":6},{"r":2,"team":"B","pts":8}]') like 'Les points ne descendent%');
select pg_temp.ok('B · notre équipe devinée (mots courants ignorés)', standings_guess((select ffvolley_parse(h)->'rows' from page), 'Club Imaginaire 112') = 'CLUB IMAGINAIRE 112 VB' and standings_guess('[{"team":"VOLLEY CLUB A"},{"team":"VOLLEY CLUB B"}]', 'Volley Club') = '');
select pg_temp.ok('B · nom coupé reconnu (« BOISSY BASKETBALL » = « BOISSY BASKETBALL 91 - 1 »), pas un nom trop court', standings_same('BOISSY BASKETBALL', 'Boissy Basketball 91 - 1') and not standings_same('AS', 'AS BOIS-JOLI') and not standings_same('BASKET A', 'BASKET B'));
select pg_temp.ok('B · classement « points seuls » (capture résumée) accepté', standings_check('basket', '[{"r":1,"team":"ETINCELLE","pts":8},{"r":2,"team":"BOISSY","pts":6},{"r":3,"team":"ULIS","pts":5},{"r":4,"team":"SAVIGNY","pts":4}]') = '');

-- données du club inventé
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000002a1','admin112@exemple.invalid'),('00000000-0000-0000-0000-0000000002a4','parent112@exemple.invalid'),('00000000-0000-0000-0000-0000000002a6','dehors112@exemple.invalid');
insert into app_admins(user_id) values ('00000000-0000-0000-0000-0000000002a1') on conflict do nothing;
insert into clubs(id, name, sport) values ('00000000-0000-0000-0000-00000002c001', 'Club Imaginaire 112', 'Volley-ball'), ('00000000-0000-0000-0000-00000002c002', 'Basket Inventé 112', 'Basket-ball');
insert into teams(id, club_id, name, category, season, state) values
 ('00000000-0000-0000-0000-00000002e001','00000000-0000-0000-0000-00000002c001','M13 Or','M13', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000002e002','00000000-0000-0000-0000-00000002c002','U13 M1','U13', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values ('00000000-0000-0000-0000-00000002c001','00000000-0000-0000-0000-0000000002a4','parent','active','00000000-0000-0000-0000-00000002e001');
insert into club_vitrines(club_id, enabled, slug) values ('00000000-0000-0000-0000-00000002c001', true, 'club-imaginaire-112');

-- C. espace admin : réservé à l'administrateur (avec double vérification)
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000002a4');
select pg_temp.err('C · un parent ne voit pas la liste de l''administrateur', $$select standings_admin_list()$$);
select pg_temp.err('C · un parent ne peut pas enregistrer un classement', $$select standings_save('00000000-0000-0000-0000-00000002e002', 'x', 'y', '[]', '[]', '')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000002a1', 'aal1');
select pg_temp.err('C · l''administrateur sans double vérification est refusé', $$select standings_admin_list()$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000002a1', 'aal2');
select pg_temp.ok('C · l''administrateur voit les équipes des clubs', jsonb_array_length(standings_admin_list()) >= 2);
select pg_temp.err('C · volley : une adresse hors FFVolley est refusée', $$select standings_admin_volley('00000000-0000-0000-0000-00000002e001', 'https://exemple.invalid/x', '')$$);
reset role;
-- l'adresse de la poule (la lecture réelle passe par pg_net, absent en local : on applique la page imitée)
insert into team_standings(team_id, club_id, sport, source, src_url, comp) values ('00000000-0000-0000-0000-00000002e001','00000000-0000-0000-0000-00000002c001','volley','ffvolley','https://www.ffvbbeach.org/ffvbapp/resu/vbspo_calendrier.php?saison=2026%2F2027&codent=PTIDF91&poule=MXA','Championnat M13 Mixte 4x4');
select standings_volley_apply('00000000-0000-0000-0000-00000002e001', (select h from page)) as res \gset
select pg_temp.ok('D · volley : page appliquée, notre équipe devinée d''après le nom du club', :'res' = 'ok'
  and (select src_team from team_standings where team_id = '00000000-0000-0000-0000-00000002e001') = 'CLUB IMAGINAIRE 112 VB');
select pg_temp.ok('D · volley : notre ligne et nos matchs marqués', (select (rows->1->>'me')::boolean and exists(select 1 from jsonb_array_elements(results) x where x->>'me' = 'home' and x->>'code' = 'MXA013')
  and not exists(select 1 from jsonb_array_elements(results) x where x->>'code' = 'MXA014' and x ? 'me') from team_standings where team_id = '00000000-0000-0000-0000-00000002e001'));
select standings_volley_apply('00000000-0000-0000-0000-00000002e001', (select h from page)) as res \gset
select pg_temp.ok('D · volley : relu deux fois, pas de doublon de résultat', :'res' = 'ok' and (select jsonb_array_length(results) from team_standings where team_id = '00000000-0000-0000-0000-00000002e001') = 2);
select standings_volley_apply('00000000-0000-0000-0000-00000002e001', '<html>maintenance</html>') as res \gset
select pg_temp.ok('D · volley : page cassée → « erreur », l''ancien classement est gardé', :'res' like 'Page non reconnue%'
  and (select status = 'erreur' and jsonb_array_length(rows) = 4 from team_standings where team_id = '00000000-0000-0000-0000-00000002e001'));

-- E. basket : capture enregistrée par l'administrateur
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000002a1', 'aal2');
select pg_temp.ok('E · capture « points seuls » enregistrée, avec le dernier match',
  (standings_save('00000000-0000-0000-0000-00000002e002', 'Départementale Masculine U13 · Division 2', 'Poule B',
    '[{"r":1,"team":"ETINCELLE INVENTEE - 1","pts":8},{"r":2,"team":"BASKET INVENTE 112 - 1","pts":6},{"r":3,"team":"CLUB DES ULIS INVENTE - 2","pts":5},{"r":4,"team":"CO SAVIGNY INVENTE - 1","pts":4}]',
    '[{"at":"2026-11-28T15:30:00+01:00","home":"BASKET INVENTE 112 - 1","away":"ETINCELLE INVENTEE - 1","sh":17,"sa":72,"arbitre":"NOM"}]', 'BASKET INVENTE 112 - 1')->>'ok')::boolean);
select pg_temp.ok('E · champs inconnus jetés (jamais d''arbitre)', (select results::text not like '%arbitre%' and results->0->>'me' = 'home' from team_standings where team_id = '00000000-0000-0000-0000-00000002e002'));
select pg_temp.ok('E · chiffres incohérents : refusé avec la raison', (standings_save('00000000-0000-0000-0000-00000002e002', '', '', '[{"r":1,"team":"A","pts":3},{"r":2,"team":"B","pts":8}]', '[]', 'A')->>'msg') like 'Les points ne descendent%');
select standings_save('00000000-0000-0000-0000-00000002e002', '', '', '[]', '[{"at":"2026-12-05T15:30:00+01:00","home":"CO SAVIGNY INVENTE - 1","away":"BASKET INVENTE 112 - 1","sh":40,"sa":52}]', 'BASKET INVENTE 112 - 1')->>'ok' as res \gset
select pg_temp.ok('E · capture des seuls matchs (sans classement) : l''ancien classement est gardé, les résultats s''ajoutent', :'res' = 'true'
  and (select jsonb_array_length(rows) = 4 and jsonb_array_length(results) = 2 and results->0->>'me' = 'away' from team_standings where team_id = '00000000-0000-0000-0000-00000002e002'));
reset role;

-- F. qui voit quoi
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000002a4');
select pg_temp.ok('F · un parent du club lit le classement de son club', (select count(*) from team_standings where club_id = '00000000-0000-0000-0000-00000002c001') = 1);
select pg_temp.ok('F · … mais pas celui d''un autre club', (select count(*) from team_standings where club_id = '00000000-0000-0000-0000-00000002c002') = 0);
update team_standings set rows = '[]' where club_id = '00000000-0000-0000-0000-00000002c001';
reset role; select pg_temp.ok('F · un parent ne peut pas modifier un classement (sans effet)', (select jsonb_array_length(rows) from team_standings where club_id = '00000000-0000-0000-0000-00000002c001') = 4); set role authenticated;
reset role;
set role anon; select pg_temp.as_(null);
select pg_temp.ok('G · vitrine publique : le classement est là', jsonb_array_length(vitrine_public('club-imaginaire-112')->'standings'->'00000000-0000-0000-0000-00000002e001'->'rows') = 4);
select pg_temp.ok('G · vitrine publique : pas les résultats sans compte', jsonb_array_length(vitrine_public('club-imaginaire-112')->'standings'->'00000000-0000-0000-0000-00000002e001'->'results') = 0);
reset role;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000002a4');
select pg_temp.ok('G · connecté (onglets Club et Équipe) : les résultats aussi', jsonb_array_length(vitrine_member('00000000-0000-0000-0000-00000002c001')->'standings'->'00000000-0000-0000-0000-00000002e001'->'results') = 2);
reset role;
select pg_temp.ok('H · visiteurs : aucune fonction d''administration ni de lecture', not has_function_privilege('anon', 'standings_save(uuid, text, text, jsonb, jsonb, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'standings_volley_ask(uuid)', 'EXECUTE') and not has_function_privilege('authenticated', 'standings_volley_ask(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'standings_volley_apply(uuid, text)', 'EXECUTE'));

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.12.0' as "RÉSULTAT" from r;
