-- mypocketclub · bêta 2.9.12 · n° 359 suite : lien personnalisé pour créer son club (Gaël, 9 décembre 2026, 17 h 10 à 17 h 14 :
-- « pas fan du rendu… pas de logo » ; « dans mon espace je puisse changer le nom du club et choisir président ou présidente… le lien doit
-- être personnalisé et arriver directement sur la page de création du club avec le nom, le sport et le mail… il manque juste le mdp »).
-- Depuis Admin › À traiter › Demandes de test, l'administrateur prépare l'invitation (prénom, nom, nom du club, sport, présidente ou
-- président) ; la fonction Edge « inviter-club » envoie l'e-mail aux couleurs de mypocketclub avec un lien qui remplit tout.
-- Le lien porte un jeton : une fois le club créé, l'application le rend (club_invite_use) et la demande est reliée au club.
-- À lancer après beta_2_9_11.sql. Rejouable. Aucune donnée effacée.

alter table test_requests add column if not exists invite_token text;
alter table test_requests add column if not exists invite_title text;
alter table test_requests add column if not exists invite_first text;
alter table test_requests add column if not exists invite_last text;
alter table test_requests add column if not exists invite_sent_at timestamptz;
alter table test_requests add column if not exists invite_used_at timestamptz;
alter table test_requests add column if not exists club_id uuid references clubs(id) on delete set null;
create unique index if not exists test_requests_invite_token on test_requests(invite_token) where invite_token is not null;
do $$ begin
  if not exists(select 1 from pg_constraint where conname = 'test_requests_invite_title') then
    alter table test_requests add constraint test_requests_invite_title check (invite_title is null or invite_title in ('president', 'presidente'));
  end if;
end $$;

-- les e-mails d'invitation sont comptés comme les autres (type « invitation_club ») : on ajoute ce type à la liste permise, sans toucher aux autres
do $$ declare c record; begin
  for c in select conname, pg_get_constraintdef(oid) d from pg_constraint where conrelid = 'mail_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    if c.d not like '%invitation_club%' then
      execute format('alter table mail_log drop constraint %I', c.conname);
      execute format('alter table mail_log add constraint %I %s', c.conname, replace(c.d, '''test''::text', '''test''::text, ''invitation_club''::text'));
    end if;
  end loop;
end $$;

-- l'administrateur prépare l'invitation : rend ce qu'il faut pour l'e-mail (appelée par la fonction Edge avec le jeton de l'administrateur)
create or replace function admin_test_invite(p_id uuid, p_club text, p_sport text, p_title text, p_first text, p_last text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r test_requests; cn text := left(trim(regexp_replace(coalesce(p_club, ''), '[<>\r\n"]', ' ', 'g')), 80);
  fn text := left(trim(regexp_replace(coalesce(p_first, ''), '[<>\r\n"]', ' ', 'g')), 60);
  ln text := left(trim(regexp_replace(coalesce(p_last, ''), '[<>\r\n"]', ' ', 'g')), 60);
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  select * into r from test_requests where id = p_id;
  if r.id is null then raise exception 'Demande introuvable'; end if;
  if length(cn) < 2 then raise exception 'Indique le nom du club'; end if;
  if p_sport not in ('Basket-ball', 'Volley-ball') then raise exception 'Choisis le sport du club'; end if;
  if p_title not in ('president', 'presidente') then raise exception 'Choisis « Présidente » ou « Président »'; end if;
  if r.invite_sent_at is not null and r.invite_sent_at > now() - interval '2 minutes' then raise exception 'Lien déjà envoyé à l''instant : attends deux minutes'; end if;
  update test_requests set club_name = cn, sport = p_sport, invite_title = p_title, invite_first = fn, invite_last = ln,
    invite_token = coalesce(invite_token, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')), invite_sent_at = now()
    where id = p_id returning * into r;
  return jsonb_build_object('email', r.email, 'club', r.club_name, 'sport', r.sport, 'title', r.invite_title, 'first', r.invite_first, 'last', r.invite_last,
    'token', r.invite_token, 'reply_to', (select u.email from auth.users u where u.id = auth.uid()), 'mail_ok', mails_today() < 90);
end $$;
revoke all on function admin_test_invite(uuid, text, text, text, text, text) from public, anon;
grant execute on function admin_test_invite(uuid, text, text, text, text, text) to authenticated;

-- après « Créer mon club » ouvert par le lien : la demande est reliée au club (seulement par la présidente ou le président qui vient de le créer)
create or replace function club_invite_use(p_token text, p_club uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return false; end if;
  if not exists(select 1 from clubs c where c.id = p_club and c.created_by = auth.uid() and c.deleted_at is null)
     or not exists(select 1 from memberships m where m.club_id = p_club and m.user_id = auth.uid() and m.role = 'president' and m.status = 'active') then return false; end if;
  update test_requests set club_id = p_club, invite_used_at = now() where invite_token = p_token and club_id is null;
  return found;
end $$;
revoke all on function club_invite_use(text, uuid) from public, anon;
grant execute on function club_invite_use(text, uuid) to authenticated;

-- la liste des demandes : club relié par le lien, sinon par l'adresse e-mail ; état de l'invitation
create or replace function admin_test_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'club', r.club_name, 'sport', r.sport, 'role', r.role, 'email', r.email, 'at', r.created_at,
      'account', u.id is not null,
      'club_id', k.club_id, 'club_name', k.club_name, 'president_id', k.user_id, 'validated', k.validated,
      'title', r.invite_title, 'first', r.invite_first, 'last', r.invite_last, 'sent_at', r.invite_sent_at, 'used_at', r.invite_used_at)
      order by r.created_at desc)
    from test_requests r
    left join lateral (select x.id from auth.users x where lower(x.email) = lower(r.email) limit 1) u on true
    left join lateral (select c.id as club_id, c.name as club_name, m.user_id,
        exists(select 1 from sender_validations v where v.club_id = c.id and v.user_id = m.user_id) as validated
      from clubs c join memberships m on m.club_id = c.id and m.role = 'president' and m.status = 'active'
      where c.deleted_at is null and (c.id = r.club_id or (r.club_id is null and m.user_id = u.id))
      order by (c.id = r.club_id) desc, c.created_at desc, m.created_at limit 1) k on true
    where r.done_at is null), '[]'::jsonb);
end $$;
revoke all on function admin_test_requests() from public, anon;
grant execute on function admin_test_requests() to authenticated;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.12', 'script', 'beta_2_9_12.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
