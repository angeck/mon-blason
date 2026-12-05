-- mypocketclub · bêta 2.4.1 · n° 346, suite (chantier claude/80) : catégorie « Frais bancaires »
-- À lancer après beta_2_4_0.sql. Rejouable. Aucune donnée effacée.

alter table club_ledger drop constraint if exists club_ledger_category_check;
alter table club_ledger add constraint club_ledger_category_check check (category in (
  'Cotisations','Subventions','Buvette et événements','Sponsors et dons','Autres recettes',
  'Licences et fédération','Heures des coachs','Arbitrage','Matériel','Déplacements','Salles et assurances','Frais bancaires','Autres dépenses',
  'Virement entre comptes'));

-- une dépense est négative : la liste des dépenses du garde-fou reçoit « Frais bancaires »
create or replace function club_ledger_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare a club_accounts%rowtype;
begin
  select * into a from club_accounts where id = new.account_id;
  if a.id is null or a.club_id <> new.club_id then raise exception 'Ce compte n’est pas un compte du club.'; end if;
  if new.day < a.opening_day then raise exception 'Cette date est avant le solde de départ du compte (%).', to_char(a.opening_day, 'DD/MM/YYYY'); end if;
  if new.day > (now() at time zone 'Europe/Paris')::date + 366 then raise exception 'Date trop lointaine.'; end if;
  new.label := trim(new.label);
  if new.category in ('Cotisations','Subventions','Buvette et événements','Sponsors et dons','Autres recettes') and new.amount < 0 then raise exception 'Une recette est un montant positif.'; end if;
  if new.category in ('Licences et fédération','Heures des coachs','Arbitrage','Matériel','Déplacements','Salles et assurances','Frais bancaires','Autres dépenses') and new.amount > 0 then raise exception 'Une dépense est un montant négatif.'; end if;
  if (new.category = 'Virement entre comptes') <> (new.pair is not null) then raise exception 'Un virement entre comptes a deux lignes.'; end if;
  if new.source is not null and new.source_ref is null then raise exception 'Source incomplète.'; end if;
  if new.source = 'heures' and not exists(select 1 from coach_statements s where s.id = new.source_ref and s.club_id = new.club_id and s.status = 'validated') then
    raise exception 'Ce relevé d’heures n’est pas validé.';
  end if;
  if tg_op = 'INSERT' then new.created_by := auth.uid();
  else
    if new.club_id is distinct from old.club_id then raise exception 'Une ligne ne change pas de club.'; end if;
    new.created_by := old.created_by; new.created_at := old.created_at; new.updated_by := auth.uid(); new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function club_ledger_guard() from public, anon, authenticated;

select close_visitor_functions();
