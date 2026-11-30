-- mypocketclub · bêta 1.9.3 « Quotas, audience et vitrine » (Gaël, 30 novembre 2026, 17 h 29 : « lance la série de questions
-- pour coder tout ça ensuite » ; réponses de 17 h 31 à 17 h 35, claude/22c)
-- Script idempotent (se relance sans risque). Aucun « drop table », aucun « delete » de données des clubs. À lancer après beta_1_9_2.sql.
--   N° 308 · Coûts et quotas : consommation des e-mails et de l'IA jour par jour (moyenne, graphique jour / semaine / mois) ;
--             alerte à 80 % de la limite (e-mails : 100 par jour, 700 par semaine, 3 000 par mois ; IA : 80 % du crédit acheté
--             dépensé) : notification aux administrateurs et e-mail (envoyé par la fonction envoyer-notifications).
--             Chaque site compte ses propres e-mails : la limite de Resend est commune aux deux sites (voir la note de l'écran).
--   N° 309 · Audience : réponses aux rendez-vous, messages envoyés et appels faits, par jour de la semaine et par heure (Paris),
--             sur les 8 dernières semaines ; chiffres groupés seulement (jamais par personne) ; tous les clubs ou un club.
--             Aucune nouvelle donnée enregistrée : « Vos données » reste vraie.

-- =====================================================================
-- 1. N° 308 · Quotas
-- =====================================================================
alter table mail_log drop constraint if exists mail_log_kind_check;
alter table mail_log add constraint mail_log_kind_check check (kind in ('test', 'nouvel_appareil', 'invitation_parent', 'rappel_validation', 'attestation',
  'prevenance_inactif', 'information', 'recommandation', 'validation', 'pret', 'vitrine', 'logo', 'demande_test', 'alerte_quota'));

-- Une alerte par élément et par période (ex. « mail:jour:2026-11-30 ») ; mailed_at : e-mail parti
create table if not exists quota_alerts (
  key text primary key check (length(key) <= 80),
  title text not null check (length(title) <= 120),
  body text not null check (length(body) <= 400),
  created_at timestamptz not null default now(),
  mailed_at timestamptz
);
alter table quota_alerts enable row level security;
revoke all on quota_alerts from anon, authenticated;

-- Nombre d'e-mails partis entre deux instants (journal des e-mails + convocations par e-mail)
create or replace function mails_between(p_from timestamptz, p_to timestamptz) returns int language sql stable security definer set search_path = public as $$
  select ((select count(*) from mail_log l where l.at >= p_from and l.at < p_to)
        + (select count(*) from convocation_sends s where s.channel = 'email' and s.sent_at >= p_from and s.sent_at < p_to))::int;
$$;
revoke execute on function mails_between(timestamptz, timestamptz) from public, anon, authenticated;

-- Contrôle des seuils (programme automatique, toutes les heures) : 80 % de la limite → une alerte par période
create or replace function quota_check() returns int language plpgsql security definer set search_path = public as $$
declare
  p timestamp := now() at time zone 'Europe/Paris';
  d0 timestamptz := (date_trunc('day', p)) at time zone 'Europe/Paris';
  w0 timestamptz := (date_trunc('week', p)) at time zone 'Europe/Paris';
  m0 timestamptz := (date_trunc('month', p)) at time zone 'Europe/Paris';
  n int := 0; k text; v int; lim int; lbl text; a uuid; cr numeric; sp numeric; lvl int;
begin
  for lbl, lim, k, v in
    select 'aujourd’hui', 100, 'mail:jour:' || to_char(p, 'YYYY-MM-DD'), mails_between(d0, now() + interval '1 second')
    union all select 'cette semaine', 700, 'mail:semaine:' || to_char(p, 'IYYY-IW'), mails_between(w0, now() + interval '1 second')
    union all select 'ce mois-ci', 3000, 'mail:mois:' || to_char(p, 'YYYY-MM'), mails_between(m0, now() + interval '1 second')
  loop
    if v >= lim * 0.8 and not exists(select 1 from quota_alerts where key = k) then
      insert into quota_alerts(key, title, body) values (k, 'E-mails : 80 % de la limite',
        v || ' e-mails ' || lbl || ' sur ' || lim || ' (limite de Resend). Au-delà, les e-mails ne partent plus jusqu’à la période suivante.');
      for a in select user_id from app_admins loop
        perform push_enqueue(a, 'E-mails : 80 % de la limite', v || ' sur ' || lim || ' ' || lbl || '.', 'quota', 'quota:' || k, './#admin');
      end loop;
      n := n + 1;
    end if;
  end loop;
  -- IA : 80 % du crédit acheté dépensé (une alerte par palier de crédit : un nouvel achat rouvre l'alerte)
  if to_regclass('public.ai_usage') is not null then
    select coalesce(sum(amount_usd), 0), count(*) into cr, lvl from ai_credit;
    select coalesce(sum(cost_usd), 0) into sp from ai_usage;
    k := 'ia:credit:' || lvl;
    if cr > 0 and sp >= cr * 0.8 and not exists(select 1 from quota_alerts where key = k) then
      insert into quota_alerts(key, title, body) values (k, 'IA : 80 % du crédit dépensé',
        'Dépensé ' || round(sp, 2) || ' $ sur ' || round(cr, 2) || ' $ achetés. Rachète du crédit dans la Console Claude, puis note l’achat dans Coûts et quotas.');
      for a in select user_id from app_admins loop
        perform push_enqueue(a, 'IA : 80 % du crédit dépensé', 'Solde : ' || round(cr - sp, 2) || ' $.', 'quota', 'quota:' || k, './#admin');
      end loop;
      n := n + 1;
    end if;
  end if;
  delete from quota_alerts where created_at < now() - interval '400 days';
  return n;
end $$;
revoke execute on function quota_check() from public, anon, authenticated;

-- Appelée par la fonction envoyer-notifications (clé du serveur) : les alertes à envoyer par e-mail, marquées comme parties
create or replace function quota_alerts_mail_take() returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  with t as (update quota_alerts set mailed_at = now() where mailed_at is null and created_at > now() - interval '2 days' returning title, body)
  select coalesce(jsonb_agg(jsonb_build_object('title', title, 'body', body)), '[]'::jsonb) into r from t;
  if r = '[]'::jsonb then return null; end if;
  return jsonb_build_object('alerts', r,
    'admins', coalesce((select jsonb_agg(u.email) from app_admins x join auth.users u on u.id = x.user_id where u.email is not null), '[]'::jsonb));
end $$;
revoke execute on function quota_alerts_mail_take() from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function quota_alerts_mail_take() to service_role';
  end if;
end $$;

-- Espace admin › Coûts et quotas : séries jour par jour (400 jours), limites, alertes récentes
create or replace function admin_quota_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p date := (now() at time zone 'Europe/Paris')::date; has_ai boolean := to_regclass('public.ai_usage') is not null; ai jsonb := '[]'::jsonb;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  if has_ai then
    select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n, 'usd', usd) order by d), '[]'::jsonb) into ai from (
      select (at at time zone 'Europe/Paris')::date d, count(*) n, round(sum(cost_usd), 4) usd from ai_usage
      where at >= (p - 400)::timestamp at time zone 'Europe/Paris' group by 1) q;
  end if;
  return jsonb_build_object('today', p,
    'mails', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d) from (
      select d, count(*) n from (
        select (at at time zone 'Europe/Paris')::date d from mail_log where at >= (p - 400)::timestamp at time zone 'Europe/Paris'
        union all
        select (sent_at at time zone 'Europe/Paris')::date from convocation_sends where channel = 'email' and sent_at >= (p - 400)::timestamp at time zone 'Europe/Paris'
      ) x group by d) q), '[]'::jsonb),
    'ai', ai,
    'ai_credit', case when has_ai then (select coalesce(sum(amount_usd), 0) from ai_credit) end,
    'limits', jsonb_build_object('jour', 100, 'semaine', 700, 'mois', 3000, 'seuil', 0.8),
    'alerts', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'body', body, 'at', created_at, 'mailed', mailed_at is not null) order by created_at desc)
      from (select * from quota_alerts order by created_at desc limit 6) a), '[]'::jsonb));
