------ Add supplier_secondary_name to list_pending_expenses(), for the client/supplier two-line display. ------
-- Changing a RETURNS TABLE column set requires DROP before CREATE (Postgres does not allow
-- CREATE OR REPLACE to add/remove/reorder output columns). Run this once in the Supabase SQL editor.
-- Safe to run multiple times. The app degrades gracefully if this hasn't been applied yet:
-- lib/expenses/expenses.ts reads supplier_secondary_name as `row.supplier_secondary_name ?? null`.

BEGIN;

DROP FUNCTION IF EXISTS public.list_pending_expenses(int, int);

CREATE OR REPLACE FUNCTION public.list_pending_expenses(
  p_limit int DEFAULT 1000,
  p_offset int DEFAULT 0
)
RETURNS TABLE (
  id bigint,
  date date,
  voucher_number text,
  voucher_type_id bigint,
  voucher_type_name text,
  due_date date,
  work_id bigint,
  work_name text,
  supplier_id bigint,
  supplier_name text,
  supplier_secondary_name text,
  category_id bigint,
  category_name text,
  total_amount numeric,
  total_paid_ars numeric,
  balance_ars numeric,
  total_count bigint
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
STABLE
AS $$
DECLARE
  v_limit int := LEAST(GREATEST(COALESCE(p_limit, 1000), 1), 1000);
  v_offset int := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  RETURN QUERY
  WITH payments_agg AS (
    SELECT pp.expense_id, SUM(pp.amount) AS total_paid
    FROM public.payments pp
    WHERE pp.expense_id IS NOT NULL
    GROUP BY pp.expense_id
  ),
  pending AS (
    SELECT
      e.id,
      e.date,
      e.voucher_number,
      e.voucher_type_id,
      e.due_date,
      e.work_id,
      e.supplier_id,
      e.category_id,
      e.total_amount,
      COALESCE(pa.total_paid, 0) AS total_paid_ars,
      e.total_amount - COALESCE(pa.total_paid, 0) AS balance_ars
    FROM public.expenses e
    LEFT JOIN payments_agg pa ON pa.expense_id = e.id
    WHERE e.total_amount - COALESCE(pa.total_paid, 0) > 0
  )
  SELECT
    p.id,
    p.date,
    p.voucher_number,
    p.voucher_type_id,
    vt.name AS voucher_type_name,
    p.due_date,
    p.work_id,
    w.name AS work_name,
    p.supplier_id,
    (CASE WHEN s.id IS NULL THEN NULL ELSE COALESCE(NULLIF(TRIM(s.business_name), ''), s.name) END) AS supplier_name,
    -- Secondary line: supplier's own name, only when business_name is the primary line above.
    (CASE WHEN s.id IS NULL OR NULLIF(TRIM(s.business_name), '') IS NULL THEN NULL ELSE s.name END) AS supplier_secondary_name,
    p.category_id,
    c.name AS category_name,
    p.total_amount,
    p.total_paid_ars,
    p.balance_ars,
    COUNT(*) OVER() AS total_count
  FROM pending p
  LEFT JOIN public.voucher_types vt ON vt.id = p.voucher_type_id
  LEFT JOIN public.works w ON w.id = p.work_id
  LEFT JOIN public.suppliers s ON s.id = p.supplier_id
  LEFT JOIN public.cash_flow_categories c ON c.id = p.category_id
  ORDER BY p.date DESC, p.id DESC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

-- Preserve the original grants (same signature, so these still apply as-is).
REVOKE ALL ON FUNCTION public.list_pending_expenses(int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_pending_expenses(int, int) TO authenticated;

COMMIT;
