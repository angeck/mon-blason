-- mypocketclub · tests ciblés de la base pour la bêta 2.9.15 (n° 364 : rattacher une fiche du CRM à une fiche existante). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_15.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_15.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid, aal text default 'aal2') returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', aal)::text, false) $$;
create temp table v(x text); grant all on v to authenticated, anon;

insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000364a01', 'admin364@exemple.invalid'), ('00000000-0000-0000-0000-000000364a02', 'pres364@exemple.invalid');
insert into app_admins(user_id) values ('00000000-0000-0000-0000-000000364a01') on conflict do nothing;
insert into clubs(id, name) values ('00000000-0000-0000-0000-000000364c01', 'Club Imaginaire 364'), ('00000000-0000-0000-0000-000000364c02', 'Autre Club 364');
-- fiche gardée : le prospect créé à la main (sans e-mail) ; fiche rattachée : celle de la demande de test
insert into crm_contacts(id, org, contact_name, contact_role, sport, stage, interest, next_action, next_at, created_at, people) values
 ('00000000-0000-0000-0000-000000364b01', 'ESSAI VOLLEY 364', 'Marie Exemple', 'présidente', 'Volley', 'prospect', 1, 'Rappeler', current_date + 3, now() - interval '10 days',
  '[{"name":"Jo Fictif","role":"coach","phone":"","email":""}]');
insert into crm_contacts(id, org, contact_name, contact_role, contact_email, city, stage, interest, next_action, next_at, current_tool, wants, people) values
 ('00000000-0000-0000-0000-000000364b02', 'ESSAI 364', '', 'Présidente', 'marie364@exemple.invalid', 'Exempleville', 'test', 3, 'Rappeler : demande de test', current_date, 'Outil Z', 'Tester deux équipes',
  '[{"name":"Jo Fictif","role":"coach","phone":"0600000000","email":""},{"name":"Léo Fictif","role":"trésorier","phone":"","email":""}]');
insert into crm_events(contact_id, kind, summary) values ('00000000-0000-0000-0000-000000364b01', 'appel', 'Premier appel'),
  ('00000000-0000-0000-0000-000000364b02', 'mail_recu', 'Demande de test reçue');
insert into crm_quotes(contact_id, number, unit_cents, players) values ('00000000-0000-0000-0000-000000364b02', 'D-2099-364', 240, 50);
delete from crm_inbox where body like '%364%';
insert into crm_inbox(body, status, contact_id) values ('Phrase rangée 364', 'range', '00000000-0000-0000-0000-000000364b02');

select pg_temp.ok('364 · un visiteur ne lance pas admin_crm_merge', not has_function_privilege('anon', 'admin_crm_merge(uuid,uuid)', 'execute'));
select pg_temp.ok('364 · crm_stage_rank fermée aux comptes', not has_function_privilege('authenticated', 'crm_stage_rank(text)', 'execute'));
select pg_temp.as_('00000000-0000-0000-0000-000000364a02');
select pg_temp.err('364 · un compte qui n''est pas administrateur est refusé', $q$select admin_crm_merge('00000000-0000-0000-0000-000000364b02', '00000000-0000-0000-0000-000000364b01')$q$);
select pg_temp.as_('00000000-0000-0000-0000-000000364a01', 'aal1');
select pg_temp.err('364 · administrateur sans le code à 6 chiffres : refusé', $q$select admin_crm_merge('00000000-0000-0000-0000-000000364b02', '00000000-0000-0000-0000-000000364b01')$q$);
select pg_temp.as_('00000000-0000-0000-0000-000000364a01');
select pg_temp.err('364 · une fiche ne se rattache pas à elle-même', $q$select admin_crm_merge('00000000-0000-0000-0000-000000364b01', '00000000-0000-0000-0000-000000364b01')$q$);
insert into v select admin_crm_merge('00000000-0000-0000-0000-000000364b02', '00000000-0000-0000-0000-000000364b01')::text;
select pg_temp.ok('364 · rend la fiche gardée', (select x from v limit 1) = '00000000-0000-0000-0000-000000364b01');
select pg_temp.ok('364 · la fiche rattachée est effacée', not exists(select 1 from crm_contacts where id = '00000000-0000-0000-0000-000000364b02'));
select pg_temp.ok('364 · nom et contact principal de la fiche gardée inchangés', (select org = 'ESSAI VOLLEY 364' and contact_name = 'Marie Exemple' and contact_role = 'présidente' from crm_contacts where id = '00000000-0000-0000-0000-000000364b01'));
select pg_temp.ok('364 · cases vides remplies (e-mail, ville, outil, souhait)', (select contact_email = 'marie364@exemple.invalid' and city = 'Exempleville' and current_tool = 'Outil Z' and wants = 'Tester deux équipes' and sport = 'Volley' from crm_contacts where id = '00000000-0000-0000-0000-000000364b01'));
select pg_temp.ok('364 · état le plus avancé (En test) et intérêt le plus fort', (select stage = 'test' and interest = 3 from crm_contacts where id = '00000000-0000-0000-0000-000000364b01'));
select pg_temp.ok('364 · prochaine action de la fiche gardée gardée', (select next_action = 'Rappeler' and next_at = current_date + 3 from crm_contacts where id = '00000000-0000-0000-0000-000000364b01'));
select pg_temp.ok('364 · personnes réunies, sans doublon (Jo une fois, Léo ajouté)', (select jsonb_array_length(people) = 2 and people @> '[{"name":"Léo Fictif"}]' from crm_contacts where id = '00000000-0000-0000-0000-000000364b01'));
select pg_temp.ok('364 · les échanges passent dans la fiche gardée, plus une note qui le dit',
  (select count(*) = 3 from crm_events where contact_id = '00000000-0000-0000-0000-000000364b01')
  and exists(select 1 from crm_events where contact_id = '00000000-0000-0000-0000-000000364b01' and kind = 'note' and summary like 'Fiche « ESSAI 364 »%rattachée%Rappeler : demande de test%'));
