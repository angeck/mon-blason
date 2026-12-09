-- mypocketclub · tests ciblés de la base pour la bêta 2.9.11 (n° 359 : de la demande de test au club validé). Données inventées.
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_11.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', 'aal2')::text, false) $$;
create temp table l(d jsonb);
insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000359a01','admin359@exemple.invalid'),('00000000-0000-0000-0000-000000359a02','Pres359@Exemple.invalid'),
  ('00000000-0000-0000-0000-000000359a03','compte359@exemple.invalid');
insert into profiles(id, first_name, last_name) select id, 'Prénom', 'Essai' from auth.users where email ilike '%359@exemple.invalid' on conflict (id) do nothing;
insert into app_admins(user_id) values ('00000000-0000-0000-0000-000000359a01') on conflict do nothing;
insert into clubs(id, name, city, sport) values ('00000000-0000-0000-0000-000000359c01', 'Club 359', 'Villeun', 'Volley-ball');
insert into memberships(club_id, user_id, role, status) values ('00000000-0000-0000-0000-000000359c01','00000000-0000-0000-0000-000000359a02','president','active');
insert into test_requests(id, club_name, sport, role, email, ip_hash) values
 ('00000000-0000-0000-0000-000000359b01','Club 359','Volley','Président','pres359@exemple.invalid','x'),
 ('00000000-0000-0000-0000-000000359b02','Autre 359','Basket','Président','compte359@exemple.invalid','x'),
 ('00000000-0000-0000-0000-000000359b03','Rien 359','Basket','Coach','personne359@exemple.invalid','x');
select pg_temp.as_('00000000-0000-0000-0000-000000359a01');
insert into l select admin_test_requests();
select pg_temp.ok('1 · club créé avec la même adresse (majuscules ignorées) : club, présidence à valider',
  (select (x->>'club_id') = '00000000-0000-0000-0000-000000359c01' and (x->>'account')::boolean and not (x->>'validated')::boolean and x->>'club_name' = 'Club 359' from l, jsonb_array_elements(d) x where x->>'id' = '00000000-0000-0000-0000-000000359b01'));
select pg_temp.ok('2 · compte sans club', (select (x->>'account')::boolean and x->>'club_id' is null from l, jsonb_array_elements(d) x where x->>'id' = '00000000-0000-0000-0000-000000359b02'));
select pg_temp.ok('3 · pas de compte', (select not (x->>'account')::boolean and x->>'club_id' is null from l, jsonb_array_elements(d) x where x->>'id' = '00000000-0000-0000-0000-000000359b03'));
insert into sender_validations(club_id, user_id, reason, validated_by, validated_at) values ('00000000-0000-0000-0000-000000359c01','00000000-0000-0000-0000-000000359a02','test','00000000-0000-0000-0000-000000359a01', now());
delete from l; insert into l select admin_test_requests();
select pg_temp.ok('4 · après « Valider le président » : validé', (select (x->>'validated')::boolean from l, jsonb_array_elements(d) x where x->>'id' = '00000000-0000-0000-0000-000000359b01'));
select pg_temp.as_('00000000-0000-0000-0000-000000359a02');
do $$ begin perform admin_test_requests(); insert into r(name, ok) values ('5 · réservé à l''administrateur', false); exception when others then insert into r(name, ok) values ('5 · réservé à l''administrateur', true); end $$;
select pg_temp.ok('6 · fermée aux visiteurs', not has_function_privilege('anon', 'admin_test_requests()', 'execute'));
select pg_temp.ok('7 · version de la base 2.9.11', (select v->>'version' = '2.9.11' from app_meta where k = 'base_version'));
-- ménage
delete from sender_validations where club_id = '00000000-0000-0000-0000-000000359c01';
delete from test_requests where id::text like '00000000-0000-0000-0000-000000359b%';
delete from memberships where club_id = '00000000-0000-0000-0000-000000359c01';
delete from clubs where id = '00000000-0000-0000-0000-000000359c01';
delete from app_admins where user_id = '00000000-0000-0000-0000-000000359a01';
delete from profiles where id in (select id from auth.users where email ilike '%359@exemple.invalid');
delete from auth.users where email ilike '%359@exemple.invalid';
\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.11' as "RÉSULTAT" from r;
