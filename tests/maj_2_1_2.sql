-- mypocketclub · tests ciblés de la base pour la bêta 2.1.2 (n° 342 : fermer et rouvrir la discussion d'un rendez-vous)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_1_2.sql), puis psql -f tests/maj_2_1_2.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated; grant usage on sequence r_n_seq to authenticated;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

-- Club, deux équipes ; a1 présidente, a2 coach U17, a3 parent d'un enfant U17 (sans compte), a4 joueuse U17 de 16 ans (son compte),
-- a5 parent de a4, a6 supporteur, a7 trésorier, a8 bureau « Événements », a9 parent U15, a10 parent arrivé plus tard en U17
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000410a1','pres@exemple.invalid'),('00000000-0000-0000-0000-0000000410a2','coach@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000410a3','parent@exemple.invalid'),('00000000-0000-0000-0000-0000000410a4','mineure@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000410a5','parentm@exemple.invalid'),('00000000-0000-0000-0000-0000000410a6','sup@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000410a7','tres@exemple.invalid'),('00000000-0000-0000-0000-0000000410a8','event@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000410a9','parent15@exemple.invalid'),('00000000-0000-0000-0000-000000041010','nouveau@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000041c001', 'Club Imaginaire 212');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000041e001','00000000-0000-0000-0000-00000041c001','U17 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000041e002','00000000-0000-0000-0000-00000041c001','U15 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a2','coach','active','00000000-0000-0000-0000-00000041e001',null),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a3','parent','active','00000000-0000-0000-0000-00000041e001',null),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a4','joueur','active','00000000-0000-0000-0000-00000041e001',null),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a5','parent','active','00000000-0000-0000-0000-00000041e001',null),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a6','supporteur','active',null,null),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a7','bureau','active',null,'Trésorier'),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a8','bureau','active',null,'Membre du bureau'),
 ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a9','parent','active','00000000-0000-0000-0000-00000041e002',null);
