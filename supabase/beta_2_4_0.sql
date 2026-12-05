-- mypocketclub · bêta 2.4.0 · n° 346 (chantier claude/80, lot 1) : comptes du club « en direct »
-- À lancer après beta_2_3_0.sql. Rejouable. Aucune donnée effacée.
-- Comptes (banque, caisse, livret) avec un solde de départ ; lignes de recettes et de dépenses saisies par la trésorerie.
-- Les versements de cotisations (player_payments) ne sont pas recopiés : l'application les additionne en direct.
-- Un relevé d'heures validé devient une dépense quand la trésorerie note son paiement (source = 'heures').
-- L'argent ne passe jamais par mypocketclub : ici, on note.

create table if not exists club_accounts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  kind text not null default 'banque' check (kind in ('banque','caisse','livret')),
  opening numeric(10,2) not null default 0 check (abs(opening) < 10000000),
  opening_day date not null default make_date(extract(year from (now() - interval '6 months'))::int, 7, 1),
  is_default boolean not null default false,
  position int not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists club_accounts_club on club_accounts(club_id, position);
create unique index if not exists club_accounts_default on club_accounts(club_id) where is_default;

create table if not exists club_ledger (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  account_id uuid not null references club_accounts(id) on delete restrict,
  day date not null,
  label text not null check (length(trim(label)) between 1 and 80),
  category text not null check (category in (
    'Cotisations','Subventions','Buvette et événements','Sponsors et dons','Autres recettes',
    'Licences et fédération','Heures des coachs','Arbitrage','Matériel','Déplacements','Salles et assurances','Autres dépenses',
    'Virement entre comptes')),
  amount numeric(10,2) not null check (amount <> 0 and abs(amount) < 1000000),
  pair uuid,
  source text check (source is null or source in ('heures')),
  source_ref uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz
);
create index if not exists club_ledger_club on club_ledger(club_id, day desc);
create index if not exists club_ledger_account on club_ledger(account_id);
create index if not exists club_ledger_pair on club_ledger(pair) where pair is not null;
create unique index if not exists club_ledger_source on club_ledger(source, source_ref) where source is not null;

-- Qui écrit : le trésorier et son adjoint, une personne à qui le président a ouvert la trésorerie,
-- et le président tant que le club n'a pas de trésorier. Qui lit : tout accès « trésorerie » (président et vice-président compris).
create or replace function accounts_can_write(p_club uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists(select 1 from memberships m where m.club_id = p_club and m.user_id = auth.uid() and m.status = 'active' and m.role = 'bureau' and m.fonction in ('Trésorier','Trésorier adjoint'))
    or exists(select 1 from board_areas b join memberships m on m.club_id = b.club_id and m.user_id = b.user_id and m.status = 'active' and m.role = 'bureau'
              where b.club_id = p_club and b.user_id = auth.uid() and b.area = 'tresorerie' and coalesce(m.fonction, '') <> 'Vice-président')
    or (is_president(p_club) and not exists(select 1 from memberships m where m.club_id = p_club and m.status = 'active' and m.role = 'bureau' and m.fonction in ('Trésorier','Trésorier adjoint'))));
$$;
revoke execute on function accounts_can_write(uuid) from public, anon;
grant execute on function accounts_can_write(uuid) to authenticated;

-- compte : le premier du club est le compte par défaut ; un seul par défaut ; le solde de départ ne peut pas être daté après une ligne
create or replace function club_accounts_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.name := trim(new.name);
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if not exists(select 1 from club_accounts a where a.club_id = new.club_id) then new.is_default := true; end if;
    if (select count(*) from club_accounts a where a.club_id = new.club_id) >= 12 then raise exception 'Pas plus de 12 comptes par club.'; end if;
  else
    if new.club_id is distinct from old.club_id then raise exception 'Un compte ne change pas de club.'; end if;
    if new.opening_day > old.opening_day and exists(select 1 from club_ledger l where l.account_id = new.id and l.day < new.opening_day) then
      raise exception 'Des lignes sont datées avant ce jour : le solde de départ ne peut pas être plus tard.';
    end if;
    if old.is_default and not new.is_default and pg_trigger_depth() < 2 then raise exception 'Choisis d’abord un autre compte par défaut.'; end if;
  end if;
  if new.is_default and (tg_op = 'INSERT' or not old.is_default) then
    update club_accounts set is_default = false where club_id = new.club_id and is_default and id <> new.id;
  end if;
  return new;
