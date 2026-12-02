-- mypocketclub · bêta 1.16.0 (Gaël, 2 décembre 2026, 21 h 46 : « Lance le score… » ; réponses de 21 h 52 ; chantier claude/70)
--   Le score lu sur la fédération (basket : captures ; volley : page de la poule) est recopié dans le match de l'agenda :
--   même équipe, même jour (heure de Paris), rencontre déjà commencée, pas annulée, et seulement si personne n'a mis le score.
--   Un score déjà mis par le coach n'est jamais remplacé. Pas de notification (Gaël : l'encart « Résultats » de l'Accueil le montre déjà).
--   Un match : une seule rencontre lue ce jour-là ; un plateau ou un tournoi : une ligne par rencontre lue ce jour-là.
--   Les lignes recopiées portent « src » (FFBB ou FFVolley).
--   Le vice-président a maintenant les onglets du président (sans Vitrine) : il lit aussi le journal du club.
--   Relançable sans risque ; n'efface rien.

create or replace function standings_to_events(p_team uuid) returns int language plpgsql security definer set search_path = public as $$
declare s team_standings; d date; lines jsonb; n int := 0; e record; k int;
begin
  select * into s from team_standings where team_id = p_team;
  if s.team_id is null then return 0; end if;
  for d in select distinct ((x->>'at')::timestamptz at time zone 'Europe/Paris')::date
           from jsonb_array_elements(coalesce(s.results, '[]'::jsonb)) x
           where x ? 'me' and (x->>'at') ~ '^\d{4}-\d{2}-\d{2}' and (x->>'at')::timestamptz <= now() + interval '1 day' loop
    select coalesce(jsonb_agg(jsonb_build_object(
        'opponent', left(case when x->>'me' = 'home' then x->>'away' else x->>'home' end, 80),
        'us', case when x->>'me' = 'home' then (x->>'sh')::int else (x->>'sa')::int end,
        'them', case when x->>'me' = 'home' then (x->>'sa')::int else (x->>'sh')::int end,
        'forfeit', false, 'src', case s.source when 'ffvolley' then 'FFVolley' else 'FFBB' end) order by x->>'at'), '[]'::jsonb)
      into lines
      from jsonb_array_elements(s.results) x
      where x ? 'me' and (x->>'at') ~ '^\d{4}-\d{2}-\d{2}' and ((x->>'at')::timestamptz at time zone 'Europe/Paris')::date = d
        and (x->>'sh') ~ '^\d{1,3}$' and (x->>'sa') ~ '^\d{1,3}$';
    k := jsonb_array_length(lines);
    if k = 0 or k > 20 then continue; end if;
    -- le rendez-vous de l'équipe ce jour-là ; s'il y en a plusieurs, on ne choisit pas
    select count(*) as c, min(ev.id::text)::uuid as id, min(ev.type) as type into e
      from events ev
      where p_team = any(ev.team_ids) and ev.club_id = s.club_id and ev.type in ('Match', 'Plateau', 'Tournoi') and not ev.cancelled
        and (ev.starts_at at time zone 'Europe/Paris')::date = d and ev.starts_at <= now();
    if e.c <> 1 then continue; end if;
    if e.type = 'Match' and k > 1 then continue; end if;   -- deux rencontres lues pour un seul match : on ne devine pas
    perform set_config('pc.score', 'on', true);
    update events set scores = lines, score_by = null, score_at = now(), score_edited = false
      where id = e.id and scores is null;   -- jamais par-dessus un score déjà mis
    if found then n := n + 1; end if;
    perform set_config('pc.score', 'off', true);
  end loop;
  return n;
end $$;
revoke execute on function standings_to_events(uuid) from public, anon, authenticated;

-- après chaque enregistrement d'un classement (basket : standings_save ; volley : standings_volley_apply)
create or replace function team_standings_scores() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.results is distinct from old.results then perform standings_to_events(new.team_id); end if;
  return null;
end $$;
revoke execute on function team_standings_scores() from public, anon, authenticated;
drop trigger if exists team_standings_scores on team_standings;
create trigger team_standings_scores after insert or update of results on team_standings for each row execute function team_standings_scores();

-- les résultats déjà enregistrés
select standings_to_events(team_id) from team_standings;

-- ---------- le journal du club : président, et maintenant vice-président (Gaël, 21 h 52 : « comme le président ») ----------
create or replace function club_log(p_club uuid, p_limit int default 100) returns table(at timestamptz, actor text, target text, action text, detail jsonb)
language sql stable security definer set search_path = public as $$
  select l.at, coalesce(a.full_name, '—'), coalesce(nullif(trim(x.first_name || ' ' || x.last_name), ''), t.full_name, ''), l.action, l.detail
  from action_log l left join profiles a on a.id = l.actor left join profiles t on t.id = l.target_user left join players x on x.id = l.target_player
  where l.club_id = p_club and (is_president(p_club) or exists(select 1 from memberships m where m.club_id = p_club and m.user_id = auth.uid()
    and m.status = 'active' and m.role = 'bureau' and m.fonction = 'Vice-président'))
  order by l.at desc limit least(coalesce(p_limit, 100), 500);
$$;

select close_visitor_functions();
