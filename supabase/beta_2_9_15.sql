-- mypocketclub · bêta 2.9.15 · n° 364 : rattacher une fiche du CRM à une fiche existante (« Go pour coder le bouton de rapprochement », Gaël 10 décembre)
-- À lancer après beta_2_9_14.sql. Rejouable. Sur mpc-test puis mpc.
-- Exemple réel : « ASLJL » (fiche créée par la demande de test, rapprochée par l'e-mail seulement) rattachée à « ASLJL VOLLEY » (prospect du 30 novembre).
-- La fiche ouverte (p_from) rejoint la fiche choisie (p_into), qui est gardée :
--   échanges, devis et phrases rangées passent dans la fiche gardée ; ses cases vides sont remplies, rien n'est écrasé ;
--   un contact principal différent devient une personne de la fiche ; l'état le plus avancé est gardé (Client > En test > Prospect > Perdu),
--   l'intérêt le plus fort aussi ; le lien vers un club inscrit suit (refus si les deux fiches sont reliées à deux clubs différents).
--   Un échange « note » le dit dans la fiche gardée ; la fiche rattachée est effacée ; inscrit au journal admin.

create or replace function crm_stage_rank(p text) returns int language sql immutable set search_path = public as $$
  select case crm_state(p) when 'client' then 3 when 'test' then 2 when 'prospect' then 1 else 0 end;
$$;
revoke all on function crm_stage_rank(text) from public, anon, authenticated;

create or replace function admin_crm_merge(p_from uuid, p_into uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare a crm_contacts; k crm_contacts; ppl jsonb; main_from jsonb; st text; cl uuid; note text;
begin
  if not is_app_admin() then raise exception 'Réservé à l''administrateur'; end if;
  if p_from is null or p_into is null or p_from = p_into then raise exception 'Choisis une autre fiche'; end if;
  select * into a from crm_contacts where id = p_from for update;
  select * into k from crm_contacts where id = p_into for update;
  if a.id is null or k.id is null then raise exception 'Fiche introuvable'; end if;
  if a.club_id is not null and k.club_id is not null and a.club_id <> k.club_id then
    raise exception 'Les deux fiches sont reliées à deux clubs inscrits différents : rattachement impossible';
  end if;
  cl := coalesce(k.club_id, a.club_id);

  -- personnes : celles de la fiche gardée, puis le contact principal de l'autre (s'il est différent), puis ses personnes (sans doublon de nom)
  ppl := coalesce(k.people, '[]'::jsonb);
  if a.contact_name <> '' or a.contact_email <> '' or a.contact_phone <> '' then
    main_from := jsonb_build_object('name', coalesce(nullif(a.contact_name, ''), nullif(a.contact_email, ''), a.contact_phone),
      'role', a.contact_role, 'phone', a.contact_phone, 'email', a.contact_email);
    -- fiche gardée sans contact : il devient son contact principal (plus bas) ; même personne (ou sans nom) : ses cases vides sont remplies ;
    -- une autre personne, ou un e-mail ou un téléphone qui ne trouve pas sa place : il devient une personne de la fiche
    if not (k.contact_name = '' and k.contact_email = '' and k.contact_phone = '')
       and ((a.contact_name <> '' and lower(a.contact_name) <> lower(k.contact_name))
            or (a.contact_email <> '' and k.contact_email <> '' and lower(a.contact_email) <> lower(k.contact_email))
            or (a.contact_phone <> '' and k.contact_phone <> '' and a.contact_phone <> k.contact_phone)) then
      ppl := ppl || jsonb_build_array(main_from);
    end if;
  end if;
  ppl := ppl || coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(a.people, '[]'::jsonb)) x), '[]'::jsonb);
  ppl := (select coalesce(jsonb_agg(x order by i), '[]'::jsonb) from (
            select distinct on (lower(trim(x->>'name'))) x, i from jsonb_array_elements(ppl) with ordinality t(x, i)
            where lower(trim(coalesce(x->>'name', ''))) not in (lower(trim(case when k.contact_name <> '' then k.contact_name else a.contact_name end)), '')
            order by lower(trim(x->>'name')), i) q);
  st := case when crm_stage_rank(a.stage) > crm_stage_rank(k.stage) then crm_state(a.stage) else crm_state(k.stage) end;

  -- l'échange qui le dit, et ce qui ne trouve pas sa place (prochaine action de l'autre fiche)
  note := 'Fiche « ' || a.org || ' » (créée le ' || to_char(a.created_at at time zone 'Europe/Paris', 'DD/MM/YYYY') || ') rattachée à cette fiche.';
  if (k.next_at is not null or k.next_action <> '') and a.next_action <> '' then  -- la fiche gardée garde la sienne
    note := note || ' Sa prochaine action : « ' || a.next_action || ' »' || coalesce(' (' || to_char(a.next_at, 'DD/MM/YYYY') || ')', '') || '.';
  end if;

  -- échanges, devis et phrases rangées : dans la fiche gardée
  update crm_events set contact_id = k.id where contact_id = a.id;
  update crm_quotes set contact_id = k.id where contact_id = a.id;
  update crm_inbox set contact_id = k.id where contact_id = a.id;

  if a.club_id is not null then update crm_contacts set club_id = null where id = a.id; end if; -- un club n'a qu'une fiche
  update crm_contacts set
    contact_name = case when k.contact_name = '' and k.contact_email = '' and k.contact_phone = '' then a.contact_name else k.contact_name end,
    contact_role = case when k.contact_name = '' and k.contact_email = '' and k.contact_phone = '' then a.contact_role else k.contact_role end,
    contact_email = case when k.contact_email = '' and (k.contact_name = '' or a.contact_name = '' or lower(a.contact_name) = lower(k.contact_name)) then a.contact_email else k.contact_email end,
    contact_phone = case when k.contact_phone = '' and (k.contact_name = '' or a.contact_name = '' or lower(a.contact_name) = lower(k.contact_name)) then a.contact_phone else k.contact_phone end,
    people = crm_people_clean(ppl),
    sport = case when k.sport = '' then a.sport else k.sport end,
    city = case when k.city = '' then a.city else k.city end,
    club_id = cl,
    stage = st,
    interest = greatest(k.interest, a.interest),
    current_tool = case when k.current_tool = '' then a.current_tool else k.current_tool end,
    wants = case when k.wants = '' then a.wants else k.wants end,
    next_action = case when k.next_at is null and k.next_action = '' then a.next_action else k.next_action end,
    next_at = case when k.next_at is null and k.next_action = '' then a.next_at else k.next_at end,
    lost_reason = case when st = 'perdu' and k.lost_reason = '' then a.lost_reason when st = 'perdu' then k.lost_reason else '' end,
    created_at = least(k.created_at, a.created_at),
    updated_at = now()
  where id = k.id;

  insert into crm_events(contact_id, kind, summary, source) values (k.id, 'note', left(note, 1000), 'manuel');
  delete from crm_contacts where id = a.id;
  perform admin_note('fiches CRM rattachées', cl, jsonb_build_object('fiche_rattachee', a.id, 'nom_rattache', a.org, 'fiche_gardee', k.id, 'nom_garde', k.org));
  return k.id;
end $$;
revoke all on function admin_crm_merge(uuid, uuid) from public, anon;
grant execute on function admin_crm_merge(uuid, uuid) to authenticated;

insert into app_meta(k, v) values ('base_version', jsonb_build_object('version', '2.9.15', 'script', 'beta_2_9_15.sql'))
  on conflict (k) do update set v = excluded.v, updated_at = now();

select close_visitor_functions();
