-- mypocketclub · bêta 1.9.6 « Correctifs avant Lardy » (Gaël, 1er décembre 2026)
-- À lancer après beta_1_9_3.sql, sur mpc-test puis sur mpc. Relançable sans risque (create or replace).
--
-- N° 317 · une demande de test (mypocketclub.fr/accueil.html) crée aussi une fiche « à contacter » dans le CRM de l'espace admin
-- (ou complète la fiche qui a déjà cette adresse e-mail), en plus de : la demande rangée (Admin › À traiter), la notification
-- aux administrateurs (seulement sur un appareil où ils ont activé les notifications) et l'e-mail.

create or replace function test_request_take(p_club text, p_sport text, p_role text, p_email text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public as $$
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
    'admins', coalesce((select jsonb_agg(u.email) from app_admins x join auth.users u on u.id = x.user_id where u.email is not null), '[]'::jsonb),
    'mail_ok', mails_today() < 90);
end $$;
revoke execute on function test_request_take(text, text, text, text, text) from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function test_request_take(text, text, text, text, text) to service_role';
  end if;
end $$;
