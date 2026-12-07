-- mypocketclub · tests ciblés de la base pour la bêta 2.9.4 (sécurité : audit du 7 décembre 2026, claude/55)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_9_4.sql), puis psql -f tests/maj_2_9_4.sql
-- Les droits de Supabase sont reproduits (droits complets sur les tables), puis beta_2_9_4.sql est rejoué : c'est lui qui doit les retirer.
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated, anon;
grant usage, select on all sequences in schema public to authenticated;
\i supabase/beta_2_9_4.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.run(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, true); exception when others then insert into r(name, ok) values (t || ' (' || sqlerrm || ')', false); end; end $$;
create or replace function pg_temp.as_(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', aal)::text, false) $$;

-- Club A : P présidente, B membre du bureau sans accès, CM communication, C coach de l'équipe T, PA parent du mineur M (compte MU),
-- AU joueur majeur, NU joueur sans date, S supporteur. Club O : OP président, OA adulte.
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000294a1','pres294@exemple.invalid'),('00000000-0000-0000-0000-0000000294a2','bureau294@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000294a3','comm294@exemple.invalid'),('00000000-0000-0000-0000-0000000294a4','coach294@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000294a5','parent294@exemple.invalid'),('00000000-0000-0000-0000-0000000294a6','mineur294@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000294a7','majeur294@exemple.invalid'),('00000000-0000-0000-0000-0000000294a8','sansdate294@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000294a9','supp294@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000294b1','presb294@exemple.invalid'),('00000000-0000-0000-0000-0000000294b2','adulteb294@exemple.invalid');
insert into profiles(id, first_name, last_name)
  select id, 'Prénom' || right(id::text, 2), 'Essai' from auth.users where email like '%294@exemple.invalid'
  on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name;
insert into clubs(id, name, city) values ('00000000-0000-0000-0000-00000029c001', 'Club A 294', 'Villeun'), ('00000000-0000-0000-0000-00000029c002', 'Club O 294', 'Villedeux');
insert into teams(id, club_id, name, season, state) values ('00000000-0000-0000-0000-00000029e001', '00000000-0000-0000-0000-00000029c001', 'U15 294', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a2','bureau','active',null,'Membre du bureau'),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a3','bureau','active',null,'Chargé de communication'),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a4','coach','active','00000000-0000-0000-0000-00000029e001',null),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a5','parent','active','00000000-0000-0000-0000-00000029e001',null),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a6','joueur','active','00000000-0000-0000-0000-00000029e001',null),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a7','joueur','active','00000000-0000-0000-0000-00000029e001',null),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a8','joueur','active','00000000-0000-0000-0000-00000029e001',null),
 ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a9','supporteur','active',null,null),
 ('00000000-0000-0000-0000-00000029c002','00000000-0000-0000-0000-0000000294b1','president','active',null,null),
 ('00000000-0000-0000-0000-00000029c002','00000000-0000-0000-0000-0000000294b2','supporteur','active',null,null);
