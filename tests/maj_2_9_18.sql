-- mypocketclub · tests ciblés de la base pour la bêta 2.9.18 (n° 369 : handball et « Je veux aider »). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_18.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_18.sql
\i supabase/beta_2_9_18.sql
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
-- le sport et ses catégories
select pg_temp.ok('369 · handball ouvert, avec ses 10 noms', sport_known('Handball') and (select count(*) from jsonb_object_keys(sport_rules()->'Handball')) = 10);
select pg_temp.ok('369 · basket et volley : échelle inchangée', category_rank('U7 (baby)') = 1 and category_rank('U18') = 6 and category_rank('U21') = 7 and category_rank('Seniors') = 8 and category_rank('M13') = 4 and category_rank('Loisirs') is null);
select pg_temp.ok('369 · renforts : U18 en Seniors au hand, toujours pas au basket', reinforcement_category_ok('Seniors', 'U18', 'Handball') and not reinforcement_category_ok('Seniors', 'U18', 'Basket-ball') and reinforcement_category_ok('Seniors', 'U21', 'Basket-ball') and reinforcement_category_ok('Seniors', 'M21', 'Volley-ball'));
select pg_temp.ok('369 · renforts : même règle qu''avant en basket et en volley', not exists(select 1 from (select unnest(array['U7 (baby)','U9','U11','U13','U15','U18','U21','Seniors','Loisirs','Vétérans','M7','M9','M11','M13','M15','M18','M21','Masters','']) x) a, (select unnest(array['U7 (baby)','U9','U11','U13','U15','U18','U21','Seniors','Loisirs','Vétérans','M7','M9','M11','M13','M15','M18','M21','Masters','']) y) b, (values ('Basket-ball'), ('Volley-ball')) s(s) where reinforcement_category_ok(x, y) is distinct from reinforcement_category_ok(x, y, s)));
select pg_temp.ok('369 · missions des jeunes : U13 oui, U11 et Baby hand non', youth_category_ok('U13') and not youth_category_ok('U11') and not youth_category_ok('Baby hand'));
-- « Je veux aider »
select pg_temp.as_('00000000-0000-0000-0000-000000369a01'); set role authenticated;
select pg_temp.ok('369 · renforts proposés aux Seniors du hand : le joueur U18 seulement', (select string_agg(label, ',') from reinforcement_candidates('00000000-0000-0000-0000-000000369c06')) = 'Un I.');
select pg_temp.ok('369 · rien d''envoyé au départ', coach_help_mine('00000000-0000-0000-0000-000000369c01') is null);
select pg_temp.err('369 · formulaire vide refusé', $q$select coach_help_send('00000000-0000-0000-0000-000000369c01', ' ', false)$q$);
select coach_help_send('00000000-0000-0000-0000-000000369c01', 'Des exercices de tir', false); select coach_help_send('00000000-0000-0000-0000-000000369c01', 'Des <b>montées de balle</b>', true);
select pg_temp.ok('369 · un nouvel envoi remplace le premier', coach_help_mine('00000000-0000-0000-0000-000000369c01')->>'body' = 'Des <b>montées de balle</b>' and (coach_help_mine('00000000-0000-0000-0000-000000369c01')->>'review')::boolean);
select pg_temp.ok('369 · dans « Télécharger mes données »', jsonb_array_length(export_my_data()->'aide_carnet_du_coach') = 1);
select pg_temp.err('369 · la table ne se lit pas directement', 'select * from coach_helpers');
select pg_temp.err('369 · un coach ne lit pas la liste de l''administrateur', 'select admin_coach_helps()');
select pg_temp.err('369 · un coach n''envoie pas pour un autre club', $q$select coach_help_send('00000000-0000-0000-0000-000000369c02', 'Bonjour', true)$q$);
reset role; select pg_temp.as_('00000000-0000-0000-0000-000000369a02'); set role authenticated;
select pg_temp.err('369 · un référent n''envoie pas', $q$select coach_help_send('00000000-0000-0000-0000-000000369c01', 'Bonjour', true)$q$);
reset role; select pg_temp.as_('00000000-0000-0000-0000-000000369a03'); set role authenticated;
select pg_temp.err('369 · un supporteur n''envoie pas', $q$select coach_help_send('00000000-0000-0000-0000-000000369c01', 'Bonjour', true)$q$);
reset role;
select pg_temp.ok('369 · une ligne, une seule notification', (select count(*) from coach_helpers where club_id = '00000000-0000-0000-0000-000000369c01') = 1 and (select count(*) from push_queue where user_id = '00000000-0000-0000-0000-000000369a04' and tag = 'coachaide') = 1);
select set_config('request.uid', '00000000-0000-0000-0000-000000369a04', false), set_config('request.jwt.claims', '{"aal":"aal2"}', false); set role authenticated;
select pg_temp.ok('369 · l''administrateur voit nom, e-mail, club et sport', (select x->>'name' = 'Alex1 Fictif' and x->>'email' = 'fictif369-1@exemple.invalid' and x->>'club' = 'Hand Imaginaire 369' and x->>'sport' = 'Handball' from jsonb_array_elements(admin_coach_helps()) x));
select admin_coach_help_done((admin_coach_helps()->0->>'id')::uuid);
select pg_temp.ok('369 · « Fait » retire la demande', admin_coach_helps() = '[]'::jsonb);
reset role;
update coach_helpers set created_at = now() - interval '13 months'; select birth_alerts_purge();
select pg_temp.ok('369 · effacée après un an', not exists(select 1 from coach_helpers));
select pg_temp.ok('369 · fermées aux visiteurs', not has_function_privilege('anon','coach_help_send(uuid,text,boolean)','execute') and not has_function_privilege('anon','coach_help_mine(uuid)','execute') and not has_function_privilege('anon','admin_coach_helps()','execute') and not has_function_privilege('anon','admin_coach_help_done(uuid)','execute') and not has_function_privilege('anon','reinforcement_category_ok(text,text,text)','execute') and not has_function_privilege('authenticated','birth_alerts_purge()','execute'));
select pg_temp.ok('369 · version de la base 2.9.18', (select v->>'version' from app_meta where k = 'base_version') >= '2.9.18');
\set QUIET off
\pset tuples_only on
select case when ok then 'OK    ' else 'ÉCHEC ' end || name from r order by n;
select count(*) filter (where ok) || '/' || count(*) || ' réussis' from r;
