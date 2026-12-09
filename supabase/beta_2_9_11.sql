-- mypocketclub · bêta 2.9.11 · n° 359 : d'une demande de test au club validé (Gaël, 9 décembre 2026, 15 h 57 : « tu lances la mise à jour
-- sur le vrai site et sur le site de test »).
-- La liste des demandes de test (Admin › À traiter) dit, pour chaque demande, où en est la personne : compte créé ou non, club créé
-- (dont elle est présidente) et président validé ou non. Rapprochement par l'adresse e-mail de la demande.
-- À lancer après beta_2_9_10.sql. Rejouable. Aucune donnée changée.

create or replace function admin_test_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'club', r.club_name, 'sport', r.sport, 'role', r.role, 'email', r.email, 'at', r.created_at,
      'account', u.id is not null,
      'club_id', k.club_id, 'club_name', k.club_name, 'president_id', k.user_id, 'validated', k.validated)
      order by r.created_at desc)
    from test_requests r
    left join lateral (select x.id from auth.users x where lower(x.email) = lower(r.email) limit 1) u on true
    left join lateral (select c.id as club_id, c.name as club_name, m.user_id,
        exists(select 1 from sender_validations v where v.club_id = c.id and v.user_id = m.user_id) as validated
      from memberships m join clubs c on c.id = m.club_id and c.deleted_at is null
      where m.user_id = u.id and m.role = 'president' and m.status = 'active'
      order by c.created_at desc limit 1) k on true
    where r.done_at is null), '[]'::jsonb);
end $$;
revoke all on function admin_test_requests() from public, anon;
grant execute on function admin_test_requests() to authenticated;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.11', 'script', 'beta_2_9_11.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
