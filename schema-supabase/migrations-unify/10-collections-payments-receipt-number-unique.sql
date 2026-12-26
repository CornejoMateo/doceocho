BEGIN;

CREATE OR REPLACE FUNCTION public.check_cobros_receipt_number_unique()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_normalized text;
  v_exists boolean;
BEGIN
  IF NEW.receipt_number IS NULL OR trim(NEW.receipt_number) = '' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.receipt_number IS NOT DISTINCT FROM OLD.receipt_number THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('doceocho_cobros_receipt_number'));

  v_normalized := lower(trim(NEW.receipt_number));

  SELECT EXISTS (
    SELECT 1 FROM public.collections c
    WHERE c.receipt_number IS NOT NULL AND trim(c.receipt_number) <> ''
      AND lower(trim(c.receipt_number)) = v_normalized
      AND (TG_TABLE_NAME <> 'collections' OR c.id <> NEW.id)
    UNION ALL
    SELECT 1 FROM public.balance_transactions b
    WHERE b.receipt_number IS NOT NULL AND trim(b.receipt_number) <> ''
      AND lower(trim(b.receipt_number)) = v_normalized
      AND (TG_TABLE_NAME <> 'balance_transactions' OR b.id <> NEW.id)
  ) INTO v_exists;

  IF v_exists THEN
    RAISE EXCEPTION 'duplicate key value violates unique constraint "cobros_receipt_number_unique"'
      USING ERRCODE = '23505', CONSTRAINT = 'cobros_receipt_number_unique';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_pagos_receipt_number_unique()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_normalized text;
  v_exists boolean;
BEGIN
  IF NEW.receipt_number IS NULL OR trim(NEW.receipt_number) = '' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.receipt_number IS NOT DISTINCT FROM OLD.receipt_number THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('doceocho_pagos_receipt_number'));

  v_normalized := lower(trim(NEW.receipt_number));

  SELECT EXISTS (
    SELECT 1 FROM public.payments p
    WHERE p.receipt_number IS NOT NULL AND trim(p.receipt_number) <> ''
      AND lower(trim(p.receipt_number)) = v_normalized
      AND p.id <> NEW.id
  ) INTO v_exists;

  IF v_exists THEN
    RAISE EXCEPTION 'duplicate key value violates unique constraint "pagos_receipt_number_unique"'
      USING ERRCODE = '23505', CONSTRAINT = 'pagos_receipt_number_unique';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_collections_receipt_number_unique ON public.collections;
CREATE TRIGGER trg_collections_receipt_number_unique
AFTER INSERT OR UPDATE OF receipt_number ON public.collections
FOR EACH ROW
EXECUTE FUNCTION public.check_cobros_receipt_number_unique();

DROP TRIGGER IF EXISTS trg_balance_transactions_receipt_number_unique ON public.balance_transactions;
CREATE TRIGGER trg_balance_transactions_receipt_number_unique
AFTER INSERT OR UPDATE OF receipt_number ON public.balance_transactions
FOR EACH ROW
EXECUTE FUNCTION public.check_cobros_receipt_number_unique();

DROP TRIGGER IF EXISTS trg_payments_receipt_number_unique ON public.payments;
CREATE TRIGGER trg_payments_receipt_number_unique
AFTER INSERT OR UPDATE OF receipt_number ON public.payments
FOR EACH ROW
EXECUTE FUNCTION public.check_pagos_receipt_number_unique();

REVOKE ALL ON FUNCTION public.check_cobros_receipt_number_unique() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_pagos_receipt_number_unique() FROM PUBLIC, anon, authenticated;

COMMIT;

------ Fast "last N" receipt_number lookup for the next-correlative-number suggestion. ------
-- The app only needs recent numbers (increment logic lives in TS, on the single largest trailing
-- digit run among these), so this returns at most the 50 most-recently-created rows per series
-- instead of paginating the whole table. SECURITY INVOKER (the default, made explicit) so RLS on
-- the underlying tables applies to the calling user; EXECUTE revoked from PUBLIC/anon, granted
-- only to authenticated (the app calls these directly via supabase.rpc(), unlike the trigger
-- functions above). If this script hasn't been run yet, the rpc call errors and the app just
-- leaves the receipt_number field empty -- never blocks the form.

BEGIN;

CREATE INDEX IF NOT EXISTS collections_created_at_id_idx ON public.collections (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS balance_transactions_created_at_id_idx ON public.balance_transactions (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS payments_created_at_id_idx ON public.payments (created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION public.get_cobros_last_receipt_numbers()
RETURNS TABLE (receipt_number text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT receipt_number FROM (
    SELECT receipt_number, created_at, id FROM public.collections
    WHERE receipt_number IS NOT NULL AND trim(receipt_number) <> ''
    UNION ALL
    SELECT receipt_number, created_at, id FROM public.balance_transactions
    WHERE receipt_number IS NOT NULL AND trim(receipt_number) <> ''
  ) combined
  ORDER BY created_at DESC, id DESC
  LIMIT 50;
$$;

CREATE OR REPLACE FUNCTION public.get_pagos_last_receipt_numbers()
RETURNS TABLE (receipt_number text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT receipt_number FROM public.payments
  WHERE receipt_number IS NOT NULL AND trim(receipt_number) <> ''
  ORDER BY created_at DESC, id DESC
  LIMIT 50;
$$;

REVOKE ALL ON FUNCTION public.get_cobros_last_receipt_numbers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_cobros_last_receipt_numbers() TO authenticated;

REVOKE ALL ON FUNCTION public.get_pagos_last_receipt_numbers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pagos_last_receipt_numbers() TO authenticated;

COMMIT;
