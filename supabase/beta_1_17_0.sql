-- mypocketclub · bêta 1.17.0 (Gaël, 3 décembre 2026, 7 h 14 : « Ok tu peux lancer les corrections » ; audit claude/21c)
--   2.1 · renforts : l'échelle des catégories connaît le volley (M7 à M21) ; au basket, U15 → U18 → U21 se suivent enfin
--         (U17 et U20, anciens noms, comptent comme U18 et U21).
--   2.2 · missions des jeunes (dès 13 ans) : M13 et plus au volley, comme U13 et plus au basket.
--   2.9 · 34 fonctions d'aide internes ne sont plus appelables directement par un compte connecté
--         (Supabase les ouvrait d'office ; l'application ne les appelle pas : elles servent seulement à l'intérieur de la base).
--   Relançable sans risque ; n'efface rien.

-- 2.1 · échelle des catégories : le renfort vient de la même catégorie ou de celle juste en dessous
create or replace function category_rank(c text) returns int language sql immutable as $$
  select case c when 'U7 (baby)' then 1 when 'U9' then 2 when 'U11' then 3 when 'U13' then 4 when 'U15' then 5
                when 'U17' then 6 when 'U18' then 6 when 'U20' then 7 when 'U21' then 7
                when 'M7' then 1 when 'M9' then 2 when 'M11' then 3 when 'M13' then 4 when 'M15' then 5 when 'M18' then 6 when 'M21' then 7
                when 'Seniors' then 8 else null end;
$$;

-- 2.2 · jeunes dès 13 ans : U13 et plus (basket), M13 et plus (volley)
create or replace function youth_category_ok(cat text) returns boolean language sql immutable as $$
  select case when coalesce(cat, '') ~* '^\s*[um]\s*[0-9]+' then substring(cat from '(?i)^\s*[um]\s*([0-9]+)')::int >= 13
    else coalesce(cat, '') ~* '(minime|cadet|junior|senior|loisir|adulte|espoir|master|vétéran)' end;
$$;

-- 2.9 · fonctions d'aide internes fermées aux comptes (elles restent utilisées par les fonctions de la base)
revoke execute on function account_is_adult(uuid, uuid) from public, anon, authenticated;
revoke execute on function billable_players(uuid) from public, anon, authenticated;
revoke execute on function can_loan_player(uuid) from public, anon, authenticated;
revoke execute on function can_set_team_helper(uuid) from public, anon, authenticated;
revoke execute on function contact_gets_send(uuid) from public, anon, authenticated;
revoke execute on function contact_holder(uuid, text) from public, anon, authenticated;
revoke execute on function contact_ids(uuid) from public, anon, authenticated;
revoke execute on function contact_matches_event(uuid, jsonb) from public, anon, authenticated;
revoke execute on function contact_person(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function contact_roles(uuid, uuid) from public, anon, authenticated;
revoke execute on function contact_sig(uuid, uuid) from public, anon, authenticated;
revoke execute on function contacts_hidden_for_me(uuid) from public, anon, authenticated;
revoke execute on function convocation_events_of(jsonb) from public, anon, authenticated;
revoke execute on function crm_people_clean(jsonb) from public, anon, authenticated;
revoke execute on function crm_state(text) from public, anon, authenticated;
revoke execute on function group_minor_problem(uuid) from public, anon, authenticated;
revoke execute on function has_real_role(uuid, uuid) from public, anon, authenticated;
revoke execute on function is_secretary_or_president(uuid) from public, anon, authenticated;
revoke execute on function is_team_contact(uuid) from public, anon, authenticated;
revoke execute on function is_team_contact_all(uuid[]) from public, anon, authenticated;
revoke execute on function is_team_contact_event(uuid) from public, anon, authenticated;
revoke execute on function minor_account(uuid, uuid) from public, anon, authenticated;
revoke execute on function my_team_ids(uuid) from public, anon, authenticated;
revoke execute on function reads_event_report(event_reports) from public, anon, authenticated;
revoke execute on function receives_convocations(uuid) from public, anon, authenticated;
revoke execute on function supporter_only(uuid, uuid) from public, anon, authenticated;
revoke execute on function team_contact_eligible(uuid, uuid) from public, anon, authenticated;
revoke execute on function team_helper_eligible(uuid, uuid) from public, anon, authenticated;
revoke execute on function user_in_team(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function vitrine_holders(uuid) from public, anon, authenticated;
revoke execute on function vitrine_latest_season(uuid) from public, anon, authenticated;
revoke execute on function vitrine_recipient(uuid, text) from public, anon, authenticated;
revoke execute on function vitrine_rentree_monday(integer) from public, anon, authenticated;
revoke execute on function vitrine_slug_suggest(uuid) from public, anon, authenticated;

select close_visitor_functions();
