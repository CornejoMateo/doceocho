import type { IncomeExpenseEntry } from '@/hooks/income-expense/use-income-expense-tab';
import type { CollectionPaymentEntry } from '@/hooks/collection-payment/use-collection-payment-tab';
import type { PendingExpense } from '@/lib/expenses/expenses';
import { buildTableFromColumns, type ExportTable } from '@/utils/export-columns';
import {
	buildPerceptionColumns,
	collectionPaymentColumns,
	incomeExpenseColumns,
	pendingExpenseColumns,
} from './cash-flow-columns';

/* Pure builders for the cash-flow xlsx exports. Order of `entries` is preserved (on-screen order). */

/** Headers/rows/aligns ready for the xlsx builder, for Ingresos/Gastos. */
export function buildIncomeExpenseXlsxTable(
	entries: IncomeExpenseEntry[],
	partyLabel: string,
	showDueDate = false
): ExportTable {
	const columns = incomeExpenseColumns(partyLabel, buildPerceptionColumns(entries), showDueDate);
	return buildTableFromColumns(entries, columns, 'csv');
}

/** Headers/rows/aligns ready for the xlsx builder, for Gastos > "Pendientes de pago". */
export function buildPendingExpensesXlsxTable(entries: PendingExpense[]): ExportTable {
	return buildTableFromColumns(entries, pendingExpenseColumns(), 'csv');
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
