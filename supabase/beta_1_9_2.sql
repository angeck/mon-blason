-- mypocketclub · bêta 1.9.2 « Pages d'accueil et vitrine » (Gaël, 29 novembre 2026, 18 h 48 : « Ok pour coder sur test le nouvel
-- accueil hors application, et le accueil.html » ; 18 h 53 : demande de test « Admin + e-mail », vitrine « Recherche + boutons »)
-- Script idempotent (se relance sans risque). Aucun « drop table », aucun « delete » de données des clubs. À lancer après beta_1_9_1.sql.
--   Demande de test (accueil.html) : un visiteur sans compte laisse le nom de son club, le sport, son rôle et son e-mail ;
--             la demande est gardée 1 an, l'administrateur est notifié (Admin › À traiter) et reçoit un e-mail (fonction demande-test).
--   Recherche : un club dont la vitrine est activée renvoie l'adresse de sa vitrine (le résultat ouvre la vitrine).
--   Vitrine → « S'inscrire » : un club dont la vitrine est activée se rejoint depuis la vitrine, sans code (mêmes règles qu'avant :
--             supporteur accepté tout de suite, les autres rôles à valider par le club).

-- =====================================================================
-- 1. Demandes de test (accueil.html → mypocketclub)
-- =====================================================================
create table if not exists test_requests (
  id uuid primary key default gen_random_uuid(),
  club_name text not null check (length(club_name) between 2 and 120),
  sport text not null default '' check (length(sport) <= 40),
  role text not null default '' check (length(role) <= 40),
  email text not null check (length(email) between 5 and 160),
  ip_hash text not null default '',
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists test_requests_at on test_requests(created_at desc);
alter table test_requests enable row level security;
revoke all on test_requests from anon, authenticated;

alter table mail_log drop constraint if exists mail_log_kind_check;
alter table mail_log add constraint mail_log_kind_check check (kind in ('test', 'nouvel_appareil', 'invitation_parent', 'rappel_validation', 'attestation',
  'prevenance_inactif', 'information', 'recommandation', 'validation', 'pret', 'vitrine', 'logo', 'demande_test'));

-- Appelée par la fonction Edge « demande-test » (clé du serveur), après l'anti-robots : 3 demandes par visiteur et par jour
-- (empreinte de l'adresse IP seulement), 30 en tout par jour. Rend les adresses des administrateurs (jamais au navigateur).
create or replace function test_request_take(p_club text, p_sport text, p_role text, p_email text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid; a uuid; ih text := md5('pc-test:' || coalesce(p_ip, ''));
  cn text := left(trim(regexp_replace(coalesce(p_club, ''), '[<>\r\n"]', ' ', 'g')), 120);
  sp text := left(trim(regexp_replace(coalesce(p_sport, ''), '[<>\r\n"]', ' ', 'g')), 40);
  ro text := left(trim(regexp_replace(coalesce(p_role, ''), '[<>\r\n"]', ' ', 'g')), 40);
  em text := lower(left(trim(coalesce(p_email, '')), 160));
begin
  if length(cn) < 2 then raise exception 'Indique le nom de ton club.'; end if;
  if em !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$' then raise exception 'Adresse e-mail à vérifier.'; end if;
  if (select count(*) from test_requests where ip_hash = ih and created_at >= now() - interval '1 day') >= 3 then
    raise exception 'Limite du jour atteinte : réessaie demain.';
  end if;
  if (select count(*) from test_requests where created_at >= now() - interval '1 day') >= 30 then
    raise exception 'Limite du jour atteinte : réessaie demain.';
  end if;
  delete from test_requests where created_at < now() - interval '1 year'; -- gardée 1 an (Vos données 1.20)
  insert into test_requests(club_name, sport, role, email, ip_hash) values (cn, sp, ro, em, ih) returning id into rid;
  for a in select user_id from app_admins loop
    perform push_enqueue(a, 'Demande de test', cn || ' veut tester mypocketclub.', 'testreq', 'testreq:' || rid, './');
  end loop;
  return jsonb_build_object('id', rid, 'club', cn, 'sport', sp, 'role', ro, 'email', em,
    'admins', coalesce((select jsonb_agg(u.email) from app_admins x join auth.users u on u.id = x.user_id where u.email is not null), '[]'::jsonb),
    'mail_ok', mails_today() < 90);
end $$;
revoke execute on function test_request_take(text, text, text, text, text) from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function test_request_take(text, text, text, text, text) to service_role';
  end if;
end $$;

-- Espace admin : les demandes de test à traiter, et « Fait »
create or replace function admin_test_requests() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'club', r.club_name, 'sport', r.sport, 'role', r.role, 'email', r.email, 'at', r.created_at)
      order by r.created_at desc) from test_requests r where r.done_at is null), '[]'::jsonb);
