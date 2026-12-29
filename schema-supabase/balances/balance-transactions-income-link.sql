ALTER TABLE public.balance_transactions ADD COLUMN IF NOT EXISTS income_id bigint null;

CREATE INDEX IF NOT EXISTS balance_transactions_income_id_idx ON public.balance_transactions (income_id);

BEGIN;

ALTER TABLE public.balance_transactions DROP CONSTRAINT IF EXISTS balance_transactions_income_id_fkey;
ALTER TABLE public.balance_transactions
  ADD CONSTRAINT balance_transactions_income_id_fkey
  FOREIGN KEY (income_id) REFERENCES public.incomes (id) ON DELETE SET NULL NOT VALID;

COMMIT;

ALTER TABLE public.balance_transactions VALIDATE CONSTRAINT balance_transactions_income_id_fkey;
