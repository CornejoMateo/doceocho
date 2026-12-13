ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS due_date date null;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'expenses_due_date_check'
          AND conrelid = 'public.expenses'::regclass
    ) THEN
        ALTER TABLE public.expenses
          ADD CONSTRAINT expenses_due_date_check
          CHECK (due_date is null or due_date >= date) NOT VALID;
    END IF;
END $$;
ALTER TABLE public.expenses VALIDATE CONSTRAINT expenses_due_date_check;

------ 2. list_supplier_purchases: return due_date (return type change needs DROP first) ------

DROP FUNCTION IF EXISTS public.list_supplier_purchases(bigint, text, date, date, int, int);

CREATE FUNCTION public.list_supplier_purchases(
  p_supplier_id bigint,
  p_status text,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL,
  p_limit int DEFAULT 20,
  p_offset int DEFAULT 0
)
RETURNS TABLE (
  id bigint,
  created_at timestamp with time zone,
  date date,
  voucher_number text,
  voucher_type_id bigint,
  voucher_type_name text,
  work_id bigint,
  work_name text,
  category_id bigint,
  category_name text,
  payment_method_id bigint,
  payment_method_name text,
  bank_account_id bigint,
  bank_account_name text,
  description text,
  net_amount numeric,
  iva_percent numeric,
  iva_amount numeric,
  perceptions jsonb,
  perceptions_amount numeric,
  total_amount numeric,
  due_date date,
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
  v_limit int := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
  v_offset int := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  IF p_status NOT IN ('pending', 'paid') THEN
    RAISE EXCEPTION 'Estado inválido: % (debe ser pending o paid)', p_status;
  END IF;

  RETURN QUERY
  WITH payments_agg AS (
    SELECT pp.expense_id, SUM(pp.amount) AS total_paid
    FROM public.payments pp
    WHERE pp.expense_id IN (
      SELECT ee.id FROM public.expenses ee WHERE ee.supplier_id = p_supplier_id
    )
    GROUP BY pp.expense_id
  ),
  filtered AS (
    SELECT
      e.id,
      e.created_at,
      e.date,
      e.voucher_number,
      e.voucher_type_id,
      e.work_id,
      e.category_id,
      e.payment_method_id,
      e.bank_account_id,
      e.description,
      e.net_amount,
      e.iva_percent,
      e.iva_amount,
      e.perceptions,
      e.perceptions_amount,
      e.total_amount,
      e.due_date,
      COALESCE(pa.total_paid, 0) AS total_paid_ars,
      e.total_amount - COALESCE(pa.total_paid, 0) AS balance_ars
    FROM public.expenses e
    LEFT JOIN payments_agg pa ON pa.expense_id = e.id
    WHERE e.supplier_id = p_supplier_id
      AND (p_from IS NULL OR e.date >= p_from)
      AND (p_to IS NULL OR e.date <= p_to)
      AND (
        (p_status = 'pending' AND e.total_amount - COALESCE(pa.total_paid, 0) > 0)
        OR (p_status = 'paid' AND e.total_amount - COALESCE(pa.total_paid, 0) <= 0)
      )
  )
  SELECT
    f.id,
    f.created_at,
    f.date,
    f.voucher_number,
    f.voucher_type_id,
    vt.name AS voucher_type_name,
    f.work_id,
    w.name AS work_name,
    f.category_id,
    c.name AS category_name,
    f.payment_method_id,
    pm.name AS payment_method_name,
    f.bank_account_id,
    (CASE WHEN ba.id IS NULL THEN NULL ELSE ba.bank || ' - ' || ba.name END) AS bank_account_name,
    f.description,
    f.net_amount,
    f.iva_percent,
    f.iva_amount,
    f.perceptions,
    f.perceptions_amount,
    f.total_amount,
    f.due_date,
    f.total_paid_ars,
    f.balance_ars,
    COUNT(*) OVER() AS total_count
  FROM filtered f
  LEFT JOIN public.voucher_types vt ON vt.id = f.voucher_type_id
  LEFT JOIN public.works w ON w.id = f.work_id
  LEFT JOIN public.cash_flow_categories c ON c.id = f.category_id
  LEFT JOIN public.payment_methods pm ON pm.id = f.payment_method_id
  LEFT JOIN public.bank_accounts ba ON ba.id = f.bank_account_id
  ORDER BY f.date DESC, f.id DESC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.list_supplier_purchases(bigint, text, date, date, int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_supplier_purchases(bigint, text, date, date, int, int) TO authenticated;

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

REVOKE ALL ON FUNCTION public.list_pending_expenses(int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_pending_expenses(int, int) TO authenticated;
