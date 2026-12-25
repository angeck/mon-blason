-- mypocketclub · bêta 2.9.17 (Gaël, 25 décembre 2026, « Code le 368 » ; chantier claude/85 et 85b)
--   n° 368 · base commune à tous les sports : les sports ouverts et l'échelle de leurs catégories sont dans UNE fonction, sport_rules().
--   Ajouter un sport = une entrée ici, et sa fiche dans js/sports.js (mêmes noms de sport, mêmes catégories des deux côtés).
--   Rien ne change pour le basket et le volley. Relançable sans risque ; n'efface rien.

-- Sport → { catégorie : rang }. Rang = âge croissant : un renfort vient de la même catégorie ou du rang juste en dessous (n° 226, 2.1 de la 1.17.0).
-- Les anciens noms (U17, U20) comptent comme U18 et U21 ; Loisirs, Vétérans et Masters n'ont pas de rang : même catégorie seulement.
create or replace function sport_rules() returns jsonb language sql immutable parallel safe set search_path = public as $$
  select '{
    "Basket-ball": {"U7 (baby)": 1, "U9": 2, "U11": 3, "U13": 4, "U15": 5, "U17": 6, "U18": 6, "U20": 7, "U21": 7, "Seniors": 8, "Loisirs": null, "Vétérans": null},
    "Volley-ball": {"M7": 1, "M9": 2, "M11": 3, "M13": 4, "M15": 5, "M18": 6, "M21": 7, "Seniors": 8, "Loisirs": null, "Masters": null}
  }'::jsonb;
$$;
-- « public. » écrit partout : cette fonction sert dans une contrainte, relue par la sauvegarde sans chemin de recherche
create or replace function sport_known(p_sport text) returns boolean language sql immutable parallel safe set search_path = public as $$
  select coalesce(public.sport_rules() ? p_sport, false);
$$;
create or replace function category_rank(c text) returns int language sql immutable as $$
  select min((r.value->>c)::int) from jsonb_each(public.sport_rules()) r;
$$;
revoke execute on function sport_rules() from public, anon;
revoke execute on function sport_known(text) from public, anon;
grant execute on function sport_rules() to authenticated;
grant execute on function sport_known(text) to authenticated;
do $$ begin if exists(select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function sport_rules() to service_role; grant execute on function sport_known(text) to service_role; end if; end $$; -- absent d'une base locale

-- clubs et exercices : la liste des sports n'est plus écrite dans la table
alter table clubs drop constraint if exists clubs_sport_check;
alter table clubs add constraint clubs_sport_check check (sport_known(sport));
alter table exercises drop constraint if exists exercises_sport_check;
alter table exercises add constraint exercises_sport_check check (sport = 'Tous les sports' or sport_known(sport));

-- invitation d'un club (2.9.12) : seule la ligne du sport change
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
  if not sport_known(p_sport) then raise exception 'Choisis le sport du club'; end if;
  if p_title not in ('president', 'presidente') then raise exception 'Choisis « Présidente » ou « Président »'; end if;
  if r.invite_sent_at is not null and r.invite_sent_at > now() - interval '2 minutes' then raise exception 'Lien déjà envoyé à l''instant : attends deux minutes'; end if;
  update test_requests set club_name = cn, sport = p_sport, invite_title = p_title, invite_first = fn, invite_last = ln,
    invite_token = coalesce(invite_token, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')), invite_sent_at = now()
    where id = p_id returning * into r;
  return jsonb_build_object('email', r.email, 'club', r.club_name, 'sport', r.sport, 'title', r.invite_title, 'first', r.invite_first, 'last', r.invite_last,
    'token', r.invite_token, 'reply_to', (select u.email from auth.users u where u.id = auth.uid()), 'mail_ok', mails_today() < 90);
end $$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.17', 'script', 'beta_2_9_17.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
