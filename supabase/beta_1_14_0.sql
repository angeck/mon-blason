-- mypocketclub · bêta 1.14.0 · n° 329 (contact d'urgence des adultes) et n° 333 (un enfant dans deux équipes)
-- Gaël, 2 décembre 2026 (20 h 04 : « Ok pour 333, 329 et 332 » ; codage demandé, sans maquette).
-- Relançable sans risque. À lancer sur mpc-test puis sur mpc (après les scripts 1.10.0 à 1.12.1).

-- =====================================================================
-- 1. N° 329 · contact d'urgence de chaque adulte (dans son compte)
--    Une seule place : si la personne a sa propre fiche de joueur, le contact est le même des deux côtés.
--    Lisible par la personne seule (table) ; le président et le secrétariat du club le lisent par member_emergency.
-- =====================================================================
create table if not exists user_emergency (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text,
  phone text,
  updated_at timestamptz not null default now()
);
alter table user_emergency enable row level security;
revoke all on user_emergency from anon;
grant select on user_emergency to authenticated;
revoke insert, update, delete on user_emergency from authenticated;
drop policy if exists "mon contact d'urgence" on user_emergency;
create policy "mon contact d'urgence" on user_emergency for select using (user_id = auth.uid());

-- Enregistrer le sien (Mon compte) ; recopié sur ses propres fiches de joueur, dans tous ses clubs
create or replace function set_my_emergency(p_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := nullif(trim(coalesce(p_name, '')), ''); t text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if length(coalesce(n, '')) > 80 or length(coalesce(t, '')) > 30 then raise exception 'Contact trop long'; end if;
  insert into user_emergency(user_id, name, phone, updated_at) values (auth.uid(), n, t, now())
    on conflict (user_id) do update set name = excluded.name, phone = excluded.phone, updated_at = now();
  update players set emergency_name = n, emergency_phone = t
    where user_id = auth.uid() and deleted_at is null
      and (emergency_name is distinct from n or emergency_phone is distinct from t);
end $$;

-- Changé sur la fiche de joueur d'un adulte (Mon profil, ou le coach) : le compte suit
create or replace function players_emergency_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and new.deleted_at is null
     and (tg_op = 'INSERT' or new.emergency_name is distinct from old.emergency_name or new.emergency_phone is distinct from old.emergency_phone)
     and (new.emergency_name is not null or new.emergency_phone is not null or tg_op = 'UPDATE') then
    insert into user_emergency(user_id, name, phone, updated_at) values (new.user_id, new.emergency_name, new.emergency_phone, now())
      on conflict (user_id) do update set name = excluded.name, phone = excluded.phone, updated_at = now()
      where user_emergency.name is distinct from excluded.name or user_emergency.phone is distinct from excluded.phone;
  end if;
  return null;
end $$;
revoke execute on function players_emergency_trg() from public, anon, authenticated;
drop trigger if exists players_emergency on players;
create trigger players_emergency after insert or update of emergency_name, emergency_phone on players
  for each row execute function players_emergency_trg();

-- Reprise : un adulte qui a déjà rempli le contact sur sa fiche de joueur le retrouve dans son compte
insert into user_emergency(user_id, name, phone, updated_at)
select distinct on (p.user_id) p.user_id, p.emergency_name, p.emergency_phone, now()
from players p where p.user_id is not null and p.deleted_at is null and (p.emergency_name is not null or p.emergency_phone is not null)
order by p.user_id, p.created_at desc
on conflict (user_id) do nothing;

-- Lecture par tout le bureau (président compris) et par le coach d'une équipe de la personne (Gaël, 2 décembre 20 h 25 : « faisons simple »)
create or replace function member_emergency(p_club uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', e.name, 'phone', e.phone)
  from user_emergency e
  where e.user_id = p_user and auth.uid() is not null
    and (is_board(p_club)
         or exists(select 1 from memberships s where s.club_id = p_club and s.user_id = p_user and s.status = 'active' and coaches_team(s.team_id))
         or exists(select 1 from players x where x.club_id = p_club and x.user_id = p_user and x.deleted_at is null
                   and (coaches_team(x.team_id) or exists(select 1 from player_teams pt where pt.player_id = x.id and coaches_team(pt.team_id)))))
    and exists(select 1 from memberships m where m.club_id = p_club and m.user_id = p_user and m.status = 'active')
    and (e.name is not null or e.phone is not null);
$$;

-- « Télécharger mes données » : le contact d'urgence du compte en plus
create or replace function export_my_data() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'exporté_le', now(),
    'profil', (select to_jsonb(p) - 'deleted_snapshot' from profiles p where p.id = auth.uid()),
    'contact_urgence', (select jsonb_build_object('nom', e.name, 'téléphone', e.phone, 'modifié_le', e.updated_at) from user_emergency e where e.user_id = auth.uid()),
    'profils_dans_les_clubs', coalesce((select jsonb_agg(jsonb_build_object('club', c.name, 'rôle', m.role, 'équipe', t.name, 'état', m.status, 'depuis', m.created_at))
        from memberships m join clubs c on c.id = m.club_id left join teams t on t.id = m.team_id where m.user_id = auth.uid()), '[]'),
    'fiches_joueurs', coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('licence_cotisation', (select to_jsonb(a) from player_admin a where a.player_id = x.id),
          'présences', (select coalesce(jsonb_agg(jsonb_build_object('rendez_vous', e.title, 'date', e.starts_at, 'statut', a2.status)), '[]') from attendance a2 join events e on e.id = a2.event_id where a2.player_id = x.id)))
        from players x where x.deleted_at is null and (x.user_id = auth.uid() or exists(select 1 from player_parents pp where pp.player_id = x.id and pp.user_id = auth.uid()))), '[]'),
    'réponses', coalesce((select jsonb_agg(jsonb_build_object('rendez_vous', e.title, 'date', e.starts_at, 'réponse', r.answer, 'pour', x.first_name, 'le', r.updated_at))
        from event_responses r join events e on e.id = r.event_id left join players x on x.id = r.player_id where r.user_id = auth.uid()), '[]'),
    'messages_écrits', coalesce((select jsonb_agg(jsonb_build_object('groupe', g.name, 'texte', m.body, 'le', m.created_at))
        from messages m join groups g on g.id = m.group_id where m.user_id = auth.uid()), '[]'),
    'groupes', coalesce((select jsonb_agg(g.name) from group_members gm join groups g on g.id = gm.group_id where gm.user_id = auth.uid()), '[]'),
    'votes', coalesce((select jsonb_agg(jsonb_build_object('question', p.question, 'réponse', v.answer)) from poll_votes v join polls p on p.id = v.poll_id where v.user_id = auth.uid()), '[]'));
