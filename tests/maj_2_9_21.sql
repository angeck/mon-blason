-- mypocketclub · tests ciblés de la base pour la bêta 2.9.21 (n° 373 : football, renforts et avertissement). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_21.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
create temp table avant as select a, b, sp, reinforcement_category_ok(a, b, sp) v from unnest(array['U7 (baby)','U7','Baby hand','U9','U11','U13','U15','U18','U21','Seniors','Loisirs','Vétérans','M7','M9','M11','M13','M15','M18','M21','Masters']) a,
  unnest(array['U7 (baby)','U7','Baby hand','U9','U11','U13','U15','U18','U21','Seniors','Loisirs','Vétérans','M7','M9','M11','M13','M15','M18','M21','Masters']) b, unnest(array['Basket-ball','Volley-ball','Handball']) sp;
\i supabase/beta_2_9_21.sql
\i supabase/beta_2_9_21.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', 'aal1')::text, false) $$;

insert into auth.users(id, email) select ('00000000-0000-0000-0000-000000369a0' || i)::uuid, 'fictif369-' || i || '@exemple.invalid' from generate_series(1, 4) i;
insert into profiles(id, first_name, last_name) select ('00000000-0000-0000-0000-000000369a0' || i)::uuid, 'Alex' || i, 'Fictif' from generate_series(1, 4) i on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name;

insert into clubs(id, name, sport) values ('00000000-0000-0000-0000-000000373c01', 'Foot Imaginaire 373', 'Football'), ('00000000-0000-0000-0000-000000373c02', 'Basket Imaginaire 373', 'Basket-ball');
insert into teams(id, club_id, name, category, season, state) select ('00000000-0000-0000-0000-00000373e' || lpad(n::text, 3, '0'))::uuid, '00000000-0000-0000-0000-000000373c01', c, c, '2026-2027', 'Visible' from unnest(array['U11','U13','U15','Seniors','U17']) with ordinality x(c, n);
insert into teams(id, club_id, name, category, season, state) values ('00000000-0000-0000-0000-00000373e009', '00000000-0000-0000-0000-000000373c02', 'U15', 'U15', '2026-2027', 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-000000369a01', 'president', 'active', null), ('00000000-0000-0000-0000-000000373c02', '00000000-0000-0000-0000-000000369a01', 'president', 'active', null), ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-000000369a03', 'supporteur', 'active', null);
insert into players(club_id, team_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-00000373e002', 'Douze', 'Inventé', '2015-03-01'), ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-00000373e002', 'Treize', 'Inventé', '2014-03-01'),
 ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-00000373e001', 'Sansdate', 'Inventé', null), ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-00000373e005', 'Dixsept', 'Inventé', '2010-03-01'), ('00000000-0000-0000-0000-000000373c01', '00000000-0000-0000-0000-00000373e005', 'Dixhuit', 'Inventé', '2009-03-01');
select pg_temp.ok('373 · football ouvert, 15 catégories', sport_known('Football') and (select count(*) from jsonb_object_keys(sport_rules()->'Football')) = 15);
select pg_temp.ok('373 · basket, volley, hand : 1 200 cas de renfort inchangés', (select count(*) from avant) = 1200 and not exists(select 1 from avant where v is distinct from reinforcement_category_ok(a, b, sp)));
select pg_temp.ok('373 · échelle sans sport inchangée', category_rank('U13') = 4 and category_rank('Seniors') = 8 and category_rank('U10') is null);
select pg_temp.ok('373 · un renfort monte sans limite, jamais vers le bas', reinforcement_category_ok('U18', 'U12', 'Football') and reinforcement_category_ok('U15', 'U13', 'Football') and reinforcement_category_ok('U15', 'U15', 'Football') and not reinforcement_category_ok('U13', 'U14', 'Football') and not reinforcement_category_ok('U19', 'Seniors', 'Football') and not reinforcement_category_ok('Seniors', 'Loisirs', 'Football') and not reinforcement_category_ok('Vétérans', 'U19', 'Football'));
select pg_temp.as_('00000000-0000-0000-0000-000000369a01'); set role authenticated;
create temp view ck as select p.first_name f, k.why from reinforcement_checks('00000000-0000-0000-0000-00000373e003') k join players p on p.id = k.player_id;
select pg_temp.ok('373 · équipe U15 : proposés U11, U13, pas U17', (select string_agg(label, ',' order by label) from reinforcement_candidates('00000000-0000-0000-0000-00000373e003')) = 'Douze I.,Sansdate I.,Treize I.');
select pg_temp.ok('373 · avertis : né en 2015 (3 ans d''écart) et sans date (équipe U11) ; pas né en 2014', (select string_agg(f || ':' || why, ',' order by f) from ck) = 'Douze:ecart,Sansdate:ecart');
select pg_temp.ok('373 · Seniors : averti avant U18 (U17 oui, U18 non)', (select count(*) filter (where p.first_name = 'Dixsept' and k.why = 'senior') = 1 and count(*) filter (where p.first_name = 'Dixhuit') = 0 from reinforcement_checks('00000000-0000-0000-0000-00000373e004') k join players p on p.id = k.player_id));
select pg_temp.ok('373 · averti mais pas bloqué', add_reinforcement('00000000-0000-0000-0000-00000373e003', (select id from players where first_name = 'Douze' and club_id = '00000000-0000-0000-0000-000000373c01')) is not null);
select pg_temp.err('373 · vers le bas : refusé', $q$select add_reinforcement('00000000-0000-0000-0000-00000373e002', (select id from players where first_name = 'Dixsept' and club_id = '00000000-0000-0000-0000-000000373c01'))$q$);
select pg_temp.ok('373 · autre sport : aucun avertissement', not exists(select 1 from reinforcement_checks('00000000-0000-0000-0000-00000373e009')));
reset role; select pg_temp.as_('00000000-0000-0000-0000-000000369a03'); set role authenticated;
select pg_temp.err('373 · un supporteur ne lit pas les avertissements', $q$select * from reinforcement_checks('00000000-0000-0000-0000-00000373e003')$q$);
reset role;
select pg_temp.ok('373 · fermées aux visiteurs', not has_function_privilege('anon','reinforcement_checks(uuid)','execute') and not has_function_privilege('anon','add_reinforcement(uuid,uuid)','execute') and not has_function_privilege('anon','gyms_ask_president(uuid)','execute'));
select pg_temp.ok('373 · version de la base', (select v->>'version' from app_meta where k = 'base_version') = '2.9.21');
\set QUIET off
\pset tuples_only on
select case when ok then 'OK    ' else 'ÉCHEC ' end || name from r order by n;
select count(*) filter (where ok) || '/' || count(*) || ' réussis' from r;
