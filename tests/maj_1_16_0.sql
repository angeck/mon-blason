-- mypocketclub · tests ciblés de la base pour la bêta 1.16.0 (score de la fédération recopié dans le match de l'agenda ; chantier 70)
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql (qui contient beta_1_16_0.sql), puis psql -f tests/maj_1_16_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;

insert into clubs(id, name) values ('00000000-0000-0000-0000-00000016c001', 'Club Imaginaire 116');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000016e001','00000000-0000-0000-0000-00000016c001','U13 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000016e002','00000000-0000-0000-0000-00000016c001','Seniors Test', season_label(now()), 'Visible');
-- U13 : un match il y a 3 jours (sans score), un match il y a 10 jours (score du coach), un plateau il y a 17 jours, un match annulé il y a 24 jours
insert into events(id, club_id, type, title, starts_at, audience, team_ids, opponents, at_home) values
 ('00000000-0000-0000-0000-0000001600a1','00000000-0000-0000-0000-00000016c001','Match','Match U13', date_trunc('day', now() - interval '3 days') + interval '14 hours','team', array['00000000-0000-0000-0000-00000016e001'::uuid], 'Les Voisins', true),
 ('00000000-0000-0000-0000-0000001600a2','00000000-0000-0000-0000-00000016c001','Match','Match U13 bis', date_trunc('day', now() - interval '10 days') + interval '14 hours','team', array['00000000-0000-0000-0000-00000016e001'::uuid], 'Les Autres', false),
 ('00000000-0000-0000-0000-0000001600a3','00000000-0000-0000-0000-00000016c001','Plateau','Plateau U13', date_trunc('day', now() - interval '17 days') + interval '9 hours','team', array['00000000-0000-0000-0000-00000016e001'::uuid], '', true),
 ('00000000-0000-0000-0000-0000001600a4','00000000-0000-0000-0000-00000016c001','Match','Match annulé', date_trunc('day', now() - interval '24 days') + interval '14 hours','team', array['00000000-0000-0000-0000-00000016e001'::uuid], 'Les Loin', true),
 ('00000000-0000-0000-0000-0000001600a5','00000000-0000-0000-0000-00000016c001','Match','Match à venir', date_trunc('day', now() + interval '4 days') + interval '14 hours','team', array['00000000-0000-0000-0000-00000016e001'::uuid], 'Les Futurs', true);
update events set cancelled = true where id = '00000000-0000-0000-0000-0000001600a4';
select set_config('pc.score', 'on', false);
update events set scores = '[{"opponent":"Les Autres","us":50,"them":40,"forfeit":false}]', score_at = now() where id = '00000000-0000-0000-0000-0000001600a2';
select set_config('pc.score', 'off', false);
delete from push_queue;

-- A. Basket : classement enregistré avec les résultats (comme standings_save)
insert into team_standings(team_id, club_id, sport, source, src_team, rows, results, status, updated_at) values
 ('00000000-0000-0000-0000-00000016e001','00000000-0000-0000-0000-00000016c001','basket','ffbb','CLUB IMAGINAIRE', '[]',
  jsonb_build_array(
    jsonb_build_object('at', date_trunc('day', now() - interval '3 days') + interval '14 hours', 'home','CLUB IMAGINAIRE','away','LES VOISINS','sh',62,'sa',48,'me','home'),
    jsonb_build_object('at', date_trunc('day', now() - interval '10 days') + interval '14 hours', 'home','LES AUTRES','away','CLUB IMAGINAIRE','sh',45,'sa',44,'me','away'),
    jsonb_build_object('at', date_trunc('day', now() - interval '17 days') + interval '9 hours', 'home','CLUB IMAGINAIRE','away','ÉQUIPE A','sh',10,'sa',4,'me','home'),
    jsonb_build_object('at', date_trunc('day', now() - interval '17 days') + interval '10 hours', 'home','ÉQUIPE B','away','CLUB IMAGINAIRE','sh',8,'sa',6,'me','away'),
    jsonb_build_object('at', date_trunc('day', now() - interval '24 days') + interval '14 hours', 'home','CLUB IMAGINAIRE','away','LES LOIN','sh',30,'sa',20,'me','home'),
    jsonb_build_object('at', date_trunc('day', now() - interval '31 days') + interval '14 hours', 'home','X','away','Y','sh',30,'sa',20)),
  'ok', now());

select pg_temp.ok('A · match sans score : le score lu est recopié (62 – 48 contre LES VOISINS, source FFBB)',
  (select scores = '[{"opponent":"LES VOISINS","us":62,"them":48,"forfeit":false,"src":"FFBB"}]'::jsonb and score_by is null and score_at is not null and not score_edited from events where id = '00000000-0000-0000-0000-0000001600a1'));
select pg_temp.ok('A · score déjà mis par le coach : jamais remplacé (50 – 40)',
  (select scores = '[{"opponent":"Les Autres","us":50,"them":40,"forfeit":false}]'::jsonb from events where id = '00000000-0000-0000-0000-0000001600a2'));
select pg_temp.ok('A · plateau : une ligne par rencontre lue ce jour-là (10 – 4, puis 6 – 8)',
  (select jsonb_array_length(scores) = 2 and (scores->0->>'us')::int = 10 and (scores->1->>'us')::int = 6 and (scores->1->>'them')::int = 8 and scores->1->>'opponent' = 'ÉQUIPE B' from events where id = '00000000-0000-0000-0000-0000001600a3'));
select pg_temp.ok('A · match annulé : rien n''est recopié', (select scores is null from events where id = '00000000-0000-0000-0000-0000001600a4'));
select pg_temp.ok('A · match à venir : rien', (select scores is null from events where id = '00000000-0000-0000-0000-0000001600a5'));
select pg_temp.ok('A · aucune notification « Résultat » (Gaël, 21 h 52)', not exists(select 1 from push_queue));

-- B. Le coach corrige ensuite : la fédération ne repasse pas par-dessus
select set_config('pc.score', 'on', false);
update events set scores = '[{"opponent":"Les Voisins","us":60,"them":48,"forfeit":false}]' where id = '00000000-0000-0000-0000-0000001600a1';
select set_config('pc.score', 'off', false);
update team_standings set results = results || jsonb_build_array(jsonb_build_object('at', now() - interval '40 days', 'home','A','away','B','sh',1,'sa',0)) where team_id = '00000000-0000-0000-0000-00000016e001';
select pg_temp.ok('B · nouvelle lecture : le score corrigé par le coach reste', (select (scores->0->>'us')::int = 60 from events where id = '00000000-0000-0000-0000-0000001600a1'));

-- C. Volley : deux rencontres lues le même jour pour un seul match : on ne devine pas ; sets en score
insert into events(id, club_id, type, title, starts_at, audience, team_ids, opponents, at_home) values
 ('00000000-0000-0000-0000-0000001600b1','00000000-0000-0000-0000-00000016c001','Match','Match Seniors', date_trunc('day', now() - interval '2 days') + interval '20 hours','team', array['00000000-0000-0000-0000-00000016e002'::uuid], 'Volley Voisin', true),
 ('00000000-0000-0000-0000-0000001600b2','00000000-0000-0000-0000-00000016c001','Match','Match Seniors 2', date_trunc('day', now() - interval '9 days') + interval '20 hours','team', array['00000000-0000-0000-0000-00000016e002'::uuid], 'Volley Double', true);
insert into team_standings(team_id, club_id, sport, source, src_team, rows, results, status, updated_at) values
 ('00000000-0000-0000-0000-00000016e002','00000000-0000-0000-0000-00000016c001','volley','ffvolley','CLUB IMAGINAIRE', '[]', '[]', 'vide', null);
update team_standings set results = jsonb_build_array(
    jsonb_build_object('at', date_trunc('day', now() - interval '2 days') + interval '20 hours', 'home','CLUB IMAGINAIRE','away','VOLLEY VOISIN','sh',3,'sa',1,'me','home'),
    jsonb_build_object('at', date_trunc('day', now() - interval '9 days') + interval '20 hours', 'home','CLUB IMAGINAIRE','away','DOUBLE 1','sh',3,'sa',0,'me','home'),
    jsonb_build_object('at', date_trunc('day', now() - interval '9 days') + interval '21 hours', 'home','DOUBLE 2','away','CLUB IMAGINAIRE','sh',2,'sa',3,'me','away')),
  status = 'ok', updated_at = now() where team_id = '00000000-0000-0000-0000-00000016e002';
select pg_temp.ok('C · volley : 3 sets à 1, source FFVolley', (select scores = '[{"opponent":"VOLLEY VOISIN","us":3,"them":1,"forfeit":false,"src":"FFVolley"}]'::jsonb from events where id = '00000000-0000-0000-0000-0000001600b1'));
select pg_temp.ok('C · deux rencontres lues pour un seul match : rien', (select scores is null from events where id = '00000000-0000-0000-0000-0000001600b2'));

-- D. Le classement se relit (standings_save) sans erreur et la fonction se relance sans rien changer
select pg_temp.ok('D · relancer la recopie ne change rien', standings_to_events('00000000-0000-0000-0000-00000016e001') = 0);

-- E. Journal du club : le vice-président le lit, un autre membre du bureau non
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000016a1','vp116@exemple.invalid'),('00000000-0000-0000-0000-0000000016a2','tres116@exemple.invalid');
insert into memberships(club_id, user_id, role, status, fonction) values
 ('00000000-0000-0000-0000-00000016c001','00000000-0000-0000-0000-0000000016a1','bureau','active','Vice-président'),
 ('00000000-0000-0000-0000-00000016c001','00000000-0000-0000-0000-0000000016a2','bureau','active','Trésorier');
insert into action_log(club_id, action) values ('00000000-0000-0000-0000-00000016c001', 'Essai 116');
select set_config('request.uid', '00000000-0000-0000-0000-0000000016a1', false);
select pg_temp.ok('E · le vice-président lit le journal du club', exists(select 1 from club_log('00000000-0000-0000-0000-00000016c001') where action = 'Essai 116'));
select set_config('request.uid', '00000000-0000-0000-0000-0000000016a2', false);
select pg_temp.ok('E · le trésorier ne le lit pas', not exists(select 1 from club_log('00000000-0000-0000-0000-00000016c001')));
select set_config('request.uid', '', false);

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.16.0' as "RÉSULTAT" from r;
