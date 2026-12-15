-- mypocketclub · tests ciblés de la base pour la bêta 2.9.16 (n° 366 : une équipe en préparation ne se demande pas). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_16.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_16.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', 'aal1')::text, false) $$;

insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000366a01', 'parent366@exemple.invalid'), ('00000000-0000-0000-0000-000000366a02', 'pres366@exemple.invalid'),
  ('00000000-0000-0000-0000-000000366a03', 'autre366@exemple.invalid');
insert into profiles(id, first_name, last_name) values ('00000000-0000-0000-0000-000000366a01', 'Alex', 'Fictif'), ('00000000-0000-0000-0000-000000366a02', 'Sam', 'Fictif'),
  ('00000000-0000-0000-0000-000000366a03', 'Lou', 'Fictif') on conflict (id) do nothing;
insert into clubs(id, name, join_code) values ('00000000-0000-0000-0000-000000366c01', 'Club Imaginaire 366', 'ZXCV3667');
insert into memberships(club_id, user_id, role, status) values ('00000000-0000-0000-0000-000000366c01', '00000000-0000-0000-0000-000000366a02', 'president', 'active');
insert into teams(id, club_id, name, category, state) values
  ('00000000-0000-0000-0000-000000366b01', '00000000-0000-0000-0000-000000366c01', 'Seniors 366', 'Seniors', 'Visible'),
  ('00000000-0000-0000-0000-000000366b02', '00000000-0000-0000-0000-000000366c01', 'M15 366', 'M15', 'Fantôme'),
  ('00000000-0000-0000-0000-000000366b03', '00000000-0000-0000-0000-000000366c01', 'Vieille 366', 'Seniors', 'Archivée');
update clubs set public_listed = true where id = '00000000-0000-0000-0000-000000366c01';

select pg_temp.ok('366 · une équipe créée sans état commence en préparation', (select column_default from information_schema.columns where table_name = 'teams' and column_name = 'state') like '%Fantôme%');
select pg_temp.ok('366 · join_club reste fermé aux visiteurs', not has_function_privilege('anon', 'join_club(text,text,uuid,text,text)', 'execute'));
select pg_temp.ok('366 · version de la base 2.9.16', (select v->>'version' from app_meta where k = 'base_version') = '2.9.16');

select pg_temp.as_('00000000-0000-0000-0000-000000366a01');
set role authenticated;
select pg_temp.err('366 · demander une équipe en préparation : refusé', $q$select join_club('ZXCV3667', 'parent', '00000000-0000-0000-0000-000000366b02', 'Léo', 'Fictif')$q$);
select pg_temp.err('366 · demander une équipe archivée : refusé', $q$select join_club('ZXCV3667', 'joueur', '00000000-0000-0000-0000-000000366b03')$q$);
select pg_temp.err('366 · par la recherche (join_club_by_id) aussi : refusé', $q$select join_club_by_id('00000000-0000-0000-0000-000000366c01', 'parent', '00000000-0000-0000-0000-000000366b02', 'Léo', 'Fictif')$q$);
select pg_temp.ok('366 · demander une équipe visible : accepté', join_club('ZXCV3667', 'parent', '00000000-0000-0000-0000-000000366b01', 'Léo', 'Fictif') = '00000000-0000-0000-0000-000000366c01');
select pg_temp.ok('366 · la demande attend la validation du club', exists(select 1 from memberships where user_id = '00000000-0000-0000-0000-000000366a01' and team_id = '00000000-0000-0000-0000-000000366b01' and status = 'pending'));
select pg_temp.as_('00000000-0000-0000-0000-000000366a03');
select pg_temp.ok('366 · supporteur sans équipe : toujours accepté', join_club('ZXCV3667', 'supporteur', null) = '00000000-0000-0000-0000-000000366c01');
select pg_temp.as_('00000000-0000-0000-0000-000000366a02');
select pg_temp.ok('366 · le président peut encore se rattacher à une équipe en préparation', join_club('ZXCV3667', 'coach', '00000000-0000-0000-0000-000000366b02') = '00000000-0000-0000-0000-000000366c01');
reset role;
select pg_temp.ok('366 · teams_for_code ne liste que les équipes visibles', (select count(*) from teams_for_code('ZXCV3667') x where x.id is not null) = 1);

\set QUIET off
select (select count(*) from r where ok) || '/' || (select count(*) from r) as resultat;
select name as echec from r where not ok;
