-- mypocketclub · bêta 2.5.0 · n° 347 (chantier claude/80, lot 2) : relevé de banque, pointage, justificatifs
-- À lancer après beta_2_4_1.sql. Rejouable. Aucune donnée effacée.
-- 1. club_bank_lines : les lignes d'un relevé chargé par la trésorerie (fichier CSV ou Excel téléchargé sur le site de la banque ;
--    mypocketclub ne se connecte jamais à la banque). Une ligne est « pointée » quand elle est reliée à une ligne des comptes
--    (ledger_id) ou à un versement de cotisation (payment_id) ; « écartée » si la trésorerie l'ignore ; sinon « à ranger ».
-- 2. club_accounts.import_map : les colonnes du relevé de ce compte, retenues après le premier chargement.
-- 3. club_ledger.receipt_path : justificatif (photo réduite à 500 Ko ou PDF d'1 Mo au plus) dans l'espace privé « club-receipts ».

alter table club_accounts add column if not exists import_map jsonb;

create table if not exists club_bank_lines (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  account_id uuid not null references club_accounts(id) on delete cascade,
  day date not null,
  label text not null default '' check (length(label) <= 200),
  amount numeric(10,2) not null check (amount <> 0 and abs(amount) < 1000000),
  hash text not null check (length(hash) between 8 and 300),
  ledger_id uuid references club_ledger(id) on delete set null,
  payment_id uuid references player_payments(id) on delete set null,
  ignored boolean not null default false,
  no_match boolean not null default false,
  import_id uuid not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (not (ledger_id is not null and payment_id is not null))
);
create unique index if not exists club_bank_lines_hash on club_bank_lines(account_id, hash);
create index if not exists club_bank_lines_club on club_bank_lines(club_id, day desc);
create unique index if not exists club_bank_lines_ledger on club_bank_lines(ledger_id) where ledger_id is not null;
create unique index if not exists club_bank_lines_payment on club_bank_lines(payment_id) where payment_id is not null;

-- garde-fou : même club que le compte ; une ligne reliée l'est à une ligne ou à un versement du même club, de même montant
create or replace function club_bank_lines_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare a club_accounts%rowtype;
begin
  select * into a from club_accounts where id = new.account_id;
  if a.id is null or a.club_id <> new.club_id then raise exception 'Ce compte n’est pas un compte du club.'; end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if new.day < a.opening_day then raise exception 'Cette ligne du relevé est avant le solde de départ du compte.'; end if;
  else
    if new.club_id is distinct from old.club_id or new.account_id is distinct from old.account_id or new.day is distinct from old.day
       or new.amount is distinct from old.amount or new.label is distinct from old.label or new.hash is distinct from old.hash then
      raise exception 'Une ligne du relevé ne se modifie pas : elle se relie, s’écarte ou se supprime.';
    end if;
  end if;
  if new.ledger_id is not null and not exists(select 1 from club_ledger l where l.id = new.ledger_id and l.club_id = new.club_id and l.account_id = new.account_id and l.amount = new.amount) then
    raise exception 'Cette ligne des comptes ne correspond pas (compte ou montant).';
  end if;
  if new.payment_id is not null and (new.amount <= 0 or not exists(select 1 from player_payments p join players pl on pl.id = p.player_id
       where p.id = new.payment_id and pl.club_id = new.club_id and p.amount = new.amount)) then
    raise exception 'Ce versement ne correspond pas (club ou montant).';
  end if;
  if new.ledger_id is not null or new.payment_id is not null then new.ignored := false; end if;
  return new;
end $$;
revoke execute on function club_bank_lines_guard() from public, anon, authenticated;
drop trigger if exists club_bank_lines_guard on club_bank_lines;
create trigger club_bank_lines_guard before insert or update on club_bank_lines for each row execute function club_bank_lines_guard();

alter table club_bank_lines enable row level security;
drop policy if exists "relevés lus par la trésorerie" on club_bank_lines;
create policy "relevés lus par la trésorerie" on club_bank_lines for select to authenticated using (has_area(club_id, 'tresorerie'));
drop policy if exists "relevés chargés par le trésorier" on club_bank_lines;
create policy "relevés chargés par le trésorier" on club_bank_lines for insert to authenticated with check (accounts_can_write(club_id));
drop policy if exists "relevés pointés par le trésorier" on club_bank_lines;
create policy "relevés pointés par le trésorier" on club_bank_lines for update to authenticated using (accounts_can_write(club_id)) with check (accounts_can_write(club_id));
drop policy if exists "relevés supprimés par le trésorier" on club_bank_lines;
create policy "relevés supprimés par le trésorier" on club_bank_lines for delete to authenticated using (accounts_can_write(club_id));
revoke all on club_bank_lines from anon;
grant select, insert, update, delete on club_bank_lines to authenticated;

-- justificatifs : <club>/<ligne>/<nom>.jpg ou .pdf
alter table club_ledger add column if not exists receipt_path text;
alter table club_ledger drop constraint if exists club_ledger_receipt_ok;
alter table club_ledger add constraint club_ledger_receipt_ok check (receipt_path is null
  or receipt_path ~ ('^' || club_id::text || '/' || id::text || '/[a-z0-9]{6,40}\.(jpg|pdf)$'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-receipts', 'club-receipts', false, 1048576, array['image/jpeg', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function club_of_receipt(p text) returns uuid language sql stable security definer set search_path = public as $$
  select l.club_id from club_ledger l
  where split_part(p, '/', 1) ~ '^[0-9a-f-]{36}$' and split_part(p, '/', 2) ~ '^[0-9a-f-]{36}$' and split_part(p, '/', 3) ~ '^[a-z0-9]{6,40}\.(jpg|pdf)$'
    and l.id = split_part(p, '/', 2)::uuid and l.club_id = split_part(p, '/', 1)::uuid;
$$;
revoke execute on function club_of_receipt(text) from public, anon;
grant execute on function club_of_receipt(text) to authenticated;

drop policy if exists "justificatif lisible par la trésorerie" on storage.objects;
create policy "justificatif lisible par la trésorerie" on storage.objects for select to authenticated
  using (bucket_id = 'club-receipts' and has_area(club_of_receipt(name), 'tresorerie'));
drop policy if exists "justificatif ajouté par le trésorier" on storage.objects;
create policy "justificatif ajouté par le trésorier" on storage.objects for insert to authenticated
  with check (bucket_id = 'club-receipts' and accounts_can_write(club_of_receipt(name)));
drop policy if exists "justificatif remplacé par le trésorier" on storage.objects;
create policy "justificatif remplacé par le trésorier" on storage.objects for update to authenticated
  using (bucket_id = 'club-receipts' and accounts_can_write(club_of_receipt(name)));
drop policy if exists "justificatif retiré par le trésorier" on storage.objects;
create policy "justificatif retiré par le trésorier" on storage.objects for delete to authenticated
  using (bucket_id = 'club-receipts' and accounts_can_write(club_of_receipt(name)));

select close_visitor_functions();