insert into board_areas(club_id, user_id, area) values ('00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-0000000410a8','evenements');
insert into players(id, club_id, team_id, user_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-0000000410b1','00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-00000041e001',null,'Léo','Inventé','2011-03-01'),
 ('00000000-0000-0000-0000-0000000410b2','00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-00000041e001','00000000-0000-0000-0000-0000000410a4','Jade','Fictive', current_date - interval '16 years'),
 ('00000000-0000-0000-0000-0000000410b3','00000000-0000-0000-0000-00000041c001','00000000-0000-0000-0000-00000041e002',null,'Tom','Imaginaire','2012-05-01');
insert into player_parents(player_id, user_id) values
 ('00000000-0000-0000-0000-0000000410b1','00000000-0000-0000-0000-0000000410a3'),
 ('00000000-0000-0000-0000-0000000410b2','00000000-0000-0000-0000-0000000410a5'),
 ('00000000-0000-0000-0000-0000000410b3','00000000-0000-0000-0000-0000000410a9');
insert into push_subscriptions(endpoint, user_id, p256dh, auth) select 'https://push.exemple.invalid/' || id, id, 'p256dh-0123456789', 'auth-0123' from auth.users where email like '%@exemple.invalid' and id::text like '00000000-0000-0000-0000-000000041%';
-- rendez-vous : un match U17 (créé par le coach), une fête de tout le club (supporteurs compris), un entraînement, « personnes choisies »
insert into events(id, club_id, type, title, starts_at, audience, team_ids, people, with_supporters, created_by) values
 ('00000000-0000-0000-0000-0000004100e1','00000000-0000-0000-0000-00000041c001','Match','Match U17', now() + interval '3 days','team', array['00000000-0000-0000-0000-00000041e001'::uuid], '{}', false, '00000000-0000-0000-0000-0000000410a2'),
 ('00000000-0000-0000-0000-0000004100e2','00000000-0000-0000-0000-00000041c001','Événement','Soirée fluo', now() + interval '10 days','club', '{}', '{}', true, '00000000-0000-0000-0000-0000000410a1'),
 ('00000000-0000-0000-0000-0000004100e3','00000000-0000-0000-0000-00000041c001','Entraînement','Entraînement U17', now() + interval '2 days','team', array['00000000-0000-0000-0000-00000041e001'::uuid], '{}', false, '00000000-0000-0000-0000-0000000410a2'),
 ('00000000-0000-0000-0000-0000004100e4','00000000-0000-0000-0000-00000041c001','Réunion','Réunion à deux', now() + interval '5 days','people', '{}', array['00000000-0000-0000-0000-0000000410a2'::uuid,'00000000-0000-0000-0000-0000000410a4'::uuid], false, '00000000-0000-0000-0000-0000000410a1');
delete from push_queue;

set role authenticated;
-- la présidente ouvre la discussion de la fête de tout le club ; le coach celle de son match
select pg_temp.as_('00000000-0000-0000-0000-0000000410a1');
select event_chat_open('00000000-0000-0000-0000-0000004100e2') as g2 \gset
select pg_temp.as_('00000000-0000-0000-0000-0000000410a2');
select event_chat_open('00000000-0000-0000-0000-0000004100e1') as g1 \gset
select pg_temp.as_('00000000-0000-0000-0000-0000000410a3');
insert into messages(group_id, user_id, body) values (:'g2', '00000000-0000-0000-0000-0000000410a3', 'Je viens avec un gâteau');
select pg_temp.ok('Avant · un parent écrit dans la discussion de la fête', exists(select 1 from messages where group_id = :'g2'));
select pg_temp.err('Fermer · un parent ne ferme pas la discussion', $$select event_chat_close('00000000-0000-0000-0000-0000004100e2')$$);
update groups set closed_at = now() where event_id = '00000000-0000-0000-0000-0000004100e2';
reset role;
select pg_temp.ok('Fermer · un parent ne la ferme pas non plus en changeant le groupe', (select closed_at from groups where id = :'g2') is null);
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000410a9');
select pg_temp.err('Fermer · un parent d''une autre équipe ne ferme pas la discussion du match', $$select event_chat_close('00000000-0000-0000-0000-0000004100e1')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000410a8');
select pg_temp.ok('Fermer · le bureau « Événements » ferme la discussion de la fête', event_chat_close('00000000-0000-0000-0000-0000004100e2') = :'g2');
select pg_temp.ok('Fermer · elle est notée fermée pour un membre', (select closed from event_chats('00000000-0000-0000-0000-00000041c001') where event_id = '00000000-0000-0000-0000-0000004100e2'));
select pg_temp.ok('Fermer · le match du coach reste ouvert', not (select closed from event_chats('00000000-0000-0000-0000-00000041c001') where event_id = '00000000-0000-0000-0000-0000004100e1'));
select pg_temp.as_('00000000-0000-0000-0000-0000000410a3');
select pg_temp.ok('Fermée · le parent lit encore les messages', exists(select 1 from messages where group_id = :'g2'));
select pg_temp.err('Fermée · le parent n''y écrit plus', $$insert into messages(group_id, user_id, body) values ('$$ || :'g2' || $$', '00000000-0000-0000-0000-0000000410a3', 'encore')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000410a1');
select pg_temp.err('Fermée · la présidente non plus (lecture seule pour tous)', $$insert into messages(group_id, user_id, body) values ('$$ || :'g2' || $$', '00000000-0000-0000-0000-0000000410a1', 'encore')$$);
select pg_temp.err('Fermée · personne ne la rejoint', $$select event_chat_join('00000000-0000-0000-0000-0000004100e2')$$);
insert into event_infos(event_id, author, body) values ('00000000-0000-0000-0000-0000004100e2', '00000000-0000-0000-0000-0000000410a1', 'Parking plein, passez par la porte arrière');
select pg_temp.ok('Fermée · les annonces de l''organisation restent possibles', exists(select 1 from event_infos where event_id = '00000000-0000-0000-0000-0000004100e2'));
reset role;
select pg_temp.ok('Annonce · la notification s''appelle « Annonce · … »', exists(select 1 from push_queue where title = 'Annonce · Soirée fluo'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000410a1');
select pg_temp.ok('Rouvrir · la présidente la rouvre : même groupe', event_chat_open('00000000-0000-0000-0000-0000004100e2') = :'g2');
select pg_temp.ok('Rouvrir · elle n''est plus notée fermée', not (select closed from event_chats('00000000-0000-0000-0000-00000041c001') where event_id = '00000000-0000-0000-0000-0000004100e2'));
select pg_temp.as_('00000000-0000-0000-0000-0000000410a3');
insert into messages(group_id, user_id, body) values (:'g2', '00000000-0000-0000-0000-0000000410a3', 'Merci !');
select pg_temp.ok('Rouvrir · le parent y écrit de nouveau', (select count(*) from messages where group_id = :'g2') = 2);
select pg_temp.as_('00000000-0000-0000-0000-0000000410a2');
select pg_temp.err('Fermer · pas de discussion à fermer sur l''entraînement', $$select event_chat_close('00000000-0000-0000-0000-0000004100e3')$$);
select pg_temp.ok('Fermer · le coach ferme la discussion de son match', event_chat_close('00000000-0000-0000-0000-0000004100e1') = :'g1');
select closed_at as c1 from groups where id = :'g1' \gset
select event_chat_close('00000000-0000-0000-0000-0000004100e1') \gset z_
select pg_temp.ok('Fermer · fermer deux fois ne change pas l''heure de fermeture', (select closed_at from groups where id = :'g1') = :'c1'::timestamptz);
reset role;
select pg_temp.ok('Droits · la fonction interne « qui gère la discussion » est fermée aux comptes',
  not has_function_privilege('authenticated', 'event_chat_manager(uuid)', 'execute'));
select pg_temp.ok('Droits · le visiteur ne ferme pas une discussion', not has_function_privilege('anon', 'event_chat_close(uuid)', 'execute'));
select pg_temp.as_(null);

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.1.2' as "RÉSULTAT" from r;
