-- mypocketclub · tests ciblés de la base pour la bêta 1.14.0 (n° 329 contact d'urgence des adultes, n° 333 un enfant dans deux équipes)
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql (qui contient beta_1_14_0.sql), puis psql -f tests/maj_1_14_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on user_emergency from authenticated;
grant usage, select on all sequences in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated; grant usage on sequence r_n_seq to authenticated;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000014a1','pres114@exemple.invalid'),('00000000-0000-0000-0000-0000000014a2','secr114@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000014a3','coach114@exemple.invalid'),('00000000-0000-0000-0000-0000000014a4','parent114@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000014a5','tres114@exemple.invalid'),('00000000-0000-0000-0000-0000000014a6','adulte114@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000014a7','autre114@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000014c001', 'Club Imaginaire 114');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000014e001','00000000-0000-0000-0000-00000014c001','U9 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000014e002','00000000-0000-0000-0000-00000014c001','U11 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000014e003','00000000-0000-0000-0000-00000014c001','Seniors Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a2','bureau','active',null,'Secrétaire'),
 ('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a3','coach','active','00000000-0000-0000-0000-00000014e002',null),
 ('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a4','parent','active','00000000-0000-0000-0000-00000014e001',null),
 ('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a5','bureau','active',null,'Vice-président'),
 ('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a6','joueur','active','00000000-0000-0000-0000-00000014e003',null);
