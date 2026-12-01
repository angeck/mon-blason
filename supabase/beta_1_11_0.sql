-- mypocketclub · bêta 1.11.0 (Gaël, 1er décembre 2026, 20 h 02 et 20 h 17 ; claude/75 partie E, variante B)
--   L'onglet Club est la vitrine du club, l'onglet Équipe est la page de l'équipe de la vitrine (dans l'application, sans double bandeau).
--   La page publique reste l'accès sans connexion. Le calendrier de l'équipe montre aussi les matchs à l'extérieur (sans le lieu).
--   vitrine_payload : le contenu, une seule fois ; vitrine_public (page publique) et vitrine_member (membres, même sans vitrine publiée).
-- Relançable sans risque ; n'efface rien. Jamais de nom de joueur, jamais de coordonnée.
create or replace function vitrine_payload(p_club uuid, p_logged boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v club_vitrines; c clubs; s text; slots jsonb; w0 timestamptz := now() - interval '7 days'; w1 timestamptz := now() + interval '42 days';
  hid uuid[];
begin
  select * into c from clubs where id = p_club;
  if c.id is null or c.deleted_at is not null then return null; end if;
  select * into v from club_vitrines where club_id = c.id;
  hid := coalesce(v.slots_hidden, '{}');
  s := coalesce(v.season, vitrine_latest_season(c.id));
  for i in 1..2 loop
    select coalesce(jsonb_agg(x order by x->>'day', x->>'start'), '[]'::jsonb) into slots from (
      select distinct jsonb_build_object('team', tid, 'day', extract(isodow from e.starts_at at time zone 'Europe/Paris')::int,
        'start', to_char(e.starts_at at time zone 'Europe/Paris', 'HH24:MI'), 'min', coalesce(e.duration_min, 90),
        'gym', nullif(trim(split_part(e.place, ',', 1)), '')) x
      from events e cross join unnest(e.team_ids) tid
      join teams t on t.id = tid and t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s
      where e.club_id = c.id and e.type = 'Entraînement' and not e.cancelled and e.audience = 'team' and not coalesce(e.all_day, false)
        and e.starts_at between w0 and w1 and not (tid = any(hid))) z;
    exit when jsonb_array_length(slots) > 0;
    w0 := now(); w1 := now() + interval '150 days';
  end loop;
  return jsonb_build_object(
    'club', jsonb_build_object('id', c.id, 'name', c.name, 'city', c.city, 'sport', c.sport, 'postal_code', c.postal_code,
      'logo', c.logo, 'color1', case when c.logo is null then '#2F5BFF' else c.color1 end, 'color2', case when c.logo is null then '#FFC93C' else c.color2 end,
      'crest_bg', c.crest_bg, 'crest_outline', c.crest_outline, 'mpc', c.logo is null),
    'slug', v.slug, 'enabled', coalesce(v.enabled, false), 'season', s, 'logged', p_logged,
    'can_edit', p_logged and has_area(c.id, 'vitrine'),
    'content', coalesce(v.content, '{}'::jsonb), 'layout', coalesce(v.layout, '{}'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category,
        'players', (select count(*) from players p where p.team_id = t.id and p.deleted_at is null),
        'status', coalesce(v.team_status->>(t.id::text), 'recrute'), 'slots_hidden', t.id = any(hid),
        'fee', coalesce((select g.amount from fee_grid g where g.club_id = c.id and g.team_id = t.id order by g.created_at desc limit 1),
                        (select g.amount from fee_grid g where g.club_id = c.id and g.team_id is null and g.season = t.season and g.category = coalesce(nullif(t.category, ''), t.name) order by g.created_at desc limit 1))) order by t.category, t.name)
      from teams t where t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s), '[]'::jsonb),
    'slots', slots,
    'counts', jsonb_build_object(
      'teams', (select count(*) from teams t where t.club_id = c.id and t.deleted_at is null and t.state = 'Visible' and t.season = s),
      'players', (select count(*) from players p where p.club_id = c.id and p.deleted_at is null and not p.from_partner),
      'gyms', (select count(*) from club_gyms g where g.club_id = c.id)),
    'gyms', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'address', g.address) order by g.position, g.name) from club_gyms g where g.club_id = c.id), '[]'::jsonb),
    -- page du club : prochains matchs à domicile (comme avant)
    'matches', coalesce((select jsonb_agg(jsonb_build_object('at', e.starts_at, 'type', e.type, 'opponents', e.opponents, 'home', true, 'team_ids', e.team_ids,
        'teams', (select string_agg(t.name, ' · ') from teams t where t.id = any(e.team_ids)), 'gym', nullif(trim(split_part(e.place, ',', 1)), '')) order by e.starts_at)
      from (select * from events e where e.club_id = c.id and e.type in ('Match','Plateau','Tournoi') and e.at_home and not e.cancelled and e.audience = 'team'
              and e.starts_at between now() and now() + interval '31 days' order by e.starts_at limit 6) e), '[]'::jsonb),
    -- page d'une équipe : son calendrier, à domicile et à l'extérieur, 60 jours ; le lieu seulement à domicile
    'team_matches', coalesce((select jsonb_agg(jsonb_build_object('at', e.starts_at, 'type', e.type, 'opponents', e.opponents, 'home', e.at_home, 'team_ids', e.team_ids,
        'teams', (select string_agg(t.name, ' · ') from teams t where t.id = any(e.team_ids)),
        'gym', case when e.at_home then nullif(trim(split_part(e.place, ',', 1)), '') end) order by e.starts_at)
      from (select * from events e where e.club_id = c.id and e.type in ('Match','Plateau','Tournoi') and not e.cancelled and e.audience = 'team'
              and e.starts_at between now() - interval '3 hours' and now() + interval '60 days' order by e.starts_at limit 120) e), '[]'::jsonb),
    'results', case when p_logged then coalesce((select jsonb_agg(jsonb_build_object('at', e.starts_at, 'type', e.type, 'home', e.at_home, 'team_ids', e.team_ids,
        'teams', (select string_agg(t.name, ' · ') from teams t where t.id = any(e.team_ids)), 'scores', e.scores) order by e.starts_at desc)
      from (select * from events e where e.club_id = c.id and e.scores is not null and jsonb_array_length(e.scores) > 0 and not e.cancelled and e.starts_at < now()
              order by e.starts_at desc limit 30) e), '[]'::jsonb) end);
