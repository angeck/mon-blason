-- mypocketclub · tests ciblés de la base pour la bêta 2.9.10 (n° 358 : le « Référent » d'une équipe)
-- Usage : base locale avec prelude.sql + tous les scripts, puis psql -f tests/maj_2_9_10.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_10.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.run(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, true); exception when others then insert into r(name, ok) values (t || ' (' || sqlerrm || ')', false); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', 'aal1')::text, false) $$;
create temp table ros(kind text, ref uuid, user_id uuid, first_name text, last_name text, role text, team_id uuid, assistant boolean, since timestamptz, referent boolean);
create temp table tms(id uuid, name text, category text, gender text, state text, season text, slots text, coach text, coaches int, players int, followed boolean, coach_ref boolean);
create temp table cv(d jsonb);
grant all on ros, tms, cv to authenticated;

-- Club : P présidente, C coach de T2, R adulte (futur référent de T1), M membre avec une fiche joueur mineure, F parent d'un joueur de T1.
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-000000358a01','pres358@exemple.invalid'),('00000000-0000-0000-0000-000000358a02','coach358@exemple.invalid'),
 ('00000000-0000-0000-0000-000000358a03','ref358@exemple.invalid'),('00000000-0000-0000-0000-000000358a04','mineur358@exemple.invalid'),
 ('00000000-0000-0000-0000-000000358a05','parent358@exemple.invalid');
insert into profiles(id, first_name, last_name)
  select id, 'Prénom' || right(id::text, 2), 'Essai' from auth.users where email like '%358@exemple.invalid'
  on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
insert into clubs(id, name, city) values ('00000000-0000-0000-0000-000000358c01', 'Club 358', 'Villeun');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-000000358e01', '00000000-0000-0000-0000-000000358c01', 'U15 358', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-000000358e02', '00000000-0000-0000-0000-000000358c01', 'Seniors 358', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values
 ('00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358a01','president','active',null),
 ('00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358a02','coach','active','00000000-0000-0000-0000-000000358e02'),
 ('00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358a03','supporteur','active',null),
 ('00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358a04','joueur','active','00000000-0000-0000-0000-000000358e02'),
 ('00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358a05','parent','active','00000000-0000-0000-0000-000000358e01');
insert into players(id, club_id, team_id, first_name, last_name, birth_date, user_id) values
 ('00000000-0000-0000-0000-000000358f01','00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358e02','Mineur','Inventé', current_date - interval '15 years','00000000-0000-0000-0000-000000358a04'),
 ('00000000-0000-0000-0000-000000358f02','00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358e01','Enfant','Inventé', current_date - interval '13 years', null);
insert into player_parents(player_id, user_id) values ('00000000-0000-0000-0000-000000358f02','00000000-0000-0000-0000-000000358a05');
insert into events(id, club_id, title, type, starts_at, audience, team_ids, at_home) values
 ('00000000-0000-0000-0000-000000358d01','00000000-0000-0000-0000-000000358c01','Match 358','Match', now() + interval '3 days','team',array['00000000-0000-0000-0000-000000358e01'::uuid], true);

select pg_temp.ok('0 · colonne referent (faux par défaut)', (select bool_and(not referent) from memberships where club_id = '00000000-0000-0000-0000-000000358c01'));
select pg_temp.err('0 · un référent est forcément une adhésion de coach', $q$insert into memberships(club_id, user_id, role, status, referent) values ('00000000-0000-0000-0000-000000358c01','00000000-0000-0000-0000-000000358a03','supporteur','active',true)$q$);
select pg_temp.ok('0 · l''ancienne fonction à 3 paramètres a disparu', not exists(select 1 from pg_proc where proname = 'set_team_coach' and pronargs = 3));
set role authenticated;
-- 1. la présidente nomme R référent de T1
select pg_temp.as_('00000000-0000-0000-0000-000000358a01');
select pg_temp.run('1 · la présidente nomme un référent', $q$select set_team_coach('00000000-0000-0000-0000-000000358e01', '00000000-0000-0000-0000-000000358a03', false, true)$q$);
reset role;
select pg_temp.ok('1 · adhésion de coach, référent, pas assistant', (select referent and not assistant and status = 'active' from memberships where user_id = '00000000-0000-0000-0000-000000358a03' and role = 'coach'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-000000358a03');
select pg_temp.ok('1 · le référent a les droits du coach sur l''équipe', coaches_team('00000000-0000-0000-0000-000000358e01'));
-- 2. affichage : la famille voit « référent »
select pg_temp.as_('00000000-0000-0000-0000-000000358a05');
insert into ros select * from club_roster('00000000-0000-0000-0000-000000358c01');
select pg_temp.ok('2 · club_roster donne referent au parent de l''équipe', (select referent from ros where user_id = '00000000-0000-0000-0000-000000358a03' and role = 'coach'));
insert into tms select * from club_teams('00000000-0000-0000-0000-000000358c01');
select pg_temp.ok('2 · club_teams : U15 a un référent (coach_ref), nom donné', (select coach_ref and coach like 'Prénom03%' from tms where id = '00000000-0000-0000-0000-000000358e01'));
select pg_temp.ok('2 · club_teams : Seniors a un vrai coach', (select not coach_ref from tms where id = '00000000-0000-0000-0000-000000358e02'));
select pg_temp.ok('2 · U15 compte une personne d''encadrement (plus « sans coach »)', (select coaches = 1 from tms where id = '00000000-0000-0000-0000-000000358e01'));
-- 3. droits
select pg_temp.as_('00000000-0000-0000-0000-000000358a02');
select pg_temp.err('3 · un coach ne nomme pas de référent', $q$select set_team_coach('00000000-0000-0000-0000-000000358e02', '00000000-0000-0000-0000-000000358a05', true, true)$q$);
select pg_temp.as_('00000000-0000-0000-0000-000000358a01');
select pg_temp.err('3 · pas de référent mineur', $q$select set_team_coach('00000000-0000-0000-0000-000000358e01', '00000000-0000-0000-0000-000000358a04', false, true)$q$);
select pg_temp.run('3 · l''ancien appel sans référent marche encore (coach)', $q$select set_team_coach('00000000-0000-0000-0000-000000358e01', '00000000-0000-0000-0000-000000358a03', false)$q$);
reset role;
select pg_temp.ok('3 · même bouton : le référent devient coach', (select not referent from memberships where user_id = '00000000-0000-0000-0000-000000358a03' and role = 'coach'));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-000000358a01');
select pg_temp.run('3 · et redevient référent', $q$select set_team_coach('00000000-0000-0000-0000-000000358e01', '00000000-0000-0000-0000-000000358a03', true, true)$q$);
reset role;
select pg_temp.ok('3 · référent jamais assistant', (select referent and not assistant from memberships where user_id = '00000000-0000-0000-0000-000000358a03' and role = 'coach'));
-- 4. heures : pas de relevé pour le référent (la base locale n'ouvre pas ask_hours_check : appel direct, en tant que présidente)
select pg_temp.as_('00000000-0000-0000-0000-000000358a01');
select pg_temp.run('4 · vérification des heures demandée', $q$select ask_hours_check('00000000-0000-0000-0000-000000358c01', (date_trunc('month', current_date) - interval '1 month')::date)$q$);
reset role;
select pg_temp.ok('4 · le coach reçoit sa demande, pas le référent', (select count(*) filter (where c.user_id = '00000000-0000-0000-0000-000000358a02') = 1 and count(*) filter (where c.user_id = '00000000-0000-0000-0000-000000358a03') = 0
  from hours_confirms c join hours_checks k on k.id = c.check_id where k.club_id = '00000000-0000-0000-0000-000000358c01'));
-- 5. convocation : le référent est signalé
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-000000358a01');
insert into cv select convocation_data('00000000-0000-0000-0000-000000358d01');
select pg_temp.ok('5 · convocation : le référent de l''équipe, signalé', (select (d->'events'->0->'coach'->>'referent')::boolean from cv));
-- 6. passage de saison de l'équipe : il reste référent
select pg_temp.run('6 · nouvelle saison de l''équipe', $q$select renew_team('00000000-0000-0000-0000-000000358e01', '2099-2100')$q$);
reset role;
select pg_temp.ok('6 · référent dans la nouvelle équipe', (select bool_and(m.referent) and count(*) = 1 from memberships m join teams t on t.id = m.team_id where t.season = '2099-2100' and t.club_id = '00000000-0000-0000-0000-000000358c01' and m.role = 'coach'));
select pg_temp.ok('6 · fonctions d''aide fermées, droits gardés', has_function_privilege('authenticated', 'set_team_coach(uuid,uuid,boolean,boolean)', 'execute') and not has_function_privilege('anon', 'set_team_coach(uuid,uuid,boolean,boolean)', 'execute')
  and has_function_privilege('authenticated', 'club_roster(uuid)', 'execute') and not has_function_privilege('anon', 'club_teams(uuid)', 'execute'));
select pg_temp.ok('7 · version de la base 2.9.10', (select v->>'version' = '2.9.10' from app_meta where k = 'base_version'));

-- ménage
reset role;
delete from hours_confirms where check_id in (select id from hours_checks where club_id = '00000000-0000-0000-0000-000000358c01');
delete from hours_checks where club_id = '00000000-0000-0000-0000-000000358c01';
delete from events where club_id = '00000000-0000-0000-0000-000000358c01';
delete from player_parents where player_id in (select id from players where club_id = '00000000-0000-0000-0000-000000358c01');
delete from players where club_id = '00000000-0000-0000-0000-000000358c01';
delete from memberships where club_id = '00000000-0000-0000-0000-000000358c01';
delete from teams where club_id = '00000000-0000-0000-0000-000000358c01';
delete from action_log where club_id = '00000000-0000-0000-0000-000000358c01';
delete from clubs where id = '00000000-0000-0000-0000-000000358c01';
delete from profiles where id in (select id from auth.users where email like '%358@exemple.invalid');
delete from auth.users where email like '%358@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.10' as "RÉSULTAT" from r;
