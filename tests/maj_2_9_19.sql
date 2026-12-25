-- mypocketclub · tests ciblés de la base pour la bêta 2.9.19 (n° 376 : adresse d'alerte, e-mail « Je veux aider »). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_19.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_19.sql
\i supabase/beta_2_9_19.sql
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
insert into clubs(id, name, sport) values ('00000000-0000-0000-0000-000000369c01', 'Hand Imaginaire 369', 'Handball'), ('00000000-0000-0000-0000-000000369c02', 'Basket Imaginaire 369', 'Basket-ball');
insert into teams(id, club_id, name, category, state, season) values ('00000000-0000-0000-0000-000000369c05', '00000000-0000-0000-0000-000000369c01', 'U18 M', 'U18', 'Visible', '2026-2027'), ('00000000-0000-0000-0000-000000369c06', '00000000-0000-0000-0000-000000369c01', 'Seniors M', 'Seniors', 'Visible', '2026-2027'), ('00000000-0000-0000-0000-000000369c07', '00000000-0000-0000-0000-000000369c01', 'U15 M', 'U15', 'Visible', '2026-2027');
insert into memberships(club_id, user_id, role, status, team_id, referent) values ('00000000-0000-0000-0000-000000369c01', '00000000-0000-0000-0000-000000369a01', 'coach', 'active', '00000000-0000-0000-0000-000000369c06', false), ('00000000-0000-0000-0000-000000369c01', '00000000-0000-0000-0000-000000369a02', 'coach', 'active', '00000000-0000-0000-0000-000000369c07', true), ('00000000-0000-0000-0000-000000369c01', '00000000-0000-0000-0000-000000369a03', 'supporteur', 'active', null, false);
insert into players(club_id, team_id, first_name, last_name) values ('00000000-0000-0000-0000-000000369c01', '00000000-0000-0000-0000-000000369c05', 'Un', 'Inventé'), ('00000000-0000-0000-0000-000000369c01', '00000000-0000-0000-0000-000000369c07', 'Deux', 'Inventé');
insert into app_admins(user_id) values ('00000000-0000-0000-0000-000000369a04') on conflict do nothing;
insert into push_subscriptions(user_id, endpoint, p256dh, auth) values ('00000000-0000-0000-0000-000000369a04', 'https://push.exemple.invalid/369', 'p256dh-0123456789', 'auth-0123');

delete from app_meta where k = 'alert_mails';
select pg_temp.ok('376 · pas d''adresse posée : les administrateurs', alert_mails() ? (select lower(email) from auth.users where id = '00000000-0000-0000-0000-000000369a04'));
insert into app_meta(k, v) values ('alert_mails', '["Alerte@exemple.invalid"]');
select pg_temp.ok('376 · adresse posée : elle seule', alert_mails() = '["alerte@exemple.invalid"]'::jsonb);
select pg_temp.ok('376 · demande de test : administrateurs et adresse d''alerte', (select r->'admins' ? 'alerte@exemple.invalid' and jsonb_array_length(r->'admins') = 1 + (select count(*) from app_admins a join auth.users u on u.id = a.user_id where u.email is not null) from test_request_take('Club Inventé 376', 'Basket-ball', 'coach', 'coach376@exemple.invalid', '192.0.2.7') r));
select pg_temp.ok('376 · rien à envoyer sans proposition', coach_help_mail_take('00000000-0000-0000-0000-000000369a01', '00000000-0000-0000-0000-000000369c01') is null);
select pg_temp.as_('00000000-0000-0000-0000-000000369a01'); set role authenticated;
select coach_help_send('00000000-0000-0000-0000-000000369c01', 'Des exercices de tir', true);
select pg_temp.err('376 · un compte ne lit pas l''e-mail tout seul', $q$select coach_help_mail_take('00000000-0000-0000-0000-000000369a01', '00000000-0000-0000-0000-000000369c01')$q$);
select pg_temp.err('376 · un compte ne lit pas l''adresse d''alerte', 'select alert_mails()');
reset role;
create temp table m as select coach_help_mail_take('00000000-0000-0000-0000-000000369a01', '00000000-0000-0000-0000-000000369c01') d;
select pg_temp.ok('376 · nom, e-mail, club, sport, texte, relecture, destinataire', (select d->>'name' = 'Alex1 Fictif' and d->>'email' = 'fictif369-1@exemple.invalid' and d->>'club' = 'Hand Imaginaire 369' and d->>'sport' = 'Handball' and d->>'body' = 'Des exercices de tir' and (d->>'review')::boolean and d->'to' = '["alerte@exemple.invalid"]'::jsonb and (d->>'mail_ok')::boolean from m));
select pg_temp.ok('376 · un seul e-mail par heure', coach_help_mail_take('00000000-0000-0000-0000-000000369a01', '00000000-0000-0000-0000-000000369c01') is null);
select pg_temp.ok('376 · une autre personne : rien', coach_help_mail_take('00000000-0000-0000-0000-000000369a02', '00000000-0000-0000-0000-000000369c01') is null);
select mail_log_add('aide_coach', '00000000-0000-0000-0000-000000369c01', true);
select pg_temp.ok('376 · compté dans le journal', exists(select 1 from mail_log where kind = 'aide_coach'));
select pg_temp.ok('376 · fonctions fermées', not has_function_privilege('anon','alert_mails(boolean)','execute') and not has_function_privilege('authenticated','alert_mails(boolean)','execute') and not has_function_privilege('anon','coach_help_mail_take(uuid,uuid)','execute') and not has_function_privilege('authenticated','coach_help_mail_take(uuid,uuid)','execute') and not has_function_privilege('authenticated','test_request_take(text,text,text,text,text)','execute') and not has_function_privilege('anon','test_request_take(text,text,text,text,text)','execute'));
select pg_temp.ok('version de la base 2.9.19', (select v->>'version' from app_meta where k = 'base_version') = '2.9.19');
\set QUIET off
\pset tuples_only on
select case when ok then 'OK    ' else 'ÉCHEC ' end || name from r order by n;
select count(*) filter (where ok) || '/' || count(*) || ' réussis' from r;
