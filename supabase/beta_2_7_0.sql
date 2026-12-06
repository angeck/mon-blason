-- mypocketclub · bêta 2.7.0 · n° 349, 202 (suite), 293 et 298 (phase 2) · décisions de Gaël du 6 décembre 2026
-- À lancer après beta_2_6_0.sql. Rejouable. Aucune donnée effacée.
-- 1. N° 349 : team_gyms(équipe) : pour une équipe en entente acceptée, les gymnases des deux clubs (lecture par les membres
--    des deux clubs) ; la vitrine du club porteur ajoute dans « Nos gymnases » les gymnases du partenaire qui servent à ses équipes en entente.
-- 2. N° 293 et 298 : prêts groupés : set_player_loans (plusieurs joueurs d'un coup, une seule notification) ;
--    l'e-mail d'un groupe part une seule fois (loan_mail_prepare et loan_mail_finish traitent tout le groupe) et compte pour un.
-- 3. N° 202 : devis du mini-CRM (crm_quotes, émetteur dans app_meta) ; « Marquer signé » : fiche en « Client » et, si le club
--    est inscrit, président validé avec le motif « devis accepté » ; restauration d'un club en corbeille par l'administrateur ;
--    version de la base (app_meta) lue dans Entretien.

-- =====================================================================
-- 0. app_meta : petites valeurs de l'application (version de la base, émetteur des devis). Lue seulement par des fonctions.
-- =====================================================================
create table if not exists app_meta (
  k text primary key,
  v jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table app_meta enable row level security;
revoke all on app_meta from anon, authenticated;

-- =====================================================================
-- 1. N° 349 · gymnases d'une équipe en entente
-- =====================================================================
-- Les gymnases que l'équipe peut utiliser : ceux de son club, plus ceux du club partenaire si l'entente est acceptée.
-- Lu par un membre actif de l'un des deux clubs. Chaque président reste seul à gérer ses gymnases (règles de club_gyms inchangées).
create or replace function team_gyms(p_team uuid) returns table(club_id uuid, club_name text, host boolean, id uuid, name text, address text, pos integer)
language plpgsql stable security definer set search_path = public as $$
declare t teams;
begin
  select * into t from teams where teams.id = p_team and deleted_at is null;
  if t.id is null then return; end if;
  if not (is_member(t.club_id) or (t.partner_state = 'acceptee' and t.partner_club_id is not null and is_member(t.partner_club_id))) then
    raise exception 'Réservé aux membres des clubs de l''équipe';
  end if;
  return query
    select g.club_id, c.name, g.club_id = t.club_id, g.id, g.name, g.address, coalesce(g.position, 0)
    from club_gyms g join clubs c on c.id = g.club_id
    where g.club_id = t.club_id or (t.partner_state = 'acceptee' and g.club_id = t.partner_club_id)
    order by (g.club_id = t.club_id) desc, g.position, g.created_at;
end $$;
revoke all on function team_gyms(uuid) from public, anon;
grant execute on function team_gyms(uuid) to authenticated;

-- Vitrine : les gymnases du club partenaire qui servent aux équipes en entente du club (créneaux ou matchs à domicile affichés)
create or replace function vitrine_partner_gyms(p_club uuid, p_used text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'address', g.address, 'partner', c.name) order by c.name, g.position, g.name), '[]'::jsonb)
  from club_gyms g join clubs c on c.id = g.club_id
  where g.club_id in (select t.partner_club_id from teams t where t.club_id = p_club and t.deleted_at is null and t.partner_state = 'acceptee' and t.partner_club_id is not null)
    and c.deleted_at is null
    and lower(trim(g.name)) = any(select lower(trim(x)) from unnest(p_used) x)
    and not exists(select 1 from club_gyms o where o.club_id = p_club and lower(trim(o.name)) = lower(trim(g.name)));
$$;
revoke all on function vitrine_partner_gyms(uuid, text[]) from public, anon, authenticated;

