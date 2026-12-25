-- mypocketclub · bêta 2.9.19 (Gaël, 25 décembre 2026, 21 h 08 : « il faut lancer la mise à jour »)
--   n° 376 · « Je veux aider » arrive aussi par e-mail à Gaël ; les demandes de test aussi, en plus des administrateurs.
--   L'adresse d'alerte est dans app_meta (clé « alert_mails », liste), jamais dans le code : à poser une fois sur chaque base.
--   Relançable sans risque ; n'efface rien.
alter table mail_log drop constraint if exists mail_log_kind_check;
alter table mail_log add constraint mail_log_kind_check check (kind in ('test', 'invitation_club', 'nouvel_appareil', 'invitation_parent', 'rappel_validation', 'attestation',
  'prevenance_inactif', 'information', 'recommandation', 'validation', 'pret', 'vitrine', 'logo', 'demande_test', 'alerte_quota', 'aide_coach'));
alter table coach_helpers add column if not exists mailed_at timestamptz;

-- Adresses prévenues : celles d'app_meta ; p_admins = vrai : les administrateurs en plus ; aucune adresse posée : les administrateurs
create or replace function alert_mails(p_admins boolean default false) returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select jsonb_array_elements_text(v) e from app_meta where k = 'alert_mails' and jsonb_typeof(v) = 'array')
  select coalesce(jsonb_agg(distinct lower(e)), '[]'::jsonb) from (
    select e from x union all
    select u.email from app_admins a join auth.users u on u.id = a.user_id where u.email is not null and (p_admins or not exists(select 1 from x))) y;
$$;
revoke all on function alert_mails(boolean) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.test_request_take(p_club text, p_sport text, p_role text, p_email text, p_ip text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare rid uuid; a uuid; cid uuid; ih text := md5('pc-test:' || coalesce(p_ip, ''));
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
  -- bêta 1.9.6 · n° 317 : fiche « à contacter » dans le CRM (une seule fiche par adresse e-mail)
  select c.id into cid from crm_contacts c where lower(c.contact_email) = em order by c.created_at limit 1;
  if cid is null then
    insert into crm_contacts(org, contact_role, contact_email, sport, stage, next_action, next_at)
      values (cn, ro, em, sp, 'prospect', 'Rappeler : demande de test', current_date) returning id into cid;
  else
    update crm_contacts set next_action = 'Rappeler : demande de test', next_at = current_date, updated_at = now() where id = cid;
  end if;
  insert into crm_events(contact_id, kind, summary, source)
    values (cid, 'note', left('Demande de test reçue par la page d''accueil · ' || cn || coalesce(nullif(' · ' || sp, ' · '), '') || coalesce(nullif(' · ' || ro, ' · '), ''), 1000), 'manuel');
  for a in select user_id from app_admins loop
    perform push_enqueue(a, 'Demande de test', cn || ' veut tester mypocketclub.', 'testreq', 'testreq:' || rid, './');
  end loop;
  return jsonb_build_object('id', rid, 'club', cn, 'sport', sp, 'role', ro, 'email', em, 'crm', cid,
    'admins', alert_mails(true), -- n° 376 : les administrateurs et l'adresse d'alerte
    'mail_ok', mails_today() < 90);
end $function$;

revoke execute on function test_request_take(text, text, text, text, text) from public, anon, authenticated;

-- Appelée par la fonction Edge « aide-coach » (clé du serveur, compte déjà vérifié) : ce que l'e-mail contient, pris dans la base.
-- Un e-mail par heure au plus pour la même personne et le même sport ; la liste de l'administrateur garde toujours la dernière réponse.
create or replace function coach_help_mail_take(p_user uuid, p_club uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare h coach_helpers; r jsonb;
begin
  update coach_helpers x set mailed_at = now() from clubs c
    where c.id = p_club and x.user_id = p_user and x.club_id = p_club and x.sport = c.sport and x.done_at is null
      and x.created_at > now() - interval '10 minutes' and (x.mailed_at is null or x.mailed_at < now() - interval '1 hour')
    returning x.* into h;
  if h.id is null then return null; end if;
  select jsonb_build_object('name', trim(p.first_name || ' ' || coalesce(p.last_name, '')), 'email', u.email, 'club', c.name, 'city', c.city, 'sport', h.sport,
      'body', h.body, 'review', h.review, 'to', alert_mails(), 'mail_ok', mails_today() < 90) into r
    from profiles p join auth.users u on u.id = p.id join clubs c on c.id = h.club_id where p.id = p_user;
  return r;
end $$;
revoke all on function coach_help_mail_take(uuid, uuid) from public, anon, authenticated;
do $$ begin if exists(select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function coach_help_mail_take(uuid, uuid), test_request_take(text, text, text, text, text) to service_role; end if; end $$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.19', 'script', 'beta_2_9_19.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
