-- mypocketclub · bêta 1.10.0 (Gaël, 1er décembre 2026, 17 h 50 et 17 h 53 : « Oui » ; chantier claude/75, retours de Lardy)
--   A. Fonction du bureau « Gestionnaire de l'appli » : accès Technique, Événements, Communication, Vitrine
--      (ni Trésorerie, ni Secrétariat, ni licences ; pas de gestion du bureau, réservée au président).
--   B. Fiche joueur : poste, taille de vêtement, numéro de maillot (un par équipe), photo (accord précis, vue dans le club),
--      présence de la saison séparée (entraînements / matchs), historique des équipes depuis l'arrivée dans mpc.
--   C. Onglet Équipe : cartes des joueurs pour les membres de l'équipe (numéro, poste, photo si accord).
-- Relançable sans risque ; n'efface rien.

-- =====================================================================
-- A. Gestionnaire de l'appli
-- =====================================================================
alter table memberships drop constraint if exists memberships_fonction;
alter table memberships add constraint memberships_fonction check (fonction is null or fonction in (
  'Vice-président','Secrétaire','Secrétaire adjoint','Trésorier','Trésorier adjoint','Directeur technique','Correspondant rencontres',
  'Correspondant licences','Chargé de communication','Responsable événements','Responsable sponsoring','Responsable vitrine',
  'Gestionnaire de l''appli','Membre du bureau'));

create or replace function fonction_areas(f text) returns text[] language sql immutable as $$
  select case f
    when 'Vice-président' then array['tresorerie','secretariat','technique','communication','evenements']
    when 'Trésorier' then array['tresorerie'] when 'Trésorier adjoint' then array['tresorerie']
    when 'Secrétaire' then array['secretariat'] when 'Secrétaire adjoint' then array['secretariat']
    when 'Correspondant licences' then array['licences']
    when 'Directeur technique' then array['technique']
    when 'Correspondant rencontres' then array['evenements']
    when 'Responsable événements' then array['evenements']
    when 'Chargé de communication' then array['communication'] when 'Responsable sponsoring' then '{}'::text[]
    when 'Responsable vitrine' then array['vitrine']
    when 'Gestionnaire de l''appli' then array['technique','evenements','communication','vitrine']
    when 'Membre du bureau' then '{}'::text[]
    when 'Directeur sportif' then array['technique'] when 'Coordinateur' then array['evenements']
    else '{}'::text[] end;
$$;

-- =====================================================================
-- B. Fiche joueur
-- =====================================================================
alter table players add column if not exists position text;
alter table players add column if not exists apparel_size text;
alter table players add column if not exists photo_path text;
-- La table players donne ses droits colonne par colonne (coordonnées à part, 4.4.0) : ouvrir la lecture des nouvelles colonnes
-- (oubli corrigé le 1er décembre à 19 h 25 : sans cette ligne, la liste des joueurs ne se chargeait plus)
grant select (position, apparel_size, photo_path) on players to authenticated;
do $$ begin
  alter table players add constraint players_position_len check (position is null or char_length(position) <= 40);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table players add constraint players_apparel_size_ok check (apparel_size is null or apparel_size in
    ('4 ans','6 ans','8 ans','10 ans','12 ans','14 ans','XS','S','M','L','XL','XXL','3XL'));
exception when duplicate_object then null; end $$;

-- L'accord « photo » ne se donne que par le joueur (son compte) ou un parent relié ; sans accord, pas de photo
create or replace function players_photo_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (new.consents->'photo') is distinct from (old.consents->'photo')
     and not coalesce(old.user_id = auth.uid() or is_parent_of(old.id), false) then
    raise exception 'L''accord pour la photo est donné par le joueur ou un parent.';
  end if;
  if coalesce((new.consents->'photo'->>'ok')::boolean, false) is not true then new.photo_path := null; end if;
  if new.photo_path is not null and new.photo_path <> new.id::text || '/photo.jpg' then
    raise exception 'Photo mal rangée';
  end if;
  return new;