$$;

-- =====================================================================
-- 2. N° 333 · un enfant déjà relié au compte demande une autre équipe : sa fiche reçoit l'équipe en plus,
--    jamais une seconde fiche. Le parent (et le joueur, le coach, le bureau) choisit l'équipe principale.
-- =====================================================================

-- La fiche : l'équipe principale peut aussi changer par set_main_team ou à la validation d'une demande (réglage pc.mainteam)
create or replace function players_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.club_id <> old.club_id then raise exception 'Le club d''une fiche ne peut pas changer'; end if;
  if new.team_id is distinct from old.team_id and not can_manage_player(old.id)
     and current_setting('pc.mainteam', true) is distinct from 'on' then raise exception 'Seul l''encadrement change l''équipe'; end if;
  if new.user_id is distinct from old.user_id and not is_board(old.club_id) and current_setting('pc.link', true) is distinct from 'on' then raise exception 'Seul le bureau relie un compte'; end if;
  if (new.deleted_at is distinct from old.deleted_at or new.deleted_by is distinct from old.deleted_by)
     and current_setting('pc.trash', true) is distinct from 'on' then raise exception 'Passe par la corbeille'; end if;
  return new;
end $$;

-- Demande d'une équipe de plus pour un enfant déjà relié (Mon compte › Demander un autre rôle › le prénom de l'enfant)
create or replace function request_child_team(p_player uuid, p_team uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p players; mid uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into p from players where id = p_player and deleted_at is null;
  if p.id is null or not is_parent_of(p.id) then raise exception 'Cet enfant n''est pas relié à ton compte'; end if;
  if p_team is null then raise exception 'Choisis l''équipe'; end if;
  if not team_in_club(p_team, p.club_id) then raise exception 'Équipe inconnue dans ce club'; end if;
  if p.team_id = p_team or exists(select 1 from player_teams where player_id = p.id and team_id = p_team) then
    raise exception '% est déjà dans cette équipe', p.first_name;
  end if;
  if exists(select 1 from memberships where user_id = auth.uid() and club_id = p.club_id and role = 'parent' and status = 'pending'
            and team_id = p_team and player_id = p.id) then
    raise exception 'Une demande est déjà en attente pour % dans cette équipe', p.first_name;
  end if;
  perform check_join_rate();
  insert into memberships(club_id, user_id, role, team_id, player_id, child_first, child_last, status)
    values (p.club_id, auth.uid(), 'parent', p_team, p.id, p.first_name, p.last_name, 'pending') returning id into mid;
  if is_president(p.club_id) then perform activate_membership(mid, null, null); end if;
  return mid;
end $$;

-- Validation : la fiche choisie par le parent est reprise d'office ; l'équipe demandée s'ajoute à la fiche (jamais à la place)
create or replace function activate_membership(mid uuid, p_team uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m memberships; pid uuid; fn text; ln text; main uuid;
begin
  select * into m from memberships where id = mid;
  if m.id is null then raise exception 'Demande introuvable'; end if;
  if p_team is not null and not team_in_club(p_team, m.club_id) then raise exception 'Équipe inconnue dans ce club'; end if;
  m.team_id := coalesce(p_team, m.team_id);
  pid := coalesce(p_player, m.player_id);   -- bêta 1.14.0 · n° 333 : enfant choisi par le parent dans sa demande
  if pid is not null and not exists(select 1 from players where id = pid and club_id = m.club_id and deleted_at is null) then raise exception 'Fiche joueur inconnue'; end if;
  if pid is null and m.role in ('parent','joueur') then
    if m.role = 'parent' then
      fn := coalesce(nullif(trim(m.child_first), ''), 'Enfant');
      ln := coalesce(trim(m.child_last), '');
      select p.id into pid from players p where p.club_id = m.club_id and p.user_id is null and p.deleted_at is null
        and norm_name(p.first_name) = norm_name(fn) and norm_name(p.last_name) = norm_name(ln)
        and (m.team_id is null or p.team_id = m.team_id or exists(select 1 from player_teams pt where pt.player_id = p.id and pt.team_id = m.team_id))
        order by p.created_at limit 1;
      -- n° 333 : un enfant déjà relié à ce parent, au même nom, dans une autre équipe : la même fiche
      if pid is null then
        select p.id into pid from players p join player_parents pp on pp.player_id = p.id and pp.user_id = m.user_id
          where p.club_id = m.club_id and p.deleted_at is null and norm_name(p.first_name) = norm_name(fn) and norm_name(p.last_name) = norm_name(ln)
          order by p.created_at limit 1;
      end if;
    else
      select first_name, last_name into fn, ln from profiles where id = m.user_id;
      select p.id into pid from players p where p.club_id = m.club_id and p.user_id = m.user_id and p.deleted_at is null limit 1;
    end if;
    if pid is null then
      insert into players(club_id, team_id, user_id, first_name, last_name, created_by)
        values (m.club_id, m.team_id, case when m.role = 'joueur' then m.user_id end, coalesce(nullif(fn, ''), 'Joueur'), coalesce(ln, ''), auth.uid()) returning id into pid;
      insert into player_admin(player_id) values (pid) on conflict do nothing;
    end if;
  end if;
  -- n° 333 : l'équipe de la demande s'ajoute à la fiche existante (équipe en plus ; principale si la fiche n'en avait pas)
  if pid is not null and m.team_id is not null and m.role in ('parent','joueur') then
    select team_id into main from players where id = pid;
    if main is null then
      perform set_config('pc.mainteam', 'on', true);
      update players set team_id = m.team_id where id = pid;
      perform set_config('pc.mainteam', 'off', true);
    elsif main <> m.team_id then
      insert into player_teams(player_id, team_id) values (pid, m.team_id) on conflict do nothing;
    end if;
  end if;
  if m.role = 'parent' and pid is not null then insert into player_parents values (pid, m.user_id) on conflict do nothing; end if;
  if m.role = 'joueur' and pid is not null then
    perform set_config('pc.link', 'on', true);
    update players set user_id = m.user_id where id = pid and user_id is null;
    perform set_config('pc.link', 'off', true);
  end if;
  update memberships set status = 'active', team_id = m.team_id, player_id = pid,
    child_first = case when pid is not null then null else child_first end,
    child_last = case when pid is not null then null else child_last end
    where id = mid;
end $$;
revoke execute on function activate_membership(uuid, uuid, uuid) from public, anon, authenticated;

-- Équipe principale choisie parmi les équipes de la fiche : le parent, le joueur lui-même, le coach, le bureau
create or replace function set_main_team(p_player uuid, p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p players;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into p from players where id = p_player and deleted_at is null;
  if p.id is null then raise exception 'Fiche introuvable'; end if;
  if not (is_parent_of(p.id) or coalesce(p.user_id = auth.uid(), false) or can_manage_player(p.id)) then raise exception 'Tu ne peux pas changer l''équipe principale de cette fiche'; end if;
  if p.team_id = p_team then return; end if;
  if not exists(select 1 from player_teams where player_id = p.id and team_id = p_team) then
    raise exception 'Choisis une des équipes de % (une nouvelle équipe se demande au club)', p.first_name;
  end if;
  perform set_config('pc.mainteam', 'on', true);
  delete from player_teams where player_id = p.id and team_id = p_team;
  update players set team_id = p_team where id = p.id;
  if p.team_id is not null then insert into player_teams(player_id, team_id) values (p.id, p.team_id) on conflict do nothing; end if;
  perform set_config('pc.mainteam', 'off', true);
end $$;

select close_visitor_functions();
