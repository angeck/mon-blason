-- mypocketclub · tests ciblés de la base pour la bêta 2.3.0 (n° 345 : rendre public un rendez-vous, vitrine du club)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_3_0.sql), puis psql -f tests/maj_2_3_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select on storage.objects to anon;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

-- Club avec vitrine en ligne : a1 présidente, a2 coach U17, a3 parent U17, a4 coach U15 ; un second club sans vitrine (a5 président)
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000430a1','pres230@exemple.invalid'),('00000000-0000-0000-0000-0000000430a2','coach230@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000430a3','parent230@exemple.invalid'),('00000000-0000-0000-0000-0000000430a4','coach15@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000430a5','pres2@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000043c001', 'Club Imaginaire 230'), ('00000000-0000-0000-0000-00000043c002', 'Club Sans Vitrine');
insert into club_vitrines(club_id, slug, enabled) values ('00000000-0000-0000-0000-00000043c001', 'club-imaginaire-230', true), ('00000000-0000-0000-0000-00000043c002', 'club-sans-vitrine', false);
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000043e001','00000000-0000-0000-0000-00000043c001','U17 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000043e002','00000000-0000-0000-0000-00000043c001','U15 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000043e003','00000000-0000-0000-0000-00000043c002','Seniors', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values
 ('00000000-0000-0000-0000-00000043c001','00000000-0000-0000-0000-0000000430a1','president','active',null),
 ('00000000-0000-0000-0000-00000043c001','00000000-0000-0000-0000-0000000430a2','coach','active','00000000-0000-0000-0000-00000043e001'),
 ('00000000-0000-0000-0000-00000043c001','00000000-0000-0000-0000-0000000430a3','parent','active','00000000-0000-0000-0000-00000043e001'),
 ('00000000-0000-0000-0000-00000043c001','00000000-0000-0000-0000-0000000430a4','coach','active','00000000-0000-0000-0000-00000043e002'),
 ('00000000-0000-0000-0000-00000043c002','00000000-0000-0000-0000-0000000430a5','president','active',null);
insert into events(id, club_id, type, title, starts_at, audience, team_ids, people, place, opponents, at_home, created_by, image_path) values
 ('00000000-0000-0000-0000-0000004300e1','00000000-0000-0000-0000-00000043c001','Match','Match U17', now() + interval '3 days','team', array['00000000-0000-0000-0000-00000043e001'::uuid], '{}', 'Gymnase du Lac, 2 rue Inventée', 'AS Exemple', false, '00000000-0000-0000-0000-0000000430a2', null),
 ('00000000-0000-0000-0000-0000004300e2','00000000-0000-0000-0000-00000043c001','Événement','Fête du club', now() + interval '10 days','club', '{}', '{}', 'Club-house', '', true, '00000000-0000-0000-0000-0000000430a1', '00000000-0000-0000-0000-00000043c001/00000000-0000-0000-0000-0000004300e2/affiche01.jpg'),
 ('00000000-0000-0000-0000-0000004300e3','00000000-0000-0000-0000-00000043c001','Entraînement','Entraînement U17', now() + interval '2 days','team', array['00000000-0000-0000-0000-00000043e001'::uuid], '{}', 'Gymnase', '', true, '00000000-0000-0000-0000-0000000430a2', null),
 ('00000000-0000-0000-0000-0000004300e4','00000000-0000-0000-0000-00000043c001','Réunion','Réunion à deux', now() + interval '5 days','people', '{}', array['00000000-0000-0000-0000-0000000430a2'::uuid], '', '', true, '00000000-0000-0000-0000-0000000430a1', null),
 ('00000000-0000-0000-0000-0000004300e5','00000000-0000-0000-0000-00000043c001','Match','Match U15', now() + interval '4 days','team', array['00000000-0000-0000-0000-00000043e002'::uuid], '{}', 'Gymnase', 'US Modèle', true, '00000000-0000-0000-0000-0000000430a4', null),
 ('00000000-0000-0000-0000-0000004300e6','00000000-0000-0000-0000-00000043c002','Match','Match Seniors', now() + interval '4 days','team', array['00000000-0000-0000-0000-00000043e003'::uuid], '{}', 'Salle', 'US Modèle', true, '00000000-0000-0000-0000-0000000430a5', null),
 ('00000000-0000-0000-0000-0000004300e7','00000000-0000-0000-0000-00000043c001','Tournoi','Tournoi passé', now() - interval '3 days','club', '{}', '{}', 'Gymnase', '', true, '00000000-0000-0000-0000-0000000430a1', '00000000-0000-0000-0000-00000043c001/00000000-0000-0000-0000-0000004300e7/affiche02.jpg');
insert into storage.objects(bucket_id, name) values
 ('event-images','00000000-0000-0000-0000-00000043c001/00000000-0000-0000-0000-0000004300e2/affiche01.jpg'),
 ('event-images','00000000-0000-0000-0000-00000043c001/00000000-0000-0000-0000-0000004300e7/affiche02.jpg');

