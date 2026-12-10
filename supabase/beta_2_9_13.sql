-- mypocketclub · bêta 2.9.13 · point « Légal » du 10 décembre 2026 (Gaël)
-- À lancer après beta_2_9_12.sql. Rejouable. Sur mpc-test puis mpc.
-- 1. N° 361 : rendre public un rendez-vous qui a une affiche demande l'accord coché « aucun enfant reconnaissable,
--    ou ses parents sont d'accord » pour CETTE affiche ; l'accord est gardé avec le rendez-vous (qui, quand).
--    Une affiche changée pendant qu'il est public sans nouvel accord le retire de la vitrine.
--    Les rendez-vous déjà publics avec une affiche et sans accord sont retirés de la vitrine.
-- 2. N° 362 : la trace d'un changement de date de naissance d'un mineur (birth_alerts, bêta 2.9.4) est effacée après 1 an,
--    ou quand la fiche du joueur n'existe plus (programme automatique chaque nuit).

-- ---------- 1. accord pour l'affiche d'un rendez-vous public ----------
alter table events add column if not exists public_consent_image text;
alter table events add column if not exists public_consent_at timestamptz;
alter table events add column if not exists public_consent_by uuid references auth.users(id) on delete set null;

create or replace function events_public_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- l'accord est daté et signé par la personne qui le donne
  if new.public_consent_image is not null
     and (tg_op = 'INSERT' or new.public_consent_image is distinct from old.public_consent_image) then
    new.public_consent_at := now(); new.public_consent_by := auth.uid();
  elsif new.public_consent_image is null then
    new.public_consent_at := null; new.public_consent_by := null;
  end if;
  if new.is_public and new.image_path is not null and new.public_consent_image is distinct from new.image_path then
    if tg_op = 'UPDATE' and old.is_public and new.image_path is distinct from old.image_path then
      new.is_public := false; -- affiche changée sans nouvel accord : retirée de la vitrine
    else
      raise exception 'Pour rendre public un rendez-vous avec une affiche, coche l’accord des parents des enfants qu’on y voit.';
    end if;
  end if;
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

-- rendez-vous déjà publics avec une affiche sans accord : retirés de la vitrine (le club les republie avec l'accord)
update events set is_public = false
  where is_public and image_path is not null and public_consent_image is distinct from image_path;

-- ---------- 2. trace d'un changement de date de naissance : 1 an ----------
create or replace function birth_alerts_purge() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from birth_alerts a
    where a.created_at < now() - interval '1 year'
       or not exists(select 1 from players p where p.id = a.player_id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function birth_alerts_purge() from public, anon, authenticated;

do $$ begin
  begin perform cron.unschedule('mpc-naissance-purge'); exception when others then null; end;
  perform cron.schedule('mpc-naissance-purge', '41 3 * * *', 'select public.birth_alerts_purge()');
exception when others then raise notice 'programme automatique non créé ici : %', sqlerrm; end $$;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.13', 'script', 'beta_2_9_13.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