create or replace function vitrine_payload(p_club uuid, p_logged boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b jsonb := vitrine_payload_base(p_club, p_logged); used text[]; ent uuid[]; pg jsonb;
begin
  if b is null then return null; end if;
  -- bêta 2.7.0 · n° 349 : gymnases du club partenaire utilisés par les équipes en entente du club
  select coalesce(array_agg(t.id), '{}') into ent from teams t where t.club_id = p_club and t.deleted_at is null and t.partner_state = 'acceptee';
  if cardinality(ent) > 0 then
    select coalesce(array_agg(distinct x), '{}') into used from (
      select s->>'gym' x from jsonb_array_elements(coalesce(b->'slots', '[]'::jsonb)) s where (s->>'team')::uuid = any(ent)
      union all
      select m->>'gym' from jsonb_array_elements(coalesce(b->'team_matches', '[]'::jsonb)) m
        where coalesce((m->>'home')::boolean, false) and exists(select 1 from jsonb_array_elements_text(coalesce(m->'team_ids', '[]'::jsonb)) i where i::uuid = any(ent))
    ) z where coalesce(x, '') <> '';
    pg := vitrine_partner_gyms(p_club, used);
    if jsonb_array_length(pg) > 0 then b := jsonb_set(b, '{gyms}', coalesce(b->'gyms', '[]'::jsonb) || pg); end if;
  end if;
  return b || jsonb_build_object('events', vitrine_public_events(p_club));
end $$;

-- =====================================================================
-- 2. N° 293 et 298 · prêts groupés (plusieurs joueurs d'un coup, un seul e-mail, une seule notification)
-- =====================================================================
alter table player_loans add column if not exists batch_id uuid;
create index if not exists player_loans_batch on player_loans(batch_id) where batch_id is not null;

-- « Prénom N. » d'un joueur
create or replace function loan_short(x players) returns text language sql immutable as $$
  select x.first_name || case when coalesce(x.last_name, '') <> '' then ' ' || left(x.last_name, 1) || '.' else '' end;
$$;
revoke all on function loan_short(players) from public, anon, authenticated;

create or replace function set_player_loans(p_players uuid[], p_dir text, p_club uuid, p_name text, p_city text, p_pfirst text, p_plast text, p_pemail text)
returns uuid language plpgsql security definer set search_path = public as $$
declare x players; oname text; ocity text; u uuid; mine text; ntc text := 'email'; bid uuid := gen_random_uuid(); home uuid; names text[] := '{}'; pid uuid;
  pf text := left(trim(coalesce(p_pfirst, '')), 60); pl text := left(trim(coalesce(p_plast, '')), 60); pe text := lower(trim(coalesce(p_pemail, '')));
begin
  if auth.uid() is null then raise exception 'Connecte-toi d''abord'; end if;
  if p_players is null or cardinality(p_players) = 0 then raise exception 'Choisis au moins un joueur'; end if;
  if cardinality(p_players) > 20 then raise exception 'Vingt joueurs au plus par prêt groupé'; end if;
  if p_dir not in ('sortant','entrant') then raise exception 'Sens du prêt inconnu'; end if;
  foreach pid in array p_players loop
    select * into x from players where id = pid and deleted_at is null;
    if x.id is null or not can_loan_player(pid) then raise exception 'Réservé au bureau et au coach de l''équipe de chaque joueur'; end if;
    if home is null then home := x.club_id; elsif home <> x.club_id then raise exception 'Les joueurs doivent être du même club'; end if;
  end loop;
  if p_club = home then raise exception 'Choisis un autre club que le tien'; end if;
  if p_club is not null then
    select name, city into oname, ocity from clubs where id = p_club and deleted_at is null;
    if oname is null then raise exception 'Club introuvable'; end if;
    ntc := 'mpc'; pf := null; pl := null; pe := null;
  else
    oname := left(trim(coalesce(p_name, '')), 120); ocity := left(trim(coalesce(p_city, '')), 80);
    if length(oname) < 2 or ocity = '' then raise exception 'Nom et ville de l''autre club obligatoires'; end if;
    if pf = '' or pl = '' then raise exception 'Prénom et nom du président de l''autre club obligatoires'; end if;
    if pe !~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' or length(pe) > 160 then raise exception 'E-mail du président à vérifier'; end if;
  end if;
  select name into mine from clubs where id = home;
  foreach pid in array (select array_agg(distinct e) from unnest(p_players) e) loop
    select * into x from players where id = pid;
    update player_loans set ended_at = now() where player_id = pid and ended_at is null;
    insert into player_loans(club_id, player_id, direction, other_club_id, other_name, other_city, notice, created_by, pres_first, pres_last, pres_email, mail_status, batch_id)
      values (home, pid, p_dir, p_club, oname, ocity, ntc, auth.uid(), pf, pl, pe, 'a_envoyer', bid);
    perform log_action(home, null, null, case p_dir when 'sortant' then 'Joueur prêté' else 'Joueur en prêt' end,
      jsonb_build_object('joueur', loan_short(x), 'club', oname, 'saison', season_label(now()), 'groupe', true));
    names := names || loan_short(x);
  end loop;
  perform loan_contacts_purge();
  if ntc = 'mpc' then
    for u in select m.user_id from memberships m where m.club_id = p_club and m.role = 'president' and m.status = 'active' loop
      perform push_enqueue(u, case p_dir when 'sortant' then cardinality(names) || ' joueurs prêtés à votre club' else cardinality(names) || ' joueurs en prêt chez ' || left(mine, 40) end,
        left(array_to_string(names, ', '), 120) || ' · ' || mine || ' · saison ' || season_label(now()), 'pret:' || p_club, 'pret:' || bid);
    end loop;
  end if;
  return bid;   -- l'application demande ensuite l'envoi de l'e-mail du groupe (envoyer-email, loan_mail, avec un prêt du groupe)
end $$;
revoke all on function set_player_loans(uuid[], text, uuid, text, text, text, text, text) from public, anon;
grant execute on function set_player_loans(uuid[], text, uuid, text, text, text, text, text) to authenticated;

-- un groupe de prêts compte pour un seul e-mail dans le plafond du club
create or replace function loan_mails_today(p_club uuid) returns integer language sql stable security definer set search_path = public as $$
  select count(distinct coalesce(l.batch_id, l.id))::int from player_loans l where l.club_id = p_club and l.mail_status in ('reserve','envoye','echec')
    and l.mail_at >= ((now() at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris';
$$;

create or replace function loan_mail_prepare(p_loan uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare l player_loans; x players; mine clubs; em text; pf text; cap int; n int; rep text; ren uuid; short text; ids uuid[]; names text[];
begin
  select * into l from player_loans where id = p_loan for update;
  if l.id is null or not loan_active(l) then raise exception 'Prêt introuvable ou terminé'; end if;
  if not can_loan_player(l.player_id) then raise exception 'Réservé au bureau et au coach de l''équipe du joueur'; end if;
  if l.mail_status = 'envoye' then raise exception 'L''e-mail de ce prêt est déjà parti'; end if;
  if l.mail_status = 'reserve' and l.mail_at > now() - interval '2 minutes' then raise exception 'Envoi déjà en cours'; end if;
  -- bêta 2.7.0 · n° 298 : les prêts encore en cours du même groupe partent dans le même e-mail
  if l.batch_id is not null then
    select array_agg(g.id order by p.first_name, p.last_name), array_agg(loan_short(p) order by p.first_name, p.last_name) into ids, names
      from player_loans g join players p on p.id = g.player_id
      where g.batch_id = l.batch_id and g.ended_at is null and g.mail_status in ('a_envoyer','echec','reserve') and can_loan_player(g.player_id);
  end if;
  if ids is null then ids := array[l.id]; end if;
  select * into x from players where id = l.player_id;
  select * into mine from clubs where id = l.club_id;
  if l.other_club_id is not null then
    select u.email::text, p.first_name into em, pf from memberships m join auth.users u on u.id = m.user_id join profiles p on p.id = m.user_id
      where m.club_id = l.other_club_id and m.role = 'president' and m.status = 'active' order by m.created_at limit 1;
  else em := l.pres_email; pf := l.pres_first;
  end if;
  em := lower(trim(coalesce(em, '')));
  if em = '' then raise exception 'Pas d''adresse pour le président de l''autre club'; end if;
  if exists(select 1 from mail_blocklist where email_hash = mail_hash(em)) then
    raise exception 'Cette adresse a refusé tout envoi de mypocketclub : préviens le club autrement';
  end if;
  cap := loan_mail_cap(l.club_id); n := loan_mails_today(l.club_id);
  if n >= cap then raise exception 'Limite du jour atteinte (% e-mail% de prêt par jour pour ton club) : réessaie demain', cap, case when cap > 1 then 's' else '' end; end if;
  if mails_today(null) >= 80 then raise exception 'Limite d''e-mails du jour atteinte : réessaie demain'; end if;
  update player_loans set mail_status = 'reserve', mail_at = now(), mail_error = null where id = any(ids);
  ren := contact_holder(mine.id, 'rencontres');
  if ren is not null then rep := (contact_person(mine.id, ren, 'Correspondant rencontres'))->>'email'; end if;
  short := loan_short(x);
  return jsonb_build_object('email', em, 'first_name', coalesce(pf, ''), 'player', short, 'players', to_jsonb(coalesce(names, array[short])),
    'dir', l.direction, 'season', l.season,
    'club', mine.name, 'club_id', mine.id, 'other', l.other_name, 'other_city', l.other_city, 'mpc', l.other_club_id is not null,
    'reply', nullif(rep, ''), 'token', mail_info_token(em));
end $$;

create or replace function loan_mail_finish(p_loan uuid, p_ok boolean, p_error text) returns void language plpgsql security definer set search_path = public as $$
declare l player_loans; n int;
begin
  select * into l from player_loans where id = p_loan;
  if l.id is null or not can_loan_player(l.player_id) then raise exception 'Réservé au bureau et au coach de l''équipe du joueur'; end if;
  if l.mail_status <> 'reserve' then raise exception 'Aucun envoi en cours pour ce prêt'; end if;
  -- bêta 2.7.0 : tout le groupe réservé avec ce prêt prend le même résultat
  update player_loans set mail_status = case when coalesce(p_ok, false) then 'envoye' else 'echec' end,
    mail_error = case when coalesce(p_ok, false) then null else left(coalesce(nullif(trim(p_error), ''), 'refus du service d''e-mails'), 200) end
  where mail_status = 'reserve' and (id = l.id or (l.batch_id is not null and batch_id = l.batch_id));
  get diagnostics n = row_count;
  perform log_action(l.club_id, null, null, case when coalesce(p_ok, false) then 'E-mail de prêt envoyé' else 'E-mail de prêt refusé' end,
    jsonb_build_object('club', l.other_name, 'joueurs', n));
end $$;

-- =====================================================================
-- 3. N° 202 · devis du mini-CRM, restauration d'un club, version de la base
-- =====================================================================
create table if not exists crm_quotes (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references crm_contacts(id) on delete cascade,
  number text not null unique,
  issued_on date not null default current_date,
  valid_until date not null default (current_date + 30),
  season text not null default '',
  payer text not null default 'club' check (payer in ('club','mairie','comite')),
  unit_cents integer not null check (unit_cents between 0 and 100000),
  players integer not null check (players between 0 and 100000),
  offered_carnet boolean not null default true,
  offered_vitrine boolean not null default true,
  loyalty_clubs integer not null default 0 check (loyalty_clubs between 0 and 10),
  total_cents integer not null default 0,
  recipient jsonb not null default '{}'::jsonb,
  note text not null default '',
  status text not null default 'envoye' check (status in ('envoye','signe','refuse')),
  decided_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists crm_quotes_contact on crm_quotes(contact_id);
alter table crm_quotes enable row level security;
revoke all on crm_quotes from anon, authenticated;

-- émetteur des devis (rempli par l'administrateur à la création de l'entreprise)
create or replace function admin_issuer_get() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select v from app_meta where k = 'issuer'), '{}'::jsonb);
end $$;
create or replace function admin_issuer_set(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare o jsonb := '{}'::jsonb; f text;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  foreach f in array array['name','form','person','address','siret','email','vat'] loop
    o := o || jsonb_build_object(f, left(trim(coalesce(p->>f, '')), 200));
  end loop;
  insert into app_meta(k, v) values ('issuer', o) on conflict (k) do update set v = excluded.v, updated_at = now();
  perform admin_note('émetteur des devis modifié', null, '{}'::jsonb);
end $$;

-- total : joueurs × prix, moins 10 % par club parrainé (100 % au plus)
create or replace function crm_quote_total(p_unit integer, p_players integer, p_loyal integer) returns integer language sql immutable as $$
  select greatest(0, round(p_unit::numeric * p_players * (1 - least(1, 0.1 * greatest(0, p_loyal)))))::int;
$$;

create or replace function admin_quote_save(p_contact uuid, p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare k crm_contacts; qid uuid; num text; yr int := extract(year from current_date)::int; seq int; unit int; pl int; loy int; pay text; tot int; ssn text; vu date;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  select * into k from crm_contacts where id = p_contact;
  if k.id is null then raise exception 'Fiche introuvable'; end if;
  pay := coalesce(nullif(p->>'payer', ''), 'club');
  if pay not in ('club','mairie','comite') then raise exception 'Payeur inconnu'; end if;
  unit := coalesce((p->>'unit_cents')::int, case pay when 'mairie' then 200 when 'comite' then 180 else 240 end);
  pl := coalesce((p->>'players')::int, 0); loy := coalesce((p->>'loyalty_clubs')::int, 0);
  if pl < 1 or pl > 100000 then raise exception 'Nombre de joueurs à vérifier'; end if;
  if unit < 0 or unit > 100000 then raise exception 'Prix à vérifier'; end if;
  if loy < 0 or loy > 10 then raise exception 'Nombre de clubs parrainés à vérifier'; end if;
  ssn := left(trim(coalesce(p->>'season', '')), 20);
  if ssn !~ '^\d{4}-\d{4}$' then raise exception 'Saison à écrire ainsi : 2027-2028'; end if;
  vu := coalesce((p->>'valid_until')::date, current_date + 30);
  if vu < current_date then raise exception 'Date de validité déjà passée'; end if;
  tot := crm_quote_total(unit, pl, loy);
  perform pg_advisory_xact_lock(hashtext('crm_quotes_number'));
  select coalesce(max(substring(number from '\d+$')::int), 0) + 1 into seq from crm_quotes where number like 'D-' || yr || '-%';
  num := 'D-' || yr || '-' || lpad(seq::text, 3, '0');
  insert into crm_quotes(contact_id, number, valid_until, season, payer, unit_cents, players, offered_carnet, offered_vitrine, loyalty_clubs, total_cents, recipient, note, created_by)
    values (k.id, num, vu, ssn, pay, unit, pl, coalesce((p->>'offered_carnet')::boolean, true), coalesce((p->>'offered_vitrine')::boolean, true), loy, tot,
      jsonb_build_object('name', left(trim(coalesce(p#>>'{recipient,name}', k.org)), 160), 'attention', left(trim(coalesce(p#>>'{recipient,attention}', '')), 160),
        'address', left(trim(coalesce(p#>>'{recipient,address}', '')), 200), 'siret', left(trim(coalesce(p#>>'{recipient,siret}', '')), 40)),
      left(trim(coalesce(p->>'note', '')), 300), auth.uid())
    returning id into qid;
  perform admin_crm_event_add(k.id, 'devis', 'Devis ' || num || ' envoyé · ' || replace(to_char(tot / 100.0, 'FM999990D00'), '.', ',') || ' € TTC · saison ' || ssn, now(), null, null, null);
  return qid;
end $$;

create or replace function admin_quotes(p_contact uuid) returns setof crm_quotes language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return query select * from crm_quotes where contact_id = p_contact order by created_at desc;
end $$;

-- « Marquer signé » (ou refusé) : fiche en « Client » ; club inscrit : président validé, motif « devis accepté », jusqu'à la fin de la saison du devis
create or replace function admin_quote_mark(p_id uuid, p_status text) returns jsonb language plpgsql security definer set search_path = public as $$
declare q crm_quotes; k crm_contacts; pres uuid; ends date; ok boolean := false;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  if p_status not in ('signe','refuse','envoye') then raise exception 'État inconnu'; end if;
  select * into q from crm_quotes where id = p_id for update;
  if q.id is null then raise exception 'Devis introuvable'; end if;
  select * into k from crm_contacts where id = q.contact_id;
  update crm_quotes set status = p_status, decided_at = case when p_status = 'envoye' then null else now() end where id = q.id;
  if p_status = 'signe' then
    perform admin_crm_event_add(k.id, 'devis', 'Devis ' || q.number || ' signé', now(), null, null, 'client');
    if k.club_id is not null then
      select m.user_id into pres from memberships m join clubs c on c.id = m.club_id
        where m.club_id = k.club_id and m.role = 'president' and m.status = 'active' and c.deleted_at is null order by m.created_at limit 1;
      if pres is not null then
        ends := make_date(split_part(q.season, '-', 2)::int, 6, 30);
        perform admin_validate_sender(k.club_id, pres, 'devis', ends, 'Devis ' || q.number || ' signé');
        ok := true;
      end if;
    end if;
  elsif p_status = 'refuse' then
    perform admin_crm_event_add(k.id, 'devis', 'Devis ' || q.number || ' refusé', now(), null, null, null);
  end if;
  return jsonb_build_object('validated', ok);
end $$;

-- l'administrateur restaure un club mis à la corbeille (le président le peut déjà depuis l'application)
create or replace function admin_restore_club(p_club uuid) returns void language plpgsql security definer set search_path = public as $$
declare cn text;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  select name into cn from clubs where id = p_club and deleted_at is not null;
  if cn is null then raise exception 'Ce club n''est pas dans la corbeille'; end if;
  perform set_config('pc.club_delete', 'on', true);
  update clubs set deleted_at = null, deleted_by = null, public_listed = coalesce(listed_before_delete, public_listed), listed_before_delete = null where id = p_club;
  perform set_config('pc.club_delete', '', true);
  perform log_action(p_club, null, null, 'club restauré par mypocketclub', '{}'::jsonb);
  perform admin_note('club restauré', p_club, jsonb_build_object('club', cn));
end $$;

-- version de la base : chaque script la note à la fin ; lue dans Entretien
create or replace function admin_base_version() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select v || jsonb_build_object('at', updated_at) from app_meta where k = 'base_version'), '{}'::jsonb);
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_issuer_get()','admin_issuer_set(jsonb)','admin_quote_save(uuid,jsonb)','admin_quotes(uuid)','admin_quote_mark(uuid,text)','admin_restore_club(uuid)','admin_base_version()'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;
revoke all on function crm_quote_total(integer, integer, integer) from public, anon, authenticated;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.7.0', 'script', 'beta_2_7_0.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
