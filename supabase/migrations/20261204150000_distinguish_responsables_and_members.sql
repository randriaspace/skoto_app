ALTER TABLE public.members
  ADD COLUMN member_kind text NOT NULL DEFAULT 'member',
  ADD COLUMN email text,
  ADD COLUMN profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ALTER COLUMN responsable_id DROP NOT NULL;

ALTER TABLE public.members
  ADD CONSTRAINT members_member_kind_check
    CHECK (member_kind IN ('responsable', 'member')),
  ADD CONSTRAINT members_profile_owner_check
    CHECK (
      (
        member_kind = 'member'
        AND profile_id IS NULL
        AND responsable_id IS NOT NULL
      )
      OR (
        member_kind = 'responsable'
        AND (
          (profile_id IS NULL AND responsable_id IS NULL)
          OR (profile_id IS NOT NULL AND responsable_id = profile_id)
        )
      )
    );

CREATE UNIQUE INDEX members_profile_id_unique_idx
  ON public.members (profile_id)
  WHERE profile_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_responsable_member_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  linked_role public.app_role;
BEGIN
  IF NEW.member_kind = 'responsable' AND NEW.profile_id IS NOT NULL THEN
    SELECT role
    INTO linked_role
    FROM public.profiles
    WHERE id = NEW.profile_id;

    IF linked_role IS DISTINCT FROM 'responsable'::public.app_role THEN
      RAISE EXCEPTION 'A Responsable roster entry must be linked to a Responsable profile.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER members_enforce_responsable_profile
  BEFORE INSERT OR UPDATE OF member_kind, profile_id
  ON public.members
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_responsable_member_profile();

CREATE OR REPLACE FUNCTION public.prevent_linked_responsable_demotion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
    AND NEW.role <> 'responsable'::public.app_role
    AND EXISTS (
      SELECT 1
      FROM public.members
      WHERE profile_id = OLD.id
        AND member_kind = 'responsable'
    )
  THEN
    RAISE EXCEPTION 'Unlink the Responsable roster entry before changing this profile role.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_prevent_linked_responsable_demotion
  BEFORE UPDATE OF role
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_linked_responsable_demotion();

DROP POLICY IF EXISTS members_insert ON public.members;
CREATE POLICY members_insert
  ON public.members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT is_admin())
    OR (
      (SELECT is_active_user())
      AND member_kind = 'member'
      AND profile_id IS NULL
      AND responsable_id = (SELECT auth.uid())
      AND (SELECT has_responsable_level(level_id))
    )
  );

DROP POLICY IF EXISTS members_select ON public.members;
CREATE POLICY members_select
  ON public.members
  FOR SELECT
  TO authenticated
  USING (
    (SELECT is_admin())
    OR (
      (SELECT is_active_user())
      AND (
        responsable_id = (SELECT auth.uid())
        OR profile_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS members_update ON public.members;
CREATE POLICY members_update
  ON public.members
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT is_admin())
    OR (
      (SELECT is_active_user())
      AND member_kind = 'member'
      AND profile_id IS NULL
      AND responsable_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT is_admin())
    OR (
      (SELECT is_active_user())
      AND member_kind = 'member'
      AND profile_id IS NULL
      AND responsable_id = (SELECT auth.uid())
      AND (SELECT has_responsable_level(level_id))
    )
  );