insert into players(id, club_id, team_id, user_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-0000000014b1','00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-00000014e001',null,'Lou','Inventée','2018-08-23'),
 ('00000000-0000-0000-0000-0000000014b2','00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-00000014e003','00000000-0000-0000-0000-0000000014a6','Max','Adulte','1990-01-01');
insert into player_parents(player_id, user_id) values ('00000000-0000-0000-0000-0000000014b1','00000000-0000-0000-0000-0000000014a4');
update memberships set player_id = '00000000-0000-0000-0000-0000000014b1' where user_id = '00000000-0000-0000-0000-0000000014a4';

set role authenticated;

-- A. N° 329 · contact d'urgence de l'adulte
select pg_temp.as_('00000000-0000-0000-0000-0000000014a1');
select set_my_emergency('  Ana Inventée ', '06 00 00 00 01');
select pg_temp.ok('A · le président enregistre son contact d''urgence (espaces retirés)', (select name = 'Ana Inventée' and phone = '06 00 00 00 01' from user_emergency where user_id = '00000000-0000-0000-0000-0000000014a1'));
select pg_temp.err('A · écriture directe dans la table refusée', $$insert into user_emergency(user_id, name) values ('00000000-0000-0000-0000-0000000014a1', 'X')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000014a7');
select pg_temp.ok('A · un autre compte ne lit pas la table', (select count(*) = 0 from user_emergency));
select pg_temp.as_('00000000-0000-0000-0000-0000000014a6');
select set_my_emergency('Paul Inventé', '06 00 00 00 02');
select pg_temp.ok('A · adulte joueur : le contact est recopié sur sa fiche de joueur (une seule place)', (select emergency_name = 'Paul Inventé' and emergency_phone = '06 00 00 00 02' from players where id = '00000000-0000-0000-0000-0000000014b2'));
update players set emergency_phone = '06 00 00 00 03' where id = '00000000-0000-0000-0000-0000000014b2';
select pg_temp.ok('A · changé sur la fiche de joueur : le compte suit', (select phone = '06 00 00 00 03' and name = 'Paul Inventé' from user_emergency where user_id = '00000000-0000-0000-0000-0000000014a6'));
select pg_temp.ok('A · « Télécharger mes données » contient le contact d''urgence', (export_my_data()->'contact_urgence'->>'téléphone') = '06 00 00 00 03');
select pg_temp.as_('00000000-0000-0000-0000-0000000014a1');
select pg_temp.ok('A · le président lit le contact d''un membre adulte', (member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a6')->>'phone') = '06 00 00 00 03');
select pg_temp.as_('00000000-0000-0000-0000-0000000014a2');
select pg_temp.ok('A · le secrétariat le lit aussi', (member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a1')->>'name') = 'Ana Inventée');
select pg_temp.as_('00000000-0000-0000-0000-0000000014a5');
select pg_temp.ok('A · le vice-président (bureau) le lit aussi', (member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a1')->>'name') = 'Ana Inventée');
select pg_temp.as_('00000000-0000-0000-0000-0000000014a3');
select pg_temp.ok('A · un coach ne lit pas celui d''un adulte hors de ses équipes', member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a1') is null);
reset role; update memberships set team_id = '00000000-0000-0000-0000-00000014e002' where user_id = '00000000-0000-0000-0000-0000000014a6'; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000014a3');
select pg_temp.ok('A · le coach U11 lit celui d''un adulte de son équipe', (member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a6')->>'phone') = '06 00 00 00 03');
select pg_temp.as_('00000000-0000-0000-0000-0000000014a1');
select pg_temp.ok('A · personne hors du club : rien', member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a7') is null);
select set_my_emergency('', '');
select pg_temp.ok('A · vider le contact : enregistré vide', (select name is null and phone is null from user_emergency where user_id = '00000000-0000-0000-0000-0000000014a1'));
select pg_temp.ok('A · contact vide : le président ne lit rien', member_emergency('00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a1') is null);

-- B. N° 333 · Lou (U9) demandée en U11 par son parent : une seule fiche, deux équipes
select pg_temp.as_('00000000-0000-0000-0000-0000000014a4');
select request_child_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e002') as mid \gset
select pg_temp.ok('B · la demande part, en attente, avec l''enfant choisi', (select status = 'pending' and player_id = '00000000-0000-0000-0000-0000000014b1' and child_first = 'Lou' and role = 'parent' from memberships where id = :'mid'));
select pg_temp.err('B · la même demande deux fois : refusée', $$select request_child_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e002')$$);
select pg_temp.err('B · son équipe actuelle : refusée', $$select request_child_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e001')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000014a7');
select pg_temp.err('B · un compte qui n''est pas son parent : refusé', $$select request_child_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e003')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000014a3');
select validate_membership(:'mid', null, null);
select pg_temp.ok('B · validée par le coach U11 : toujours une seule Lou', (select count(*) = 1 from players where club_id = '00000000-0000-0000-0000-00000014c001' and first_name = 'Lou' and deleted_at is null));
select pg_temp.ok('B · équipe principale inchangée (U9), U11 en plus', (select team_id = '00000000-0000-0000-0000-00000014e001' from players where id = '00000000-0000-0000-0000-0000000014b1')
  and exists(select 1 from player_teams where player_id = '00000000-0000-0000-0000-0000000014b1' and team_id = '00000000-0000-0000-0000-00000014e002'));
select pg_temp.ok('B · le profil du parent relié à la même fiche', (select status = 'active' and player_id = '00000000-0000-0000-0000-0000000014b1' and child_first is null from memberships where id = :'mid'));
select pg_temp.ok('B · l''historique continue (U9 et U11)', (select count(*) = 2 from player_history where player_id = '00000000-0000-0000-0000-0000000014b1'));
select pg_temp.ok('B · le coach U11 voit maintenant la fiche', can_see_player('00000000-0000-0000-0000-0000000014b1'));

-- C. Équipe principale choisie par le parent
select pg_temp.as_('00000000-0000-0000-0000-0000000014a4');
select set_main_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e002');
select pg_temp.ok('C · le parent passe U11 en équipe principale ; U9 reste en équipe en plus',
  (select team_id = '00000000-0000-0000-0000-00000014e002' from players where id = '00000000-0000-0000-0000-0000000014b1')
  and exists(select 1 from player_teams where player_id = '00000000-0000-0000-0000-0000000014b1' and team_id = '00000000-0000-0000-0000-00000014e001')
  and not exists(select 1 from player_teams where player_id = '00000000-0000-0000-0000-0000000014b1' and team_id = '00000000-0000-0000-0000-00000014e002'));
select pg_temp.err('C · une équipe que l''enfant n''a pas : refusée (elle se demande au club)', $$select set_main_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e003')$$);
select pg_temp.err('C · changer l''équipe directement sur la fiche reste réservé à l''encadrement', $$update players set team_id = '00000000-0000-0000-0000-00000014e001' where id = '00000000-0000-0000-0000-0000000014b1'$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000014a7');
select pg_temp.err('C · un autre compte ne choisit pas l''équipe principale', $$select set_main_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e001')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000014a3');
select set_main_team('00000000-0000-0000-0000-0000000014b1', '00000000-0000-0000-0000-00000014e001');
select pg_temp.ok('C · le coach peut aussi la changer', (select team_id = '00000000-0000-0000-0000-00000014e001' from players where id = '00000000-0000-0000-0000-0000000014b1'));

-- D. Ancien chemin (demande « parent » au nom de l'enfant, sans le choisir) : la fiche déjà reliée est reprise, pas de doublon
select pg_temp.as_('00000000-0000-0000-0000-0000000014a4');
reset role;
insert into memberships(id, club_id, user_id, role, team_id, child_first, child_last, status) values
 ('00000000-0000-0000-0000-0000000014f1','00000000-0000-0000-0000-00000014c001','00000000-0000-0000-0000-0000000014a4','parent','00000000-0000-0000-0000-00000014e003','Lou','Inventée','pending');
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000014a1');
select validate_membership('00000000-0000-0000-0000-0000000014f1', null, null);
select pg_temp.ok('D · demande au nom de l''enfant : toujours une seule Lou, Seniors en plus', (select count(*) = 1 from players where club_id = '00000000-0000-0000-0000-00000014c001' and first_name = 'Lou' and deleted_at is null)
  and exists(select 1 from player_teams where player_id = '00000000-0000-0000-0000-0000000014b1' and team_id = '00000000-0000-0000-0000-00000014e003'));
reset role;

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.14.0' as "RÉSULTAT" from r;
