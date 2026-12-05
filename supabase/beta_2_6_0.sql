-- mypocketclub · bêta 2.6.0 · n° 348 (chantier claude/80, lot 3) : exercice, budget, bilan, actions, export, clôture
-- À lancer après beta_2_5_0.sql. Rejouable. Aucune donnée effacée.
-- 1. club_books : début de l'exercice du club (mois, 1er juillet par défaut) et date de clôture (closed_until) ;
--    une ligne des comptes datée au plus tard ce jour ne s'ajoute, ne se modifie ni ne se supprime plus.
--    Clore : le trésorier (accounts_can_write), seulement un exercice terminé. Rouvrir : le président seul. Les deux au journal du club.
-- 2. club_budget : montant prévu par catégorie et par exercice.
-- 3. club_ledger.action : « Action » facultative (ex. « École de basket ») pour le compte rendu d'une subvention.
-- 4. log_export : l'export Excel des comptes est inscrit au journal du club.

create table if not exists club_books (
  club_id uuid primary key references clubs(id) on delete cascade,
  fy_start_month int not null default 7 check (fy_start_month between 1 and 12),
  closed_until date,
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table club_books enable row level security;
drop policy if exists "exercice lu par la trésorerie" on club_books;
create policy "exercice lu par la trésorerie" on club_books for select to authenticated using (has_area(club_id, 'tresorerie'));
revoke all on club_books from anon;
revoke insert, update, delete on club_books from authenticated;
grant select on club_books to authenticated;

-- date de clôture d'un club (null : rien de clos)
create or replace function books_closed_until(p_club uuid) returns date language sql stable security definer set search_path = public as $$
  select closed_until from club_books where club_id = p_club;
$$;
revoke execute on function books_closed_until(uuid) from public, anon, authenticated;

-- début de l'exercice qui contient le jour d
create or replace function fy_start_of(p_club uuid, d date) returns date language sql stable security definer set search_path = public as $$
  select (make_date(extract(year from d)::int, m, 1) - case when extract(month from d)::int < m then interval '1 year' else interval '0' end)::date
  from (select coalesce((select fy_start_month from club_books where club_id = p_club), 7) as m) s;
$$;
revoke execute on function fy_start_of(uuid, date) from public, anon;
grant execute on function fy_start_of(uuid, date) to authenticated;

-- changer le début de l'exercice : seulement tant que rien n'est clos
create or replace function books_set_start(p_club uuid, p_month int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not accounts_can_write(p_club) then raise exception 'Réservé à la trésorerie.'; end if;
  if p_month is null or p_month not between 1 and 12 then raise exception 'Mois inconnu.'; end if;
  if books_closed_until(p_club) is not null then raise exception 'Un exercice est déjà clos : le début de l’exercice ne change plus.'; end if;
  insert into club_books(club_id, fy_start_month) values (p_club, p_month)
    on conflict (club_id) do update set fy_start_month = excluded.fy_start_month, updated_at = now();
  perform log_action(p_club, null, null, 'début de l''exercice des comptes', jsonb_build_object('mois', p_month));
end $$;
revoke execute on function books_set_start(uuid, int) from public, anon;
grant execute on function books_set_start(uuid, int) to authenticated;

-- clore l'exercice qui se termine le jour p_end (il doit être terminé, et le précédent déjà clos ou sans lignes)
create or replace function books_close(p_club uuid, p_end date) returns void language plpgsql security definer set search_path = public as $$
declare cur date := books_closed_until(p_club); st date;
begin
  if not accounts_can_write(p_club) then raise exception 'Réservé à la trésorerie.'; end if;
  if p_end is null or p_end >= (now() at time zone 'Europe/Paris')::date then raise exception 'Seul un exercice terminé peut être clos.'; end if;
  st := fy_start_of(p_club, p_end);
  if (fy_start_of(p_club, p_end + 1) - 1) <> p_end then raise exception 'Cette date n’est pas la fin d’un exercice.'; end if;
  if cur is not null and cur >= p_end then raise exception 'Cet exercice est déjà clos.'; end if;
  if exists(select 1 from club_ledger l where l.club_id = p_club and l.day < st and (cur is null or l.day > cur)) then
    raise exception 'Clos d’abord l’exercice précédent.';
  end if;
  insert into club_books(club_id, closed_until, closed_by, closed_at) values (p_club, p_end, auth.uid(), now())
    on conflict (club_id) do update set closed_until = p_end, closed_by = auth.uid(), closed_at = now(), updated_at = now();
  perform log_action(p_club, null, null, 'clôture de l''exercice des comptes', jsonb_build_object('du', st, 'au', p_end));
end $$;
revoke execute on function books_close(uuid, date) from public, anon;
grant execute on function books_close(uuid, date) to authenticated;

-- rouvrir le dernier exercice clos : le président seul
create or replace function books_reopen(p_club uuid) returns void language plpgsql security definer set search_path = public as $$
declare cur date := books_closed_until(p_club); st date;
begin
  if not is_president(p_club) then raise exception 'Seul le président peut rouvrir un exercice.'; end if;
  if cur is null then raise exception 'Aucun exercice n’est clos.'; end if;
  st := fy_start_of(p_club, cur);
  update club_books set closed_until = case when exists(select 1 from club_ledger l where l.club_id = p_club and l.day < st) then st - 1 else null end,
    closed_by = auth.uid(), closed_at = now(), updated_at = now() where club_id = p_club;
  perform log_action(p_club, null, null, 'réouverture de l''exercice des comptes', jsonb_build_object('du', st, 'au', cur));
end $$;
revoke execute on function books_reopen(uuid) from public, anon;
grant execute on function books_reopen(uuid) to authenticated;

-- ligne des comptes : rien ne bouge dans un exercice clos ; « Action » facultative
alter table club_ledger add column if not exists action text;
alter table club_ledger drop constraint if exists club_ledger_action_ok;
alter table club_ledger add constraint club_ledger_action_ok check (action is null or length(trim(action)) between 1 and 40);
create or replace function club_ledger_lock() returns trigger language plpgsql security definer set search_path = public as $$
declare c date;
begin
  c := books_closed_until(case when tg_op = 'DELETE' then old.club_id else new.club_id end);
  if tg_op = 'DELETE' and not exists(select 1 from clubs where id = old.club_id) then return old; end if; -- le club lui-même est supprimé
  if c is null then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op <> 'INSERT' and old.day <= c then raise exception 'Cette ligne est dans un exercice clos (jusqu’au %) : elle ne change plus.', to_char(c, 'DD/MM/YYYY'); end if;
  if tg_op <> 'DELETE' and new.day <= c then raise exception 'Cette date est dans un exercice clos (jusqu’au %).', to_char(c, 'DD/MM/YYYY'); end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function club_ledger_lock() from public, anon, authenticated;
drop trigger if exists club_ledger_lock on club_ledger;
create trigger club_ledger_lock before insert or update or delete on club_ledger for each row execute function club_ledger_lock();

-- compte : son solde de départ ne change plus s'il est dans un exercice clos
create or replace function club_accounts_lock() returns trigger language plpgsql security definer set search_path = public as $$
declare c date := books_closed_until(old.club_id);
begin
  if c is not null and old.opening_day <= c and (new.opening is distinct from old.opening or new.opening_day is distinct from old.opening_day) then
    raise exception 'Le solde de départ de ce compte est dans un exercice clos : il ne change plus.';
  end if;
  return new;
end $$;
revoke execute on function club_accounts_lock() from public, anon, authenticated;
drop trigger if exists club_accounts_lock on club_accounts;
create trigger club_accounts_lock before update on club_accounts for each row execute function club_accounts_lock();

-- budget
create table if not exists club_budget (
  club_id uuid not null references clubs(id) on delete cascade,
  fy_start date not null check (extract(day from fy_start) = 1),
  category text not null check (category in (
    'Cotisations','Subventions','Buvette et événements','Sponsors et dons','Autres recettes',
    'Licences et fédération','Heures des coachs','Arbitrage','Matériel','Déplacements','Salles et assurances','Frais bancaires','Autres dépenses')),
  amount numeric(10,2) not null check (amount >= 0 and amount < 10000000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (club_id, fy_start, category)
);
create or replace function club_budget_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.fy_start <> fy_start_of(new.club_id, new.fy_start) then raise exception 'Ce n’est pas le début d’un exercice du club.'; end if;
  if books_closed_until(new.club_id) is not null and new.fy_start <= books_closed_until(new.club_id) then raise exception 'Cet exercice est clos : son budget ne change plus.'; end if;
  new.updated_by := auth.uid(); new.updated_at := now();
  return new;
end $$;
revoke execute on function club_budget_guard() from public, anon, authenticated;
drop trigger if exists club_budget_guard on club_budget;
create trigger club_budget_guard before insert or update on club_budget for each row execute function club_budget_guard();
alter table club_budget enable row level security;
drop policy if exists "budget lu par la trésorerie" on club_budget;
create policy "budget lu par la trésorerie" on club_budget for select to authenticated using (has_area(club_id, 'tresorerie'));
drop policy if exists "budget écrit par le trésorier" on club_budget;
create policy "budget écrit par le trésorier" on club_budget for insert to authenticated with check (accounts_can_write(club_id));
drop policy if exists "budget modifié par le trésorier" on club_budget;
create policy "budget modifié par le trésorier" on club_budget for update to authenticated using (accounts_can_write(club_id)) with check (accounts_can_write(club_id));
drop policy if exists "budget effacé par le trésorier" on club_budget;
create policy "budget effacé par le trésorier" on club_budget for delete to authenticated using (accounts_can_write(club_id) and not exists(select 1 from club_books b where b.club_id = club_budget.club_id and b.closed_until >= club_budget.fy_start));
revoke all on club_budget from anon;
grant select, insert, update, delete on club_budget to authenticated;

-- export des comptes au journal
create or replace function log_export(p_club uuid, p_kind text, p_rows integer) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_kind = 'cotisations' then
    if not has_area(p_club, 'tresorerie') then raise exception 'Export réservé à la trésorerie'; end if;
    perform log_action(p_club, null, null, 'export des cotisations', jsonb_build_object('lignes', greatest(coalesce(p_rows, 0), 0)));
  elsif p_kind = 'comptes' then
    if not has_area(p_club, 'tresorerie') then raise exception 'Export réservé à la trésorerie'; end if;
    perform log_action(p_club, null, null, 'export des comptes', jsonb_build_object('lignes', greatest(coalesce(p_rows, 0), 0)));
  else raise exception 'Export inconnu'; end if;
end $$;

select close_visitor_functions();
