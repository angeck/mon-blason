-- mypocketclub · tests ciblés de la base pour la bêta 2.9.22 (n° 379 : rugby ; n° 380 : catégorie d'une équipe). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_22.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
create temp table avant as select a, b, sp, reinforcement_category_ok(a, b, sp) v from
  (select distinct k a from jsonb_each(sport_rules()) r, jsonb_object_keys(r.value) k where r.key <> 'Rugby') x, (select distinct k b from jsonb_each(sport_rules()) r, jsonb_object_keys(r.value) k where r.key <> 'Rugby') y, unnest(array['Basket-ball','Volley-ball','Handball','Football']) sp;
\i supabase/beta_2_9_22.sql
\i supabase/beta_2_9_22.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text, m text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t || case when sqlerrm like m then '' else ' [' || sqlerrm || ']' end, sqlerrm like m); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', 'aal1')::text, false) $$;
insert into auth.users(id, email) select ('00000000-0000-0000-0000-000000379a0' || i)::uuid, 'fictif379-' || i || '@exemple.invalid' from generate_series(1, 2) i;
insert into profiles(id, first_name, last_name) select ('00000000-0000-0000-0000-000000379a0' || i)::uuid, 'Alex' || i, 'Fictif' from generate_series(1, 2) i on conflict (id) do nothing;
insert into clubs(id, name, sport) values ('00000000-0000-0000-0000-000000379c01', 'Rugby Imaginaire', 'Rugby'), ('00000000-0000-0000-0000-000000379c02', 'Basket Imaginaire', 'Basket-ball');
insert into memberships(club_id, user_id, role, status) select c, '00000000-0000-0000-0000-000000379a01', 'president', 'active' from unnest(array['00000000-0000-0000-0000-000000379c01','00000000-0000-0000-0000-000000379c02']::uuid[]) c;
insert into memberships(club_id, user_id, role, status) values ('00000000-0000-0000-0000-000000379c01', '00000000-0000-0000-0000-000000379a02', 'supporteur', 'active');
insert into teams(id, club_id, name, category, gender, season, state) select ('00000000-0000-0000-0000-00000379e' || lpad(n::text, 3, '0'))::uuid, '00000000-0000-0000-0000-000000379c01', c, c, g, '2026-2027', 'Visible'
  from (values ('M12','',1),('M14','',2),('M16','Masculine',3),('M19','Masculine',4),('Seniors','Masculine',5),('M18','Féminine',6)) x(c, g, n);
insert into players(club_id, team_id, first_name, last_name, birth_date) select '00000000-0000-0000-0000-000000379c01', ('00000000-0000-0000-0000-00000379e00' || e)::uuid, f, 'Inventé', d::date
  from (values (1,'Onze','2016-03-01'),(1,'Sansdate',null),(2,'Quatorze','2013-03-01'),(3,'Seize','2011-03-01'),(4,'Dixhuit','2008-01-05'),(4,'Dixsept','2009-12-31')) x(e, f, d);
