-- mypocketclub · tests ciblés de la base pour la bêta 2.6.0 (n° 348, chantier claude/80, lot 3 : exercice, budget, actions, clôture, export)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_6_0.sql), puis psql -f tests/maj_2_6_0.sql
-- Données inventées uniquement.
\set QUIET on
set client_min_messages = warning;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on club_books from authenticated;
grant usage, select on all sequences in schema public to authenticated;
create temp table r(n serial, name text, ok boolean);
grant all on r to authenticated, anon; grant usage on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.ok(t text, c boolean) returns void language sql as $$ insert into r(name, ok) values (t, coalesce(c, false)) $$;
create or replace function pg_temp.err(t text, q text) returns void language plpgsql as $$
begin begin execute q; insert into r(name, ok) values (t, false); exception when others then insert into r(name, ok) values (t, true); end; end $$;
create or replace function pg_temp.as_(u uuid) returns void language sql as $$ select set_config('request.uid', coalesce(u::text, ''), false) $$;

-- Club A : b1 présidente, b2 trésorier, b3 secrétaire. Exercice par défaut : 1er juillet.
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000460b1','pres260@exemple.invalid'),('00000000-0000-0000-0000-0000000460b2','tres260@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000460b3','sec260@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000046c001', 'Club Imaginaire 260');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000046c001','00000000-0000-0000-0000-0000000460b1','president','active',null,null),
 ('00000000-0000-0000-0000-00000046c001','00000000-0000-0000-0000-0000000460b2','bureau','active',null,'Trésorier'),
 ('00000000-0000-0000-0000-00000046c001','00000000-0000-0000-0000-0000000460b3','bureau','active',null,'Secrétaire');
-- un exercice terminé (N-1) et l'exercice en cours (N)
create temp table d as select fy_start_of('00000000-0000-0000-0000-00000046c001', current_date) as n, (fy_start_of('00000000-0000-0000-0000-00000046c001', current_date) - interval '1 year')::date as p;
grant select on d to authenticated;
insert into club_accounts(id, club_id, name, opening, opening_day) select '00000000-0000-0000-0000-0000004600a1','00000000-0000-0000-0000-00000046c001','Compte courant', 1000, p from d;
insert into club_ledger(id, club_id, account_id, day, label, category, amount, action) select '00000000-0000-0000-0000-000000460011','00000000-0000-0000-0000-00000046c001','00000000-0000-0000-0000-0000004600a1', p + 30, 'Subvention École de basket', 'Subventions', 800, 'École de basket' from d;
insert into club_ledger(id, club_id, account_id, day, label, category, amount) select '00000000-0000-0000-0000-000000460012','00000000-0000-0000-0000-00000046c001','00000000-0000-0000-0000-0000004600a1', n + 1, 'Ballons', 'Matériel', -200 from d;

set role authenticated;
-- ===== début de l'exercice et budget =====
select pg_temp.as_('00000000-0000-0000-0000-0000000460b2');
select pg_temp.ok('Exercice · 1er juillet par défaut', (select n from d) = make_date(extract(year from (select n from d))::int, 7, 1));
select pg_temp.ok('Exercice · le trésorier lit l''exercice (rien de réglé : aucune ligne)', (select count(*) = 0 from club_books));
select pg_temp.err('Exercice · pas d''écriture directe dans la table', $$insert into club_books(club_id, fy_start_month) values ('00000000-0000-0000-0000-00000046c001', 9)$$);
insert into club_budget(club_id, fy_start, category, amount) select '00000000-0000-0000-0000-00000046c001', n, 'Matériel', 1500 from d;
insert into club_budget(club_id, fy_start, category, amount) select '00000000-0000-0000-0000-00000046c001', n, 'Subventions', 2000 from d;
select pg_temp.ok('Budget · deux montants prévus pour l''exercice en cours, auteur noté', (select count(*) = 2 and bool_and(updated_by = '00000000-0000-0000-0000-0000000460b2') from club_budget));
select pg_temp.err('Budget · pas pour une date qui n''est pas un début d''exercice', $$insert into club_budget(club_id, fy_start, category, amount) select '00000000-0000-0000-0000-00000046c001', (n + interval '1 month')::date, 'Arbitrage', 100 from d$$);
select pg_temp.err('Budget · pas de montant négatif', $$insert into club_budget(club_id, fy_start, category, amount) select '00000000-0000-0000-0000-00000046c001', n, 'Arbitrage', -5 from d$$);
select pg_temp.err('Budget · pas de catégorie « virement »', $$insert into club_budget(club_id, fy_start, category, amount) select '00000000-0000-0000-0000-00000046c001', n, 'Virement entre comptes', 5 from d$$);
-- actions
select pg_temp.ok('Action · la subvention porte son action', (select action = 'École de basket' from club_ledger where id = '00000000-0000-0000-0000-000000460011'));
select pg_temp.err('Action · 40 caractères au plus', $$update club_ledger set action = repeat('x', 41) where id = '00000000-0000-0000-0000-000000460012'$$);

