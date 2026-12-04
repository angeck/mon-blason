-- mypocketclub · tests ciblés de la base pour la bêta 2.1.0 (chantier claude/78 : image, discussion et infos d'un rendez-vous, relance par équipe)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_1_0.sql), puis psql -f tests/maj_2_1_0.sql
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
 ('00000000-0000-0000-0000-0000000210a1','pres@exemple.invalid'),('00000000-0000-0000-0000-0000000210a2','coach@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000210a3','parent@exemple.invalid'),('00000000-0000-0000-0000-0000000210a4','mineure@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000210a5','parentm@exemple.invalid'),('00000000-0000-0000-0000-0000000210a6','sup@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000210a7','tres@exemple.invalid'),('00000000-0000-0000-0000-0000000210a8','event@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000210a9','parent15@exemple.invalid'),('00000000-0000-0000-0000-000000021010','nouveau@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000021c001', 'Club Imaginaire 210');
insert into teams(id, club_id, name, season, state) values
 ('00000000-0000-0000-0000-00000021e001','00000000-0000-0000-0000-00000021c001','U17 Test', season_label(now()), 'Visible'),
 ('00000000-0000-0000-0000-00000021e002','00000000-0000-0000-0000-00000021c001','U15 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a1','president','active',null,null),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a2','coach','active','00000000-0000-0000-0000-00000021e001',null),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a3','parent','active','00000000-0000-0000-0000-00000021e001',null),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a4','joueur','active','00000000-0000-0000-0000-00000021e001',null),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a5','parent','active','00000000-0000-0000-0000-00000021e001',null),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a6','supporteur','active',null,null),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a7','bureau','active',null,'Trésorier'),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a8','bureau','active',null,'Membre du bureau'),
 ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a9','parent','active','00000000-0000-0000-0000-00000021e002',null);
