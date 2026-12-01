-- mypocketclub · tests ciblés de la base pour la bêta 1.11.0 (vitrine dans les onglets Club et Équipe, matchs à l'extérieur)
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql (qui contient beta_1_11_0.sql), puis psql -f tests/maj_1_11_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000001a1','pres111@exemple.invalid'),('00000000-0000-0000-0000-0000000001a4','parent111@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000001a6','dehors111@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000001c001', 'Club Imaginaire 111'), ('00000000-0000-0000-0000-00000001c002', 'Autre Club 111');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000001e001','00000000-0000-0000-0000-00000001c001','U13 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000001e002','00000000-0000-0000-0000-00000001c001','U15 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values
 ('00000000-0000-0000-0000-00000001c001','00000000-0000-0000-0000-0000000001a1','president','active',null),
 ('00000000-0000-0000-0000-00000001c001','00000000-0000-0000-0000-0000000001a4','parent','active','00000000-0000-0000-0000-00000001e001'),
 ('00000000-0000-0000-0000-00000001c002','00000000-0000-0000-0000-0000000001a6','parent','active',null);
insert into club_vitrines(club_id, enabled, slug) values ('00000000-0000-0000-0000-00000001c001', false, 'club-imaginaire-111');
insert into events(club_id, audience, team_ids, type, title, starts_at, place, opponents, at_home) values
 ('00000000-0000-0000-0000-00000001c001','team','{00000000-0000-0000-0000-00000001e001}','Match','Match dom', now() + interval '5 days', 'Gymnase Inventé, 1 rue Fictive', 'Équipe A', true),
 ('00000000-0000-0000-0000-00000001c001','team','{00000000-0000-0000-0000-00000001e001}','Match','Match ext', now() + interval '12 days', 'Salle Adverse, 9 rue Ailleurs', 'Équipe B', false),
 ('00000000-0000-0000-0000-00000001c001','team','{00000000-0000-0000-0000-00000001e002}','Match','Match U15', now() + interval '40 days', 'Salle Loin', 'Équipe C', false);

set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000001a4');
select pg_temp.ok('A · un parent lit la vitrine de son club dans l''application, même si la page publique n''est pas activée',
  (select vitrine_member('00000000-0000-0000-0000-00000001c001')->'club'->>'name') = 'Club Imaginaire 111');
select pg_temp.ok('A · « vitrine active » ne règle que la page publique : la page publique reste fermée pour ce parent',
  vitrine_public('club-imaginaire-111') is null);
select pg_temp.ok('A · la vitrine de l''application rend les deux équipes', jsonb_array_length(vitrine_member('00000000-0000-0000-0000-00000001c001')->'teams') = 2);
select pg_temp.ok('B · calendrier de l''équipe : le match à l''extérieur est là', exists (select 1 from jsonb_array_elements(vitrine_member('00000000-0000-0000-0000-00000001c001')->'team_matches') m where m->>'opponents' = 'Équipe B' and (m->>'home')::boolean = false));
select pg_temp.ok('B · match à l''extérieur : jamais le lieu', not exists (select 1 from jsonb_array_elements(vitrine_member('00000000-0000-0000-0000-00000001c001')->'team_matches') m where m->>'opponents' = 'Équipe B' and m->>'gym' is not null));
select pg_temp.ok('B · match à domicile : le gymnase (sans l''adresse)', exists (select 1 from jsonb_array_elements(vitrine_member('00000000-0000-0000-0000-00000001c001')->'team_matches') m where m->>'gym' = 'Gymnase Inventé'));
select pg_temp.ok('B · chaque match dit ses équipes (team_ids)', (select bool_and(jsonb_array_length(m->'team_ids') > 0) from jsonb_array_elements(vitrine_member('00000000-0000-0000-0000-00000001c001')->'team_matches') m));
select pg_temp.ok('B · page du club : seulement les matchs à domicile (comme avant)', (select bool_and((m->>'home')::boolean) from jsonb_array_elements(vitrine_member('00000000-0000-0000-0000-00000001c001')->'matches') m)
  and jsonb_array_length(vitrine_member('00000000-0000-0000-0000-00000001c001')->'matches') = 1);
select pg_temp.ok('B · rien sur les joueurs : pas de nom dans la vitrine', vitrine_member('00000000-0000-0000-0000-00000001c001')::text not like '%first_name%');
select pg_temp.ok('E · n° 323 : la liste des contacts du club répond (plus d''erreur « user_id » ambigu)', (select count(*) from club_contacts_list('00000000-0000-0000-0000-00000001c001')) >= 1);
select pg_temp.as_('00000000-0000-0000-0000-0000000001a6');
select pg_temp.err('C · un membre d''un autre club ne lit pas cette vitrine', $$select vitrine_member('00000000-0000-0000-0000-00000001c001')$$);
select pg_temp.as_(null);
select pg_temp.err('C · sans compte : refusé', $$select vitrine_member('00000000-0000-0000-0000-00000001c001')$$);
reset role;
select pg_temp.ok('C · visiteurs : vitrine_member et vitrine_payload fermées', not has_function_privilege('anon', 'vitrine_member(uuid)', 'EXECUTE') and not has_function_privilege('anon', 'vitrine_payload(uuid, boolean)', 'EXECUTE') and not has_function_privilege('authenticated', 'vitrine_payload(uuid, boolean)', 'EXECUTE'));
select pg_temp.ok('C · visiteurs : vitrine_public reste ouverte', has_function_privilege('anon', 'vitrine_public(text)', 'EXECUTE'));
update club_vitrines set enabled = true where club_id = '00000000-0000-0000-0000-00000001c001';
set role anon; select pg_temp.as_(null);
select pg_temp.ok('D · page publique activée : le visiteur voit le calendrier de l''équipe, extérieur compris', exists (select 1 from jsonb_array_elements(vitrine_public('club-imaginaire-111')->'team_matches') m where m->>'opponents' = 'Équipe B'));
select pg_temp.ok('D · page publique : pas de résultats sans compte (comme avant)', vitrine_public('club-imaginaire-111')->'results' = 'null'::jsonb or not (vitrine_public('club-imaginaire-111') ? 'results') or jsonb_typeof(vitrine_public('club-imaginaire-111')->'results') = 'null');
reset role;

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.11.0' as "RÉSULTAT" from r;
