-- mypocketclub · tests ciblés de la base pour la bêta 2.9.7 (n° 356 : réactions sur les rendez-vous du club et les résultats)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_9_7.sql), puis psql -f tests/maj_2_9_7.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_7.sql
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

-- 0. la table est fermée
select pg_temp.ok('0 · table event_reactions sans accès direct pour les comptes', not has_table_privilege('authenticated', 'event_reactions', 'select') and not has_table_privilege('authenticated', 'event_reactions', 'insert'));
select pg_temp.ok('0 · aide event_reactable fermée', not has_function_privilege('authenticated', 'event_reactable(uuid)', 'execute'));
select pg_temp.ok('0 · lecture et réaction ouvertes aux comptes, pas aux visiteurs',
  has_function_privilege('authenticated', 'event_react(uuid,text)', 'execute') and not has_function_privilege('anon', 'event_react(uuid,text)', 'execute')
  and has_function_privilege('authenticated', 'event_reactions_read(uuid[])', 'execute') and not has_function_privilege('anon', 'event_reactions_read(uuid[])', 'execute'));

set role authenticated;
-- 1. qui peut réagir, et sur quoi
select pg_temp.as_('00000000-0000-0000-0000-0000000297a3');
select pg_temp.run('1 · le supporteur réagit à la fête du club', $q$select event_react('00000000-0000-0000-0000-0000002970e1', '👏')$q$);
select pg_temp.run('1 · il réagit à l''AG', $q$select event_react('00000000-0000-0000-0000-0000002970e8', '👍')$q$);
select pg_temp.err('1 · un rendez-vous du club sans les supporteurs : le supporteur ne réagit pas', $q$select event_react('00000000-0000-0000-0000-0000002970e9', '👍')$q$);
select pg_temp.err('1 · pas de réaction sur une réunion', $q$select event_react('00000000-0000-0000-0000-0000002970e6', '👍')$q$);
select pg_temp.err('1 · pas de réaction sur une fête annulée', $q$select event_react('00000000-0000-0000-0000-0000002970e5', '👍')$q$);
select pg_temp.err('1 · le supporteur ne voit pas le match d''équipe : refusé', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '👍')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000297a2');
select pg_temp.run('1 · le coach réagit au match joué', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '💪')$q$);
select pg_temp.err('1 · pas de réaction sur un match sans score', $q$select event_react('00000000-0000-0000-0000-0000002970e3', '💪')$q$);
select pg_temp.err('1 · pas de réaction sur un entraînement', $q$select event_react('00000000-0000-0000-0000-0000002970e4', '💪')$q$);
select pg_temp.err('1 · smiley hors liste refusé', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '👎')$q$);
select pg_temp.err('1 · texte libre refusé', $q$select event_react('00000000-0000-0000-0000-0000002970e2', 'bof')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000297a1');
select pg_temp.run('1 · la présidente réagit au match (❤️)', $q$select event_react('00000000-0000-0000-0000-0000002970e2', '❤️')$q$);
select pg_temp.run('1 · la présidente réagit à la fête (👏)', $q$select event_react('00000000-0000-0000-0000-0000002970e1', '👏')$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000297b1');
select pg_temp.err('1 · le président d''un autre club ne réagit pas', $q$select event_react('00000000-0000-0000-0000-0000002970e1', '👍')$q$);
select pg_temp.as_(null);
select pg_temp.err('1 · sans compte : refusé', $q$select event_react('00000000-0000-0000-0000-0000002970e1', '👍')$q$);

-- 2. lecture : nombres groupés, ma réaction, jamais les noms
select pg_temp.as_('00000000-0000-0000-0000-0000000297a1');
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e1','00000000-0000-0000-0000-0000002970e2','00000000-0000-0000-0000-0000002970e8']::uuid[]);
select pg_temp.ok('2 · fête : 👏 compte 2, et c''est ma réaction', (select n = 2 and mine from got where event_id = '00000000-0000-0000-0000-0000002970e1' and emoji = '👏'));
select pg_temp.ok('2 · match : 💪 1 (pas à moi) et ❤️ 1 (à moi)', (select count(*) = 2 and bool_and((emoji = '💪' and n = 1 and not mine) or (emoji = '❤️' and n = 1 and mine)) from got where event_id = '00000000-0000-0000-0000-0000002970e2'));
select pg_temp.ok('2 · la lecture ne rend que 4 colonnes (rendez-vous, smiley, nombre, à moi) : aucun nom',
  (select count(*) = 4 from information_schema.routines rt join information_schema.parameters pa on pa.specific_name = rt.specific_name where rt.routine_name = 'event_reactions_read' and pa.parameter_mode = 'OUT'));
delete from got;
select pg_temp.as_('00000000-0000-0000-0000-0000000297a3');
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e1','00000000-0000-0000-0000-0000002970e2']::uuid[]);
select pg_temp.ok('2 · le supporteur ne lit rien du match qu''il ne voit pas', not exists(select 1 from got where event_id = '00000000-0000-0000-0000-0000002970e2'));
select pg_temp.ok('2 · il lit les nombres de la fête', (select n = 2 and mine from got where event_id = '00000000-0000-0000-0000-0000002970e1'));
delete from got;
select pg_temp.as_('00000000-0000-0000-0000-0000000297b1');
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e1']::uuid[]);
select pg_temp.ok('2 · un autre club ne lit rien', not exists(select 1 from got));
delete from got;
select pg_temp.as_('00000000-0000-0000-0000-0000000297a3');
select pg_temp.err('2 · le supporteur ne lit pas la table directement', $q$select count(*) from event_reactions$q$);
select pg_temp.err('2 · ni n''écrit dedans', $q$insert into event_reactions(event_id, user_id, emoji) values ('00000000-0000-0000-0000-0000002970e1', '00000000-0000-0000-0000-0000000297a3', '👍')$q$);
select pg_temp.err('2 · plus de 500 rendez-vous d''un coup : refusé', $q$select * from event_reactions_read((select array_agg(gen_random_uuid()) from generate_series(1, 501)))$q$);

-- 3. un smiley par personne : changer, retirer
select pg_temp.as_('00000000-0000-0000-0000-0000000297a3');
select pg_temp.run('3 · le supporteur change 👏 pour ❤️ sur la fête', $q$select event_react('00000000-0000-0000-0000-0000002970e1', '❤️')$q$);
insert into got select * from event_react('00000000-0000-0000-0000-0000002970e1', '❤️');
select pg_temp.ok('3 · la réponse rend les nombres : 👏 1, ❤️ 1 (à moi)', (select count(*) = 2 and bool_and((emoji = '👏' and n = 1 and not mine) or (emoji = '❤️' and n = 1 and mine)) from got));
delete from got;
select pg_temp.run('3 · il retire sa réaction (vide)', $q$select event_react('00000000-0000-0000-0000-0000002970e1', null)$q$);
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e1']::uuid[]);
select pg_temp.ok('3 · retirée : il ne reste que 👏 1', (select count(*) = 1 and bool_and(emoji = '👏' and n = 1 and not mine) from got));
delete from got;

-- 4. le joueur majeur voit le match de son équipe ; score retiré ou rendez-vous annulé : plus rien ne se lit
select pg_temp.as_('00000000-0000-0000-0000-0000000297a4');
select pg_temp.run('4 · le joueur réagit au match de son équipe', $q$select event_react('00000000-0000-0000-0000-0000002970e7', '🤞')$q$);
select pg_temp.run('4 · 😭 accepté (consoler après une défaite)', $q$select event_react('00000000-0000-0000-0000-0000002970e7', '😭')$q$);
reset role;
update events set cancelled = true where id = '00000000-0000-0000-0000-0000002970e7';
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000297a4');
insert into got select * from event_reactions_read(array['00000000-0000-0000-0000-0000002970e7']::uuid[]);
select pg_temp.ok('4 · rendez-vous annulé : réactions plus lues', not exists(select 1 from got));
select pg_temp.err('4 · ni modifiables', $q$select event_react('00000000-0000-0000-0000-0000002970e7', '👍')$q$);
delete from got;

-- 5. effacées avec le rendez-vous ou le compte
reset role;
delete from events where id = '00000000-0000-0000-0000-0000002970e7';
select pg_temp.ok('5 · rendez-vous supprimé : ses réactions aussi', not exists(select 1 from event_reactions where event_id = '00000000-0000-0000-0000-0000002970e7'));
delete from memberships where user_id = '00000000-0000-0000-0000-0000000297a2';
delete from auth.users where id = '00000000-0000-0000-0000-0000000297a2';
select pg_temp.ok('5 · compte supprimé : ses réactions aussi', not exists(select 1 from event_reactions where user_id = '00000000-0000-0000-0000-0000000297a2'));
select pg_temp.ok('5 · version de la base 2.9.7', (select v->>'version' = '2.9.7' from app_meta where k = 'base_version'));
\i supabase/beta_2_9_7.sql
select pg_temp.ok('5 · script rejouable sans perte', (select count(*) = 3 from event_reactions er join events e on e.id = er.event_id where e.club_id = '00000000-0000-0000-0000-00000029c701'));

-- ménage
reset role;
delete from events where club_id in ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-00000029c702');
delete from clubs where id in ('00000000-0000-0000-0000-00000029c701','00000000-0000-0000-0000-00000029c702');
delete from profiles where id in (select id from auth.users where email like '%297@exemple.invalid');
delete from auth.users where email like '%297@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.7' as "RÉSULTAT" from r;
