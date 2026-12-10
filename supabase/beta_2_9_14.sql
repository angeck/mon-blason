-- mypocketclub · bêta 2.9.14 · fin de l'audit de sécurité du 7 décembre 2026 (claude/55 : S6, S7, S9) ; « Go », Gaël 10 décembre
-- À lancer après beta_2_9_13.sql. Rejouable. Aucune donnée effacée. Sur mpc-test puis mpc.
-- S6 : la demande d'ajout d'un club ne se lance plus sans compte : un visiteur passe par la fonction Edge recommander-club
--      (mode « demande », anti-robot Turnstile), qui appelle request_club_visitor avec la clé du serveur.
-- S7 : petites lectures fermées : due_for, grid_for, member_rank, month_minutes (plus lançables par un compte) ;
--      photo_consent et active_in_club ne répondent qu'à qui voit le joueur (mêmes personnes que pour sa photo)
--      ou est membre actif du club.
-- S9 : déclencheurs fermés aux visiteurs ; search_path fixé sur les fonctions qui n'en avaient pas.

-- ---------- S6 · demande d'ajout d'un club ----------
create or replace function request_club_do(p_ip_hash text, p_uid uuid, p_first text, p_last text, p_email text, p_club text, p_city text, p_sport text, p_age_ok boolean, p_consent boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_ip text := coalesce(p_ip_hash, ''); v_share boolean := coalesce(p_consent, false);
  v_email text := case when v_share then lower(trim(coalesce(p_email, ''))) else '' end;
  v_first text := case when v_share then left(trim(coalesce(p_first, '')), 60) else '' end;
  v_last text := case when v_share then left(trim(coalesce(p_last, '')), 60) else '' end;
  v_club text := left(trim(coalesce(p_club, '')), 120); v_city text := left(trim(coalesce(p_city, '')), 80); v_sport text := left(trim(coalesce(p_sport, '')), 40);
  rid uuid; a uuid; who text;
begin
  if v_share and (v_first = '' or v_last = '') then raise exception 'Prénom et nom obligatoires pour donner tes coordonnées'; end if;
  if v_share and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160) then raise exception 'Adresse e-mail à vérifier'; end if;
  if length(v_club) < 2 then raise exception 'Nom du club obligatoire'; end if;
  if v_city = '' or v_sport = '' then raise exception 'Ville et sport du club obligatoires'; end if;
  if not coalesce(p_age_ok, false) then raise exception 'Moins de 15 ans : un parent fait la demande'; end if;
  if (select count(*) from club_requests where ip_hash = v_ip and created_at > now() - interval '1 day') >= 10
     or (v_share and (select count(*) from club_requests where lower(email) = v_email and created_at > now() - interval '1 day') >= 3) then
    raise exception 'Trop de demandes aujourd''hui. Réessaie demain.';
  end if;
  select id into rid from club_requests
    where ((v_share and lower(email) = v_email) or (not v_share and ip_hash = v_ip and email = ''))
      and norm_name(club_name) = norm_name(v_club) and norm_name(city) = norm_name(v_city) and created_at > now() - interval '30 days'
    order by created_at desc limit 1;
  if rid is not null then return rid; end if;
  insert into club_requests(first_name, last_name, email, club_name, city, sport, age_ok, consent, user_id, ip_hash)
    values (v_first, v_last, v_email, v_club, v_city, v_sport, true, v_share, case when v_share then p_uid else null end, v_ip) returning id into rid;
  who := case when v_share then v_first || ' ' || v_last || case when p_uid is not null then ' (adhérent)' else ' (visiteur)' end else 'une personne qui reste anonyme' end;
  for a in select user_id from app_admins loop
    perform push_enqueue(a, 'Prise de contact demandée : ' || left(v_club, 50),
      v_club || ' (' || v_city || ', ' || v_sport || ') · demandée par ' || who || '. À toi de contacter le club.',
      'clubreq', 'clubreq:' || rid::text, './');
  end loop;
  return rid;
end $$;
revoke all on function request_club_do(text, uuid, text, text, text, text, text, text, boolean, boolean) from public, anon, authenticated;

-- un compte connecté : comme avant (même nom, mêmes paramètres)
create or replace function request_club(p_first text, p_last text, p_email text, p_club text, p_city text, p_sport text, p_age_ok boolean, p_consent boolean)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Demande sans compte : passe par le formulaire avec la vérification anti-robot.'; end if;
  return request_club_do(md5(request_ip()), auth.uid(), p_first, p_last, p_email, p_club, p_city, p_sport, p_age_ok, p_consent);
