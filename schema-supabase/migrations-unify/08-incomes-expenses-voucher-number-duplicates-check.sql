------ READ-ONLY: lists existing duplicates that would make 08-incomes-expenses-voucher-number-unique.sql ------
------ fail to create its unique indexes. Run this FIRST. Does not modify or delete any data. ------
-- Empty results on both queries means it's safe to run the migration.

-- Ingresos: same voucher_type_id (null treated as its own group) + same voucher_number (trimmed, case-insensitive).
SELECT
  coalesce(voucher_type_id, -1) AS voucher_type_group,
  lower(trim(voucher_number)) AS voucher_number_normalized,
  array_agg(id ORDER BY id) AS income_ids,
  count(*) AS duplicate_count
FROM public.incomes
WHERE voucher_number IS NOT NULL AND trim(voucher_number) <> ''
GROUP BY 1, 2
HAVING count(*) > 1
ORDER BY duplicate_count DESC;

-- Gastos: same supplier_id + same voucher_type_id (null treated as its own group) + same voucher_number.
SELECT
  supplier_id,
  coalesce(voucher_type_id, -1) AS voucher_type_group,
  lower(trim(voucher_number)) AS voucher_number_normalized,
  array_agg(id ORDER BY id) AS expense_ids,
  count(*) AS duplicate_count
FROM public.expenses
WHERE supplier_id IS NOT NULL AND voucher_number IS NOT NULL AND trim(voucher_number) <> ''
GROUP BY 1, 2, 3
HAVING count(*) > 1
ORDER BY duplicate_count DESC;
