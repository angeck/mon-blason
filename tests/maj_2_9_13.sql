-- mypocketclub · tests ciblés de la base pour la bêta 2.9.13 (point « Légal » : n° 361 accord pour l'affiche d'un
-- rendez-vous public ; n° 362 trace d'un changement de date de naissance gardée 1 an). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_13.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_13.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000361a01','pres361@exemple.invalid'),('00000000-0000-0000-0000-000000361a02','coach361@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-000000361c01', 'Club Imaginaire 361');
insert into club_vitrines(club_id, slug, enabled) values ('00000000-0000-0000-0000-000000361c01', 'club-imaginaire-361', true);
insert into events(id, club_id, type, title, starts_at, audience, team_ids, people, place, opponents, at_home, created_by, image_path) values
 ('00000000-0000-0000-0000-000000361e01','00000000-0000-0000-0000-000000361c01','Événement','Fête 361', now() + interval '10 days','club','{}','{}','Club-house','',true,'00000000-0000-0000-0000-000000361a01','00000000-0000-0000-0000-000000361c01/00000000-0000-0000-0000-000000361e01/affichea1.jpg'),
 ('00000000-0000-0000-0000-000000361e02','00000000-0000-0000-0000-000000361c01','Match','Match 361', now() + interval '5 days','club','{}','{}','Gymnase','AS Exemple',true,'00000000-0000-0000-0000-000000361a01',null);
select pg_temp.as_('00000000-0000-0000-0000-000000361a02');

select pg_temp.err('1 · avec une affiche, pas de publication sans accord', $q$update events set is_public = true where id = '00000000-0000-0000-0000-000000361e01'$q$);
select pg_temp.err('2 · un accord pour une autre affiche ne suffit pas', $q$update events set is_public = true, public_consent_image = '00000000-0000-0000-0000-000000361c01/00000000-0000-0000-0000-000000361e01/autreaffiche.jpg' where id = '00000000-0000-0000-0000-000000361e01'$q$);
update events set is_public = true, public_consent_image = '00000000-0000-0000-0000-000000361c01/00000000-0000-0000-0000-000000361e01/affichea1.jpg' where id = '00000000-0000-0000-0000-000000361e01';
select pg_temp.ok('3 · accord pour cette affiche : public, accord daté et signé', (select is_public and public_consent_at is not null and public_consent_by = '00000000-0000-0000-0000-000000361a02' and public_at is not null from events where id = '00000000-0000-0000-0000-000000361e01'));
update events set image_path = '00000000-0000-0000-0000-000000361c01/00000000-0000-0000-0000-000000361e01/afficheb2.jpg' where id = '00000000-0000-0000-0000-000000361e01';
select pg_temp.ok('4 · affiche changée sans nouvel accord : retiré de la vitrine', (select not is_public and public_at is null from events where id = '00000000-0000-0000-0000-000000361e01'));
select pg_temp.as_('00000000-0000-0000-0000-000000361a01');
update events set is_public = true, public_consent_image = '00000000-0000-0000-0000-000000361c01/00000000-0000-0000-0000-000000361e01/afficheb2.jpg' where id = '00000000-0000-0000-0000-000000361e01';
select pg_temp.ok('5 · nouvel accord pour la nouvelle affiche : republié, signé par la présidente', (select is_public and public_consent_by = '00000000-0000-0000-0000-000000361a01' from events where id = '00000000-0000-0000-0000-000000361e01'));
update events set title = 'Fête 361 (modifiée)' where id = '00000000-0000-0000-0000-000000361e01';
select pg_temp.ok('6 · une autre modification ne retire rien et garde l''accord', (select is_public and public_consent_by = '00000000-0000-0000-0000-000000361a01' from events where id = '00000000-0000-0000-0000-000000361e01'));
update events set image_path = null where id = '00000000-0000-0000-0000-000000361e01';
select pg_temp.ok('7 · affiche retirée : reste public', (select is_public from events where id = '00000000-0000-0000-0000-000000361e01'));
update events set is_public = true where id = '00000000-0000-0000-0000-000000361e02';
select pg_temp.ok('8 · sans affiche, public sans accord', (select is_public from events where id = '00000000-0000-0000-0000-000000361e02'));
select pg_temp.err('9 · un entraînement reste refusé', $q$update events set type = 'Entraînement' where id = '00000000-0000-0000-0000-000000361e02'$q$);
-- un ancien rendez-vous public avec affiche et sans accord (avant la 2.9.13) : le script le retire de la vitrine
alter table events disable trigger events_public_guard;
update events set is_public = true, image_path = '00000000-0000-0000-0000-000000361c01/00000000-0000-0000-0000-000000361e02/vieille01.jpg', public_consent_image = null where id = '00000000-0000-0000-0000-000000361e02';
alter table events enable trigger events_public_guard;
\i supabase/beta_2_9_13.sql
set client_min_messages = warning;
select pg_temp.ok('10 · script rejoué : l''ancien public sans accord retiré, celui avec accord gardé', (select not is_public from events where id = '00000000-0000-0000-0000-000000361e02') and (select is_public from events where id = '00000000-0000-0000-0000-000000361e01'));

-- n° 362 : trace d'un changement de date de naissance
insert into players(id, club_id, first_name, last_name) values ('00000000-0000-0000-0000-000000362f01','00000000-0000-0000-0000-000000361c01','Lou','Essai');
insert into birth_alerts(club_id, player_id, created_at, mailed_at) values
 ('00000000-0000-0000-0000-000000361c01','00000000-0000-0000-0000-000000362f01', now() - interval '13 months', now()),
 ('00000000-0000-0000-0000-000000361c01','00000000-0000-0000-0000-000000362f01', now() - interval '2 months', now()),
 ('00000000-0000-0000-0000-000000361c01','00000000-0000-0000-0000-000000362f99', now() - interval '1 day', now());
create temp table pu as select birth_alerts_purge() as n;
select pg_temp.ok('11 · purge : plus d''1 an et joueur disparu effacés, le reste gardé', (select n from pu) = 2
  and (select count(*) from birth_alerts where club_id = '00000000-0000-0000-0000-000000361c01') = 1);
select pg_temp.ok('12 · purge fermée aux comptes et aux visiteurs', not has_function_privilege('anon', 'birth_alerts_purge()', 'execute') and not has_function_privilege('authenticated', 'birth_alerts_purge()', 'execute'));
select pg_temp.ok('13 · version de la base 2.9.13', (select v->>'version' = '2.9.13' from app_meta where k = 'base_version'));

-- ménage
delete from birth_alerts where club_id = '00000000-0000-0000-0000-000000361c01';
delete from players where club_id = '00000000-0000-0000-0000-000000361c01';
delete from events where club_id = '00000000-0000-0000-0000-000000361c01';
delete from club_vitrines where club_id = '00000000-0000-0000-0000-000000361c01';
delete from clubs where id = '00000000-0000-0000-0000-000000361c01';
delete from auth.users where email ilike '%361@exemple.invalid';
\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.9.13' as "RÉSULTAT" from r;