set role authenticated;
-- par défaut : rien n'est public
select pg_temp.as_('00000000-0000-0000-0000-0000000430a2');
select pg_temp.ok('Défaut · un rendez-vous n''est pas public', not (select is_public from events where id = '00000000-0000-0000-0000-0000004300e1'));
-- le coach rend public le match de son équipe
update events set is_public = true where id = '00000000-0000-0000-0000-0000004300e1';
select pg_temp.ok('Coach · il rend public le match de son équipe (qui et quand notés)',
  (select is_public and public_by = '00000000-0000-0000-0000-0000000430a2' and public_at is not null from events where id = '00000000-0000-0000-0000-0000004300e1'));
update events set is_public = true where id = '00000000-0000-0000-0000-0000004300e5';
reset role;
select pg_temp.ok('Coach · il ne rend pas public le match d''une autre équipe', not (select is_public from events where id = '00000000-0000-0000-0000-0000004300e5'));
set role authenticated;
select pg_temp.err('Entraînement · jamais public', $$update events set is_public = true where id = '00000000-0000-0000-0000-0000004300e3'$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000430a3');
update events set is_public = false where id = '00000000-0000-0000-0000-0000004300e1';
select pg_temp.ok('Parent · il ne retire pas la publication', (select is_public from events where id = '00000000-0000-0000-0000-0000004300e1'));
select pg_temp.as_('00000000-0000-0000-0000-0000000430a1');
select pg_temp.err('Personnes choisies · jamais public', $$update events set is_public = true where id = '00000000-0000-0000-0000-0000004300e4'$$);
update events set is_public = true, public_consent_image = image_path where id in ('00000000-0000-0000-0000-0000004300e2', '00000000-0000-0000-0000-0000004300e7'); -- 2.9.13 · n° 361 : accord pour l'affiche
select pg_temp.ok('Présidente · elle rend publics la fête et le tournoi', (select count(*) from events where is_public and id in ('00000000-0000-0000-0000-0000004300e2','00000000-0000-0000-0000-0000004300e7')) = 2);
select pg_temp.err('Type · un rendez-vous public ne devient pas un entraînement', $$update events set type = 'Entraînement' where id = '00000000-0000-0000-0000-0000004300e2'$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000430a5');
select pg_temp.err('Vitrine · pas en ligne : rien ne devient public', $$update events set is_public = true where id = '00000000-0000-0000-0000-0000004300e6'$$);
reset role;

-- la vitrine publique (visiteur sans compte)
set role anon;
select pg_temp.as_(null);
select vitrine_public('club-imaginaire-230') as v \gset
select pg_temp.ok('Vitrine · le visiteur voit les rendez-vous publics à venir (match, fête)',
  (select count(*) from jsonb_array_elements((:'v')::jsonb->'events')) = 2);
select pg_temp.ok('Vitrine · le tournoi passé n''y est plus', not ((:'v')::jsonb->'events')::text like '%Tournoi passé%');
select pg_temp.ok('Vitrine · le lieu d''un match à l''extérieur rendu public est montré', ((:'v')::jsonb->'events')::text like '%Gymnase du Lac%');
select pg_temp.ok('Vitrine · le match U15 non public n''y est pas', not ((:'v')::jsonb->'events')::text like '%Match U15%');
select pg_temp.ok('Vitrine · ni qui vient, ni noms, ni discussion', not ((:'v')::jsonb->'events')::text ~ '(responses|created_by|public_by|group)');
select pg_temp.ok('Affiche · le visiteur lit l''affiche d''un rendez-vous public',
  exists(select 1 from storage.objects where name = '00000000-0000-0000-0000-00000043c001/00000000-0000-0000-0000-0000004300e2/affiche01.jpg'));
select pg_temp.ok('Affiche · pas celle d''un rendez-vous passé', not exists(select 1 from storage.objects where name like '%affiche02.jpg'));
reset role;

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000430a1');
update events set is_public = false where id = '00000000-0000-0000-0000-0000004300e1';
select pg_temp.ok('Présidente · elle retire le match du coach de la vitrine (qui et quand effacés)',
  (select not is_public and public_by is null and public_at is null from events where id = '00000000-0000-0000-0000-0000004300e1'));
update events set cancelled = true where id = '00000000-0000-0000-0000-0000004300e2';
reset role;
set role anon;
select pg_temp.ok('Annulé · un rendez-vous annulé quitte la vitrine et son affiche n''est plus lisible',
  jsonb_array_length(vitrine_public('club-imaginaire-230')->'events') = 0 and not exists(select 1 from storage.objects where name like '%affiche01.jpg'));
reset role;
select pg_temp.ok('Droits · les fonctions internes sont fermées aux comptes',
  not has_function_privilege('authenticated', 'vitrine_public_events(uuid)', 'execute') and not has_function_privilege('anon', 'vitrine_payload_base(uuid, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'events_public_guard()', 'execute'));

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.3.0' as "RÉSULTAT" from r;
