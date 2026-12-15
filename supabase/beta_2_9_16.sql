-- mypocketclub · bêta 2.9.16 · n° 366 : « Mode fantôme » devient « En préparation » (Gaël, 15 décembre ; « Go », 11 h 19)
-- À lancer après beta_2_9_15.sql. Rejouable. Sur mpc-test puis mpc.
-- Le nom affiché change dans l'application ; la valeur enregistrée reste « Fantôme » (aucune donnée ne bouge).
-- Ce script : une demande pour rejoindre une équipe encore en préparation (ou archivée, ou supprimée) est refusée par la base,
-- pas seulement cachée par l'écran. Le président du club garde la main (il prépare ses équipes).
-- join_club_by_id passe par join_club : il est couvert aussi. Le n° 365 (lien d'invitation avec le code) ne touche pas la base.

create or replace function join_club(p_code text, p_role text, p_team uuid, p_child_first text default null, p_child_last text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid; mid uuid; auto boolean;
begin
  perform check_join_rate();
  select id into cid from clubs where join_code = upper(trim(p_code));
  if cid is null then insert into join_attempts(user_id) values (auth.uid()); return null; end if;
  if exists(select 1 from profiles where id = auth.uid() and deleted_at is not null) then raise exception 'Ton compte est en cours de suppression'; end if;
  if p_role not in ('bureau','coach','joueur','parent','supporteur') then raise exception 'Rôle invalide'; end if;
  if p_team is not null and not team_in_club(p_team, cid) then raise exception 'Équipe inconnue'; end if;
  -- bêta 2.9.16 · n° 366 : seulement une équipe ouverte (visible), sauf pour le président
  if p_team is not null and not is_president(cid)
     and not exists(select 1 from teams where id = p_team and state = 'Visible' and deleted_at is null) then
    raise exception 'Cette équipe n''est pas encore ouverte : choisis-en une autre ou demande au club';
  end if;
  if p_role = 'parent' and coalesce(trim(p_child_first), '') = '' then raise exception 'Indique le prénom de l''enfant'; end if;
  auto := p_role = 'supporteur' or is_president(cid);
  insert into memberships(club_id, user_id, role, team_id, child_first, child_last, status)
    values (cid, auth.uid(), p_role, p_team, nullif(nice_first(p_child_first), ''), nullif(nice_last(p_child_last), ''), 'pending') returning id into mid;
  if auto then perform activate_membership(mid, null, null); end if;
  return cid;
end $$;

-- droits : « create or replace » garde ceux de la fonction ; les fonctions restent fermées aux visiteurs
insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.16', 'script', 'beta_2_9_16.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
