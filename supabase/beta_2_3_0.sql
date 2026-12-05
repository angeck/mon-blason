-- mypocketclub · bêta 2.3.0 · n° 345 (chantier claude/79) : rendre public un rendez-vous (vitrine du club) et le partager
-- À lancer après beta_2_1_2.sql. Rejouable. Aucune donnée effacée.
-- Public = sur la vitrine du club : matchs, plateaux, tournois, événements ; jamais un entraînement ni « Personnes choisies » ;
-- seulement si la vitrine est en ligne. Ceux qui gèrent le rendez-vous le rendent public (droits de modification déjà en place).

alter table events add column if not exists is_public boolean not null default false;
alter table events add column if not exists public_at timestamptz;
alter table events add column if not exists public_by uuid references auth.users(id) on delete set null;
create index if not exists events_public_idx on events(club_id, starts_at) where is_public;

-- contrôle à l'écriture : type, destinataires, vitrine en ligne ; qui et quand
create or replace function events_public_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_public then
    if new.type = 'Entraînement' then raise exception 'Un entraînement ne peut pas être rendu public.'; end if;
    if new.audience = 'people' then raise exception 'Un rendez-vous pour des personnes choisies ne peut pas être rendu public.'; end if;
    if tg_op = 'INSERT' or not coalesce(old.is_public, false) then
      if not exists(select 1 from club_vitrines v where v.club_id = new.club_id and v.enabled) then
        raise exception 'Mets d’abord la vitrine du club en ligne.';
      end if;
      new.public_at := now(); new.public_by := auth.uid();
    end if;
  else
    new.public_at := null; new.public_by := null;
  end if;
  return new;
end $$;
revoke execute on function events_public_guard() from public, anon, authenticated;
drop trigger if exists events_public_guard on events;
create trigger events_public_guard before insert or update on events for each row execute function events_public_guard();

-- les rendez-vous publics à venir d'un club (vitrine) : jamais qui vient, ni noms, ni discussion, ni annonces
create or replace function vitrine_public_events(p_club uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'at', e.starts_at, 'type', e.type, 'title', e.title, 'place', nullif(trim(e.place), ''),
      'opponents', nullif(trim(e.opponents), ''), 'home', e.at_home, 'audience', e.audience, 'team_ids', e.team_ids,
      'teams', (select string_agg(t.name, ' · ' order by t.name) from teams t where t.id = any(e.team_ids)),
      'duration_min', e.duration_min, 'all_day', coalesce(e.all_day, false), 'image', e.image_path) order by e.starts_at), '[]'::jsonb)
  from (select * from events e where e.club_id = p_club and e.is_public and not e.cancelled and e.type <> 'Entraînement'
          and (e.starts_at at time zone 'Europe/Paris')::date >= (now() at time zone 'Europe/Paris')::date
          and e.starts_at < now() + interval '365 days'
        order by e.starts_at limit 24) e;
$$;
revoke execute on function vitrine_public_events(uuid) from public, anon, authenticated;

-- la vitrine : le contenu d'avant (gardé sous un autre nom) + les rendez-vous publics
do $$ begin
  if to_regprocedure('public.vitrine_payload_base(uuid, boolean)') is null then
    alter function vitrine_payload(uuid, boolean) rename to vitrine_payload_base;
  end if;
end $$;
revoke execute on function vitrine_payload_base(uuid, boolean) from public, anon, authenticated;
create or replace function vitrine_payload(p_club uuid, p_logged boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b jsonb := vitrine_payload_base(p_club, p_logged);
begin
  if b is null then return null; end if;
  return b || jsonb_build_object('events', vitrine_public_events(p_club));
end $$;
revoke execute on function vitrine_payload(uuid, boolean) from public, anon, authenticated;

-- l'affiche d'un rendez-vous public se lit sans compte (le temps qu'il est sur la vitrine)
create or replace function event_image_public(p text) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from events e join club_vitrines v on v.club_id = e.club_id and v.enabled
    where e.image_path = p and e.is_public and not e.cancelled
      and (e.starts_at at time zone 'Europe/Paris')::date >= (now() at time zone 'Europe/Paris')::date);
$$;
revoke execute on function event_image_public(text) from public;
grant execute on function event_image_public(text) to anon, authenticated;
drop policy if exists "image de rendez-vous public lisible" on storage.objects;
create policy "image de rendez-vous public lisible" on storage.objects for select to anon, authenticated
  using (bucket_id = 'event-images' and event_image_public(name));
