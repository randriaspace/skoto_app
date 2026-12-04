DROP POLICY IF EXISTS members_select ON public.members;
CREATE POLICY members_select
  ON public.members
  FOR SELECT
  TO authenticated
  USING (
    (SELECT is_admin())
    OR (
      (SELECT is_active_user())
      AND member_kind = 'member'
      AND responsable_id = (SELECT auth.uid())
    )
  );
