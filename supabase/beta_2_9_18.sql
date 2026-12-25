-- mypocketclub · bêta 2.9.18 (Gaël, 25 décembre 2026, « Go pour 2.9.18 » ; chantier claude/85 et 85b)
--   n° 369 · handball sans Carnet du coach : le sport et ses catégories (FFHandball 2026-2027), et « Je veux aider »
--   (table coach_helpers : un coach propose son aide pour le Carnet de son sport ; la demande arrive dans Admin › À traiter).
--   Rien ne change pour le basket et le volley. Relançable sans risque ; n'efface rien.

-- =====================================================================
-- 1. Le handball
-- =====================================================================
-- Rang = âge croissant, sport par sport. U17 : ancien nom ou championnat de France féminin, compté comme U18. Au hand, U18 est juste sous Seniors.
create or replace function sport_rules() returns jsonb language sql immutable parallel safe set search_path = public as $$
  select '{
    "Basket-ball": {"U7 (baby)": 1, "U9": 2, "U11": 3, "U13": 4, "U15": 5, "U17": 6, "U18": 6, "U20": 7, "U21": 7, "Seniors": 8, "Loisirs": null, "Vétérans": null},
    "Volley-ball": {"M7": 1, "M9": 2, "M11": 3, "M13": 4, "M15": 5, "M18": 6, "M21": 7, "Seniors": 8, "Loisirs": null, "Masters": null},
    "Handball": {"Baby hand": 0, "U7": 1, "U9": 2, "U11": 3, "U13": 4, "U15": 5, "U17": 6, "U18": 6, "Seniors": 7, "Loisirs": null}
  }'::jsonb;
$$;
-- sans le sport : le plus grand rang (« Seniors » reste 8, comme avant) ; avec le sport : son échelle à lui
create or replace function category_rank(c text) returns int language sql immutable as $$
  select max((r.value->>c)::int) from jsonb_each(public.sport_rules()) r;
$$;
create or replace function category_rank(c text, p_sport text) returns int language sql immutable set search_path = public as $$
  select coalesce((sport_rules()->p_sport->>c)::int, category_rank(c));
$$;
create or replace function reinforcement_category_ok(team_cat text, player_cat text, p_sport text) returns boolean language sql immutable set search_path = public as $$
  select coalesce(team_cat, '') <> '' and (team_cat = player_cat or coalesce(category_rank(player_cat, p_sport) = category_rank(team_cat, p_sport) - 1, false));
