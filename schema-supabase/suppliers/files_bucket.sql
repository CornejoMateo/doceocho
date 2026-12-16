-- Run order: after schema-supabase/users/user-views.sql and schema-supabase/users/user-edits.sql
-- (the policies below call public.can_view / public.can_edit_any / public.view_allowed / public.edit_allowed, defined there).

INSERT INTO storage.buckets (id, name, public)
VALUES ('suppliers-files', 'suppliers-files', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Suppliers files bucket select" ON storage.objects;
CREATE POLICY "Suppliers files bucket select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'suppliers-files'
    AND EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND u.role = 'Admin'
    )
);

DROP POLICY IF EXISTS "Suppliers files bucket insert" ON storage.objects;
CREATE POLICY "Suppliers files bucket insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'suppliers-files'
    AND EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND u.role = 'Admin'
    )
);

DROP POLICY IF EXISTS "Suppliers files bucket update" ON storage.objects;
CREATE POLICY "Suppliers files bucket update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'suppliers-files'
    AND EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND u.role = 'Admin'
    )
);

DROP POLICY IF EXISTS "Suppliers files bucket delete" ON storage.objects;
CREATE POLICY "Suppliers files bucket delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'suppliers-files'
    AND EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.uid_user = auth.uid()
            AND u.role = 'Admin'
    )
);

------ CASH-FLOW ATTACHMENTS (expenses/incomes/payments files) ------

DROP POLICY IF EXISTS "Suppliers files bucket select by view" ON storage.objects;
CREATE POLICY "Suppliers files bucket select by view"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'suppliers-files'
    AND public.can_view('cash-flow')
);

DROP POLICY IF EXISTS "Suppliers files bucket insert by edit" ON storage.objects;
CREATE POLICY "Suppliers files bucket insert by edit"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'suppliers-files'
    AND public.can_edit_any(array['cash-flow'])
);

DROP POLICY IF EXISTS "Suppliers files bucket update by edit" ON storage.objects;
CREATE POLICY "Suppliers files bucket update by edit"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'suppliers-files'
    AND public.can_edit_any(array['cash-flow'])
);

DROP POLICY IF EXISTS "Suppliers files bucket delete by edit" ON storage.objects;
CREATE POLICY "Suppliers files bucket delete by edit"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'suppliers-files'
    AND public.can_edit_any(array['cash-flow'])
);

------ CASH-FLOW ATTACHMENTS: PER-USER RESTRICTIVE GATE (mirrors files_expenses restrict in user-edits.sql) ------
-- RESTRICTIVE policies on storage.objects apply to EVERY row check on this table, for ALL buckets
-- (Postgres ANDs all RESTRICTIVE policies together, regardless of bucket). The "bucket_id <> 'suppliers-files' OR ..."
-- guard makes each policy a no-op (always true) for any other bucket's rows, so no other bucket's access changes.
-- view_allowed/edit_allowed return true for non-customized users and Superadmin, so only customized users are restricted.

DROP POLICY IF EXISTS "Suppliers files bucket restrict select by view" ON storage.objects;
CREATE POLICY "Suppliers files bucket restrict select by view"
ON storage.objects
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
    bucket_id <> 'suppliers-files'
    OR public.view_allowed(array['cash-flow'])
);

DROP POLICY IF EXISTS "Suppliers files bucket restrict insert by edit" ON storage.objects;
CREATE POLICY "Suppliers files bucket restrict insert by edit"
ON storage.objects
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id <> 'suppliers-files'
    OR public.edit_allowed(array['cash-flow'])
);

DROP POLICY IF EXISTS "Suppliers files bucket restrict update by edit" ON storage.objects;
CREATE POLICY "Suppliers files bucket restrict update by edit"
ON storage.objects
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
    bucket_id <> 'suppliers-files'
    OR public.edit_allowed(array['cash-flow'])
)
WITH CHECK (
    bucket_id <> 'suppliers-files'
    OR public.edit_allowed(array['cash-flow'])
);

DROP POLICY IF EXISTS "Suppliers files bucket restrict delete by edit" ON storage.objects;
CREATE POLICY "Suppliers files bucket restrict delete by edit"
ON storage.objects
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (
    bucket_id <> 'suppliers-files'
    OR public.edit_allowed(array['cash-flow'])
);
