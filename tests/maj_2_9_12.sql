-- mypocketclub · tests ciblés de la base pour la bêta 2.9.12 (n° 359 suite : lien personnalisé pour créer son club). Données inventées.
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_12.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid, aal text default 'aal2') returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', aal)::text, false) $$;
create temp table v(d jsonb);
insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000359a01','admin359@exemple.invalid'),('00000000-0000-0000-0000-000000359a02','autre359@exemple.invalid'),
  ('00000000-0000-0000-0000-000000359a03','intrus359@exemple.invalid');
insert into profiles(id, first_name, last_name) select id, 'Prénom', 'Essai' from auth.users where email ilike '%359@exemple.invalid' on conflict (id) do nothing;
insert into app_admins(user_id) values ('00000000-0000-0000-0000-000000359a01') on conflict do nothing;
insert into test_requests(id, club_name, sport, role, email, ip_hash) values ('00000000-0000-0000-0000-000000359b01','asljl','Volley','Président','pres359@exemple.invalid','x');
select pg_temp.as_('00000000-0000-0000-0000-000000359a01');
select pg_temp.err('1 · sport obligatoire (Basket-ball ou Volley-ball)', $q$select admin_test_invite('00000000-0000-0000-0000-000000359b01', 'ASLJL', 'Volley', 'presidente', 'Marie', 'Essai')$q$);
select pg_temp.err('1 · présidente ou président obligatoire', $q$select admin_test_invite('00000000-0000-0000-0000-000000359b01', 'ASLJL', 'Volley-ball', '', 'Marie', 'Essai')$q$);
insert into v select admin_test_invite('00000000-0000-0000-0000-000000359b01', ' ASLJL ', 'Volley-ball', 'presidente', 'Marie', 'Essai');
select pg_temp.ok('2 · invitation : nom corrigé, sport, présidente, prénom, jeton de 64 caractères, adresse de réponse', (select d->>'club' = 'ASLJL' and d->>'sport' = 'Volley-ball' and d->>'title' = 'presidente' and d->>'first' = 'Marie'
  and d->>'token' ~ '^[0-9a-f]{64}$' and d->>'email' = 'pres359@exemple.invalid' and d->>'reply_to' = 'admin359@exemple.invalid' from v));
select pg_temp.ok('2 · enregistrée sur la demande (envoyée)', (select club_name = 'ASLJL' and invite_sent_at is not null from test_requests where id = '00000000-0000-0000-0000-000000359b01'));
select pg_temp.err('3 · pas deux envois en deux minutes', $q$select admin_test_invite('00000000-0000-0000-0000-000000359b01', 'ASLJL', 'Volley-ball', 'presidente', 'Marie', 'Essai')$q$);
update test_requests set invite_sent_at = now() - interval '3 minutes' where id = '00000000-0000-0000-0000-000000359b01';
delete from v; insert into v select admin_test_invite('00000000-0000-0000-0000-000000359b01', 'ASLJL', 'Volley-ball', 'presidente', 'Marie', 'Essai');
select pg_temp.ok('3 · renvoi : même jeton', (select d->>'token' = (select invite_token from test_requests where id = '00000000-0000-0000-0000-000000359b01') from v));
select pg_temp.as_('00000000-0000-0000-0000-000000359a02');
select pg_temp.err('4 · réservé à l''administrateur', $q$select admin_test_invite('00000000-0000-0000-0000-000000359b01', 'ASLJL', 'Volley-ball', 'presidente', '', '')$q$);
-- la présidente s'inscrit avec une AUTRE adresse et crée son club par le lien
select pg_temp.as_('00000000-0000-0000-0000-000000359a02', 'aal1');
create temp table cid(id uuid); grant all on cid to public;
insert into cid select create_club('ASLJL', 'Villeun', 'Volley-ball', '#2F5BFF', '#FFC93C');
select pg_temp.as_('00000000-0000-0000-0000-000000359a03', 'aal1');
select pg_temp.ok('5 · un autre compte ne relie pas la demande', not club_invite_use((select invite_token from test_requests where id = '00000000-0000-0000-0000-000000359b01'), (select id from cid)));
select pg_temp.as_('00000000-0000-0000-0000-000000359a02', 'aal1');
select pg_temp.ok('5 · jeton mal formé refusé', not club_invite_use('abc', (select id from cid)));
select pg_temp.ok('6 · la présidente relie la demande à son club', club_invite_use((select invite_token from test_requests where id = '00000000-0000-0000-0000-000000359b01'), (select id from cid)));
select pg_temp.ok('6 · une seule fois', not club_invite_use((select invite_token from test_requests where id = '00000000-0000-0000-0000-000000359b01'), (select id from cid)));
select pg_temp.as_('00000000-0000-0000-0000-000000359a01');
delete from v; insert into v select admin_test_requests();
select pg_temp.ok('7 · la liste trouve le club par le lien (autre adresse) : présidence à valider', (select x->>'club_id' = (select id::text from cid) and not (x->>'validated')::boolean and x->>'used_at' is not null and x->>'title' = 'presidente'
  from v, jsonb_array_elements(d) x where x->>'id' = '00000000-0000-0000-0000-000000359b01'));
select pg_temp.ok('8 · e-mails d''invitation comptables', (select pg_get_constraintdef(oid) like '%invitation_club%' from pg_constraint where conrelid = 'mail_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'));
select pg_temp.ok('9 · fermées aux visiteurs', not has_function_privilege('anon', 'admin_test_invite(uuid,text,text,text,text,text)', 'execute') and not has_function_privilege('anon', 'club_invite_use(text,uuid)', 'execute'));
select pg_temp.ok('10 · version de la base 2.9.12', (select v->>'version' = '2.9.12' from app_meta where k = 'base_version'));
-- ménage
delete from test_requests where id = '00000000-0000-0000-0000-000000359b01';
delete from memberships where club_id in (select id from cid);
delete from action_log where club_id in (select id from cid);
delete from clubs where id in (select id from cid);
delete from app_admins where user_id = '00000000-0000-0000-0000-000000359a01';
delete from profiles where id in (select id from auth.users where email ilike '%359@exemple.invalid');
delete from auth.users where email ilike '%359@exemple.invalid';
\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.12' as "RÉSULTAT" from r;