$$;
revoke execute on function category_rank(text, text), reinforcement_category_ok(text, text, text) from public, anon;
grant execute on function category_rank(text, text), reinforcement_category_ok(text, text, text) to authenticated;
CREATE OR REPLACE FUNCTION public.add_reinforcement(p_team uuid, p_player uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t teams; pl players; mt teams; rid uuid; cn text; u uuid;
begin
  select * into t from teams where id = p_team and deleted_at is null and state <> 'Archivée';
  if t.id is null then raise exception 'Équipe introuvable'; end if;
  if not (coaches_team(p_team) or is_president(t.club_id) or has_area(t.club_id, 'technique')) then
    raise exception 'Le renfort est ajouté par le coach de l''équipe, la Technique ou le président';
  end if;
  select * into pl from players where id = p_player and deleted_at is null;
  if pl.id is null or pl.club_id <> t.club_id then raise exception 'Joueur introuvable dans ce club'; end if;
  if pl.team_id is null then raise exception 'Ce joueur n''a pas d''équipe : il ne peut pas être renfort'; end if;
  if pl.team_id = p_team or exists(select 1 from player_teams x where x.player_id = p_player and x.team_id = p_team) then
    raise exception 'Ce joueur fait déjà partie de cette équipe';
  end if;
  select * into mt from teams where id = pl.team_id;
  if not reinforcement_category_ok(t.category, mt.category, (select c.sport from clubs c where c.id = t.club_id)) then -- n° 369 : l'échelle du sport du club
    raise exception 'Un renfort vient de la même catégorie que l''équipe ou de la catégorie juste en dessous';
  end if;
  if exists(select 1 from team_reinforcements where team_id = p_team and player_id = p_player and state = 'refuse') then
    raise exception 'La famille a refusé ce renfort : pas de nouvelle demande cette saison';
  end if;
  insert into team_reinforcements(club_id, team_id, player_id, season, added_by) values (t.club_id, p_team, p_player, t.season, auth.uid())
    on conflict (team_id, player_id) do nothing returning id into rid;
  if rid is null then raise exception 'Une demande existe déjà pour ce joueur dans cette équipe'; end if;
  select name into cn from clubs where id = t.club_id;
  for u in select distinct x from reinforcement_family(p_player) x where x is distinct from auth.uid() loop
    perform push_enqueue(u, 'Renfort demandé', pl.first_name || ' · renfort de ' || t.name || ' · ' || coalesce(cn, ''), 'renfort', 'renfort:' || rid || ':' || u);
  end loop;
  perform log_action(t.club_id, null, p_player, 'renfort demandé', jsonb_build_object('equipe', t.name));
  return rid;
end $function$;
CREATE OR REPLACE FUNCTION public.reinforcement_candidates(p_team uuid)
 RETURNS TABLE(player_id uuid, label text, team_name text, category text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t teams;
begin
  select * into t from teams where id = p_team and deleted_at is null and state <> 'Archivée';
  if t.id is null or not (coaches_team(p_team) or is_president(t.club_id) or has_area(t.club_id, 'technique')) then raise exception 'Réservé au coach de l''équipe, à la Technique et au président'; end if;
  return query
    select p.id, p.first_name || ' ' || upper(left(coalesce(nullif(p.last_name, ''), ' '), 1)) || '.', x.name, x.category
    from players p join teams x on x.id = p.team_id
    where p.club_id = t.club_id and p.deleted_at is null and x.deleted_at is null and x.state <> 'Archivée' and x.id <> p_team
      and reinforcement_category_ok(t.category, x.category, (select c.sport from clubs c where c.id = t.club_id)) -- n° 369
      and not exists(select 1 from player_teams pt where pt.player_id = p.id and pt.team_id = p_team)
      and not exists(select 1 from team_reinforcements r where r.team_id = p_team and r.player_id = p.id)
    order by p.first_name, p.last_name;
end $function$;

-- =====================================================================
-- 2. « Je veux aider » (carte « Bientôt disponible » du Carnet du coach)
-- =====================================================================
create table if not exists coach_helpers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  club_id uuid not null references clubs(id) on delete cascade,
  sport text not null check (length(sport) <= 40),
  body text not null default '' check (length(body) <= 1000),
  review boolean not null default false,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (user_id, sport)
);
create index if not exists coach_helpers_club on coach_helpers(club_id);
alter table coach_helpers enable row level security;
revoke all on coach_helpers from anon, authenticated; -- lue et écrite par les fonctions ci-dessous seulement

-- Un coach (pas un référent) du club ; une seule proposition par personne et par sport : un nouvel envoi remplace le précédent
create or replace function coach_help_send(p_club uuid, p_body text, p_review boolean) returns void
language plpgsql security definer set search_path = public as $$
declare sp text; cn text; pn text; hid uuid; a uuid; tx text := left(trim(coalesce(p_body, '')), 1000);
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if not exists(select 1 from memberships m where m.club_id = p_club and m.user_id = auth.uid() and m.role = 'coach' and m.status = 'active' and not m.referent) then
    raise exception 'Réservé aux coachs du club';
  end if;
  if length(tx) < 3 and not coalesce(p_review, false) then raise exception 'Écris quelques mots, ou coche la case'; end if;
  select c.sport, c.name into sp, cn from clubs c where c.id = p_club and c.deleted_at is null;
  if sp is null then raise exception 'Club introuvable'; end if;
  insert into coach_helpers(user_id, club_id, sport, body, review) values (auth.uid(), p_club, sp, tx, coalesce(p_review, false))
    on conflict (user_id, sport) do update set club_id = excluded.club_id, body = excluded.body, review = excluded.review, created_at = now(), done_at = null
    returning id into hid;
  select trim(first_name || ' ' || coalesce(last_name, '')) into pn from profiles where id = auth.uid();
  for a in select user_id from app_admins loop -- une notification par jour au plus pour la même personne
    perform push_enqueue(a, 'Un coach veut aider : ' || sp, pn || ' · ' || cn, 'coachaide', 'coachaide:' || hid || ':' || to_char(now(), 'YYYYMMDD'), './');
  end loop;
end $$;
-- Ce que j'ai déjà envoyé (pour l'écran « Merci ») ; null = rien
create or replace function coach_help_mine(p_club uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('body', h.body, 'review', h.review, 'at', h.created_at)
  from coach_helpers h join clubs c on c.id = p_club and c.sport = h.sport where h.user_id = auth.uid();
$$;
create or replace function admin_coach_helps() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', trim(p.first_name || ' ' || coalesce(p.last_name, '')), 'email', u.email, 'club', c.name, 'city', c.city,
      'sport', h.sport, 'body', h.body, 'review', h.review, 'at', h.created_at) order by h.created_at desc)
    from coach_helpers h join profiles p on p.id = h.user_id join auth.users u on u.id = h.user_id join clubs c on c.id = h.club_id
    where h.done_at is null and p.deleted_at is null), '[]'::jsonb);
end $$;
create or replace function admin_coach_help_done(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  update coach_helpers set done_at = now() where id = p_id;
end $$;
revoke all on function coach_help_send(uuid, text, boolean), coach_help_mine(uuid), admin_coach_helps(), admin_coach_help_done(uuid) from public, anon;
grant execute on function coach_help_send(uuid, text, boolean), coach_help_mine(uuid), admin_coach_helps(), admin_coach_help_done(uuid) to authenticated;

-- Gardée 1 an (« Vos données » 1.36) : effacée par le passage de nuit qui existe déjà (mpc-naissance-purge, 3 h 41 UTC)
create or replace function birth_alerts_purge() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from coach_helpers where created_at < now() - interval '1 year'; -- n° 369
  delete from birth_alerts a
    where a.created_at < now() - interval '1 year'
       or not exists(select 1 from players p where p.id = a.player_id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function birth_alerts_purge() from public, anon, authenticated;

-- « Télécharger mes données » : la proposition d'aide en plus
CREATE OR REPLACE FUNCTION public.export_my_data()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'aide_carnet_du_coach', coalesce((select jsonb_agg(jsonb_build_object('sport', h.sport, 'texte', h.body, 'relecture', h.review, 'le', h.created_at)) from coach_helpers h where h.user_id = auth.uid()), '[]'),
    'votes', coalesce((select jsonb_agg(jsonb_build_object('question', p.question, 'réponse', v.answer)) from poll_votes v join polls p on p.id = v.poll_id where v.user_id = auth.uid()), '[]'));
$function$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.18', 'script', 'beta_2_9_18.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