end $$;
revoke execute on function club_accounts_guard() from public, anon, authenticated;
drop trigger if exists club_accounts_guard on club_accounts;
create trigger club_accounts_guard before insert or update on club_accounts for each row execute function club_accounts_guard();

create or replace function club_accounts_del_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from clubs c where c.id = old.club_id) then return old; end if; -- le club lui-même est supprimé : tout part avec lui
  if exists(select 1 from club_ledger l where l.account_id = old.id) then raise exception 'Ce compte a des lignes : supprime-les ou garde le compte.'; end if;
  if old.is_default and exists(select 1 from club_accounts a where a.club_id = old.club_id and a.id <> old.id) then
    raise exception 'Choisis d’abord un autre compte par défaut.';
  end if;
  return old;
end $$;
revoke execute on function club_accounts_del_guard() from public, anon, authenticated;
drop trigger if exists club_accounts_del_guard on club_accounts;
create trigger club_accounts_del_guard before delete on club_accounts for each row execute function club_accounts_del_guard();

-- ligne : même club que son compte, pas avant le solde de départ, signe selon la catégorie, auteur noté
create or replace function club_ledger_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare a club_accounts%rowtype;
begin
  select * into a from club_accounts where id = new.account_id;
  if a.id is null or a.club_id <> new.club_id then raise exception 'Ce compte n’est pas un compte du club.'; end if;
  if new.day < a.opening_day then raise exception 'Cette date est avant le solde de départ du compte (%).', to_char(a.opening_day, 'DD/MM/YYYY'); end if;
  if new.day > (now() at time zone 'Europe/Paris')::date + 366 then raise exception 'Date trop lointaine.'; end if;
  new.label := trim(new.label);
  if new.category in ('Cotisations','Subventions','Buvette et événements','Sponsors et dons','Autres recettes') and new.amount < 0 then raise exception 'Une recette est un montant positif.'; end if;
  if new.category in ('Licences et fédération','Heures des coachs','Arbitrage','Matériel','Déplacements','Salles et assurances','Autres dépenses') and new.amount > 0 then raise exception 'Une dépense est un montant négatif.'; end if;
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
drop trigger if exists club_ledger_guard on club_ledger;
create trigger club_ledger_guard before insert or update on club_ledger for each row execute function club_ledger_guard();

alter table club_accounts enable row level security;
alter table club_ledger enable row level security;
drop policy if exists "comptes lus par la trésorerie" on club_accounts;
create policy "comptes lus par la trésorerie" on club_accounts for select to authenticated using (has_area(club_id, 'tresorerie'));
drop policy if exists "comptes créés par le trésorier" on club_accounts;
create policy "comptes créés par le trésorier" on club_accounts for insert to authenticated with check (accounts_can_write(club_id));
drop policy if exists "comptes modifiés par le trésorier" on club_accounts;
create policy "comptes modifiés par le trésorier" on club_accounts for update to authenticated using (accounts_can_write(club_id)) with check (accounts_can_write(club_id));
drop policy if exists "comptes supprimés par le trésorier" on club_accounts;
create policy "comptes supprimés par le trésorier" on club_accounts for delete to authenticated using (accounts_can_write(club_id));

drop policy if exists "lignes lues par la trésorerie" on club_ledger;
create policy "lignes lues par la trésorerie" on club_ledger for select to authenticated using (has_area(club_id, 'tresorerie'));
drop policy if exists "lignes créées par le trésorier" on club_ledger;
create policy "lignes créées par le trésorier" on club_ledger for insert to authenticated with check (accounts_can_write(club_id));
drop policy if exists "lignes modifiées par le trésorier" on club_ledger;
create policy "lignes modifiées par le trésorier" on club_ledger for update to authenticated using (accounts_can_write(club_id)) with check (accounts_can_write(club_id));
drop policy if exists "lignes supprimées par le trésorier" on club_ledger;
create policy "lignes supprimées par le trésorier" on club_ledger for delete to authenticated using (accounts_can_write(club_id));

revoke all on club_accounts, club_ledger from anon;
grant select, insert, update, delete on club_accounts, club_ledger to authenticated;

select close_visitor_functions();
