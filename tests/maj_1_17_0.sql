-- mypocketclub · tests ciblés de la base pour la bêta 1.17.0 (audit claude/21c : renforts et jeunes au volley)
-- Usage : base locale avec prelude.sql + CREER_BASE_NEUVE.sql (qui contient beta_1_17_0.sql), puis psql -f tests/maj_1_17_0.sql
\set QUIET on
set client_min_messages = warning;
create temp table r(n serial, name text, ok boolean);
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
select pg_temp.ok('2.1 · volley : un M13 peut renforcer les M15', reinforcement_category_ok('M15', 'M13'));
select pg_temp.ok('2.1 · volley : M15 → M18 et M18 → M21', reinforcement_category_ok('M18', 'M15') and reinforcement_category_ok('M21', 'M18'));
select pg_temp.ok('2.1 · volley : un M11 ne renforce pas les M15 (deux catégories)', not reinforcement_category_ok('M15', 'M11'));
select pg_temp.ok('2.1 · basket : U15 → U18 et U18 → U21 (U17 et U20 n''existent plus)', reinforcement_category_ok('U18', 'U15') and reinforcement_category_ok('U21', 'U18'));
select pg_temp.ok('2.1 · basket : anciens noms U17 → U18 = même catégorie', reinforcement_category_ok('U18', 'U17') or category_rank('U17') = category_rank('U18'));
select pg_temp.ok('2.1 · basket : U13 → U15 inchangé ; U11 → U15 refusé', reinforcement_category_ok('U15', 'U13') and not reinforcement_category_ok('U15', 'U11'));
select pg_temp.ok('2.1 · Seniors : depuis U21 ou M21', reinforcement_category_ok('Seniors', 'U21') and reinforcement_category_ok('Seniors', 'M21'));
select pg_temp.ok('2.1 · même catégorie hors échelle (Loisirs, Masters)', reinforcement_category_ok('Loisirs', 'Loisirs') and reinforcement_category_ok('Masters', 'Masters'));
select pg_temp.ok('2.2 · jeunes dès 13 ans : M13, M15, U13 oui', youth_category_ok('M13') and youth_category_ok('M15') and youth_category_ok('U13'));
select pg_temp.ok('2.2 · jeunes dès 13 ans : M11, U11 non', not youth_category_ok('M11') and not youth_category_ok('U11'));
select pg_temp.ok('2.2 · Seniors, Loisirs, Masters, Vétérans oui', youth_category_ok('Seniors') and youth_category_ok('Loisirs') and youth_category_ok('Masters') and youth_category_ok('Vétérans'));
\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 1.17.0' as "RÉSULTAT" from r;
