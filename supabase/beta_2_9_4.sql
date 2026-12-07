-- mypocketclub · bêta 2.9.4 · mise à jour de sécurité (audit du 7 décembre 2026, claude/55 ; décisions de Gaël du 7 décembre, 18 h 53 à 19 h 55)
-- À lancer après beta_2_7_0.sql (les 2.8.x et 2.9.0 à 2.9.3 n'ont pas de script). Rejouable. Aucune donnée effacée.
-- 1. S1 : plus aucune modification directe des adhésions (memberships). Les rôles et les fonctions ne changent que par les fonctions
--    qui contrôlent (président pour le bureau, Technique ou président pour les coachs, validation des demandes, transfert de présidence).
--    Un membre du bureau ne peut plus se nommer président ni changer sa place ; il peut toujours quitter sa mission (règle de suppression gardée).
-- 2. S2 : un groupe de Messages reste dans le club où il a été créé (club et créateur verrouillés) ; une tactique aussi.
-- 3. S3 : un joueur mineur ne change plus lui-même sa date de naissance (le bureau, le coach, un parent et l'import la changent).
--    Tout changement d'une date déjà remplie d'un mineur prévient les parents, les coachs de ses équipes et le président
--    (notification et e-mail, envoyé par la fonction envoyer-notifications). Remplir une date vide ne prévient personne.
-- 4. S4 : la date limite de validation du président (valid_by) et les colonnes internes du club ne changent que par l'administrateur
--    et les fonctions de la base : l'application ne peut plus modifier que les colonnes de réglage du club.
-- 5. S5 : la corbeille (purge_trash) ne se lance plus depuis un compte : seulement le programme automatique (4 h) et l'administrateur.

-- =====================================================================
-- 1. S1 · adhésions : plus de modification directe
-- =====================================================================
drop policy if exists "coach assistant modifié par le bureau" on memberships;
revoke update on memberships from anon, authenticated;

-- =====================================================================
-- 2. S2 · groupes et tactiques restent dans leur club
-- =====================================================================
create or replace function groups_club_lock() returns trigger language plpgsql set search_path = public as $$
begin
  if new.club_id is distinct from old.club_id then raise exception 'Un groupe reste dans le club où il a été créé'; end if;
  if new.created_by is distinct from old.created_by then raise exception 'Le créateur d''un groupe ne change pas'; end if;
  return new;
end $$;
drop trigger if exists groups_club_lock on groups;
create trigger groups_club_lock before update on groups for each row execute function groups_club_lock();

create or replace function tactics_keep() returns trigger language plpgsql set search_path = public as $$
begin
  new.club_id := old.club_id; new.created_by := old.created_by; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists tactics_keep on tactics;
create trigger tactics_keep before update on tactics for each row execute function tactics_keep();

-- =====================================================================
-- 3. S3 · date de naissance d'un mineur
-- =====================================================================
create table if not exists birth_alerts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  player_id uuid not null,
  old_date date,
  new_date date,
  changed_by uuid,
  created_at timestamptz not null default now(),
  mailed_at timestamptz
);
alter table birth_alerts enable row level security;
revoke all on birth_alerts from anon, authenticated;
create index if not exists birth_alerts_todo on birth_alerts(created_at) where mailed_at is null;

-- Qui est prévenu : les parents, les coachs de ses équipes (principale et autres) et le président, sauf la personne qui a fait le changement
create or replace function birth_alert_people(p_player uuid, p_except uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select pp.user_id u from player_parents pp where pp.player_id = p_player
    union select m.user_id from players x join memberships m on m.club_id = x.club_id and m.role = 'coach' and m.status = 'active'
      where x.id = p_player and (m.team_id = x.team_id or exists(select 1 from player_teams pt where pt.player_id = x.id and pt.team_id = m.team_id))
    union select m.user_id from players x join memberships m on m.club_id = x.club_id and m.role = 'president' and m.status = 'active'
      where x.id = p_player
  ) z where u is not null and u is distinct from p_except;
$$;
revoke all on function birth_alert_people(uuid, uuid) from public, anon, authenticated;

create or replace function players_birth_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare minor_before boolean; minor_after boolean; aid uuid; u uuid; who text;
begin
  if new.birth_date is not distinct from old.birth_date or new.deleted_at is not null then return new; end if;
  minor_before := old.birth_date is not null and old.birth_date > current_date - interval '18 years';
  minor_after := new.birth_date is null or new.birth_date > current_date - interval '18 years';
  -- le joueur mineur lui-même ne change pas sa date (il peut seulement la remplir quand elle est vide)
  if auth.uid() is not null and minor_before and old.user_id = auth.uid()
     and not coalesce(is_parent_of(old.id) or can_manage_player(old.id), false) then
    raise exception 'Ta date de naissance se change par le club ou par un de tes parents';
  end if;
  -- alerte : une date déjà remplie qui change, pour un mineur (avant ou après le changement)
  if old.birth_date is not null and (minor_before or minor_after) then
    insert into birth_alerts(club_id, player_id, old_date, new_date, changed_by) values (old.club_id, old.id, old.birth_date, new.birth_date, auth.uid()) returning id into aid;
    who := trim(coalesce(new.first_name, '') || ' ' || left(coalesce(new.last_name, ''), 1) || case when coalesce(new.last_name, '') <> '' then '.' else '' end);
    foreach u in array birth_alert_people(old.id, auth.uid()) loop
      perform push_enqueue(u, 'Date de naissance modifiée', 'La date de naissance de ' || coalesce(nullif(who, ''), 'un joueur') || ' a été changée. Vérifie que c''est normal.',
        'naissance', 'naiss:' || aid || ':' || u, './');
    end loop;
  end if;
  return new;
end $$;
revoke all on function players_birth_guard() from public, anon, authenticated;
drop trigger if exists players_birth_guard on players;
create trigger players_birth_guard before update of birth_date on players for each row execute function players_birth_guard();

-- E-mails des alertes : pris par la fonction envoyer-notifications (clé du serveur), une ligne par destinataire, 20 alertes à la fois
create or replace function birth_alerts_mail_take() returns jsonb language plpgsql security definer set search_path = public as $$
declare a birth_alerts; out jsonb := '[]'::jsonb; nm text; club text; by_name text; u uuid; em text; fn text;
begin
  for a in select * from birth_alerts where mailed_at is null order by created_at limit 20 for update skip locked loop
    update birth_alerts set mailed_at = now() where id = a.id;
    select trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')) into nm from players where id = a.player_id;
    select name into club from clubs where id = a.club_id;
    select nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') into by_name from profiles where id = a.changed_by;
    foreach u in array birth_alert_people(a.player_id, a.changed_by) loop
      select lower(email) into em from auth.users where id = u;
      select first_name into fn from profiles where id = u and deleted_at is null;
      continue when em is null or fn is null;
      out := out || jsonb_build_object('email', em, 'first_name', coalesce(fn, ''), 'player', coalesce(nm, ''), 'club', coalesce(club, ''),
        'club_id', a.club_id, 'old_date', a.old_date, 'new_date', a.new_date, 'by', coalesce(by_name, case when a.changed_by is null then 'une mise à jour automatique' else 'un membre du club' end),
        'at', a.created_at);
    end loop;
  end loop;
  return out;
end $$;
revoke all on function birth_alerts_mail_take() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function birth_alerts_mail_take() to service_role'; end if;
end $$;

-- =====================================================================
-- 4. S4 · le club ne modifie que ses colonnes de réglage
-- =====================================================================
revoke update on clubs from anon, authenticated;
grant update (name, city, postal_code, sport, color1, color2, crest_bg, crest_outline, logo, custom_header, public_listed,
  coach_sees_fees, secretary_sees_fees, tech_sees_contacts, default_missions, supporters_volunteer, federation, affiliation) on clubs to authenticated;

-- =====================================================================
-- 5. S5 · corbeille : programme automatique et administrateur seulement
-- =====================================================================
revoke execute on function purge_trash() from public, anon, authenticated;

-- version de la base
insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.4', 'script', 'beta_2_9_4.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
