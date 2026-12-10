-- mypocketclub · tests ciblés de la base pour la bêta 2.9.14 (fin de l'audit de sécurité : S6, S7, S9). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_14.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_14.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;
create temp table v(x text); grant all on v to authenticated, anon;

insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000214a01','pres214@exemple.invalid'),('00000000-0000-0000-0000-000000214a02','parent214@exemple.invalid'),
  ('00000000-0000-0000-0000-000000214a03','intrus214@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-000000214c01', 'Club Imaginaire 214'), ('00000000-0000-0000-0000-000000214c02', 'Autre Club 214');
insert into teams(id, club_id, name, season, state) values ('00000000-0000-0000-0000-000000214e01','00000000-0000-0000-0000-000000214c01','U11 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id) values
 ('00000000-0000-0000-0000-000000214c01','00000000-0000-0000-0000-000000214a01','president','active',null),
 ('00000000-0000-0000-0000-000000214c01','00000000-0000-0000-0000-000000214a02','parent','active','00000000-0000-0000-0000-000000214e01'),
 ('00000000-0000-0000-0000-000000214c02','00000000-0000-0000-0000-000000214a03','president','active',null);
insert into players(id, club_id, team_id, first_name, last_name, consents) values
 ('00000000-0000-0000-0000-000000214f01','00000000-0000-0000-0000-000000214c01','00000000-0000-0000-0000-000000214e01','Lou','Essai','{"photo":{"ok":true}}');

-- S6
select pg_temp.ok('S6 · un visiteur ne lance plus request_club', not has_function_privilege('anon', 'request_club(text,text,text,text,text,text,boolean,boolean)', 'execute'));
select pg_temp.ok('S6 · un compte connecté le garde', has_function_privilege('authenticated', 'request_club(text,text,text,text,text,text,boolean,boolean)', 'execute'));
select pg_temp.ok('S6 · request_club_visitor : clé du serveur seulement', not has_function_privilege('anon', 'request_club_visitor(text,text,text,text,text,text,text,boolean,boolean)', 'execute')
  and not has_function_privilege('authenticated', 'request_club_visitor(text,text,text,text,text,text,text,boolean,boolean)', 'execute')
  and has_function_privilege('service_role', 'request_club_visitor(text,text,text,text,text,text,text,boolean,boolean)', 'execute'));
select pg_temp.ok('S6 · request_club_do fermée à tous', not has_function_privilege('anon', 'request_club_do(text,uuid,text,text,text,text,text,text,boolean,boolean)', 'execute')
  and not has_function_privilege('authenticated', 'request_club_do(text,uuid,text,text,text,text,text,text,boolean,boolean)', 'execute'));
select pg_temp.as_(null);
select pg_temp.err('S6 · sans compte, request_club refuse', $q$select request_club('', '', '', 'ES Nulle Part 214', 'Exempleville', 'Rugby', true, false)$q$);
insert into v select request_club_visitor('192.0.2.14', '', '', '', 'ES Nulle Part 214', 'Exempleville', 'Rugby', true, false)::text;
select pg_temp.ok('S6 · visiteur par la fonction Edge : demande anonyme enregistrée (empreinte de l''IP)', (select count(*) = 1 from club_requests where club_name = 'ES Nulle Part 214' and email = '' and user_id is null and ip_hash = md5('192.0.2.14')));
select pg_temp.as_('00000000-0000-0000-0000-000000214a02');
insert into v select request_club('Paul', 'Parent', 'paul214@exemple.invalid', 'ES Ailleurs 214', 'Ailleurs', 'Handball', true, true)::text;
select pg_temp.ok('S6 · compte connecté : demande avec ses coordonnées, rattachée au compte', (select count(*) = 1 from club_requests where club_name = 'ES Ailleurs 214' and user_id = '00000000-0000-0000-0000-000000214a02'));
select pg_temp.err('S6 · les règles restent (moins de 15 ans refusé)', $q$select request_club_visitor('192.0.2.15', '', '', '', 'ES Autre 214', 'Ailleurs', 'Rugby', false, false)$q$);

-- S7
select pg_temp.ok('S7 · due_for, grid_for, member_rank, month_minutes fermées aux comptes',
  not has_function_privilege('authenticated', 'due_for(uuid)', 'execute') and not has_function_privilege('authenticated', 'grid_for(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'member_rank(uuid,uuid)', 'execute') and not has_function_privilege('authenticated', 'month_minutes(uuid,uuid,date)', 'execute'));
select pg_temp.as_('00000000-0000-0000-0000-000000214a03');
select pg_temp.ok('S7 · accord photo : un inconnu d''un autre club n''apprend rien', not photo_consent('00000000-0000-0000-0000-000000214f01'));
select pg_temp.ok('S7 · actif dans un club : un inconnu n''apprend rien', not active_in_club('00000000-0000-0000-0000-000000214c01', '00000000-0000-0000-0000-000000214a02'));
select pg_temp.ok('S7 · actif dans son propre club : oui pour soi', active_in_club('00000000-0000-0000-0000-000000214c02', '00000000-0000-0000-0000-000000214a03'));
select pg_temp.as_('00000000-0000-0000-0000-000000214a01');
select pg_temp.ok('S7 · la présidente voit l''accord photo et qui est actif', photo_consent('00000000-0000-0000-0000-000000214f01') and active_in_club('00000000-0000-0000-0000-000000214c01', '00000000-0000-0000-0000-000000214a02'));
select pg_temp.ok('S7 · photo : même résultat qu''avant pour la présidente (sees_player_photo)', sees_player_photo('00000000-0000-0000-0000-000000214f01'));
select pg_temp.as_(null);
select pg_temp.ok('S7 · sans compte (programmes de la base) : réponse inchangée', photo_consent('00000000-0000-0000-0000-000000214f01') and active_in_club('00000000-0000-0000-0000-000000214c01', '00000000-0000-0000-0000-000000214a02'));

-- S9
select pg_temp.ok('S9 · aucun déclencheur lançable par un visiteur', (select count(*) = 0 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.prorettype = 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.ok('S9 · toutes les fonctions ont un chemin de recherche fixé', (select count(*) = 0 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.prokind = 'f' and not exists(select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')));
select pg_temp.ok('S9 · les fonctions des visiteurs restent ouvertes (recherche, vitrine, désinscription)', has_function_privilege('anon', 'public_search_clubs(text,text)', 'execute')
  and has_function_privilege('anon', 'unsubscribe_info(text)', 'execute'));
select pg_temp.ok('S9 · norm_name marche toujours (chemin fixé)', norm_name('Élan Sportif') = norm_name('elan sportif'));
select pg_temp.ok('version de la base 2.9.14', (select v->>'version' = '2.9.14' from app_meta where k = 'base_version'));

-- ménage
delete from club_requests where club_name in ('ES Nulle Part 214', 'ES Ailleurs 214');
delete from players where club_id in ('00000000-0000-0000-0000-000000214c01');
delete from memberships where club_id in ('00000000-0000-0000-0000-000000214c01', '00000000-0000-0000-0000-000000214c02');
delete from teams where club_id = '00000000-0000-0000-0000-000000214c01';
delete from clubs where id in ('00000000-0000-0000-0000-000000214c01', '00000000-0000-0000-0000-000000214c02');
delete from push_queue where tag like 'clubreq:%' and created_at > now() - interval '1 hour';
delete from auth.users where email ilike '%214@exemple.invalid';
\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.14' as "RÉSULTAT" from r;
