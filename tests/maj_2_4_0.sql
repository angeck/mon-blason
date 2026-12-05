-- mypocketclub · tests ciblés de la base pour la bêta 2.4.0 (n° 346, chantier claude/80, lot 1 : comptes du club)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_4_0.sql), puis psql -f tests/maj_2_4_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

-- Club A : b1 présidente, b2 trésorier, b3 vice-président, b4 secrétaire, b5 coach (relevé validé), b6 parent. Club B : b7 président, sans trésorier.
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000440b1','pres240@exemple.invalid'),('00000000-0000-0000-0000-0000000440b2','tres240@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000440b3','vp240@exemple.invalid'),('00000000-0000-0000-0000-0000000440b4','sec240@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000440b5','coach240@exemple.invalid'),('00000000-0000-0000-0000-0000000440b6','parent240@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000440b7','presb240@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000044c001', 'Club Imaginaire 240'), ('00000000-0000-0000-0000-00000044c002', 'Club Sans Trésorier');
insert into teams(id, club_id, name, season, state) values ('00000000-0000-0000-0000-00000044e001','00000000-0000-0000-0000-00000044c001','U13 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b1','president','active',null,null),
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b2','bureau','active',null,'Trésorier'),
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b3','bureau','active',null,'Vice-président'),
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b4','bureau','active',null,'Secrétaire'),
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b5','coach','active','00000000-0000-0000-0000-00000044e001',null),
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b6','parent','active','00000000-0000-0000-0000-00000044e001',null),
 ('00000000-0000-0000-0000-00000044c002','00000000-0000-0000-0000-0000000440b7','president','active',null,null);
insert into coach_statements(id, club_id, user_id, month, status, total_minutes) values
 ('00000000-0000-0000-0000-0000004400f1','00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b5', date_trunc('month', now() - interval '1 month')::date, 'validated', 720),
 ('00000000-0000-0000-0000-0000004400f2','00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b5', date_trunc('month', now())::date, 'submitted', 60);

set role authenticated;
-- ===== qui écrit =====
select pg_temp.as_('00000000-0000-0000-0000-0000000440b2');
select pg_temp.ok('Trésorier · il peut écrire', accounts_can_write('00000000-0000-0000-0000-00000044c001'));
insert into club_accounts(id, club_id, name, kind, opening, opening_day) values ('00000000-0000-0000-0000-0000004400a1','00000000-0000-0000-0000-00000044c001','  Compte courant ','banque', 5000, current_date - 60);
select pg_temp.ok('Compte · le premier devient le compte par défaut, nom nettoyé, auteur noté',
  (select is_default and name = 'Compte courant' and created_by = '00000000-0000-0000-0000-0000000440b2' from club_accounts where id = '00000000-0000-0000-0000-0000004400a1'));
insert into club_accounts(id, club_id, name, kind, opening, opening_day) values ('00000000-0000-0000-0000-0000004400a2','00000000-0000-0000-0000-00000044c001','Caisse','caisse', 100, current_date - 60);
select pg_temp.ok('Compte · le deuxième n''est pas par défaut', not (select is_default from club_accounts where id = '00000000-0000-0000-0000-0000004400a2'));
select pg_temp.err('Compte · type inconnu refusé', $$insert into club_accounts(club_id, name, kind) values ('00000000-0000-0000-0000-00000044c001','X','coffre')$$);

