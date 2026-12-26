------ READ-ONLY: lists existing duplicate receipt_number values in the Cobros/Pagos series. ------
------ Does NOT modify any data. Purely informational -- see the note in ------
------ 10-collections-payments-receipt-number-unique.sql about why pre-existing duplicates never ------
------ block that migration or block editing those rows. ------

-- Cobros: combined across public.collections + public.balance_transactions (shared series).
WITH cobros_receipts AS (
  SELECT 'collections' AS source_table, id, receipt_number FROM public.collections
  WHERE receipt_number IS NOT NULL AND trim(receipt_number) <> ''
  UNION ALL
  SELECT 'balance_transactions' AS source_table, id, receipt_number FROM public.balance_transactions
  WHERE receipt_number IS NOT NULL AND trim(receipt_number) <> ''
)
SELECT
  lower(trim(receipt_number)) AS receipt_number_normalized,
  array_agg(source_table || ':' || id ORDER BY source_table, id) AS rows,
  count(*) AS duplicate_count
FROM cobros_receipts
GROUP BY 1
HAVING count(*) > 1
ORDER BY duplicate_count DESC;

-- Pagos: public.payments only.
SELECT
  lower(trim(receipt_number)) AS receipt_number_normalized,
  array_agg(id ORDER BY id) AS payment_ids,
  count(*) AS duplicate_count
FROM public.payments
WHERE receipt_number IS NOT NULL AND trim(receipt_number) <> ''
GROUP BY 1
HAVING count(*) > 1
ORDER BY duplicate_count DESC;
