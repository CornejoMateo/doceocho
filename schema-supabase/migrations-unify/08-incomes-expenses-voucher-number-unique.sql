------ Voucher number uniqueness for Ingresos and Gastos (Flujo de Fondos). Safe to run multiple times. ------
-- Before running this: run 08-incomes-expenses-voucher-number-duplicates-check.sql. If it returns any
-- rows, the CREATE UNIQUE INDEX below will fail (and this migration does not touch/delete any data —
-- resolve the duplicates manually first).
--
-- Ingresos: voucher_number unique per voucher_type_id (coalesced, so two "no type" rows with the same
-- number also collide). Rationale: invoices are issued by the company itself, serial-numbered, can't repeat.
--
-- Gastos: voucher_number unique per supplier_id + voucher_type_id (coalesced). Different suppliers may
-- reuse the same number. Expenses without a supplier are not checked.
--
-- Both: comparison is case-insensitive and trimmed (lower(trim(...))); leading zeros/dashes are
-- significant (no numeric normalization). Rows with a null/blank voucher_number are unrestricted.

BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS incomes_voucher_type_number_unique_idx
  ON public.incomes (coalesce(voucher_type_id, -1), lower(trim(voucher_number)))
  WHERE voucher_number IS NOT NULL AND trim(voucher_number) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS expenses_supplier_voucher_type_number_unique_idx
  ON public.expenses (supplier_id, coalesce(voucher_type_id, -1), lower(trim(voucher_number)))
  WHERE supplier_id IS NOT NULL AND voucher_number IS NOT NULL AND trim(voucher_number) <> '';

COMMIT;