insert into board_areas(club_id, user_id, area) values ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-0000000210a8','evenements');
insert into players(id, club_id, team_id, user_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-0000000210b1','00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-00000021e001',null,'Léo','Inventé','2011-03-01'),
 ('00000000-0000-0000-0000-0000000210b2','00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-00000021e001','00000000-0000-0000-0000-0000000210a4','Jade','Fictive', current_date - interval '16 years'),
 ('00000000-0000-0000-0000-0000000210b3','00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-00000021e002',null,'Tom','Imaginaire','2012-05-01');
insert into player_parents(player_id, user_id) values
 ('00000000-0000-0000-0000-0000000210b1','00000000-0000-0000-0000-0000000210a3'),
 ('00000000-0000-0000-0000-0000000210b2','00000000-0000-0000-0000-0000000210a5'),
 ('00000000-0000-0000-0000-0000000210b3','00000000-0000-0000-0000-0000000210a9');
insert into push_subscriptions(endpoint, user_id, p256dh, auth) select 'https://push.exemple.invalid/' || id, id, 'p256dh-0123456789', 'auth-0123' from auth.users where email like '%@exemple.invalid' and id::text like '00000000-0000-0000-0000-000000021%';
-- rendez-vous : un match U17 (créé par le coach), une fête de tout le club (supporteurs compris), un entraînement, « personnes choisies »
insert into events(id, club_id, type, title, starts_at, audience, team_ids, people, with_supporters, created_by) values
 ('00000000-0000-0000-0000-0000002100e1','00000000-0000-0000-0000-00000021c001','Match','Match U17', now() + interval '3 days','team', array['00000000-0000-0000-0000-00000021e001'::uuid], '{}', false, '00000000-0000-0000-0000-0000000210a2'),
 ('00000000-0000-0000-0000-0000002100e2','00000000-0000-0000-0000-00000021c001','Événement','Soirée fluo', now() + interval '10 days','club', '{}', '{}', true, '00000000-0000-0000-0000-0000000210a1'),
 ('00000000-0000-0000-0000-0000002100e3','00000000-0000-0000-0000-00000021c001','Entraînement','Entraînement U17', now() + interval '2 days','team', array['00000000-0000-0000-0000-00000021e001'::uuid], '{}', false, '00000000-0000-0000-0000-0000000210a2'),
 ('00000000-0000-0000-0000-0000002100e4','00000000-0000-0000-0000-00000021c001','Réunion','Réunion à deux', now() + interval '5 days','people', '{}', array['00000000-0000-0000-0000-0000000210a2'::uuid,'00000000-0000-0000-0000-0000000210a4'::uuid], false, '00000000-0000-0000-0000-0000000210a1');
delete from push_queue;

set role authenticated;
-- =====================================================================
-- A · n° 339 : image
-- =====================================================================
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
insert into storage.objects(bucket_id, name) values ('event-images', '00000000-0000-0000-0000-00000021c001/00000000-0000-0000-0000-0000002100e1/abc123def.jpg');
select pg_temp.ok('A · le coach ajoute l''image de son match', exists(select 1 from storage.objects where name like '%abc123def.jpg'));
update events set image_path = '00000000-0000-0000-0000-00000021c001/00000000-0000-0000-0000-0000002100e1/abc123def.jpg' where id = '00000000-0000-0000-0000-0000002100e1';
select pg_temp.ok('A · le chemin de l''image est noté sur le match', (select image_path from events where id = '00000000-0000-0000-0000-0000002100e1') is not null);
select pg_temp.err('A · pas d''image sur un entraînement (règle de la base)',
  $$update events set image_path = '00000000-0000-0000-0000-00000021c001/00000000-0000-0000-0000-0000002100e3/abc123def.jpg' where id = '00000000-0000-0000-0000-0000002100e3'$$);
select pg_temp.err('A · un chemin qui ne suit pas « club/rendez-vous/nom.jpg » est refusé',
  $$update events set image_path = 'autre/chose.png' where id = '00000000-0000-0000-0000-0000002100e1'$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
select pg_temp.ok('A · un parent de l''équipe voit l''image', exists(select 1 from storage.objects where name like '%abc123def.jpg'));
select pg_temp.err('A · un parent ne dépose pas d''image', $$insert into storage.objects(bucket_id, name) values ('event-images', '00000000-0000-0000-0000-00000021c001/00000000-0000-0000-0000-0000002100e1/zzz999zzz.jpg')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a9');
select pg_temp.ok('A · un parent d''une autre équipe ne voit pas l''image du match', not exists(select 1 from storage.objects where name like '%abc123def.jpg'));
select pg_temp.as_('00000000-0000-0000-0000-0000000210a1');
select pg_temp.err('A · le club du chemin doit être celui du rendez-vous',
  $$insert into storage.objects(bucket_id, name) values ('event-images', '00000000-0000-0000-0000-00000021c099/00000000-0000-0000-0000-0000002100e2/abc123def.jpg')$$);

-- =====================================================================
-- B · n° 340 : discussion
-- =====================================================================
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
select pg_temp.err('B · un parent n''ouvre pas la discussion', $$select event_chat_open('00000000-0000-0000-0000-0000002100e1')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
select event_chat_open('00000000-0000-0000-0000-0000002100e1') as g1 \gset
reset role;
select pg_temp.ok('B · match : le groupe est rattaché au rendez-vous, au nom du match', exists(select 1 from groups where id = :'g1' and event_id = '00000000-0000-0000-0000-0000002100e1' and name = 'Match U17'));
select pg_temp.ok('B · match : coach, parent, joueuse de 16 ans et sa mère sont dans la discussion',
  (select count(*) from group_members where group_id = :'g1' and user_id in ('00000000-0000-0000-0000-0000000210a2','00000000-0000-0000-0000-0000000210a3','00000000-0000-0000-0000-0000000210a4','00000000-0000-0000-0000-0000000210a5')) = 4);
select pg_temp.ok('B · match : la présidente et le bureau « Événements » y sont, pas le trésorier',
  exists(select 1 from group_members where group_id = :'g1' and user_id = '00000000-0000-0000-0000-0000000210a1')
  and exists(select 1 from group_members where group_id = :'g1' and user_id = '00000000-0000-0000-0000-0000000210a8')
  and not exists(select 1 from group_members where group_id = :'g1' and user_id = '00000000-0000-0000-0000-0000000210a7'));
select pg_temp.ok('B · match : ni le parent d''une autre équipe, ni le supporteur',
  not exists(select 1 from group_members where group_id = :'g1' and user_id in ('00000000-0000-0000-0000-0000000210a9','00000000-0000-0000-0000-0000000210a6')));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
select pg_temp.ok('B · rouvrir la discussion rend le même groupe', event_chat_open('00000000-0000-0000-0000-0000002100e1') = :'g1');
select pg_temp.err('B · pas de discussion pour un entraînement', $$select event_chat_open('00000000-0000-0000-0000-0000002100e3')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a1');
select pg_temp.err('B · pas de discussion pour « Personnes choisies » (un adulte et une mineure)', $$select event_chat_open('00000000-0000-0000-0000-0000002100e4')$$);
select event_chat_open('00000000-0000-0000-0000-0000002100e2') as g2 \gset
reset role;
select pg_temp.ok('B · fête du club : tous les membres prévenus y sont (dont la joueuse de 16 ans), jamais le supporteur',
  (select count(*) from group_members where group_id = :'g2') = 8
  and not exists(select 1 from group_members where group_id = :'g2' and user_id = '00000000-0000-0000-0000-0000000210a6'));
set role authenticated;
-- écrire, inviter, créer à la main
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
insert into messages(group_id, user_id, body) values (:'g1', '00000000-0000-0000-0000-0000000210a3', 'Il me reste 2 places pour samedi');
select pg_temp.ok('B · un parent écrit dans la discussion (covoiturage)', exists(select 1 from messages where group_id = :'g1' and body like 'Il me reste%'));
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
select pg_temp.err('B · personne n''ajoute un membre à la main dans le groupe d''un rendez-vous',
  format($$insert into group_members(group_id, user_id) values (%L, '00000000-0000-0000-0000-0000000210a9')$$, :'g1'));
select pg_temp.err('B · un groupe de rendez-vous ne se crée pas directement',
  $$insert into groups(club_id, name, created_by, event_id) values ('00000000-0000-0000-0000-00000021c001', 'Copie', '00000000-0000-0000-0000-0000000210a2', '00000000-0000-0000-0000-0000002100e1')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
select pg_temp.ok('B · liste des discussions : le parent voit celle du match et en est membre',
  exists(select 1 from event_chats('00000000-0000-0000-0000-00000021c001') where event_id = '00000000-0000-0000-0000-0000002100e1' and member));
-- rejoindre plus tard
reset role;
insert into memberships(club_id, user_id, role, status, team_id) values ('00000000-0000-0000-0000-00000021c001','00000000-0000-0000-0000-000000021010','parent','active','00000000-0000-0000-0000-00000021e001');
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-000000021010');
select pg_temp.ok('B · un parent arrivé après l''ouverture rejoint la discussion', event_chat_join('00000000-0000-0000-0000-0000002100e1') = :'g1');
select pg_temp.as_('00000000-0000-0000-0000-0000000210a7');
select pg_temp.err('B · le trésorier ne rejoint pas la discussion d''un match', $$select event_chat_join('00000000-0000-0000-0000-0000002100e1')$$);
-- lecture seule 2 jours après
reset role; update events set starts_at = now() - interval '3 days' where id = '00000000-0000-0000-0000-0000002100e1'; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
select pg_temp.err('B · 2 jours après la fin, la discussion est en lecture seule',
  format($$insert into messages(group_id, user_id, body) values (%L, '00000000-0000-0000-0000-0000000210a3', 'Trop tard')$$, :'g1'));
select pg_temp.ok('B · les anciens messages restent lisibles', exists(select 1 from messages where group_id = :'g1'));
reset role; update events set starts_at = now() + interval '3 days' where id = '00000000-0000-0000-0000-0000002100e1'; set role authenticated;
-- règle des mineurs des autres groupes inchangée
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
select pg_temp.err('B · un groupe libre coach + joueuse mineure sans parent reste refusé',
  $$with g as (insert into groups(club_id, name, created_by) values ('00000000-0000-0000-0000-00000021c001', 'Libre', '00000000-0000-0000-0000-0000000210a2') returning id)
    insert into group_members(group_id, user_id) select id, u from g, (values ('00000000-0000-0000-0000-0000000210a2'::uuid), ('00000000-0000-0000-0000-0000000210a4'::uuid)) v(u)$$);

-- =====================================================================
-- C · n° 340 : infos de l'organisation
-- =====================================================================
reset role; delete from push_queue; set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
insert into event_infos(event_id, author, body) values ('00000000-0000-0000-0000-0000002100e1', '00000000-0000-0000-0000-0000000210a2', 'Parking plein : passez par la porte arrière');
select pg_temp.ok('C · le coach publie une info sur son match', exists(select 1 from event_infos where body like 'Parking plein%'));
reset role;
select pg_temp.ok('C · l''info part en notification au parent et à la joueuse, pas au coach qui l''écrit',
  exists(select 1 from push_queue where user_id = '00000000-0000-0000-0000-0000000210a3' and (title like 'Info · Match U17%' or title like 'Annonce · Match U17%'))
  and exists(select 1 from push_queue where user_id = '00000000-0000-0000-0000-0000000210a4' and dedupe_key like 'evinfo:%')
  and not exists(select 1 from push_queue where user_id = '00000000-0000-0000-0000-0000000210a2'));
select pg_temp.ok('C · rien au parent d''une autre équipe', not exists(select 1 from push_queue where user_id = '00000000-0000-0000-0000-0000000210a9'));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
select pg_temp.ok('C · le parent lit l''info', exists(select 1 from event_infos where body like 'Parking plein%'));
select pg_temp.err('C · le parent ne publie pas d''info',
  $$insert into event_infos(event_id, author, body) values ('00000000-0000-0000-0000-0000002100e1', '00000000-0000-0000-0000-0000000210a3', 'Moi aussi')$$);
update event_infos set body = 'Piraté' where event_id = '00000000-0000-0000-0000-0000002100e1';
select pg_temp.ok('C · le parent ne modifie pas l''info', not exists(select 1 from event_infos where body = 'Piraté'));
select pg_temp.as_('00000000-0000-0000-0000-0000000210a9');
select pg_temp.ok('C · un parent d''une autre équipe ne lit pas l''info', not exists(select 1 from event_infos where event_id = '00000000-0000-0000-0000-0000002100e1'));
select pg_temp.as_('00000000-0000-0000-0000-0000000210a8');
insert into event_infos(event_id, author, body) values ('00000000-0000-0000-0000-0000002100e2', '00000000-0000-0000-0000-0000000210a8', 'Bracelets offerts à l''entrée');
select pg_temp.ok('C · le bureau « Événements » publie sur la fête du club', exists(select 1 from event_infos where body like 'Bracelets%'));
update event_infos set body = 'Bracelets lumineux offerts' where body like 'Bracelets%';
select pg_temp.ok('C · il la modifie', exists(select 1 from event_infos where body = 'Bracelets lumineux offerts'));

-- =====================================================================
-- D · n° 341 : relancer une seule équipe
-- =====================================================================
select pg_temp.as_('00000000-0000-0000-0000-0000000210a1');
select pg_temp.ok('D · la présidente relance les sans-réponse de U15 sur la fête (le parent U15)',
  remind_event_team('00000000-0000-0000-0000-0000002100e2', '00000000-0000-0000-0000-00000021e002') = 1);
reset role;
select pg_temp.ok('D · le rappel vise le parent U15 seulement',
  (select people = array['00000000-0000-0000-0000-0000000210a9'::uuid] from announcements where event_id = '00000000-0000-0000-0000-0000002100e2' and kind = 'relance'));
set role authenticated;
select pg_temp.err('D · une deuxième relance de U15 dans les 12 heures est refusée',
  $$select remind_event_team('00000000-0000-0000-0000-0000002100e2', '00000000-0000-0000-0000-00000021e002')$$);
select pg_temp.ok('D · U17 se relance à part', remind_event_team('00000000-0000-0000-0000-0000002100e2', '00000000-0000-0000-0000-00000021e001') >= 3);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a3');
select pg_temp.err('D · un parent ne relance pas', $$select remind_event_team('00000000-0000-0000-0000-0000002100e1', '00000000-0000-0000-0000-00000021e001')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
select pg_temp.err('D · une équipe non invitée ne se relance pas', $$select remind_event_team('00000000-0000-0000-0000-0000002100e1', '00000000-0000-0000-0000-00000021e002')$$);

-- =====================================================================
-- E · effacement avec le rendez-vous
-- =====================================================================
select pg_temp.as_('00000000-0000-0000-0000-0000000210a2');
delete from events where id = '00000000-0000-0000-0000-0000002100e1';
reset role;
select pg_temp.ok('E · rendez-vous supprimé : sa discussion, ses messages et ses infos aussi',
  not exists(select 1 from groups where id = :'g1') and not exists(select 1 from messages where group_id = :'g1')
  and not exists(select 1 from event_infos where event_id = '00000000-0000-0000-0000-0000002100e1'));
select pg_temp.ok('Droits · fonctions internes fermées aux comptes (personnes de la discussion, personne d''une équipe)',
  not has_function_privilege('authenticated', 'event_chat_people(uuid)', 'execute') and not has_function_privilege('authenticated', 'team_person(uuid,uuid,uuid)', 'execute'));
select pg_temp.ok('Droits · le visiteur n''ouvre ni ne rejoint une discussion',
  not has_function_privilege('anon', 'event_chat_open(uuid)', 'execute') and not has_function_privilege('anon', 'event_chat_join(uuid)', 'execute') and not has_function_privilege('anon', 'remind_event_team(uuid,uuid)', 'execute'));
select pg_temp.as_(null);

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.1.0' as "RÉSULTAT" from r;
