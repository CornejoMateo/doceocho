import type { IncomeExpenseEntry } from '@/hooks/income-expense/use-income-expense-tab';
import type { CollectionPaymentEntry } from '@/hooks/collection-payment/use-collection-payment-tab';
import { buildTableFromColumns, type ExportTable } from '@/utils/export-columns';
import {
	buildPerceptionColumns,
	collectionPaymentColumns,
	incomeExpenseColumns,
} from './cash-flow-columns';

/* Pure builders for the cash-flow xlsx exports. Order of `entries` is preserved (on-screen order). */

/** Headers/rows/aligns ready for the xlsx builder, for Ingresos/Gastos. */
export function buildIncomeExpenseXlsxTable(
	entries: IncomeExpenseEntry[],
	partyLabel: string
): ExportTable {
	const columns = incomeExpenseColumns(partyLabel, buildPerceptionColumns(entries));
	return buildTableFromColumns(entries, columns, 'csv');
}

/** Headers/rows/aligns ready for the xlsx builder, for Cobros/Pagos. */
export function buildCollectionPaymentXlsxTable(
	entries: CollectionPaymentEntry[],
	partyLabel: string,
	hideParty: boolean
): ExportTable {
	const columns = collectionPaymentColumns(partyLabel, hideParty);
	return buildTableFromColumns(entries, columns, 'csv');
}
