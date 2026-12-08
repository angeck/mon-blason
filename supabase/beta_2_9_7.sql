-- mypocketclub · bêta 2.9.7 · n° 357 : réactions sur les rendez-vous du club et les résultats (Gaël, 8 décembre 2026, 9 h 07 : « Ok pour les 7 points »)
-- À lancer après beta_2_9_6.sql. Rejouable. Aucune donnée effacée.
-- Règles :
--   · six smileys seulement : 👍 💪 😭 ❤️ 🤞 👏 ;
--   · un smiley par personne et par rendez-vous (un autre le remplace, le même le retire) ;
--   · sur un rendez-vous de type « Événement » ou « AG », et sur un match, un plateau ou un tournoi dont le score est mis ;
--     jamais sur un entraînement, une réunion ou un rendez-vous annulé ;
--   · toute personne qui voit le rendez-vous (sees_event) peut réagir ;
--   · on ne lit que les nombres par smiley et sa propre réaction, jamais qui a réagi ; aucune notification ;
--   · effacées avec le rendez-vous ou le compte.

create table if not exists event_reactions (
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍','💪','😭','❤️','🤞','👏')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_reactions_user on event_reactions(user_id);
alter table event_reactions enable row level security;
-- aucune règle d'accès : la table ne se lit et ne s'écrit que par les deux fonctions ci-dessous
revoke all on event_reactions from public, anon, authenticated;

-- le rendez-vous accepte-t-il des réactions ? (aide interne, fermée)
create or replace function event_reactable(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from events e where e.id = eid and not e.cancelled and (
    e.type in ('Événement', 'AG')
    or (e.type in ('Match', 'Plateau', 'Tournoi') and jsonb_typeof(e.scores) = 'array' and jsonb_array_length(e.scores) > 0)));
$$;
revoke execute on function event_reactable(uuid) from public, anon, authenticated;

-- nombres par smiley et ma réaction, pour une liste de rendez-vous (ceux que je vois et qui acceptent des réactions)
create or replace function event_reactions_read(p_ids uuid[]) returns table(event_id uuid, emoji text, n int, mine boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if cardinality(coalesce(p_ids, '{}')) > 500 then raise exception '500 rendez-vous au plus'; end if;
  return query
    select r.event_id, r.emoji, count(*)::int, bool_or(r.user_id = auth.uid())
    from event_reactions r
    where r.event_id = any(p_ids) and event_reactable(r.event_id) and sees_event(r.event_id)
    group by r.event_id, r.emoji;
end $$;
revoke all on function event_reactions_read(uuid[]) from public, anon;
grant execute on function event_reactions_read(uuid[]) to authenticated;

-- réagir : p_emoji = un des six smileys, ou null pour retirer sa réaction ; rend les nombres du rendez-vous
create or replace function event_react(p_event uuid, p_emoji text) returns table(event_id uuid, emoji text, n int, mine boolean)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connecte-toi pour réagir'; end if;
  if not sees_event(p_event) then raise exception 'Rendez-vous introuvable'; end if;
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

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.7', 'script', 'beta_2_9_7.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
