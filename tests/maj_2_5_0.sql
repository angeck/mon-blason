-- mypocketclub · tests ciblés de la base pour la bêta 2.5.0 (n° 347, chantier claude/80, lot 2 : relevé de banque, pointage, justificatifs)
-- Usage : base locale avec prelude.sql + tous les scripts (dont beta_2_5_0.sql), puis psql -f tests/maj_2_5_0.sql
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

-- Club A : b1 présidente, b2 trésorier, b3 secrétaire, b6 parent. Club B : b7 président (sans trésorier).
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000450b1','pres250@exemple.invalid'),('00000000-0000-0000-0000-0000000450b2','tres250@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000450b3','sec250@exemple.invalid'),('00000000-0000-0000-0000-0000000450b6','parent250@exemple.invalid'),
 ('00000000-0000-0000-0000-0000000450b7','presb250@exemple.invalid');
insert into clubs(id, name) values ('00000000-0000-0000-0000-00000045c001', 'Club Imaginaire 250'), ('00000000-0000-0000-0000-00000045c002', 'Autre Club 250');
insert into teams(id, club_id, name, season, state) values ('00000000-0000-0000-0000-00000045e001','00000000-0000-0000-0000-00000045c001','U13 Test', season_label(now()), 'Visible');
insert into memberships(club_id, user_id, role, status, team_id, fonction) values
 ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000000450b1','president','active',null,null),
 ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000000450b2','bureau','active',null,'Trésorier'),
 ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000000450b3','bureau','active',null,'Secrétaire'),
 ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000000450b6','parent','active','00000000-0000-0000-0000-00000045e001',null),
 ('00000000-0000-0000-0000-00000045c002','00000000-0000-0000-0000-0000000450b7','president','active',null,null);
insert into players(id, club_id, team_id, first_name, last_name, birth_date) values
 ('00000000-0000-0000-0000-00000045a001','00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-00000045e001','Inès','Imaginaire', current_date - 4000);
insert into club_accounts(id, club_id, name, kind, opening, opening_day) values
 ('00000000-0000-0000-0000-0000004500a1','00000000-0000-0000-0000-00000045c001','Compte courant','banque', 1000, current_date - 60),
 ('00000000-0000-0000-0000-0000004500a2','00000000-0000-0000-0000-00000045c001','Caisse','caisse', 50, current_date - 60),
 ('00000000-0000-0000-0000-0000004500a9','00000000-0000-0000-0000-00000045c002','Banque B','banque', 0, current_date - 60);
