BEGIN;

ALTER TABLE public.incomes ADD COLUMN IF NOT EXISTS budget_id bigint null;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'incomes_budget_id_fkey'
          AND conrelid = 'public.incomes'::regclass
    ) THEN
        ALTER TABLE public.incomes
          ADD CONSTRAINT incomes_budget_id_fkey
          FOREIGN KEY (budget_id) REFERENCES public.budgets (id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS incomes_budget_id_idx ON public.incomes (budget_id);

COMMIT;

NOTIFY pgrst, 'reload schema';
