-- mypocketclub · tests ciblés de la base pour la bêta 2.9.17 (n° 368 : sports et catégories dans sport_rules()). Données inventées.
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql, puis psql -f tests/maj_2_9_17.sql (depuis la racine du dépôt)
\set QUIET on
set client_min_messages = warning;
\i supabase/beta_2_9_17.sql
\i supabase/beta_2_9_17.sql
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when check_violation then insert into r(name, ok) values (t, true); end; end $$;
-- l'ancienne échelle (1.17.0), recopiée pour comparer
create function pg_temp.ancien(c text) returns int language sql immutable as $$
  select case c when 'U7 (baby)' then 1 when 'U9' then 2 when 'U11' then 3 when 'U13' then 4 when 'U15' then 5
                when 'U17' then 6 when 'U18' then 6 when 'U20' then 7 when 'U21' then 7
                when 'M7' then 1 when 'M9' then 2 when 'M11' then 3 when 'M13' then 4 when 'M15' then 5 when 'M18' then 6 when 'M21' then 7
                when 'Seniors' then 8 else null end $$;
create temp table cats as select unnest(array['U7 (baby)','U7','U9','U11','U13','U15','U17','U18','U20','U21','M7','M9','M11','M13','M15','M18','M21','Seniors','Loisirs','Vétérans','Masters','','U13 F','Les Reines', null]) c;
select pg_temp.ok('368 · échelle des catégories : identique à l''ancienne', not exists(select 1 from cats where category_rank(c) is distinct from pg_temp.ancien(c)));
select pg_temp.ok('368 · renfort U13 en U15 : oui ; U11 en U15 : non ; Loisirs en Loisirs : oui', reinforcement_category_ok('U15','U13') and not reinforcement_category_ok('U15','U11') and reinforcement_category_ok('Loisirs','Loisirs') and not reinforcement_category_ok('Loisirs','Seniors'));
insert into clubs(id, name, sport) values ('00000000-0000-0000-0000-000000368c01','Club Imaginaire 368','Volley-ball'), ('00000000-0000-0000-0000-000000368c02','Autre Imaginaire 368','Basket-ball');
select pg_temp.ok('368 · basket et volley acceptés', (select count(*) from clubs where name like '%Imaginaire 368') = 2);
select pg_temp.err('368 · un sport pas encore ouvert est refusé', $q$insert into clubs(name, sport) values ('Hand 368', 'Handball')$q$);
select pg_temp.err('368 · un sport inventé ou vide est refusé', $q$insert into clubs(name, sport) values ('Vide 368', '')$q$);
select pg_temp.ok('368 · exercices : « Tous les sports » toujours permis, sport inconnu non', pg_get_constraintdef((select oid from pg_constraint where conname = 'exercises_sport_check')) like '%Tous les sports%' and not sport_known('Tous les sports') and not coalesce(sport_known(null), false));
select pg_temp.ok('368 · une seule contrainte de sport par table', (select count(*) from pg_constraint where contype = 'c' and conrelid in ('clubs'::regclass, 'exercises'::regclass) and pg_get_constraintdef(oid) ~ '\msport') = 2);
select pg_temp.ok('368 · fermées aux visiteurs, ouvertes aux comptes', not has_function_privilege('anon','sport_known(text)','execute') and not has_function_privilege('anon','sport_rules()','execute') and has_function_privilege('authenticated','sport_known(text)','execute') and has_function_privilege('authenticated','sport_rules()','execute'));
select pg_temp.ok('368 · admin_test_invite reste fermé aux visiteurs', not has_function_privilege('anon','admin_test_invite(uuid,text,text,text,text,text)','execute') and has_function_privilege('authenticated','admin_test_invite(uuid,text,text,text,text,text)','execute'));
select pg_temp.ok('368 · version de la base 2.9.17', (select v->>'version' from app_meta where k = 'base_version') = '2.9.17');
delete from clubs where name like '%Imaginaire 368';
\set QUIET off
\pset tuples_only on
select case when ok then 'OK    ' else 'ÉCHEC ' end || name from r order by n;
select count(*) filter (where ok) || '/' || count(*) || ' réussis' from r;
\echo ===REGLES
select sport_rules();