insert into players(id, club_id, team_id, user_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-00000029f001','00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-00000029e001','00000000-0000-0000-0000-0000000294a6','Mila','Essai', current_date - interval '14 years'),
 ('00000000-0000-0000-0000-00000029f002','00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-00000029e001','00000000-0000-0000-0000-0000000294a7','Adam','Essai', date '1990-03-01'),
 ('00000000-0000-0000-0000-00000029f003','00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-00000029e001','00000000-0000-0000-0000-0000000294a8','Noé','Essai', null);
insert into player_parents(player_id, user_id) values ('00000000-0000-0000-0000-00000029f001','00000000-0000-0000-0000-0000000294a5');
insert into groups(id, club_id, created_by, name) values ('00000000-0000-0000-0000-00000029d001','00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a9','Covoiturage 294');
insert into group_members(group_id, user_id) values ('00000000-0000-0000-0000-00000029d001','00000000-0000-0000-0000-0000000294a9');
insert into tactics(id, club_id, created_by, title, steps) values ('00000000-0000-0000-0000-00000029a001','00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-0000000294a4','Tactique 294','[]'::jsonb);

set role authenticated;
-- 1. S1 · adhésions
select pg_temp.as_('00000000-0000-0000-0000-0000000294a2');
select pg_temp.err('S1 · le bureau ne se nomme plus président', $q$update memberships set role = 'president', fonction = null where user_id = '00000000-0000-0000-0000-0000000294a2'$q$);
select pg_temp.err('S1 · le bureau ne rétrograde plus le président', $q$update memberships set role = 'supporteur' where user_id = '00000000-0000-0000-0000-0000000294a1'$q$);
select pg_temp.err('S1 · le bureau ne fait plus un supporteur coach en direct', $q$update memberships set role = 'coach', team_id = '00000000-0000-0000-0000-00000029e001' where user_id = '00000000-0000-0000-0000-0000000294a9'$q$);
select pg_temp.err('S1 · le bureau ne change plus sa propre fonction', $q$update memberships set fonction = 'Trésorier' where user_id = '00000000-0000-0000-0000-0000000294a2'$q$);
reset role;
select pg_temp.ok('S1 · le président est toujours président, le bureau toujours bureau',
  exists(select 1 from memberships where user_id = '00000000-0000-0000-0000-0000000294a1' and role = 'president')
  and exists(select 1 from memberships where user_id = '00000000-0000-0000-0000-0000000294a2' and role = 'bureau' and fonction = 'Membre du bureau'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000294a1');
select pg_temp.err('S1 · le président non plus ne modifie pas la table en direct', $q$update memberships set fonction = 'Trésorier' where user_id = '00000000-0000-0000-0000-0000000294a2'$q$);
select pg_temp.run('S1 · le président donne toujours une fonction (Fonctions du bureau)', $q$select set_bureau_fonction('00000000-0000-0000-0000-00000029c001', '00000000-0000-0000-0000-0000000294a2', 'Trésorier', (select id from memberships where user_id = '00000000-0000-0000-0000-0000000294a2'))$q$);
select pg_temp.run('S1 · le président nomme toujours un coach (Nommer un coach)', $q$select set_team_coach('00000000-0000-0000-0000-00000029e001', '00000000-0000-0000-0000-0000000294a3', false)$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000294a2');
select pg_temp.run('S1 · un membre du bureau peut toujours quitter sa mission', $q$delete from memberships where user_id = '00000000-0000-0000-0000-0000000294a2'$q$);
reset role;
select pg_temp.ok('S1 · la fonction a bien été donnée puis quittée', not exists(select 1 from memberships where user_id = '00000000-0000-0000-0000-0000000294a2'));

-- 2. S2 · groupes et tactiques
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000294a9');
select pg_temp.err('S2 · un groupe ne part plus dans un autre club', $q$update groups set club_id = '00000000-0000-0000-0000-00000029c002' where id = '00000000-0000-0000-0000-00000029d001'$q$);
select pg_temp.err('S2 · le créateur d''un groupe ne change pas', $q$update groups set created_by = '00000000-0000-0000-0000-0000000294a1' where id = '00000000-0000-0000-0000-00000029d001'$q$);
select pg_temp.err('S2 · un adulte d''un autre club ne s''ajoute pas', $q$insert into group_members(group_id, user_id) values ('00000000-0000-0000-0000-00000029d001', '00000000-0000-0000-0000-0000000294b2')$q$);
select pg_temp.run('S2 · le créateur renomme toujours son groupe', $q$update groups set name = 'Covoiturage samedi' where id = '00000000-0000-0000-0000-00000029d001'$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000294a4');
select pg_temp.run('S2 · l''auteur modifie toujours sa tactique', $q$update tactics set title = 'Tactique 294 bis', club_id = '00000000-0000-0000-0000-00000029c002' where id = '00000000-0000-0000-0000-00000029a001'$q$);
reset role;
select pg_temp.ok('S2 · la tactique reste dans son club', (select club_id from tactics where id = '00000000-0000-0000-0000-00000029a001') = '00000000-0000-0000-0000-00000029c001'
  and (select title from tactics where id = '00000000-0000-0000-0000-00000029a001') = 'Tactique 294 bis');
select pg_temp.ok('S2 · le groupe reste dans son club, renommé', (select club_id from groups where id = '00000000-0000-0000-0000-00000029d001') = '00000000-0000-0000-0000-00000029c001'
  and (select name from groups where id = '00000000-0000-0000-0000-00000029d001') = 'Covoiturage samedi');

-- 3. S3 · date de naissance
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000294a6');
select pg_temp.err('S3 · le joueur mineur ne change pas sa date', $q$update players set birth_date = date '1995-01-01' where id = '00000000-0000-0000-0000-00000029f001'$q$);
select pg_temp.err('S3 · le joueur mineur ne vide pas sa date', $q$update players set birth_date = null where id = '00000000-0000-0000-0000-00000029f001'$q$);
select pg_temp.run('S3 · le joueur mineur enregistre sa fiche avec la même date', $q$update players set first_name = 'Mila', birth_date = (select birth_date from players where id = '00000000-0000-0000-0000-00000029f001') where id = '00000000-0000-0000-0000-00000029f001'$q$);
reset role;
select pg_temp.ok('S3 · aucune alerte tant que rien ne change', not exists(select 1 from birth_alerts where player_id = '00000000-0000-0000-0000-00000029f001'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000294a5');
select pg_temp.run('S3 · le parent change la date de son enfant', $q$update players set birth_date = current_date - interval '13 years' where id = '00000000-0000-0000-0000-00000029f001'$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000294a4');
select pg_temp.run('S3 · le coach change la date d''un joueur mineur', $q$update players set birth_date = current_date - interval '15 years' where id = '00000000-0000-0000-0000-00000029f001'$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000294a7');
select pg_temp.run('S3 · un joueur majeur change sa date', $q$update players set birth_date = date '1991-03-01' where id = '00000000-0000-0000-0000-00000029f002'$q$);
select pg_temp.as_('00000000-0000-0000-0000-0000000294a8');
select pg_temp.run('S3 · un joueur remplit sa date vide', $q$update players set birth_date = date '1988-06-01' where id = '00000000-0000-0000-0000-00000029f003'$q$);
select pg_temp.err('S3 · les alertes ne se lisent pas depuis l''application', $q$select count(*) from birth_alerts$q$);
select pg_temp.err('S3 · les e-mails des alertes ne se prennent pas depuis l''application', $q$select birth_alerts_mail_take()$q$);
reset role;
select pg_temp.ok('S3 · deux alertes pour le mineur (parent, coach), aucune pour les majeurs ni la date remplie',
  (select count(*) from birth_alerts where player_id = '00000000-0000-0000-0000-00000029f001') = 2
  and not exists(select 1 from birth_alerts where player_id in ('00000000-0000-0000-0000-00000029f002','00000000-0000-0000-0000-00000029f003')));
select pg_temp.ok('S3 · prévenus quand le parent change : le coach et la présidente, pas le parent lui-même',
  birth_alert_people('00000000-0000-0000-0000-00000029f001', '00000000-0000-0000-0000-0000000294a5') @> array['00000000-0000-0000-0000-0000000294a4','00000000-0000-0000-0000-0000000294a1']::uuid[]
  and not ('00000000-0000-0000-0000-0000000294a5'::uuid = any(birth_alert_people('00000000-0000-0000-0000-00000029f001', '00000000-0000-0000-0000-0000000294a5'))));
create temp table mails as select x from jsonb_array_elements(birth_alerts_mail_take()) x;
select pg_temp.ok('S3 · e-mails : le parent est prévenu du changement du coach, le coach de celui du parent',
  exists(select 1 from mails where x->>'email' = 'parent294@exemple.invalid') and exists(select 1 from mails where x->>'email' = 'coach294@exemple.invalid')
  and exists(select 1 from mails where x->>'email' = 'pres294@exemple.invalid'));
select pg_temp.ok('S3 · chaque alerte ne part qu''une fois', jsonb_array_length(birth_alerts_mail_take()) = 0
  and not exists(select 1 from birth_alerts where player_id = '00000000-0000-0000-0000-00000029f001' and mailed_at is null));

-- 4. S4 · colonnes du club
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000294a1');
select pg_temp.err('S4 · le président ne repousse pas la date de validation', $q$update clubs set valid_by = timestamptz '2099-01-01' where id = '00000000-0000-0000-0000-00000029c001'$q$);
select pg_temp.err('S4 · ni le créateur du club', $q$update clubs set created_by = '00000000-0000-0000-0000-0000000294a3' where id = '00000000-0000-0000-0000-00000029c001'$q$);
select pg_temp.run('S4 · le président règle toujours les couleurs et la recherche', $q$update clubs set color1 = '#112233', public_listed = true, postal_code = '91690' where id = '00000000-0000-0000-0000-00000029c001'$q$);
select pg_temp.run('S4 · réglages des droits et missions par défaut', $q$update clubs set coach_sees_fees = true, secretary_sees_fees = true, tech_sees_contacts = true, default_missions = '[]'::jsonb, federation = 'FFBB', affiliation = '12345' where id = '00000000-0000-0000-0000-00000029c001'$q$);
-- 5. S5 · corbeille
select pg_temp.err('S5 · la corbeille ne se lance plus depuis un compte', $q$select purge_trash()$q$);
reset role;
set role anon;
select pg_temp.as_(null);
select pg_temp.err('S5 · ni depuis un visiteur', $q$select purge_trash()$q$);
select pg_temp.err('S1 · un visiteur ne modifie pas les adhésions', $q$update memberships set role = 'president'$q$);
reset role;

-- ménage
delete from birth_alerts where club_id in ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-00000029c002');
delete from push_queue where dedupe_key like 'naiss:%' and user_id in (select id from auth.users where email like '%294@exemple.invalid');
delete from clubs where id in ('00000000-0000-0000-0000-00000029c001','00000000-0000-0000-0000-00000029c002');
delete from profiles where id in (select id from auth.users where email like '%294@exemple.invalid');
delete from auth.users where email like '%294@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.4' as "RÉSULTAT" from r;