grant select, insert, update on teams to authenticated; -- droits que Supabase donne d'office
select pg_temp.ok('379 · rugby ouvert, 12 catégories', sport_known('Rugby') and (select count(*) from jsonb_object_keys(sport_rules()->'Rugby')) = 12);
select pg_temp.ok('379 · les quatre autres sports : renforts inchangés (' || (select count(*) from avant) || ' cas)', not exists(select 1 from avant where v is distinct from reinforcement_category_ok(a, b, sp)));
select pg_temp.ok('379 · échelle sans sport inchangée', category_rank('U13') = 4 and category_rank('M15') = 5 and category_rank('M18') = 6 and category_rank('Seniors') = 8 and category_rank('M14') is null);
select pg_temp.ok('379 · un renfort monte sans limite, jamais vers le bas', reinforcement_category_ok('M19', 'M12', 'Rugby') and reinforcement_category_ok('M14', 'M12', 'Rugby') and reinforcement_category_ok('Seniors', 'M19', 'Rugby') and not reinforcement_category_ok('M12', 'M14', 'Rugby') and not reinforcement_category_ok('M16', 'M19', 'Rugby') and not reinforcement_category_ok('M19', 'Loisirs', 'Rugby'));
select pg_temp.as_('00000000-0000-0000-0000-000000379a01'); set role authenticated;
select pg_temp.ok('379 · équipe M16 : rappel pour plus jeune (Onze, Sansdate, Quatorze)', (select string_agg(p.first_name || ':' || k.why, ',' order by p.first_name) from reinforcement_checks('00000000-0000-0000-0000-00000379e003') k join players p on p.id = k.player_id) = 'Onze:plus_jeune,Quatorze:plus_jeune,Sansdate:plus_jeune');
select pg_temp.ok('379 · Seniors : rappel avant 18 ans révolus seulement', (select string_agg(p.first_name, ',' order by p.first_name) from reinforcement_checks('00000000-0000-0000-0000-00000379e005') k join players p on p.id = k.player_id where k.why = 'avant18') = 'Dixsept,Onze,Quatorze,Sansdate,Seize');
select pg_temp.ok('379 · rappel, mais pas bloqué', add_reinforcement('00000000-0000-0000-0000-00000379e003', (select id from players where first_name = 'Onze' and club_id = '00000000-0000-0000-0000-000000379c01')) is not null);
select pg_temp.err('379 · vers le bas : refusé', $q$select add_reinforcement('00000000-0000-0000-0000-00000379e001', (select id from players where first_name = 'Seize' and club_id = '00000000-0000-0000-0000-000000379c01'))$q$, '%catégorie plus jeune%');
-- n° 380, avec les droits du président
insert into teams(club_id, name, category, season) values ('00000000-0000-0000-0000-000000379c02', 'Bonne', 'U13', '2026-2027'), ('00000000-0000-0000-0000-000000379c01', 'Bonne', 'M15', '2026-2027');
select pg_temp.ok('380 · catégorie du sport : acceptée', (select count(*) from teams where name = 'Bonne') = 2);
select pg_temp.err('380 · U14 au basket : refusé', $q$insert into teams(club_id, name, category, season) values ('00000000-0000-0000-0000-000000379c02', 'X', 'U14', '2026-2027')$q$, '%pas une catégorie du sport%');
select pg_temp.err('380 · M13 au rugby : refusé', $q$insert into teams(club_id, name, category, season) values ('00000000-0000-0000-0000-000000379c01', 'X', 'M13', '2026-2027')$q$, '%pas une catégorie du sport%');
select pg_temp.err('380 · nom d''équipe à la place de la catégorie : refusé', $q$insert into teams(club_id, name, category, season) values ('00000000-0000-0000-0000-000000379c01', 'Reines', 'Reines', '2026-2027')$q$, '%pas une catégorie du sport%');
select pg_temp.err('380 · catégorie vide : refusée', $q$insert into teams(club_id, name, category, season) values ('00000000-0000-0000-0000-000000379c01', 'Reines', '', '2026-2027')$q$, '%pas une catégorie du sport%');
select pg_temp.err('380 · changer pour une mauvaise catégorie : refusé', $q$update teams set category = 'U12' where name = 'Bonne' and category = 'U13'$q$, '%pas une catégorie du sport%');
reset role;
alter table teams disable trigger teams_category_guard;
insert into teams(id, club_id, name, category, season, state) values ('00000000-0000-0000-0000-00000379e020', '00000000-0000-0000-0000-000000379c02', 'Ancienne', 'U14 UFOLEP', '2026-2027', 'Visible');
alter table teams enable trigger teams_category_guard;
select pg_temp.as_('00000000-0000-0000-0000-000000379a01'); set role authenticated;
update teams set name = 'Ancienne bis', state = 'Fantôme' where id = '00000000-0000-0000-0000-00000379e020';
select pg_temp.ok('380 · équipe d''avant : toujours modifiable', (select name from teams where id = '00000000-0000-0000-0000-00000379e020') = 'Ancienne bis');
select renew_team('00000000-0000-0000-0000-00000379e020', '2027-2028') as nid \gset
select pg_temp.ok('380 · équipe d''avant : reconduite avec sa catégorie', (select category from teams where id = :'nid') = 'U14 UFOLEP');
reset role; select pg_temp.as_('00000000-0000-0000-0000-000000379a02'); set role authenticated;
select pg_temp.err('379 · un supporteur ne lit pas les rappels', $q$select * from reinforcement_checks('00000000-0000-0000-0000-00000379e003')$q$, 'Réservé%');
reset role;
select pg_temp.ok('379 · fermées aux visiteurs', not has_function_privilege('anon','reinforcement_checks(uuid)','execute') and not has_function_privilege('anon','add_reinforcement(uuid,uuid)','execute') and not has_function_privilege('authenticated','teams_category_guard()','execute'));
select pg_temp.ok('379 · version de la base', (select v->>'version' from app_meta where k = 'base_version') = '2.9.22');
\set QUIET off
\pset tuples_only on
select case when ok then 'OK    ' else 'ÉCHEC ' end || name from r order by n;
select count(*) filter (where ok) || '/' || count(*) || ' réussis' from r;