insert into club_ledger(id, club_id, account_id, day, label, category, amount) values
 ('00000000-0000-0000-0000-000000450011','00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 10, 'Ballons', 'Matériel', -214.80);
insert into player_payments(id, player_id, amount, method) values ('00000000-0000-0000-0000-0000004500f1','00000000-0000-0000-0000-00000045a001', 80, 'Virement');

set role authenticated;
-- ===== le trésorier charge un relevé =====
select pg_temp.as_('00000000-0000-0000-0000-0000000450b2');
insert into club_bank_lines(id, club_id, account_id, day, label, amount, hash, import_id) values
 ('00000000-0000-0000-0000-000000450b01','00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 8, 'CB DECATHLON', -214.80, 'h-ballons-1', '00000000-0000-0000-0000-0000004500d1'),
 ('00000000-0000-0000-0000-000000450b02','00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 3, 'VIR SEPA IMAGINAIRE INES', 80, 'h-cotis-1', '00000000-0000-0000-0000-0000004500d1'),
 ('00000000-0000-0000-0000-000000450b03','00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 2, 'FRAIS TENUE DE COMPTE', -12.90, 'h-frais-1', '00000000-0000-0000-0000-0000004500d1');
select pg_temp.ok('Relevé · trois lignes chargées, auteur noté', (select count(*) = 3 and bool_and(created_by = '00000000-0000-0000-0000-0000000450b2') from club_bank_lines where club_id = '00000000-0000-0000-0000-00000045c001'));
select pg_temp.err('Relevé · une même ligne ne se charge pas deux fois', $$insert into club_bank_lines(club_id, account_id, day, label, amount, hash, import_id) values ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 8, 'CB DECATHLON', -214.80, 'h-ballons-1', gen_random_uuid())$$);
select pg_temp.err('Relevé · ligne avant le solde de départ refusée', $$insert into club_bank_lines(club_id, account_id, day, label, amount, hash, import_id) values ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 90, 'X', -5, 'h-vieux-1', gen_random_uuid())$$);
select pg_temp.err('Relevé · pas sur le compte d''un autre club', $$insert into club_bank_lines(club_id, account_id, day, label, amount, hash, import_id) values ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a9', current_date, 'X', -5, 'h-autre-1', gen_random_uuid())$$);
select pg_temp.err('Relevé · montant nul refusé', $$insert into club_bank_lines(club_id, account_id, day, label, amount, hash, import_id) values ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date, 'X', 0, 'h-zero-1', gen_random_uuid())$$);

-- ===== pointage =====
update club_bank_lines set ledger_id = '00000000-0000-0000-0000-000000450011' where id = '00000000-0000-0000-0000-000000450b01';
select pg_temp.ok('Pointage · une ligne du relevé reliée à la dépense de même montant', (select ledger_id = '00000000-0000-0000-0000-000000450011' from club_bank_lines where id = '00000000-0000-0000-0000-000000450b01'));
select pg_temp.err('Pointage · pas à une ligne d''un autre montant', $$update club_bank_lines set ledger_id = '00000000-0000-0000-0000-000000450011' where id = '00000000-0000-0000-0000-000000450b03'$$);
select pg_temp.err('Pointage · une ligne des comptes n''est pointée qu''une fois', $$update club_bank_lines set ledger_id = '00000000-0000-0000-0000-000000450011', no_match = true where id = '00000000-0000-0000-0000-000000450b01' and false; insert into club_bank_lines(club_id, account_id, day, label, amount, hash, import_id, ledger_id) values ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 7, 'CB DECATHLON BIS', -214.80, 'h-ballons-2', gen_random_uuid(), '00000000-0000-0000-0000-000000450011')$$);
update club_bank_lines set payment_id = '00000000-0000-0000-0000-0000004500f1' where id = '00000000-0000-0000-0000-000000450b02';
select pg_temp.ok('Pointage · un virement reçu relié au versement de cotisation', (select payment_id = '00000000-0000-0000-0000-0000004500f1' from club_bank_lines where id = '00000000-0000-0000-0000-000000450b02'));
select pg_temp.err('Pointage · un débit ne se relie pas à un versement', $$update club_bank_lines set payment_id = '00000000-0000-0000-0000-0000004500f1' where id = '00000000-0000-0000-0000-000000450b03'$$);
select pg_temp.err('Relevé · le montant d''une ligne ne se modifie pas', $$update club_bank_lines set amount = -13 where id = '00000000-0000-0000-0000-000000450b03'$$);
update club_bank_lines set ignored = true where id = '00000000-0000-0000-0000-000000450b03';
select pg_temp.ok('Écarter · une ligne écartée', (select ignored from club_bank_lines where id = '00000000-0000-0000-0000-000000450b03'));
insert into club_ledger(id, club_id, account_id, day, label, category, amount) values
 ('00000000-0000-0000-0000-000000450012','00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date - 2, 'FRAIS TENUE DE COMPTE', 'Frais bancaires', -12.90);
update club_bank_lines set ledger_id = '00000000-0000-0000-0000-000000450012' where id = '00000000-0000-0000-0000-000000450b03';
select pg_temp.ok('Ranger · une ligne écartée puis rangée n''est plus écartée', (select not ignored and ledger_id is not null from club_bank_lines where id = '00000000-0000-0000-0000-000000450b03'));
delete from club_ledger where id = '00000000-0000-0000-0000-000000450012';
select pg_temp.ok('Supprimer la ligne des comptes · la ligne du relevé redevient « à ranger »', (select ledger_id is null from club_bank_lines where id = '00000000-0000-0000-0000-000000450b03'));

-- ===== justificatifs =====
insert into storage.objects(bucket_id, name) values ('club-receipts', '00000000-0000-0000-0000-00000045c001/00000000-0000-0000-0000-000000450011/abc123def.jpg');
update club_ledger set receipt_path = '00000000-0000-0000-0000-00000045c001/00000000-0000-0000-0000-000000450011/abc123def.jpg' where id = '00000000-0000-0000-0000-000000450011';
select pg_temp.ok('Justificatif · déposé et rattaché à la dépense', (select receipt_path like '%abc123def.jpg' from club_ledger where id = '00000000-0000-0000-0000-000000450011') and exists(select 1 from storage.objects where name like '%abc123def.jpg'));
select pg_temp.err('Justificatif · chemin d''une autre ligne refusé', $$update club_ledger set receipt_path = '00000000-0000-0000-0000-00000045c001/00000000-0000-0000-0000-000000450099/abc123def.jpg' where id = '00000000-0000-0000-0000-000000450011'$$);
select pg_temp.err('Justificatif · type de fichier refusé', $$update club_ledger set receipt_path = '00000000-0000-0000-0000-00000045c001/00000000-0000-0000-0000-000000450011/abc123def.exe' where id = '00000000-0000-0000-0000-000000450011'$$);
select pg_temp.err('Justificatif · pas de fichier pour une ligne qui n''existe pas', $$insert into storage.objects(bucket_id, name) values ('club-receipts', '00000000-0000-0000-0000-00000045c001/00000000-0000-0000-0000-000000450099/zzz999zzz.pdf')$$);

-- ===== qui lit, qui n'écrit pas =====
select pg_temp.as_('00000000-0000-0000-0000-0000000450b1');
select pg_temp.ok('Présidente · elle lit le relevé et le justificatif', (select count(*) = 3 from club_bank_lines) and exists(select 1 from storage.objects where name like '%abc123def.jpg'));
update club_bank_lines set ignored = true where id = '00000000-0000-0000-0000-000000450b03';
select pg_temp.ok('Présidente · avec un trésorier, elle ne change rien au relevé', (select not ignored from club_bank_lines where id = '00000000-0000-0000-0000-000000450b03'));
select pg_temp.err('Présidente · elle ne dépose pas de justificatif', $$insert into storage.objects(bucket_id, name) values ('club-receipts', '00000000-0000-0000-0000-00000045c001/00000000-0000-0000-0000-000000450011/pres999pres.jpg')$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000450b3');
select pg_temp.ok('Secrétaire · ni relevé ni justificatif', (select count(*) = 0 from club_bank_lines) and not exists(select 1 from storage.objects where name like '%abc123def.jpg'));
select pg_temp.as_('00000000-0000-0000-0000-0000000450b6');
select pg_temp.ok('Parent · ni relevé ni justificatif', (select count(*) = 0 from club_bank_lines) and not exists(select 1 from storage.objects where name like '%abc123def.jpg'));
select pg_temp.err('Parent · ne charge pas de relevé', $$insert into club_bank_lines(club_id, account_id, day, label, amount, hash, import_id) values ('00000000-0000-0000-0000-00000045c001','00000000-0000-0000-0000-0000004500a1', current_date, 'X', -5, 'h-parent-1', gen_random_uuid())$$);
select pg_temp.as_('00000000-0000-0000-0000-0000000450b7');
select pg_temp.ok('Autre club · son président ne voit pas le relevé du club A', (select count(*) = 0 from club_bank_lines));

-- ===== un chargement s'annule ; un club supprimé emporte son relevé =====
select pg_temp.as_('00000000-0000-0000-0000-0000000450b2');
delete from club_bank_lines where import_id = '00000000-0000-0000-0000-0000004500d1';
select pg_temp.ok('Annuler un chargement · ses lignes quittent le relevé, les lignes des comptes restent', (select count(*) = 0 from club_bank_lines) and exists(select 1 from club_ledger where id = '00000000-0000-0000-0000-000000450011'));
reset role;
select pg_temp.ok('Droits · fonctions internes fermées, rien pour le visiteur',
  not has_function_privilege('authenticated', 'club_bank_lines_guard()', 'execute') and not has_function_privilege('anon', 'club_of_receipt(text)', 'execute')
  and not has_table_privilege('anon', 'club_bank_lines', 'select'));
delete from storage.objects where bucket_id = 'club-receipts' and name like '00000000-0000-0000-0000-00000045c001/%';
delete from clubs where id in ('00000000-0000-0000-0000-00000045c001', '00000000-0000-0000-0000-00000045c002');
select pg_temp.ok('Club supprimé · ses comptes, lignes et relevés partent avec lui', (select count(*) = 0 from club_bank_lines where club_id = '00000000-0000-0000-0000-00000045c001') and (select count(*) = 0 from club_accounts where club_id = '00000000-0000-0000-0000-00000045c001'));
delete from auth.users where email like '%250@exemple.invalid';

\set QUIET off
select (case when ok then '  ok    · ' else '  ÉCHEC · ' end) || name as "RAPPORT" from r order by n;
select count(*) filter (where ok) || ' réussis sur ' || count(*) || ' tests SQL ciblés 2.5.0' as "RÉSULTAT" from r;
