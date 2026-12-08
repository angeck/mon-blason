-- mypocketclub · bêta 2.9.9 · n° 357 suite (Gaël, 8 décembre 2026, 11 h 22 : « Tout est ok pour moi ») :
-- tout membre du club peut réagir au résultat de n'importe quelle équipe du club (les matchs que montrent « Le club »
-- et l'encart « Résultats › Tout le club », lus par club_matches), en plus des rendez-vous qu'il voit déjà (sees_event).
-- À lancer après beta_2_9_7.sql. Rejouable. Aucune donnée effacée. Rien ne change pour les autres types de rendez-vous.

-- qui peut lire et donner une réaction à ce rendez-vous ? (aide interne, fermée)
create or replace function event_reaction_sees(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sees_event(eid) or exists(select 1 from events e where e.id = eid and e.audience = 'team'
    and e.type in ('Match', 'Plateau', 'Tournoi') and is_member(e.club_id));
$$;
revoke execute on function event_reaction_sees(uuid) from public, anon, authenticated;

create or replace function event_reactions_read(p_ids uuid[]) returns table(event_id uuid, emoji text, n int, mine boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if cardinality(coalesce(p_ids, '{}')) > 500 then raise exception '500 rendez-vous au plus'; end if;
  return query
    select r.event_id, r.emoji, count(*)::int, bool_or(r.user_id = auth.uid())
    from event_reactions r
    where r.event_id = any(p_ids) and event_reactable(r.event_id) and event_reaction_sees(r.event_id)
    group by r.event_id, r.emoji;
end $$;
revoke all on function event_reactions_read(uuid[]) from public, anon;
grant execute on function event_reactions_read(uuid[]) to authenticated;

create or replace function event_react(p_event uuid, p_emoji text) returns table(event_id uuid, emoji text, n int, mine boolean)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour réagir'; end if;
  if not event_reaction_sees(p_event) then raise exception 'Rendez-vous introuvable'; end if;
  if not event_reactable(p_event) then raise exception 'Pas de réaction sur ce rendez-vous'; end if;
  if p_emoji is null or p_emoji = '' then
    delete from event_reactions r where r.event_id = p_event and r.user_id = auth.uid();
  else
    if p_emoji not in ('👍','💪','😭','❤️','🤞','👏') then raise exception 'Smiley inconnu'; end if;
    insert into event_reactions(event_id, user_id, emoji) values (p_event, auth.uid(), p_emoji)
      on conflict on constraint event_reactions_pkey do update set emoji = excluded.emoji, created_at = now();
  end if;
  return query select * from event_reactions_read(array[p_event]);
end $$;
revoke all on function event_react(uuid, text) from public, anon;
grant execute on function event_react(uuid, text) to authenticated;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.9', 'script', 'beta_2_9_9.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