end $$;
revoke execute on function players_photo_guard() from public, anon, authenticated;
drop trigger if exists players_photo_guard on players;
create trigger players_photo_guard before update of consents, photo_path on players for each row execute function players_photo_guard();

-- Numéro de maillot : un par équipe ; écrit par le coach et le bureau, lu par ceux qui voient la fiche et par les membres de l'équipe
create table if not exists player_numbers (
  player_id uuid not null references players(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  num smallint not null check (num between 0 and 99),
  primary key (player_id, team_id)
);
alter table player_numbers enable row level security;
revoke all on player_numbers from anon;
drop policy if exists "numéro lisible" on player_numbers;
create policy "numéro lisible" on player_numbers for select using (can_see_player(player_id) or in_team_regular(team_id) or coaches_team(team_id));
drop policy if exists "numéro saisi par l'encadrement" on player_numbers;
create policy "numéro saisi par l'encadrement" on player_numbers for all using (can_manage_player(player_id)) with check (can_manage_player(player_id));
grant select, insert, update, delete on player_numbers to authenticated;

-- Historique des équipes : une ligne par équipe et par saison, écrite par la base (depuis l'arrivée dans mpc)
create table if not exists player_history (
  player_id uuid not null references players(id) on delete cascade,
  team_id uuid references teams(id) on delete set null,
  team_name text not null,
  season text not null,
  since timestamptz not null default now(),
  primary key (player_id, team_name, season)
);
alter table player_history enable row level security;
revoke all on player_history from anon;
revoke insert, update, delete on player_history from authenticated;
grant select on player_history to authenticated;
drop policy if exists "historique lisible" on player_history;
create policy "historique lisible" on player_history for select using (can_see_player(player_id));

create or replace function player_history_add(p_player uuid, p_team uuid) returns void language sql security definer set search_path = public as $$
  insert into player_history(player_id, team_id, team_name, season)
  select p_player, t.id, t.name, t.season from teams t where t.id = p_team and t.deleted_at is null
  on conflict (player_id, team_name, season) do nothing;
$$;
revoke execute on function player_history_add(uuid, uuid) from public, anon, authenticated;

create or replace function players_history_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.team_id is not null and (tg_op = 'INSERT' or new.team_id is distinct from old.team_id) then
    perform player_history_add(new.id, new.team_id);
  end if;
  return null;
end $$;
revoke execute on function players_history_trg() from public, anon, authenticated;
drop trigger if exists players_history on players;
create trigger players_history after insert or update of team_id on players for each row execute function players_history_trg();

create or replace function player_teams_history_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin perform player_history_add(new.player_id, new.team_id); return null; end $$;
revoke execute on function player_teams_history_trg() from public, anon, authenticated;
drop trigger if exists player_teams_history on player_teams;
create trigger player_teams_history after insert on player_teams for each row execute function player_teams_history_trg();

-- Reprise : les équipes actuelles de chaque joueur (date = arrivée de la fiche dans mpc)
insert into player_history(player_id, team_id, team_name, season, since)
select p.id, t.id, t.name, t.season, p.created_at from players p join teams t on t.id = p.team_id
where p.deleted_at is null and t.deleted_at is null
on conflict (player_id, team_name, season) do nothing;
insert into player_history(player_id, team_id, team_name, season, since)
select p.id, t.id, t.name, t.season, p.created_at from player_teams pt join players p on p.id = pt.player_id join teams t on t.id = pt.team_id
where p.deleted_at is null and t.deleted_at is null
on conflict (player_id, team_name, season) do nothing;

-- Présence de la saison, séparée : entraînements d'un côté, matchs, plateaux et tournois de l'autre
create or replace function player_season_stats(p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s timestamptz := season_start(now());
begin
  if not can_see_player(p_player) then raise exception 'Fiche non accessible'; end if;
  return (select jsonb_build_object('season', season_label(now()),
    'train', jsonb_build_object('n', count(*) filter (where e.type = 'Entraînement'),
                                'ok', count(*) filter (where e.type = 'Entraînement' and a.status <> 'absent'),
                                'late', count(*) filter (where e.type = 'Entraînement' and a.status = 'retard')),
    'match', jsonb_build_object('n', count(*) filter (where e.type in ('Match','Plateau','Tournoi')),
                                'ok', count(*) filter (where e.type in ('Match','Plateau','Tournoi') and a.status <> 'absent'),
                                'late', count(*) filter (where e.type in ('Match','Plateau','Tournoi') and a.status = 'retard')))
    from attendance a join events e on e.id = a.event_id
    where a.player_id = p_player and e.starts_at >= s and not e.cancelled);
end $$;
revoke execute on function player_season_stats(uuid) from public, anon;
grant execute on function player_season_stats(uuid) to authenticated;

-- =====================================================================
-- Photo : espace privé, une image par joueur (<id du joueur>/photo.jpg), 2 Mo au plus
-- Vue seulement si l'accord « photo » est donné, par ceux qui voient la fiche et par les membres de ses équipes ; jamais en public
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function player_of_photo(p text) returns uuid language sql immutable as $$
  select case when split_part(p, '/', 1) ~ '^[0-9a-f-]{36}$' and split_part(p, '/', 2) = 'photo.jpg' then split_part(p, '/', 1)::uuid end;
$$;
create or replace function photo_consent(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (x.consents->'photo'->>'ok')::boolean from players x where x.id = p and x.deleted_at is null), false);
$$;
create or replace function sees_player_photo(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p is not null and photo_consent(p) and (can_see_player(p)
    or exists(select 1 from players x where x.id = p and (in_team_regular(x.team_id) or coaches_team(x.team_id)))
    or exists(select 1 from player_teams pt where pt.player_id = p and (in_team_regular(pt.team_id) or coaches_team(pt.team_id))));
$$;
revoke execute on function photo_consent(uuid), sees_player_photo(uuid) from public, anon;
grant execute on function photo_consent(uuid), sees_player_photo(uuid) to authenticated;

drop policy if exists "photo de joueur lisible" on storage.objects;
create policy "photo de joueur lisible" on storage.objects for select to authenticated
  using (bucket_id = 'player-photos' and sees_player_photo(player_of_photo(name)));
drop policy if exists "photo de joueur ajoutee" on storage.objects;
create policy "photo de joueur ajoutee" on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and photo_consent(player_of_photo(name)) and can_see_player(player_of_photo(name)));
drop policy if exists "photo de joueur remplacee" on storage.objects;
create policy "photo de joueur remplacee" on storage.objects for update to authenticated
  using (bucket_id = 'player-photos' and photo_consent(player_of_photo(name)) and can_see_player(player_of_photo(name)));
drop policy if exists "photo de joueur retiree" on storage.objects;
create policy "photo de joueur retiree" on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos' and can_see_player(player_of_photo(name)));

-- =====================================================================
-- C. Onglet Équipe : cartes des joueurs pour les membres de l'équipe (pas de nom de famille complet, pas de coordonnées)
-- =====================================================================
create or replace function team_cards(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c uuid;
begin
  select club_id into c from teams where id = p_team and deleted_at is null;
  if c is null or not (in_team_regular(p_team) or coaches_team(p_team) or is_board(c)) then raise exception 'Réservé aux membres de l''équipe'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('player_id', x.id, 'num', n.num, 'position', x.position,
      'photo', case when coalesce((x.consents->'photo'->>'ok')::boolean, false) then x.photo_path end) order by x.first_name)
    from players x left join player_numbers n on n.player_id = x.id and n.team_id = p_team
    where x.deleted_at is null and (x.team_id = p_team or exists(select 1 from player_teams pt where pt.player_id = x.id and pt.team_id = p_team))), '[]'::jsonb);
end $$;
revoke execute on function team_cards(uuid) from public, anon;
grant execute on function team_cards(uuid) to authenticated;

select close_visitor_functions();