end $$;
create or replace function admin_test_done(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  update test_requests set done_at = now() where id = p_id;
end $$;
revoke execute on function admin_test_requests(), admin_test_done(uuid) from public, anon;
grant execute on function admin_test_requests(), admin_test_done(uuid) to authenticated;

-- =====================================================================
-- 2. Recherche : l'adresse de la vitrine quand elle est activée
-- =====================================================================
-- Club « ouvert » : visible dans la recherche, ou dont la vitrine est activée (il s'est rendu public lui-même)
create or replace function club_is_open(p_club uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from clubs c where c.id = p_club and c.deleted_at is null
    and (c.public_listed or exists(select 1 from club_vitrines v where v.club_id = c.id and v.enabled and v.slug is not null)));
$$;
revoke execute on function club_is_open(uuid) from public, anon, authenticated;

drop function if exists public_search_clubs(text, text);
create function public_search_clubs(p_query text, p_sport text default null)
returns table(id uuid, name text, city text, postal_code text, sport text, logo text, crest_bg text, color1 text, crest_outline text, vitrine text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare q text := norm_name(p_query); d text := regexp_replace(coalesce(p_query, ''), '\D', '', 'g');
begin
  if length(q) < 2 then return; end if;
  perform check_search_rate();
  return query
    select c.id, c.name, c.city, c.postal_code, c.sport, c.logo, c.crest_bg, c.color1, c.crest_outline,
      (select v.slug from club_vitrines v where v.club_id = c.id and v.enabled) as vitrine
    from clubs c
    where c.public_listed and c.deleted_at is null and (coalesce(p_sport, '') = '' or c.sport = p_sport)
      and (norm_name(c.name) like '%' || q || '%' or norm_name(c.city) like '%' || q || '%'
           or (length(d) >= 2 and c.postal_code <> '' and c.postal_code like d || '%'))
    order by c.name limit 20;
end $$;
grant execute on function public_search_clubs(text, text) to anon, authenticated;

-- =====================================================================
-- 3. Vitrine → « S'inscrire » : le club se rejoint depuis sa vitrine activée, sans code
-- =====================================================================
create or replace function public_club(p_club uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform check_search_rate();
  if not club_is_open(p_club) then return null; end if;
  select jsonb_build_object('id', c.id, 'name', c.name, 'city', c.city, 'postal_code', c.postal_code, 'sport', c.sport, 'logo', c.logo,
      'crest_bg', c.crest_bg, 'color1', c.color1, 'crest_outline', c.crest_outline,
      'vitrine', (select v.slug from club_vitrines v where v.club_id = c.id and v.enabled),
      'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category, 'gender', t.gender, 'slots', t.slots) order by t.name)
                         from teams t where (t.club_id = c.id or (t.partner_state = 'acceptee' and t.partner_club_id = c.id)) and t.state = 'Visible' and t.deleted_at is null), '[]'::jsonb))
    into r from clubs c where c.id = p_club;
  return r;
end $$;
grant execute on function public_club(uuid) to anon, authenticated;

create or replace function join_club_by_id(p_club uuid, p_role text, p_team uuid, p_child_first text default null, p_child_last text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if club_is_open(p_club) then select join_code into code from clubs where id = p_club; end if;
  if code is null then raise exception 'Ce club se rejoint seulement avec son code : demande-le au club'; end if;
  return join_club(code, p_role, p_team, p_child_first, p_child_last);
end $$;

select close_visitor_functions();