-- ===== lignes =====
insert into club_ledger(id, club_id, account_id, day, label, category, amount) values
 ('00000000-0000-0000-0000-000000440011','00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date - 10, ' Subvention mairie ', 'Subventions', 1500),
 ('00000000-0000-0000-0000-000000440012','00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date - 5, 'Ballons', 'Matériel', -214.80);
select pg_temp.ok('Ligne · recette et dépense enregistrées, libellé nettoyé, auteur noté',
  (select count(*) = 2 and bool_and(created_by = '00000000-0000-0000-0000-0000000440b2') and bool_or(label = 'Subvention mairie') from club_ledger where club_id = '00000000-0000-0000-0000-00000044c001'));
select pg_temp.err('Ligne · une recette négative est refusée', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Subventions', -10)$$);
select pg_temp.err('Ligne · une dépense positive est refusée', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Matériel', 10)$$);
select pg_temp.err('Ligne · montant nul refusé', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Matériel', 0)$$);
select pg_temp.err('Ligne · catégorie inconnue refusée', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Divers', -10)$$);
select pg_temp.err('Ligne · date avant le solde de départ refusée', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date - 90, 'X', 'Matériel', -10)$$);
select pg_temp.err('Ligne · virement sans sa deuxième ligne refusé', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Virement entre comptes', -10)$$);
insert into club_ledger(club_id, account_id, day, label, category, amount, pair) values
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a2', current_date - 2, 'Dépôt de la caisse', 'Virement entre comptes', -80, '00000000-0000-0000-0000-0000004400d1'),
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date - 2, 'Dépôt de la caisse', 'Virement entre comptes', 80, '00000000-0000-0000-0000-0000004400d1');
select pg_temp.ok('Virement · deux lignes qui s''annulent', (select count(*) = 2 and sum(amount) = 0 from club_ledger where pair = '00000000-0000-0000-0000-0000004400d1'));
update club_ledger set amount = -220, label = 'Ballons taille 5' where id = '00000000-0000-0000-0000-000000440012';
select pg_temp.ok('Ligne · modifiée par le trésorier (qui et quand notés)',
  (select amount = -220 and updated_by = '00000000-0000-0000-0000-0000000440b2' and updated_at is not null from club_ledger where id = '00000000-0000-0000-0000-000000440012'));

-- ===== heures des coachs =====
insert into club_ledger(club_id, account_id, day, label, category, amount, source, source_ref) values
 ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'Heures · coach', 'Heures des coachs', -168, 'heures', '00000000-0000-0000-0000-0000004400f1');
select pg_temp.ok('Heures · le paiement d''un relevé validé est noté', exists(select 1 from club_ledger where source_ref = '00000000-0000-0000-0000-0000004400f1'));
select pg_temp.err('Heures · un relevé ne se paie pas deux fois', $$insert into club_ledger(club_id, account_id, day, label, category, amount, source, source_ref) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'Heures', 'Heures des coachs', -168, 'heures', '00000000-0000-0000-0000-0000004400f1')$$);
select pg_temp.err('Heures · un relevé pas encore validé ne se paie pas', $$insert into club_ledger(club_id, account_id, day, label, category, amount, source, source_ref) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'Heures', 'Heures des coachs', -14, 'heures', '00000000-0000-0000-0000-0000004400f2')$$);

-- ===== comptes : garde-fous =====
select pg_temp.err('Compte · pas de suppression s''il a des lignes', $$delete from club_accounts where id = '00000000-0000-0000-0000-0000004400a2'$$);
select pg_temp.err('Compte · le solde de départ ne passe pas après une ligne', $$update club_accounts set opening_day = current_date where id = '00000000-0000-0000-0000-0000004400a1'$$);
update club_accounts set is_default = true where id = '00000000-0000-0000-0000-0000004400a2';
select pg_temp.ok('Compte · un seul compte par défaut', (select count(*) = 1 from club_accounts where club_id = '00000000-0000-0000-0000-00000044c001' and is_default)
  and (select is_default from club_accounts where id = '00000000-0000-0000-0000-0000004400a2'));
update club_accounts set is_default = true where id = '00000000-0000-0000-0000-0000004400a1';
select pg_temp.err('Ligne · pas sur le compte d''un autre club', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c002','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Matériel', -10)$$);

-- ===== qui lit, qui n'écrit pas =====
select pg_temp.as_('00000000-0000-0000-0000-0000000440b1');
select pg_temp.ok('Présidente · elle lit les comptes et les lignes', (select count(*) = 2 from club_accounts) and (select count(*) = 5 from club_ledger));
select pg_temp.ok('Présidente · avec un trésorier, elle n''écrit pas', not accounts_can_write('00000000-0000-0000-0000-00000044c001'));
select pg_temp.err('Présidente · ajout de ligne refusé', $$insert into club_ledger(club_id, account_id, day, label, category, amount) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000004400a1', current_date, 'X', 'Matériel', -10)$$);
delete from club_ledger where id = '00000000-0000-0000-0000-000000440011';
update club_ledger set amount = -1 where id = '00000000-0000-0000-0000-000000440012';
select pg_temp.ok('Présidente · ni suppression ni modification', (select count(*) = 5 from club_ledger) and (select amount = -220 from club_ledger where id = '00000000-0000-0000-0000-000000440012'));
select pg_temp.as_('00000000-0000-0000-0000-0000000440b3');
select pg_temp.ok('Vice-président · il lit, il n''écrit pas', (select count(*) = 5 from club_ledger) and not accounts_can_write('00000000-0000-0000-0000-00000044c001'));
select pg_temp.as_('00000000-0000-0000-0000-0000000440b4');
select pg_temp.ok('Secrétaire · ne voit ni comptes ni lignes', (select count(*) = 0 from club_accounts) and (select count(*) = 0 from club_ledger) and not accounts_can_write('00000000-0000-0000-0000-00000044c001'));
select pg_temp.as_('00000000-0000-0000-0000-0000000440b5');
select pg_temp.ok('Coach · ne voit rien', (select count(*) = 0 from club_accounts) and (select count(*) = 0 from club_ledger));
select pg_temp.as_('00000000-0000-0000-0000-0000000440b6');
select pg_temp.ok('Parent · ne voit rien', (select count(*) = 0 from club_accounts) and (select count(*) = 0 from club_ledger));
select pg_temp.err('Parent · création de compte refusée', $$insert into club_accounts(club_id, name) values ('00000000-0000-0000-0000-00000044c001','Pirate')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000440b7');
select pg_temp.ok('Autre club · son président ne voit pas les comptes du club A', (select count(*) = 0 from club_accounts) and (select count(*) = 0 from club_ledger));
select pg_temp.ok('Club sans trésorier · le président écrit', accounts_can_write('00000000-0000-0000-0000-00000044c002'));
insert into club_accounts(id, club_id, name) values ('00000000-0000-0000-0000-0000004400a9','00000000-0000-0000-0000-00000044c002','Banque');
select pg_temp.ok('Club sans trésorier · son compte est créé, daté du 1er juillet par défaut',
  (select is_default and extract(month from opening_day) = 7 and extract(day from opening_day) = 1 and opening_day <= current_date from club_accounts where id = '00000000-0000-0000-0000-0000004400a9'));
select pg_temp.as_(null);
select pg_temp.ok('Sans compte · personne n''écrit', not coalesce(accounts_can_write('00000000-0000-0000-0000-00000044c002'), false));

-- ===== accès ouvert en plus par le président ; suppression d'un club =====
reset role;
insert into board_areas(club_id, user_id, area) values ('00000000-0000-0000-0000-00000044c001','00000000-0000-0000-0000-0000000440b4','tresorerie');
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000440b4');
select pg_temp.ok('Secrétaire avec l''accès Trésorerie en plus · lit et écrit', (select count(*) = 2 from club_accounts) and accounts_can_write('00000000-0000-0000-0000-00000044c001'));
reset role;
delete from clubs where id = '00000000-0000-0000-0000-00000044c001';
select pg_temp.ok('Club supprimé · ses comptes et ses lignes partent avec lui',
  (select count(*) = 0 from club_accounts where club_id = '00000000-0000-0000-0000-00000044c001') and (select count(*) = 0 from club_ledger where club_id = '00000000-0000-0000-0000-00000044c001'));
select pg_temp.ok('Droits · fonctions internes fermées, rien pour le visiteur',
  not has_function_privilege('authenticated', 'club_ledger_guard()', 'execute') and not has_function_privilege('authenticated', 'club_accounts_guard()', 'execute')
  and not has_function_privilege('authenticated', 'club_accounts_del_guard()', 'execute') and not has_function_privilege('anon', 'accounts_can_write(uuid)', 'execute')
  and not has_table_privilege('anon', 'club_ledger', 'select') and not has_table_privilege('anon', 'club_accounts', 'select'));
delete from clubs where id = '00000000-0000-0000-0000-00000044c002';
delete from auth.users where email like '%240@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.4.0' as "RÉSULTAT" from r;
