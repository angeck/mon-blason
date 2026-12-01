-- mypocketclub · tests ciblés de la base pour la bêta 1.10.0 (gestionnaire, fiche joueur, cartes de l'équipe, photo)
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql (qui contient beta_1_10_0.sql), puis psql -f tests/maj_1_10_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
create temp table r0(name text, ok boolean);
insert into r0 values ('Droits · les comptes connectés lisent les nouvelles colonnes de la fiche (poste, taille, photo)',
  has_column_privilege('authenticated', 'players', 'position', 'SELECT') and has_column_privilege('authenticated', 'players', 'apparel_size', 'SELECT') and has_column_privilege('authenticated', 'players', 'photo_path', 'SELECT'));
insert into r0 values ('Droits · les coordonnées des familles restent fermées en lecture directe', not has_column_privilege('authenticated', 'players', 'parent_email', 'SELECT'));
-- comme sur Supabase : les comptes connectés ont les droits de table, la sécurité vient des règles de ligne
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated; grant usage on sequence r_n_seq to authenticated;
insert into r(name, ok) select name, ok from r0;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000000a1','pres@exemple.invalid'),('00000000-0000-0000-0000-0000000000a2','gest@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000000a3','coach@exemple.invalid'),('00000000-0000-0000-0000-0000000000a4','parent1@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000000a5','parent2@exemple.invalid'),('00000000-0000-0000-0000-0000000000a6','autre@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000000c001', 'Club Imaginaire 110');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000c001','U13 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-00000000c001','U15 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a2','bureau','active',null,'Gestionnaire de l''appli'),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a3','coach','active','00000000-0000-0000-0000-00000000e001',null),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a4','parent','active','00000000-0000-0000-0000-00000000e001',null),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a5','parent','active','00000000-0000-0000-0000-00000000e001',null),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a6','parent','active','00000000-0000-0000-0000-00000000e002',null);
insert into players(id, club_id, team_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-00000000e001','Léo','Inventé','2014-03-01'),
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-00000000e001','Zoé','Fictive','2014-05-01'),
 ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-00000000e002','Tom','Imaginaire','2012-05-01');
insert into player_parents(player_id, user_id) values
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a4'),
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a5'),
 ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a6');

-- A. Gestionnaire
select pg_temp.ok('A · accès du gestionnaire = Technique, Événements, Communication, Vitrine',
  areas_of('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a2') = array['communication','evenements','technique','vitrine']);
select pg_temp.ok('A · pas de Trésorerie, de Secrétariat ni de licences', not (areas_of('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a2') && array['tresorerie','secretariat','licences']));
select pg_temp.err('A · une fonction inconnue reste refusée', $$insert into memberships(club_id, user_id, role, status, fonction) values ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000a6','bureau','active','Chef suprême')$$);

-- B. Historique
select pg_temp.ok('B · historique : l''équipe de départ est notée à la création de la fiche', (select count(*) from player_history where player_id = '00000000-0000-0000-0000-0000000000b1') = 1);
update players set team_id = '00000000-0000-0000-0000-00000000e002' where id = '00000000-0000-0000-0000-0000000000b1';
update players set team_id = '00000000-0000-0000-0000-00000000e001' where id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.ok('B · historique : un changement d''équipe ajoute une ligne, un retour n''en ajoute pas', (select count(*) from player_history where player_id = '00000000-0000-0000-0000-0000000000b1') = 2);

set role authenticated;
-- B. Numéro de maillot
select pg_temp.as_('00000000-0000-0000-0000-0000000000a3');
insert into player_numbers(player_id, team_id, num) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-00000000e001', 7);
select pg_temp.ok('B · le coach saisit le numéro de maillot', (select num from player_numbers where player_id = '00000000-0000-0000-0000-0000000000b1') = 7);
select pg_temp.as_('00000000-0000-0000-0000-0000000000a5');
select pg_temp.err('B · un autre parent ne change pas le numéro', $$insert into player_numbers(player_id, team_id, num) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-00000000e002', 9)$$);
select pg_temp.ok('B · un parent de l''équipe voit les numéros de l''équipe', (select count(*) from player_numbers) = 1);
select pg_temp.as_('00000000-0000-0000-0000-0000000000a6');
select pg_temp.ok('B · un parent d''une autre équipe ne voit pas les numéros', (select count(*) from player_numbers) = 0);

-- B. Photo : accord du parent seulement
select pg_temp.as_('00000000-0000-0000-0000-0000000000a3');
select pg_temp.err('B · le coach ne donne pas l''accord photo à la place des parents',
  $$update players set consents = consents || '{"photo":{"ok":true}}' where id = '00000000-0000-0000-0000-0000000000b1'$$);
update players set photo_path = '00000000-0000-0000-0000-0000000000b1/photo.jpg' where id = '00000000-0000-0000-0000-0000000000b1';
reset role; select pg_temp.ok('B · sans accord, la photo n''est pas enregistrée', (select photo_path from players where id = '00000000-0000-0000-0000-0000000000b1') is null); set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000000a4');
update players set consents = consents || '{"photo":{"ok":true}}' where id = '00000000-0000-0000-0000-0000000000b1';
update players set photo_path = '00000000-0000-0000-0000-0000000000b1/photo.jpg' where id = '00000000-0000-0000-0000-0000000000b1';
reset role; select pg_temp.ok('B · le parent donne l''accord, la photo est enregistrée', (select photo_path from players where id = '00000000-0000-0000-0000-0000000000b1') = '00000000-0000-0000-0000-0000000000b1/photo.jpg'); set role authenticated;
select pg_temp.err('B · une photo mal rangée est refusée', $$update players set photo_path = 'autre/chose.jpg' where id = '00000000-0000-0000-0000-0000000000b1'$$);
select pg_temp.ok('B · photo vue par un parent de l''équipe', (select sees_player_photo('00000000-0000-0000-0000-0000000000b1') from (select pg_temp.as_('00000000-0000-0000-0000-0000000000a5')) x));
select pg_temp.ok('B · photo pas vue par un parent d''une autre équipe', not (select sees_player_photo('00000000-0000-0000-0000-0000000000b1') from (select pg_temp.as_('00000000-0000-0000-0000-0000000000a6')) x));

-- C. Cartes de l'équipe
select pg_temp.as_('00000000-0000-0000-0000-0000000000a5');
select pg_temp.ok('C · un parent de l''équipe reçoit les cartes (numéro, photo avec accord)',
  (select count(*) from jsonb_array_elements(team_cards('00000000-0000-0000-0000-00000000e001')) j where j->>'num' = '7' and j->>'photo' is not null) = 1
  and jsonb_array_length(team_cards('00000000-0000-0000-0000-00000000e001')) = 2);
select pg_temp.ok('C · les cartes ne donnent ni nom de famille ni date de naissance', not (team_cards('00000000-0000-0000-0000-00000000e001')::text ~ 'Inventé|2014'));
select pg_temp.as_('00000000-0000-0000-0000-0000000000a6');
select pg_temp.err('C · un parent d''une autre équipe ne reçoit pas les cartes', $$select team_cards('00000000-0000-0000-0000-00000000e001')$$);

-- B. Retrait de l'accord : la photo disparaît
select pg_temp.as_('00000000-0000-0000-0000-0000000000a4');
update players set consents = consents || '{"photo":{"ok":false}}' where id = '00000000-0000-0000-0000-0000000000b1';
reset role; select pg_temp.ok('B · accord retiré : la photo est effacée de la fiche', (select photo_path from players where id = '00000000-0000-0000-0000-0000000000b1') is null); set role authenticated;
select pg_temp.ok('B · accord retiré : plus personne ne voit la photo', not (select sees_player_photo('00000000-0000-0000-0000-0000000000b1') from (select pg_temp.as_('00000000-0000-0000-0000-0000000000a5')) x));

-- B. Présence séparée
reset role;
insert into events(id, club_id, audience, team_ids, type, title, starts_at) values
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-00000000c001','team',array['00000000-0000-0000-0000-00000000e001'::uuid],'Entraînement','Entraînement test', season_start(now()) + interval '5 days'),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-00000000c001','team',array['00000000-0000-0000-0000-00000000e001'::uuid],'Entraînement','Entraînement test 2', season_start(now()) + interval '7 days'),
 ('00000000-0000-0000-0000-0000000000f3','00000000-0000-0000-0000-00000000c001','team',array['00000000-0000-0000-0000-00000000e001'::uuid],'Match','Match test', season_start(now()) + interval '9 days'),
 ('00000000-0000-0000-0000-0000000000f4','00000000-0000-0000-0000-00000000c001','team',array['00000000-0000-0000-0000-00000000e001'::uuid],'Match','Match saison passée', season_start(now()) - interval '9 days');
insert into attendance(event_id, player_id, status) values
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000b1','present'),('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000b1','retard'),
 ('00000000-0000-0000-0000-0000000000f3','00000000-0000-0000-0000-0000000000b1','absent'),('00000000-0000-0000-0000-0000000000f4','00000000-0000-0000-0000-0000000000b1','present');
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000000a4');
select pg_temp.ok('B · présence de la saison : entraînements 2/2 dont 1 retard, matchs 0/1 (saison passée ignorée)',
  player_season_stats('00000000-0000-0000-0000-0000000000b1') @> '{"train":{"n":2,"ok":2,"late":1},"match":{"n":1,"ok":0}}');
select pg_temp.as_('00000000-0000-0000-0000-0000000000a5');
select pg_temp.err('B · un autre parent ne lit pas la présence de l''enfant', $$select player_season_stats('00000000-0000-0000-0000-0000000000b1')$$);
reset role;

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.10.0' as "RÉSULTAT" from r;