-- ===== clôture =====
select pg_temp.err('Clôture · pas l''exercice en cours', $$select books_close('00000000-0000-0000-0000-00000046c001', (select (n + interval '1 year')::date - 1 from d))$$);
select pg_temp.err('Clôture · pas une date qui n''est pas une fin d''exercice', $$select books_close('00000000-0000-0000-0000-00000046c001', (select p + 40 from d))$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000460b1');
select pg_temp.err('Clôture · la présidente (avec un trésorier) ne clôt pas', $$select books_close('00000000-0000-0000-0000-00000046c001', (select n - 1 from d))$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000460b3');
select pg_temp.err('Clôture · la secrétaire non plus', $$select books_close('00000000-0000-0000-0000-00000046c001', (select n - 1 from d))$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000460b2');
select books_close('00000000-0000-0000-0000-00000046c001', (select n - 1 from d));
select pg_temp.ok('Clôture · l''exercice terminé est clos par le trésorier', (select closed_until = (select n - 1 from d) and closed_by = '00000000-0000-0000-0000-0000000460b2' from club_books));
select pg_temp.err('Clôture · une ligne de l''exercice clos ne se modifie plus', $$update club_ledger set amount = 900 where id = '00000000-0000-0000-0000-000000460011'$$);
select pg_temp.err('Clôture · ni ne se supprime', $$delete from club_ledger where id = '00000000-0000-0000-0000-000000460011'$$);
select pg_temp.err('Clôture · pas de nouvelle ligne datée dans l''exercice clos', $$insert into club_ledger(club_id, account_id, day, label, category, amount) select '00000000-0000-0000-0000-00000046c001','00000000-0000-0000-0000-0000004600a1', p + 60, 'Oubli', 'Matériel', -10 from d$$);
select pg_temp.err('Clôture · une ligne ne recule pas dans l''exercice clos', $$update club_ledger set day = (select n - 3 from d) where id = '00000000-0000-0000-0000-000000460012'$$);
update club_ledger set amount = -210 where id = '00000000-0000-0000-0000-000000460012';
select pg_temp.ok('Clôture · l''exercice en cours reste libre', (select amount = -210 from club_ledger where id = '00000000-0000-0000-0000-000000460012'));
select pg_temp.err('Clôture · le solde de départ du compte ne change plus', $$update club_accounts set opening = 5 where id = '00000000-0000-0000-0000-0000004600a1'$$);
update club_accounts set name = 'Compte principal' where id = '00000000-0000-0000-0000-0000004600a1';
select pg_temp.ok('Clôture · le nom du compte peut encore changer', (select name = 'Compte principal' from club_accounts where id = '00000000-0000-0000-0000-0000004600a1'));
select pg_temp.err('Clôture · le début de l''exercice ne change plus', $$select books_set_start('00000000-0000-0000-0000-00000046c001', 9)$$);
select pg_temp.err('Clôture · pas deux fois', $$select books_close('00000000-0000-0000-0000-00000046c001', (select n - 1 from d))$$);
select pg_temp.err('Budget · celui d''un exercice clos ne change plus', $$insert into club_budget(club_id, fy_start, category, amount) select '00000000-0000-0000-0000-00000046c001', p, 'Arbitrage', 100 from d$$);
delete from club_budget where club_id = '00000000-0000-0000-0000-00000046c001' and category = 'Matériel';
select pg_temp.ok('Budget · le trésorier efface une ligne du budget de l''exercice en cours', not exists(select 1 from club_budget where category = 'Matériel'));
select pg_temp.err('Réouverture · le trésorier ne rouvre pas', $$select books_reopen('00000000-0000-0000-0000-00000046c001')$$);

-- ===== réouverture par la présidente =====
select pg_temp.as_('00000000-0000-0000-0000-0000000460b1');
select books_reopen('00000000-0000-0000-0000-00000046c001');
select pg_temp.ok('Réouverture · la présidente rouvre : plus rien de clos', (select closed_until is null from club_books));
reset role;
select pg_temp.ok('Journal · clôture et réouverture inscrites au journal du club', (select count(*) = 2 from action_log where club_id = '00000000-0000-0000-0000-00000046c001' and action in ('clôture de l''exercice des comptes', 'réouverture de l''exercice des comptes')));
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-0000000460b2');
update club_ledger set amount = 850 where id = '00000000-0000-0000-0000-000000460011';
select pg_temp.ok('Réouverture · la ligne se modifie de nouveau', (select amount = 850 from club_ledger where id = '00000000-0000-0000-0000-000000460011'));
select books_set_start('00000000-0000-0000-0000-00000046c001', 9);
select pg_temp.ok('Exercice · début changé en septembre (rien de clos)', (select fy_start_month = 9 from club_books) and fy_start_of('00000000-0000-0000-0000-00000046c001', make_date(2026, 8, 31)) = make_date(2025, 9, 1));
select books_set_start('00000000-0000-0000-0000-00000046c001', 7);
-- export
select log_export('00000000-0000-0000-0000-00000046c001', 'comptes', 12);
select pg_temp.as_('00000000-0000-0000-0000-0000000460b3');
select pg_temp.err('Export · refusé hors trésorerie', $$select log_export('00000000-0000-0000-0000-00000046c001', 'comptes', 3)$$);
select pg_temp.ok('Secrétaire · ne lit ni l''exercice ni le budget', (select count(*) = 0 from club_books) and (select count(*) = 0 from club_budget));
reset role;
select pg_temp.ok('Journal · l''export des comptes est inscrit', exists(select 1 from action_log where club_id = '00000000-0000-0000-0000-00000046c001' and action = 'export des comptes' and detail->>'lignes' = '12'));
select pg_temp.ok('Droits · fonctions internes fermées', not has_function_privilege('authenticated', 'books_closed_until(uuid)', 'execute') and not has_function_privilege('authenticated', 'club_ledger_lock()', 'execute')
  and not has_function_privilege('anon', 'books_close(uuid,date)', 'execute') and not has_table_privilege('anon', 'club_budget', 'select'));
-- un club clos peut être supprimé
set role authenticated; select pg_temp.as_('00000000-0000-0000-0000-0000000460b2'); select books_close('00000000-0000-0000-0000-00000046c001', (select n - 1 from d)); reset role;
delete from clubs where id = '00000000-0000-0000-0000-00000046c001';
select pg_temp.ok('Club supprimé · même avec un exercice clos, tout part avec lui', (select count(*) = 0 from club_ledger where club_id = '00000000-0000-0000-0000-00000046c001') and (select count(*) = 0 from club_books where club_id = '00000000-0000-0000-0000-00000046c001'));
delete from auth.users where email like '%260@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.6.0' as "RÉSULTAT" from r;
