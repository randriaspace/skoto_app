do $seed$
declare
  admin_id uuid;
  responsable_id uuid;
begin
  insert into public.sections (name)
  values ('Garçons'), ('Filles')
  on conflict (name) do nothing;

  insert into public.levels (section_id, name, color, position)
  select section.id, demo_level.name, demo_level.color, demo_level.position
  from public.sections section
  cross join (
    values
      ('Louveteaux', '#5b8c5a', 1),
      ('Éclaireurs', '#3976a8', 2),
      ('Routiers', '#b37b32', 3)
  ) as demo_level(name, color, position)
  where section.name in ('Garçons', 'Filles')
  on conflict (section_id, name) do nothing;

  select profile.id
  into admin_id
  from public.profiles profile
  where profile.role = 'admin'::public.app_role
    and profile.active
  order by profile.created_at, profile.id
  limit 1;

  select profile.id
  into responsable_id
  from public.profiles profile
  where profile.role = 'responsable'::public.app_role
    and profile.active
  order by profile.created_at, profile.id
  limit 1;

  if responsable_id is null then
    delete from public.activity_participants
    where activity_id in (
      '00000000-0000-4000-8000-000000000201',
      '00000000-0000-4000-8000-000000000202',
      '00000000-0000-4000-8000-000000000203',
      '00000000-0000-4000-8000-000000000204'
    )
    or member_id between
      '00000000-0000-4000-8000-000000000101'::uuid
      and '00000000-0000-4000-8000-000000000106'::uuid;

    delete from public.activities
    where id between
      '00000000-0000-4000-8000-000000000201'::uuid
      and '00000000-0000-4000-8000-000000000204'::uuid;

    delete from public.finance_entries
    where id between
      '00000000-0000-4000-8000-000000000301'::uuid
      and '00000000-0000-4000-8000-000000000304'::uuid;

    delete from public.members
    where id between
      '00000000-0000-4000-8000-000000000101'::uuid
      and '00000000-0000-4000-8000-000000000106'::uuid;

    raise notice 'Seeded sections and levels. Create an active Responsable before seeding demo members.';
    return;
  end if;

  if responsable_id is not null then
    insert into public.responsable_levels (profile_id, level_id)
    select responsable_id, level.id
    from public.levels level
    join public.sections section on section.id = level.section_id
    where section.name in ('Garçons', 'Filles')
      and level.name in ('Louveteaux', 'Éclaireurs', 'Routiers')
    on conflict (profile_id, level_id) do nothing;
  end if;

  insert into public.members (
    id,
    full_name,
    birth_date,
    sex,
    guardian_name,
    notes,
    level_id,
    member_kind,
    responsable_id,
    entry_date
  )
  select
    demo.id,
    demo.full_name,
    demo.birth_date,
    demo.sex,
    demo.guardian_name,
    'Donnée fictive pour le développement local.',
    level.id,
    'member',
    responsable_id,
    current_date - demo.entry_days_ago
  from (
    values
      ('00000000-0000-4000-8000-000000000101'::uuid, 'Membre démo 01', date '2015-03-20', 'Garçon', 'Parent fictif 01', 'Garçons', 'Louveteaux', 320),
      ('00000000-0000-4000-8000-000000000102'::uuid, 'Membre démo 02', date '2012-06-11', 'Garçon', 'Parent fictif 02', 'Garçons', 'Éclaireurs', 610),
      ('00000000-0000-4000-8000-000000000103'::uuid, 'Membre démo 03', date '2008-09-04', 'Garçon', 'Parent fictif 03', 'Garçons', 'Routiers', 940),
      ('00000000-0000-4000-8000-000000000104'::uuid, 'Membre démo 04', date '2015-01-15', 'Fille', 'Parent fictif 04', 'Filles', 'Louveteaux', 280),
      ('00000000-0000-4000-8000-000000000105'::uuid, 'Membre démo 05', date '2012-11-08', 'Fille', 'Parent fictif 05', 'Filles', 'Éclaireurs', 570),
      ('00000000-0000-4000-8000-000000000106'::uuid, 'Membre démo 06', date '2008-04-26', 'Fille', 'Parent fictif 06', 'Filles', 'Routiers', 880)
  ) as demo(id, full_name, birth_date, sex, guardian_name, section_name, level_name, entry_days_ago)
  join public.sections section on section.name = demo.section_name
  join public.levels level
    on level.section_id = section.id
    and level.name = demo.level_name
  on conflict (id) do update
  set responsable_id = excluded.responsable_id,
      member_kind = excluded.member_kind
  where public.members.responsable_id is distinct from excluded.responsable_id
     or public.members.member_kind is distinct from excluded.member_kind;

  if admin_id is not null then
    insert into public.activities (
      id, title, starts_on, ends_on, location, description, fee, scope, created_by, created_by_role
    )
    values
      (
        '00000000-0000-4000-8000-000000000201',
        'Sortie nature (démo)',
        current_date + 7,
        current_date + 7,
        'Parc local',
        'Activité fictive pour tester le calendrier et les présences.',
        5000,
        'all'::public.activity_scope,
        admin_id,
        'admin'::public.app_role
      ),
      (
        '00000000-0000-4000-8000-000000000202',
        'Camp des Éclaireurs (démo)',
        current_date + 21,
        current_date + 23,
        'Terrain de camp',
        'Activité fictive ciblée sur les niveaux Éclaireurs.',
        15000,
        'selected'::public.activity_scope,
        admin_id,
        'admin'::public.app_role
      ),
      (
        '00000000-0000-4000-8000-000000000203',
        'Journée de cohésion passée (démo)',
        current_date - 14,
        current_date - 14,
        'Local du groupe',
        'Activité fictive passée pour tester les filtres par période.',
        null,
        'all'::public.activity_scope,
        admin_id,
        'admin'::public.app_role
      )
    on conflict (id) do nothing;

    insert into public.activity_levels (activity_id, level_id)
    select
      '00000000-0000-4000-8000-000000000202'::uuid,
      level.id
    from public.levels level
    where level.name = 'Éclaireurs'
    on conflict (activity_id, level_id) do nothing;

    insert into public.activity_participants (activity_id, member_id, attended)
    values
      ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', true),
      ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000102', true),
      ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000103', false),
      ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000104', true),
      ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000105', false),
      ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000106', true),
      ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000102', true),
      ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000105', false),
      ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000101', true),
      ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000104', true)
    on conflict (activity_id, member_id) do nothing;
  end if;

  if responsable_id is not null then
    insert into public.activities (
      id, title, starts_on, ends_on, location, description, fee, scope, created_by, created_by_role
    )
    values (
      '00000000-0000-4000-8000-000000000204',
      'Préparation des Louveteaux (démo)',
      current_date + 3,
      current_date + 3,
      'Local du groupe',
      'Activité fictive créée par un responsable pour vérifier les accès par niveau.',
      null,
      'own'::public.activity_scope,
      responsable_id,
      'responsable'::public.app_role
    )
    on conflict (id) do nothing;

    insert into public.activity_levels (activity_id, level_id)
    select
      '00000000-0000-4000-8000-000000000204'::uuid,
      level.id
    from public.levels level
    join public.sections section on section.id = level.section_id
    where section.name = 'Garçons'
      and level.name = 'Louveteaux'
    on conflict (activity_id, level_id) do nothing;

    insert into public.activity_participants (activity_id, member_id, attended)
    values ('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000101', true)
    on conflict (activity_id, member_id) do nothing;

    insert into public.finance_entries (
      id, responsable_id, member_id, entry_date, label, category, kind, amount, created_by
    )
    values
      (
        '00000000-0000-4000-8000-000000000301',
        responsable_id,
        null,
        current_date - 14,
        'Cotisation de démonstration',
        'cotisation'::public.entry_category,
        'credit'::public.entry_kind,
        20000,
        responsable_id
      ),
      (
        '00000000-0000-4000-8000-000000000302',
        responsable_id,
        null,
        current_date - 10,
        'Achat de matériel (démo)',
        'autre'::public.entry_category,
        'debit'::public.entry_kind,
        7500,
        responsable_id
      ),
      (
        '00000000-0000-4000-8000-000000000303',
        responsable_id,
        null,
        current_date - 5,
        'Participation à la sortie (démo)',
        'participation'::public.entry_category,
        'credit'::public.entry_kind,
        12000,
        responsable_id
      ),
      (
        '00000000-0000-4000-8000-000000000304',
        responsable_id,
        null,
        current_date - 2,
        'Transport du groupe (démo)',
        'participation'::public.entry_category,
        'debit'::public.entry_kind,
        4000,
        responsable_id
      )
    on conflict (id) do nothing;
  else
    raise notice 'No active Responsable found; finance demo entries and responsable-only activity were skipped.';
  end if;

  raise notice 'Local development demo data is ready.';
end
$seed$;
