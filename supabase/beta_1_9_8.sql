-- mypocketclub · bêta 1.9.8 (Gaël, 1er décembre 2026, 12 h 55 et 13 h 00 : « Go pour déployer »)
-- Agenda « Mon agenda / Le club » : tous les membres du club voient les matchs, plateaux et tournois de toutes les équipes,
-- en lecture seule (pour venir supporter). Aucune règle de lecture des rendez-vous ne change (sees_event inchangée) :
-- cette fonction ne rend que des colonnes déjà publiques sur la vitrine (date, lieu, adversaire, équipe, score),
-- jamais les convoqués, les personnes invitées, les renforts, le créateur ni les réponses. Relançable sans risque.
create or replace function club_matches(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_member(p_club) then raise exception 'Réservé aux membres du club'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'club_id', e.club_id, 'audience', 'team', 'type', e.type, 'title', e.title, 'starts_at', e.starts_at,
      'duration_min', e.duration_min, 'all_day', e.all_day, 'place', e.place, 'opponents', e.opponents, 'at_home', e.at_home,
      'cancelled', e.cancelled, 'team_ids', e.team_ids, 'scores', e.scores, 'theme', e.theme,
      'team_names', (select coalesce(jsonb_agg(t.name order by t.name), '[]'::jsonb) from teams t where t.id = any(e.team_ids) and t.deleted_at is null))
      order by e.starts_at)
    from events e
    where e.club_id = p_club and e.audience = 'team' and e.type in ('Match','Plateau','Tournoi')
      and e.starts_at >= now() - interval '30 days' and e.starts_at < now() + interval '6 months'), '[]'::jsonb);
end $$;
revoke execute on function club_matches(uuid) from public, anon;
grant execute on function club_matches(uuid) to authenticated;

select close_visitor_functions();