end $$;
revoke all on function request_club(text, text, text, text, text, text, boolean, boolean) from public, anon;
grant execute on function request_club(text, text, text, text, text, text, boolean, boolean) to authenticated;

-- un visiteur : seulement par la fonction Edge (clé du serveur), après l'anti-robot ; p_ip = adresse vue par la fonction Edge
create or replace function request_club_visitor(p_ip text, p_first text, p_last text, p_email text, p_club text, p_city text, p_sport text, p_age_ok boolean, p_consent boolean)
returns uuid language sql security definer set search_path = public as $$
  select request_club_do(md5(coalesce(p_ip, '')), null, p_first, p_last, p_email, p_club, p_city, p_sport, p_age_ok, p_consent);
$$;
revoke all on function request_club_visitor(text, text, text, text, text, text, text, boolean, boolean) from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function request_club_visitor(text, text, text, text, text, text, text, boolean, boolean) to service_role';
  end if;
end $$;

-- la liste des fonctions laissées aux visiteurs ne contient plus request_club
create or replace function close_visitor_functions() returns integer language plpgsql security definer set search_path = public, pg_catalog as $$
declare f record; n int := 0; pol text; svc boolean := exists(select 1 from pg_roles where rolname = 'service_role');
  keep text[] := array['public_search_clubs', 'public_club', 'not_me_device', 'unsubscribe_info', 'vitrine_public'];
  shut text[] := array['due_for', 'grid_for', 'member_rank'];
begin
  select coalesce(string_agg(coalesce(qual, '') || ' ' || coalesce(with_check, ''), ' '), '') into pol from pg_policies;
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prokind = 'f' and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype) loop
    continue when not has_function_privilege('anon', f.oid, 'execute');
    continue when f.proname = any(keep);
    continue when not (f.proname = any(shut)) and pol ~ ('\m' || f.proname || '\(');
    if has_function_privilege('authenticated', f.oid, 'execute') then execute format('grant execute on function %s to authenticated', f.oid::regprocedure); end if;
    if svc and has_function_privilege('service_role', f.oid, 'execute') then execute format('grant execute on function %s to service_role', f.oid::regprocedure); end if;
    execute format('revoke execute on function %s from public, anon', f.oid::regprocedure);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function close_visitor_functions() from public, anon, authenticated;

-- ---------- S7 · petites lectures ----------
-- appelées seulement par d'autres fonctions de la base (droits du propriétaire) : plus lançables par un compte
revoke all on function due_for(uuid) from public, anon, authenticated;
revoke all on function grid_for(uuid) from public, anon, authenticated;
revoke all on function member_rank(uuid, uuid) from public, anon, authenticated;
revoke all on function month_minutes(uuid, uuid, date) from public, anon, authenticated;
-- utilisées par des règles d'accès (elles restent lançables) : elles ne répondent qu'à qui a le droit de savoir
create or replace function photo_consent(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (x.consents->'photo'->>'ok')::boolean from players x where x.id = p and x.deleted_at is null), false)
     and (auth.uid() is null or can_see_player(p)
          or exists(select 1 from players x where x.id = p and (in_team_regular(x.team_id) or coaches_team(x.team_id)))
          or exists(select 1 from player_teams pt where pt.player_id = p and (in_team_regular(pt.team_id) or coaches_team(pt.team_id))));
$$;
create or replace function active_in_club(c uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from memberships m where m.club_id = c and m.user_id = u and m.status = 'active')
     and (auth.uid() is null or auth.uid() = u
          or exists(select 1 from memberships me where me.club_id = c and me.user_id = auth.uid() and me.status = 'active'));
$$;

-- ---------- S9 · hygiène ----------
-- les déclencheurs ne s'appellent jamais seuls : plus lançables par un visiteur
do $$ declare f record; begin
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype)
             and has_function_privilege('anon', p.oid, 'execute') and pg_has_role(p.proowner, 'USAGE')
             and not exists(select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon', f.oid::regprocedure);
  end loop;
end $$;
-- chemin de recherche fixé sur les fonctions qui n'en avaient pas (alerte « search_path mutable » de Supabase)
do $$ declare f record; begin
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prokind = 'f' and pg_has_role(p.proowner, 'USAGE')
             and not exists(select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
             and not exists(select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') loop
    execute format('alter function %s set search_path = public', f.oid::regprocedure);
  end loop;
end $$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.14', 'script', 'beta_2_9_14.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