select pg_temp.ok('364 · le devis passe dans la fiche gardée', (select contact_id = '00000000-0000-0000-0000-000000364b01' from crm_quotes where number = 'D-2099-364'));
select pg_temp.ok('364 · la phrase rangée aussi', (select contact_id = '00000000-0000-0000-0000-000000364b01' from crm_inbox where body = 'Phrase rangée 364'));
select pg_temp.ok('364 · inscrit au journal admin', exists(select 1 from admin_log where action = 'fiches CRM rattachées' and detail->>'nom_rattache' = 'ESSAI 364'));

-- lien vers un club inscrit : il suit ; deux clubs différents : refus
insert into crm_contacts(id, org, club_id) values ('00000000-0000-0000-0000-000000364b03', 'Fiche reliée 364', '00000000-0000-0000-0000-000000364c01'),
  ('00000000-0000-0000-0000-000000364b04', 'Fiche sans club 364', null), ('00000000-0000-0000-0000-000000364b05', 'Autre fiche reliée 364', '00000000-0000-0000-0000-000000364c02');
insert into v select admin_crm_merge('00000000-0000-0000-0000-000000364b03', '00000000-0000-0000-0000-000000364b04')::text;
select pg_temp.ok('364 · le lien vers le club inscrit suit la fiche gardée', (select club_id = '00000000-0000-0000-0000-000000364c01' from crm_contacts where id = '00000000-0000-0000-0000-000000364b04'));
select pg_temp.err('364 · deux fiches reliées à deux clubs différents : refus', $q$select admin_crm_merge('00000000-0000-0000-0000-000000364b05', '00000000-0000-0000-0000-000000364b04')$q$);
select pg_temp.ok('364 · après un refus, rien n''a bougé', exists(select 1 from crm_contacts where id = '00000000-0000-0000-0000-000000364b05' and club_id = '00000000-0000-0000-0000-000000364c02'));
-- fiche gardée sans contact : le contact de l'autre devient le contact principal ; « Perdu » cède devant « Prospect »
insert into crm_contacts(id, org, stage, lost_reason) values ('00000000-0000-0000-0000-000000364b06', 'Vide 364', 'perdu', 'Plus de nouvelles');
insert into crm_contacts(id, org, contact_name, contact_phone, stage) values ('00000000-0000-0000-0000-000000364b07', 'Plein 364', 'Sam Fictif', '0611111111', 'prospect');
insert into v select admin_crm_merge('00000000-0000-0000-0000-000000364b07', '00000000-0000-0000-0000-000000364b06')::text;
select pg_temp.ok('364 · contact principal repris quand la fiche gardée n''en a pas (pas en double dans les personnes)',
  (select contact_name = 'Sam Fictif' and contact_phone = '0611111111' and jsonb_array_length(people) = 0 from crm_contacts where id = '00000000-0000-0000-0000-000000364b06'));
select pg_temp.ok('364 · Prospect l''emporte sur Perdu (raison de la perte vidée)', (select stage = 'prospect' and lost_reason = '' from crm_contacts where id = '00000000-0000-0000-0000-000000364b06'));
select pg_temp.ok('version de la base 2.9.15', (select v->>'version' = '2.9.15' from app_meta where k = 'base_version'));

-- ménage
select pg_temp.as_(null);
delete from crm_contacts where org like '%364%';
delete from crm_inbox where body like '%364%';
delete from admin_log where action = 'fiches CRM rattachées' and detail->>'nom_rattache' like '%364%';
delete from app_admins where user_id = '00000000-0000-0000-0000-000000364a01';
delete from clubs where id in ('00000000-0000-0000-0000-000000364c01', '00000000-0000-0000-0000-000000364c02');
delete from auth.users where email ilike '%364@exemple.invalid';
\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.15' as "RÉSULTAT" from r;
