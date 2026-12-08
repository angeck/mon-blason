-- mypocketclub · tests ciblés de la base pour la bêta 2.9.9 (n° 357 suite : réactions aux résultats de toutes les équipes du club)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_9_7.sql), puis psql -f tests/maj_2_9_7.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_7.sql
\i supabase/beta_2_9_9.sql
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
create temp table got(event_id uuid, emoji text, n int, mine boolean); grant all on got to authenticated;

-- Club A : P présidente, C coach de T1, S supporteur (tout le club), J joueur majeur de T2. Club B : X président (autre club).
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000297a1','pres297@exemple.invalid'),('00000000-0000-0000-0000-0000000297a2','coach297@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000297a3','supp297@exemple.invalid'),('00000000-0000-0000-0000-0000000297a4','joueur297@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000297b1','presb297@exemple.invalid');
insert into profiles(id, first_name, last_name)
  select id, 'Prénom' || right(id::text, 2), 'Essai' from auth.users where email like '%297@exemple.invalid'
  on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
insert into clubs(id, name, city) values ('00000000-0000-0000-0000-00000029c701', 'Club A 297', 'Villeun'), ('00000000-0000-0000-0000-00000029c702', 'Club B 297', 'Villedeux');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000029e701', '00000000-0000-0000-0000-00000029c701', 'U13 297', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000029e702', '00000000-0000-0000-0000-00000029c701', 'Seniors 297', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values
 ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-0000000297a1','president','active',null),
 ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-0000000297a2','coach','active','00000000-0000-0000-0000-00000029e701'),
 ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-0000000297a3','supporteur','active',null),
 ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-0000000297a4','joueur','active','00000000-0000-0000-0000-00000029e702'),
 ('00000000-0000-0000-0000-00000029c702','00000000-0000-0000-0000-0000000297b1','president','active',null);
-- E1 fête (tout le club), E2 match de T1 avec score, E3 match de T1 sans score, E4 entraînement de T1, E5 fête annulée,
-- E6 réunion (tout le club), E7 match de T2 avec score (équipe seule), E8 AG (tout le club)
insert into events(id, club_id, title, type, starts_at, audience, team_ids, scores, cancelled) values
 ('00000000-0000-0000-0000-0000002970e1','00000000-0000-0000-0000-00000029c701','Fête 297','Événement', now() + interval '3 days','club','{}',null,false),
 ('00000000-0000-0000-0000-0000002970e2','00000000-0000-0000-0000-00000029c701','Match 297 joué','Match', now() - interval '1 day','team',array['00000000-0000-0000-0000-00000029e701'::uuid],'[{"us":3,"them":1,"opponent":"Adversaire inventé"}]',false),
 ('00000000-0000-0000-0000-0000002970e3','00000000-0000-0000-0000-00000029c701','Match 297 à venir','Match', now() + interval '2 days','team',array['00000000-0000-0000-0000-00000029e701'::uuid],null,false),
 ('00000000-0000-0000-0000-0000002970e4','00000000-0000-0000-0000-00000029c701','Entraînement 297','Entraînement', now() + interval '1 day','team',array['00000000-0000-0000-0000-00000029e701'::uuid],null,false),
 ('00000000-0000-0000-0000-0000002970e5','00000000-0000-0000-0000-00000029c701','Fête annulée 297','Événement', now() + interval '4 days','club','{}',null,true),
 ('00000000-0000-0000-0000-0000002970e6','00000000-0000-0000-0000-00000029c701','Réunion 297','Réunion', now() + interval '5 days','club','{}',null,false),
 ('00000000-0000-0000-0000-0000002970e7','00000000-0000-0000-0000-00000029c701','Match seniors 297','Match', now() - interval '2 days','team',array['00000000-0000-0000-0000-00000029e702'::uuid],'[{"us":60,"them":58}]',false),
 ('00000000-0000-0000-0000-0000002970e8','00000000-0000-0000-0000-00000029c701','AG 297','AG', now() + interval '6 days','club','{}',null,false),
 ('00000000-0000-0000-0000-0000002970e9','00000000-0000-0000-0000-00000029c701','Repas des bénévoles 297','Événement', now() + interval '7 days','club','{}',null,false);
-- la fête et l'AG sont ouvertes aux supporteurs ; le repas des bénévoles non
update events set with_supporters = true where id in ('00000000-0000-0000-0000-0000002970e1','00000000-0000-0000-0000-0000002970e8');


select pg_temp.ok('0 · aide event_reaction_sees fermée', not has_function_privilege('authenticated', 'event_reaction_sees(uuid)', 'execute'));
set role authenticated;
-- 1. le supporteur (membre du club, pas de l'équipe) réagit au résultat d'une autre équipe
select pg_temp.as_('00000000-0000-0000-0000-0000000297a3');
select pg_temp.run('1 · le supporteur réagit au match joué de U13 (pas son équipe)', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '👏')$q$);
select pg_temp.run('1 · et au match des Seniors', $q$select event_react('00000000-0000-0000-0000-0000002970e7', '💪')$q$);
select pg_temp.err('1 · toujours rien sur un match sans score', $q$select event_react('00000000-0000-0000-0000-0000002970e3', '👍')$q$);
select pg_temp.err('1 · ni sur l''entraînement d''une autre équipe', $q$select event_react('00000000-0000-0000-0000-0000002970e4', '👍')$q$);
select pg_temp.err('1 · ni sur un rendez-vous du club sans les supporteurs', $q$select event_react('00000000-0000-0000-0000-0000002970e9', '👍')$q$);
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e2','00000000-0000-0000-0000-0000002970e7']::uuid[]);
select pg_temp.ok('1 · il lit les nombres des deux matchs, sa réaction surlignée', (select count(*) = 2 and bool_and(mine and n = 1) from got));
delete from got;
select pg_temp.as_('00000000-0000-0000-0000-0000000297a4');
select pg_temp.run('1 · le joueur des Seniors réagit au match des U13', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '👏')$q$);
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e2']::uuid[]);
select pg_temp.ok('1 · groupés : 👏 2 sur le match des U13', (select n = 2 and mine from got where emoji = '👏'));
delete from got;
-- 2. un autre club : rien
select pg_temp.as_('00000000-0000-0000-0000-0000000297b1');
select pg_temp.err('2 · le président d''un autre club ne réagit pas au match', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '👍')$q$);
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e2']::uuid[]);
select pg_temp.ok('2 · ni ne lit les nombres', not exists(select 1 from got));
delete from got;
select pg_temp.as_(null);
select pg_temp.err('2 · sans compte : refusé', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '👍')$q$);
-- 3. membre suspendu ou parti : plus rien
reset role;
delete from memberships where user_id = '00000000-0000-0000-0000-0000000297a3';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000297a3');
select pg_temp.err('3 · un supporteur parti du club ne réagit plus', $q$select event_react('00000000-0000-0000-0000-0000002970e7', '👍')$q$);
reset role;
select pg_temp.ok('3 · version de la base 2.9.9', (select v->>'version' = '2.9.9' from app_meta where k = 'base_version'));

-- ménage
reset role;
delete from events where club_id in ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-00000029c702');
delete from memberships where club_id in ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-00000029c702');
delete from teams where club_id in ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-00000029c702');
delete from clubs where id in ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-00000029c702');
delete from profiles where id in (select id from auth.users where email like '%297@exemple.invalid');
delete from auth.users where email like '%297@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.9' as "RÉSULTAT" from r;
