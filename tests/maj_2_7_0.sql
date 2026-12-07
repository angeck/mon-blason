-- mypocketclub · tests ciblés de la base pour la bêta 2.7.0 (n° 349 gymnases d'entente, n° 293 et 298 prêts groupés,
-- n° 202 devis, restauration d'un club, version de la base)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_7_0.sql), puis psql -f tests/maj_2_7_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on crm_quotes, app_meta from authenticated;
grant usage, select on all sequences in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.uid', coalesce(u::text, ''), false), set_config('request.jwt.claims', json_build_object('aal', aal)::text, false) $$;

-- Club A (porteur) : a1 présidente, a2 coach de l'équipe d'entente. Club B (partenaire) : b1 président, b2 coach. Club C : c1 président (étranger).
-- Administrateur : ad.
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000270a1','presa270@exemple.invalid'),('00000000-0000-0000-0000-0000000270a2','coacha270@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000270b1','presb270@exemple.invalid'),('00000000-0000-0000-0000-0000000270b2','coachb270@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000270c1','presc270@exemple.invalid'),('00000000-0000-0000-0000-0000000270ad','admin270@exemple.invalid');
insert into clubs(id, name, city) values ('00000000-0000-0000-0000-00000027c001', 'Club Porteur 270', 'Villeun'),
  ('00000000-0000-0000-0000-00000027c002', 'Club Partenaire 270', 'Villedeux'), ('00000000-0000-0000-0000-00000027c003', 'Club Étranger 270', 'Villetrois');
insert into teams(id, club_id, name, season, state, partner_club_id, partner_name, partner_state) values
 ('00000000-0000-0000-0000-00000027e001','00000000-0000-0000-0000-00000027c001','U15 Entente', season_label(now()), 'Visible', '00000000-0000-0000-0000-00000027c002', 'Club Partenaire 270', 'acceptee'),
 ('00000000-0000-0000-0000-00000027e002','00000000-0000-0000-0000-00000027c001','U11 Seule', season_label(now()), 'Visible', null, '', 'aucune');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-0000000270a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-0000000270a2','coach','active','00000000-0000-0000-0000-00000027e001',null),
 ('00000000-0000-0000-0000-00000027c002','00000000-0000-0000-0000-0000000270b1','president','active',null,null),
 ('00000000-0000-0000-0000-00000027c002','00000000-0000-0000-0000-0000000270b2','coach','active',null,null),
 ('00000000-0000-0000-0000-00000027c003','00000000-0000-0000-0000-0000000270c1','president','active',null,null);
insert into club_gyms(club_id, name, address, position) values
 ('00000000-0000-0000-0000-00000027c001','Gymnase Porteur','1 rue Un, Villeun',0),
 ('00000000-0000-0000-0000-00000027c002','Salle Partenaire','2 rue Deux, Villedeux',0),
 ('00000000-0000-0000-0000-00000027c002','Salle Inutilisée','3 rue Deux, Villedeux',1),
 ('00000000-0000-0000-0000-00000027c003','Salle Étrangère','9 rue Trois, Villetrois',0);
insert into players(id, club_id, team_id, first_name, last_name) values
 ('00000000-0000-0000-0000-0000002700f1','00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-00000027e002','Léa','Martinvent'),
 ('00000000-0000-0000-0000-0000002700f2','00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-00000027e002','Tom','Durandvent'),
 ('00000000-0000-0000-0000-0000002700f3','00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-00000027e002','Zoé','Rivent'),
 ('00000000-0000-0000-0000-0000002700f4','00000000-0000-0000-0000-00000027c003', null,'Max','Ailleurs');
insert into club_vitrines(club_id, slug, enabled) values ('00000000-0000-0000-0000-00000027c001', 'club-porteur-270', true);
-- un entraînement de l'équipe d'entente dans la salle du partenaire (la semaine prochaine), un dans le gymnase du porteur pour l'autre équipe
insert into events(club_id, audience, team_ids, type, title, place, starts_at, duration_min) values
 ('00000000-0000-0000-0000-00000027c001','team', array['00000000-0000-0000-0000-00000027e001'::uuid],'Entraînement','Entraînement U15','Salle Partenaire, 2 rue Deux, Villedeux', now() + interval '3 days', 90),
 ('00000000-0000-0000-0000-00000027c001','team', array['00000000-0000-0000-0000-00000027e002'::uuid],'Entraînement','Entraînement U11','Gymnase Porteur, 1 rue Un, Villeun', now() + interval '4 days', 90);
insert into app_admins(user_id) values ('00000000-0000-0000-0000-0000000270ad') on conflict do nothing;
insert into push_subscriptions(endpoint, user_id, p256dh, auth) values ('https://push.exemple.invalid/b1-270', '00000000-0000-0000-0000-0000000270b1', 'p256dh-0123456789', 'auth-0123');

set role authenticated;
-- ===== n° 349 · gymnases d'une équipe en entente =====
select pg_temp.as_('00000000-0000-0000-0000-0000000270a2');
select pg_temp.ok('349 · coach du club porteur : les gymnases des deux clubs (3), le porteur en tête',
  (select count(*) = 3 and bool_or(name = 'Salle Partenaire') and (array_agg(name order by host desc, pos))[1] = 'Gymnase Porteur' from team_gyms('00000000-0000-0000-0000-00000027e001')));
select pg_temp.ok('349 · chaque gymnase dit son club', (select count(distinct club_name) = 2 from team_gyms('00000000-0000-0000-0000-00000027e001')));
select pg_temp.as_('00000000-0000-0000-0000-0000000270b2');
select pg_temp.ok('349 · coach du club partenaire : la même liste', (select count(*) = 3 from team_gyms('00000000-0000-0000-0000-00000027e001')));
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select pg_temp.ok('349 · équipe sans entente : seulement les gymnases de son club', (select count(*) = 1 from team_gyms('00000000-0000-0000-0000-00000027e002')));
select pg_temp.as_('00000000-0000-0000-0000-0000000270c1');
select pg_temp.err('349 · un club étranger ne lit pas les gymnases de l''équipe', $$select * from team_gyms('00000000-0000-0000-0000-00000027e001')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000270b1');
update club_gyms set name = 'Piraté' where club_id = '00000000-0000-0000-0000-00000027c001';
reset role;
select pg_temp.ok('349 · le président du partenaire ne modifie toujours pas le gymnase du porteur', not exists(select 1 from club_gyms where name = 'Piraté'));
set session_replication_role = replica;
update teams set partner_state = 'demandee' where id = '00000000-0000-0000-0000-00000027e001';
set session_replication_role = default;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a2');
select pg_temp.ok('349 · entente pas encore acceptée : seulement le porteur', (select count(*) = 1 from team_gyms('00000000-0000-0000-0000-00000027e001')));
reset role;
set session_replication_role = replica;
update teams set partner_state = 'acceptee' where id = '00000000-0000-0000-0000-00000027e001';
set session_replication_role = default;
-- vitrine du porteur
set role anon;
select pg_temp.ok('349 · vitrine : « Nos gymnases » ajoute la salle du partenaire utilisée, avec le nom du partenaire',
  (select bool_or(g->>'name' = 'Salle Partenaire' and g->>'partner' = 'Club Partenaire 270' and g->>'address' = '2 rue Deux, Villedeux') from jsonb_array_elements(vitrine_public('club-porteur-270')->'gyms') g));
select pg_temp.ok('349 · vitrine : pas la salle du partenaire qui ne sert pas', (select not bool_or(g->>'name' = 'Salle Inutilisée') from jsonb_array_elements(vitrine_public('club-porteur-270')->'gyms') g));
select pg_temp.ok('349 · vitrine : le gymnase du porteur reste en tête', (vitrine_public('club-porteur-270')->'gyms'->0->>'name') = 'Gymnase Porteur');
select pg_temp.ok('349 · vitrine : le créneau de l''équipe d''entente dans la salle du partenaire', (select bool_or(s->>'gym' = 'Salle Partenaire') from jsonb_array_elements(vitrine_public('club-porteur-270')->'slots') s));
select pg_temp.err('349 · un visiteur n''appelle pas la fonction des gymnases du partenaire', $$select vitrine_partner_gyms('00000000-0000-0000-0000-00000027c001', array['Salle Partenaire'])$$);
reset role;

-- ===== n° 293 et 298 · prêts groupés =====
-- (les lectures de contrôle se font hors du rôle « authenticated » : player_loans n'est lue que par des fonctions)
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select set_player_loans(array['00000000-0000-0000-0000-0000002700f1','00000000-0000-0000-0000-0000002700f2','00000000-0000-0000-0000-0000002700f3']::uuid[], 'sortant',
  '00000000-0000-0000-0000-00000027c002', null, null, null, null, null) as bid \gset
reset role;
select pg_temp.ok('298 · trois prêts créés dans le même groupe', (select count(*) = 3 from player_loans where batch_id = :'bid'));
select pg_temp.ok('298 · une seule notification au président de l''autre club, avec les trois « Prénom N. »',
  (select count(*) = 1 from push_queue where user_id = '00000000-0000-0000-0000-0000000270b1' and dedupe_key = 'pret:' || :'bid')
  and (select bool_and(body like '%Léa M.%' and body like '%Tom D.%' and body like '%Zoé R.%' and title like '3 joueurs%') from push_queue where dedupe_key = 'pret:' || :'bid'));
select pg_temp.ok('298 · jamais le nom complet dans la notification', (select bool_and(body not like '%Martinvent%') from push_queue where dedupe_key = 'pret:' || :'bid'));
select pg_temp.ok('298 · chaque prêt au journal du club', (select count(*) = 3 from action_log where club_id = '00000000-0000-0000-0000-00000027c001' and action = 'Joueur prêté'));
select (select id from player_loans where batch_id = :'bid' order by created_at, id limit 1) as l1, (select id from player_loans where batch_id = :'bid' order by created_at desc, id desc limit 1) as l3 \gset
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select loan_mail_prepare(:'l1') as prep \gset
select pg_temp.ok('298 · e-mail : les trois joueurs dans le même envoi', jsonb_array_length((:'prep')::jsonb->'players') = 3 and (:'prep')::jsonb->>'email' = 'presb270@exemple.invalid');
reset role;
select pg_temp.ok('298 · e-mail : tout le groupe passe « en cours »', (select bool_and(mail_status = 'reserve') from player_loans where batch_id = :'bid'));
select pg_temp.ok('298 · le groupe compte pour un seul e-mail du jour', loan_mails_today('00000000-0000-0000-0000-00000027c001') = 1);
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select loan_mail_finish(:'l3', true, null);
reset role;
select pg_temp.ok('298 · e-mail parti : tout le groupe « envoyé »', (select bool_and(mail_status = 'envoye') from player_loans where batch_id = :'bid'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select pg_temp.err('298 · un second e-mail le même jour reste refusé (1 par jour)', $$select loan_mail_prepare(set_player_loans(array['00000000-0000-0000-0000-0000002700f1']::uuid[], 'sortant', null, 'Club Hors Appli', 'Ailleurs', 'Prénomx', 'Nomx', 'presx@exemple.invalid'))$$);
select pg_temp.err('298 · un joueur d''un autre club refusé', $$select set_player_loans(array['00000000-0000-0000-0000-0000002700f1','00000000-0000-0000-0000-0000002700f4']::uuid[], 'sortant', '00000000-0000-0000-0000-00000027c002', null, null, null, null, null)$$);
select pg_temp.err('298 · liste vide refusée', $$select set_player_loans('{}'::uuid[], 'sortant', '00000000-0000-0000-0000-00000027c002', null, null, null, null, null)$$);
select pg_temp.err('298 · hors appli : e-mail du président obligatoire', $$select set_player_loans(array['00000000-0000-0000-0000-0000002700f1']::uuid[], 'sortant', null, 'Club X', 'Ville', 'A', 'B', 'pas-un-mail')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000270c1');
select pg_temp.err('298 · un autre club ne prête pas nos joueurs', $$select set_player_loans(array['00000000-0000-0000-0000-0000002700f1']::uuid[], 'sortant', '00000000-0000-0000-0000-00000027c002', null, null, null, null, null)$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select set_player_loan('00000000-0000-0000-0000-0000002700f2', 'entrant', '00000000-0000-0000-0000-00000027c003', null, null, null, null, null) as solo \gset
reset role;
select pg_temp.ok('298 · le prêt seul (ancien chemin) marche toujours, sans groupe', (select batch_id is null and ended_at is null from player_loans where id = :'solo'));
select pg_temp.ok('298 · le prêt seul a remplacé celui du groupe pour ce joueur', (select count(*) = 1 from player_loans where player_id = '00000000-0000-0000-0000-0000002700f2' and ended_at is null));
set role authenticated;

-- ===== n° 202 · devis, restauration, version =====
select pg_temp.as_('00000000-0000-0000-0000-0000000270ad', 'aal1');
select pg_temp.err('202 · sans le code à 6 chiffres, pas de devis', $$select admin_issuer_get()$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000270ad', 'aal2');
select admin_issuer_set('{"name":"Entreprise Fictive","siret":"000 000 000 00000","email":"contact@exemple.invalid","pirate":"x"}'::jsonb);
select pg_temp.ok('202 · émetteur enregistré, champs inconnus ignorés', admin_issuer_get()->>'name' = 'Entreprise Fictive' and admin_issuer_get()->'pirate' is null);
select admin_crm_save(null, '{"org":"Club Porteur 270","club_id":"00000000-0000-0000-0000-00000027c001","stage":"test"}'::jsonb) as k \gset
select admin_quote_save(:'k', '{"payer":"club","players":180,"loyalty_clubs":2,"season":"2027-2028","recipient":{"name":"Club Porteur 270","attention":"Présidente"}}'::jsonb) as q \gset
select pg_temp.ok('202 · devis : numéro D-année-001, 2,40 € par joueur, 2 clubs parrainés = − 20 % : 345,60 €',
  (select number = 'D-' || extract(year from current_date) || '-001' and unit_cents = 240 and total_cents = 34560 and status = 'envoye' from admin_quotes(:'k') where id = :'q'));
select pg_temp.ok('202 · devis noté dans l''historique de la fiche', (select count(*) = 1 from jsonb_array_elements(admin_crm_events(:'k')) e where e->>'kind' = 'devis' and e->>'summary' like 'Devis D-%envoyé · 345,60%'));
select admin_quote_save(:'k', '{"payer":"mairie","players":10,"season":"2027-2028"}'::jsonb) as q2 \gset
select pg_temp.ok('202 · deuxième devis : numéro suivant, prix « mairie » 2 €', (select number like '%-002' and unit_cents = 200 and total_cents = 2000 from admin_quotes(:'k') where id = :'q2'));
select pg_temp.err('202 · saison mal écrite refusée', $$select admin_quote_save((select id from crm_contacts where org = 'Club Porteur 270'), '{"players":10,"season":"2027"}'::jsonb)$$);
select pg_temp.err('202 · zéro joueur refusé', $$select admin_quote_save((select id from crm_contacts where org = 'Club Porteur 270'), '{"players":0,"season":"2027-2028"}'::jsonb)$$);
select admin_quote_mark(:'q', 'signe') as m \gset
reset role;
select pg_temp.ok('202 · signé : président du club inscrit validé (devis accepté)', (:'m')::jsonb->>'validated' = 'true'
  and exists(select 1 from sender_validations where club_id = '00000000-0000-0000-0000-00000027c001' and user_id = '00000000-0000-0000-0000-0000000270a1' and reason = 'devis' and ends_at = date '2028-06-30'));
select pg_temp.ok('202 · signé : fiche en « Client »', (select stage = 'client' from crm_contacts where id = :'k'));
select pg_temp.ok('202 · signé : noté dans l''historique', (select count(*) = 1 from jsonb_array_elements(admin_crm_events(:'k')) e where e->>'summary' like '%signé'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select pg_temp.err('202 · un président ne lit pas les devis', $$select * from crm_quotes$$);
select pg_temp.err('202 · ni par la fonction', $$select * from admin_quotes((select contact_id from crm_quotes limit 1))$$);
-- restauration d'un club
reset role;
select set_config('pc.club_delete', 'on', false);
update clubs set deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000270c1' where id = '00000000-0000-0000-0000-00000027c003';
select set_config('pc.club_delete', '', false);
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270a1');
select pg_temp.err('202 · un président ne restaure pas un autre club par la fonction admin', $$select admin_restore_club('00000000-0000-0000-0000-00000027c003')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000270ad', 'aal2');
select admin_restore_club('00000000-0000-0000-0000-00000027c003');
reset role;
select pg_temp.ok('202 · l''administrateur restaure le club de la corbeille', (select deleted_at is null from clubs where id = '00000000-0000-0000-0000-00000027c003'));
select pg_temp.ok('202 · restauration au journal admin', exists(select 1 from admin_log where action = 'club restauré' and club_id = '00000000-0000-0000-0000-00000027c003'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000270ad', 'aal2');
select pg_temp.err('202 · un club pas dans la corbeille : refus', $$select admin_restore_club('00000000-0000-0000-0000-00000027c003')$$);
select pg_temp.ok('202 · version de la base notée (2.7.0 ou plus récente)', string_to_array(admin_base_version()->>'version', '.')::int[] >= array[2,7,0]);
reset role;

-- ménage
delete from sender_validations where club_id in ('00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-00000027c002','00000000-0000-0000-0000-00000027c003');
delete from admin_log where club_id in ('00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-00000027c002','00000000-0000-0000-0000-00000027c003');
delete from crm_contacts where org = 'Club Porteur 270';
delete from player_loans where club_id = '00000000-0000-0000-0000-00000027c001';
delete from clubs where id in ('00000000-0000-0000-0000-00000027c001','00000000-0000-0000-0000-00000027c002','00000000-0000-0000-0000-00000027c003');
delete from app_admins where user_id = '00000000-0000-0000-0000-0000000270ad';
delete from push_subscriptions where endpoint like '%-270';
delete from auth.users where email like '%270@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.7.0' as "RÉSULTAT" from r;