end $$;
revoke execute on function admin_quota_stats() from public, anon;
grant execute on function admin_quota_stats() to authenticated;

do $$ begin
  perform cron.unschedule('mpc-quota-check') where exists(select 1 from cron.job where jobname = 'mpc-quota-check');
  perform cron.schedule('mpc-quota-check', '7 * * * *', 'select public.quota_check()');
exception when others then raise notice 'programme automatique non créé ici : %', sqlerrm;
end $$;

-- =====================================================================
-- 2. N° 309 · Audience : jours et heures (chiffres groupés, 8 semaines, heure de Paris)
-- =====================================================================
create or replace function admin_audience(p_club uuid default null, p_weeks int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t0 timestamptz := now() - make_interval(weeks => greatest(1, least(coalesce(p_weeks, 8), 26)));
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return jsonb_build_object('weeks', greatest(1, least(coalesce(p_weeks, 8), 26)), 'club', p_club,
    'cells', coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'h', h, 'rep', rep, 'msg', msg, 'appel', appel) order by dow, h) from (
      select dow, h, count(*) filter (where k = 'rep') rep, count(*) filter (where k = 'msg') msg, count(*) filter (where k = 'appel') appel from (
        select 'rep' k, extract(isodow from r.updated_at at time zone 'Europe/Paris')::int dow, extract(hour from r.updated_at at time zone 'Europe/Paris')::int h
          from event_responses r join events e on e.id = r.event_id
          where r.updated_at >= t0 and (p_club is null or e.club_id = p_club)
        union all
        select 'msg', extract(isodow from m.created_at at time zone 'Europe/Paris')::int, extract(hour from m.created_at at time zone 'Europe/Paris')::int
          from messages m join groups g on g.id = m.group_id
          where m.created_at >= t0 and (p_club is null or g.club_id = p_club)
        union all  -- un appel = un rendez-vous pointé par une personne dans une même heure
        select distinct on (a.event_id, a.marked_by, date_trunc('hour', a.marked_at)) 'appel',
               extract(isodow from a.marked_at at time zone 'Europe/Paris')::int, extract(hour from a.marked_at at time zone 'Europe/Paris')::int
          from attendance a join events e on e.id = a.event_id
          where a.marked_at >= t0 and (p_club is null or e.club_id = p_club)
      ) x group by dow, h) q), '[]'::jsonb),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name) from clubs c where c.deleted_at is null), '[]'::jsonb));
end $$;
revoke execute on function admin_audience(uuid, int) from public, anon;
grant execute on function admin_audience(uuid, int) to authenticated;

select close_visitor_functions();
