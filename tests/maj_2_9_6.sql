-- mypocketclub · tests ciblés de la base pour la bêta 2.9.6 (créneaux d'entraînement saisis par le bureau)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_9_6.sql), puis psql -f tests/maj_2_9_6.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_6.sql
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

-- Club A : P présidente, VP vice-président, DT directeur technique, SE secrétaire, C coach de T1. Club B : partenaire (entente acceptée pour T1), OP président.
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000296a1','pres296@exemple.invalid'),('00000000-0000-0000-0000-0000000296a2','vp296@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000296a3','dt296@exemple.invalid'),('00000000-0000-0000-0000-0000000296a4','secr296@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000296a5','coach296@exemple.invalid'),('00000000-0000-0000-0000-0000000296b1','presb296@exemple.invalid');
insert into profiles(id, first_name, last_name)
  select id, 'Prénom' || right(id::text, 2), 'Essai' from auth.users where email like '%296@exemple.invalid'
  on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
insert into clubs(id, name, city) values ('00000000-0000-0000-0000-00000029c601', 'Club A 296', 'Villeun'), ('00000000-0000-0000-0000-00000029c602', 'Club B 296', 'Villedeux');
insert into teams(id, club_id, name, season, state, slots) values
 ('00000000-0000-0000-0000-00000029e601', '00000000-0000-0000-0000-00000029c601', 'U13 296', season_label(now()), 'Visible', 'Mercredi 14 h, gymnase ancien texte'),
 ('00000000-0000-0000-0000-00000029e602', '00000000-0000-0000-0000-00000029c601', 'U15 296', season_label(now()), 'Visible', '');
update teams set partner_club_id = '00000000-0000-0000-0000-00000029c602', partner_state = 'acceptee' where id = '00000000-0000-0000-0000-00000029e601';
insert into club_gyms(id, club_id, name) values ('00000000-0000-0000-0000-00000029a601', '00000000-0000-0000-0000-00000029c601', 'Gymnase Essai Nord'), ('00000000-0000-0000-0000-00000029a602', '00000000-0000-0000-0000-00000029c602', 'Salle Essai Partenaire');
insert into clubs(id, name, city) values ('00000000-0000-0000-0000-00000029c603', 'Club C 296', 'Villetrois');
insert into club_gyms(id, club_id, name) values ('00000000-0000-0000-0000-00000029a603', '00000000-0000-0000-0000-00000029c603', 'Gymnase Essai Autre club');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-0000000296a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-0000000296a2','bureau','active',null,'Vice-président'),
 ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-0000000296a3','bureau','active',null,'Directeur technique'),
 ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-0000000296a4','bureau','active',null,'Secrétaire'),
 ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-0000000296a5','coach','active','00000000-0000-0000-0000-00000029e601',null),
 ('00000000-0000-0000-0000-00000029c602','00000000-0000-0000-0000-0000000296b1','president','active',null,null);
insert into club_vitrines(club_id, slug, enabled, season) values ('00000000-0000-0000-0000-00000029c601', 'club-a-296-essai', true, season_label(now())) on conflict (club_id) do update set enabled = true, season = excluded.season;
-- un entraînement dans l'agenda pour chaque équipe (le lundi qui vient, 18 h)
insert into events(club_id, title, type, starts_at, duration_min, team_ids, audience, place) values
 ('00000000-0000-0000-0000-00000029c601', 'Entraînement agenda T1', 'Entraînement', date_trunc('week', now()) + interval '7 days 18 hours', 90, array['00000000-0000-0000-0000-00000029e601'::uuid], 'team', 'Gymnase Agenda, rue'),
 ('00000000-0000-0000-0000-00000029c601', 'Entraînement agenda T2', 'Entraînement', date_trunc('week', now()) + interval '7 days 19 hours', 60, array['00000000-0000-0000-0000-00000029e602'::uuid], 'team', 'Gymnase Agenda, rue');

-- 0. la nouvelle colonne
select pg_temp.ok('0 · colonne train_slots vide par défaut', (select train_slots = '[]'::jsonb from teams where id = '00000000-0000-0000-0000-00000029e601'));
select pg_temp.ok('0 · vitrine avant saisie : les entraînements de l''agenda (2 équipes)',
  (select jsonb_array_length(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') = 2));

set role authenticated;
-- 1. qui peut saisir
select pg_temp.as_('00000000-0000-0000-0000-0000000296a5');
select pg_temp.err('1 · le coach ne saisit pas les créneaux (fonction)', $q$select team_slots_save('00000000-0000-0000-0000-00000029e601', '[{"day":1,"start":"18:00","end":"19:30"}]')$q$);
select pg_temp.err('1 · le coach ne change pas la colonne directement', $q$update teams set train_slots = '[{"day":1,"start":"18:00","end":"19:30"}]' where id = '00000000-0000-0000-0000-00000029e601'$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000296a4');
select pg_temp.err('1 · la secrétaire ne saisit pas les créneaux', $q$select team_slots_save('00000000-0000-0000-0000-00000029e601', '[]')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000296b1');
select pg_temp.err('1 · le président du club partenaire ne saisit pas', $q$select team_slots_save('00000000-0000-0000-0000-00000029e601', '[]')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000296a2');
select pg_temp.run('1 · le vice-président saisit', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[{"day":3,"start":"17:00","end":"18:30","gym":"00000000-0000-0000-0000-00000029a601"}]')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000296a3');
select pg_temp.run('1 · le directeur technique saisit (gymnase du club et du partenaire)', $q$select team_slots_save('00000000-0000-0000-0000-00000029e601', '[{"day":5,"start":"18:00","end":"19:30","gym":"00000000-0000-0000-0000-00000029a602"},{"day":2,"start":"18:00","end":"19:30","gym":"00000000-0000-0000-0000-00000029a601"},{"day":6,"start":"10:00","end":"11:00"}]')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000296a1');
select pg_temp.err('1 · le président lui-même ne contourne pas la fonction', $q$update teams set train_slots = '[]' where id = '00000000-0000-0000-0000-00000029e601'$q$);

-- 2. contrôles des valeurs
select pg_temp.err('2 · jour hors 1–7 refusé', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[{"day":8,"start":"17:00","end":"18:00"}]')$q$);
select pg_temp.err('2 · heure illisible refusée', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[{"day":1,"start":"25:00","end":"26:00"}]')$q$);
select pg_temp.err('2 · fin avant début refusée', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[{"day":1,"start":"19:00","end":"18:00"}]')$q$);
select pg_temp.err('2 · gymnase d''un autre club refusé', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[{"day":1,"start":"17:00","end":"18:00","gym":"00000000-0000-0000-0000-00000029a603"}]')$q$);
select pg_temp.err('2 · gymnase du partenaire refusé sans entente', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[{"day":1,"start":"17:00","end":"18:00","gym":"00000000-0000-0000-0000-00000029a602"}]')$q$);
select pg_temp.err('2 · plus de 14 créneaux refusés', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', (select jsonb_agg(jsonb_build_object('day', 1, 'start', '17:00', 'end', '18:00')) from generate_series(1, 15)))$q$);
select pg_temp.err('2 · pas un tableau refusé', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '{"day":1}')$q$);
reset role;
select pg_temp.ok('2 · T2 inchangée après les refus', (select train_slots->0->>'day' = '3' and jsonb_array_length(train_slots) = 1 from teams where id = '00000000-0000-0000-0000-00000029e602'));
select pg_temp.ok('2 · créneaux triés par jour et nom du gymnase gardé', (select train_slots->0->>'day' = '2' and train_slots->0->>'gym_name' = 'Gymnase Essai Nord' and train_slots->2->>'gym_name' is null from teams where id = '00000000-0000-0000-0000-00000029e601'));

-- 3. vitrine et onglet Club
select pg_temp.ok('3 · la vitrine montre les créneaux du bureau (3 + 1), plus ceux de l''agenda',
  (select jsonb_array_length(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') = 4));
select pg_temp.ok('3 · durée calculée (90 min) et nom du gymnase partenaire',
  (select bool_or((x->>'min')::int = 90 and x->>'gym' = 'Salle Essai Partenaire') from jsonb_array_elements(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') x));
update club_gyms set name = 'Gymnase Essai Nord rénové' where id = '00000000-0000-0000-0000-00000029a601';
select pg_temp.ok('3 · un gymnase renommé suit sur la vitrine',
  (select bool_or(x->>'gym' = 'Gymnase Essai Nord rénové') from jsonb_array_elements(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') x));
select pg_temp.ok('3 · plus aucun entraînement de l''agenda quand toutes les équipes ont des créneaux',
  (select not bool_or(x->>'gym' = 'Gymnase Agenda') from jsonb_array_elements(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') x));
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000296a2');
select pg_temp.run('3 · le vice-président vide les créneaux de T2', $q$select team_slots_save('00000000-0000-0000-0000-00000029e602', '[]')$q$);
reset role;
select pg_temp.ok('3 · équipe sans créneaux : retour aux entraînements de l''agenda',
  (select count(*) filter (where x->>'gym' = 'Gymnase Agenda') = 1 and count(*) = 4 from jsonb_array_elements(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') x));
update club_vitrines set slots_hidden = array['00000000-0000-0000-0000-00000029e601'::uuid] where club_id = '00000000-0000-0000-0000-00000029c601';
select pg_temp.ok('3 · équipe masquée sur la vitrine : ses créneaux n''y sont plus',
  (select not bool_or(x->>'team' = '00000000-0000-0000-0000-00000029e601') from jsonb_array_elements(vitrine_payload_base('00000000-0000-0000-0000-00000029c601', false)->'slots') x));
update club_vitrines set slots_hidden = '{}' where club_id = '00000000-0000-0000-0000-00000029c601';

-- 4. ancien texte gardé, reconduction
select pg_temp.ok('4 · l''ancien texte libre est gardé', (select slots = 'Mercredi 14 h, gymnase ancien texte' from teams where id = '00000000-0000-0000-0000-00000029e601'));
insert into teams(id, club_id, name, season, train_slots) values ('00000000-0000-0000-0000-00000029e603', '00000000-0000-0000-0000-00000029c601', 'Neuve 296', season_label(now()), '[{"day":1}]');
select pg_temp.ok('4 · une nouvelle équipe part sans créneaux même si on en envoie', (select train_slots = '[]'::jsonb from teams where id = '00000000-0000-0000-0000-00000029e603'));
create temp table nt(id uuid); grant all on nt to authenticated;
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000296a1');
select pg_temp.run('4 · le président reconduit l''équipe', $q$insert into nt select renew_team('00000000-0000-0000-0000-00000029e601', season_label(now() + interval '1 year'))$q$);
reset role;
select pg_temp.ok('4 · reconduite, l''équipe garde ses créneaux', (select t.train_slots->0->>'start' = '18:00' and jsonb_array_length(t.train_slots) = 3 from teams t join nt on nt.id = t.id));
select pg_temp.ok('4 · version de la base 2.9.6', (select v->>'version' = '2.9.6' from app_meta where k = 'base_version'));

-- ménage
reset role;
delete from events where club_id in ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-00000029c602');
delete from club_vitrines where club_id = '00000000-0000-0000-0000-00000029c601';
delete from clubs where id in ('00000000-0000-0000-0000-00000029c601','00000000-0000-0000-0000-00000029c602','00000000-0000-0000-0000-00000029c603');
delete from profiles where id in (select id from auth.users where email like '%296@exemple.invalid');
delete from auth.users where email like '%296@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.6' as "RÉSULTAT" from r;