end $$;
revoke execute on function vitrine_payload(uuid, boolean) from public, anon, authenticated;

-- Page publique : inchangée pour le visiteur (vitrine activée, ou aperçu pour qui tient la vitrine)
create or replace function vitrine_public(p_slug text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v club_vitrines; logged boolean := auth.uid() is not null;
begin
  select * into v from club_vitrines where slug = lower(trim(coalesce(p_slug, '')));
  if v.club_id is null then return null; end if;
  if not v.enabled and not (logged and has_area(v.club_id, 'vitrine')) then return null; end if;
  return vitrine_payload(v.club_id, logged);
end $$;
revoke execute on function vitrine_public(text) from public;
grant execute on function vitrine_public(text) to anon, authenticated;

-- Onglets Club et Équipe : pour tout membre actif du club, même si la vitrine n'est pas publiée
create or replace function vitrine_member(p_club uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_member(p_club) then raise exception 'Réservé aux membres du club'; end if;
  return vitrine_payload(p_club, true);
end $$;
revoke execute on function vitrine_member(uuid) from public, anon;
grant execute on function vitrine_member(uuid) to authenticated;

-- n° 323 : la liste des contacts du club renvoyait une erreur (« user_id » ambigu : c'est aussi le nom d'une colonne rendue).
-- Même fonction, avec la table nommée.
create or replace function club_contacts_list(p_club uuid) returns table(kind text, user_id uuid, name text, fonction text, for_licence boolean, for_matches boolean, phone text, email text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists(select 1 from memberships mm where mm.club_id = p_club and mm.user_id = auth.uid()) then return; end if;
  return query
    select 'contact', c.user_id, trim(p.first_name || ' ' || p.last_name), case when member_rank(p_club, c.user_id) = 3 then 'Président' else 'Membre du bureau' end,
      c.for_licence, c.for_matches, case when c.show_phone then p.phone end, case when c.show_email then u.email::text end
    from club_contacts c join profiles p on p.id = c.user_id join auth.users u on u.id = c.user_id
    where c.club_id = p_club and (c.for_licence or c.for_matches) and member_rank(p_club, c.user_id) >= 2 and p.deleted_at is null
  union all
    select 'president', m.user_id, trim(p.first_name || ' ' || left(p.last_name, 1) || case when p.last_name = '' then '' else '.' end), 'Président', false, false, null::text, null::text
    from memberships m join profiles p on p.id = m.user_id
    where m.club_id = p_club and m.role = 'president' and m.status = 'active';
end $$;

select close_visitor_functions();
