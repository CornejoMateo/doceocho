import type { IncomeExpenseEntry } from '@/hooks/income-expense/use-income-expense-tab';
import type { CollectionPaymentEntry } from '@/hooks/collection-payment/use-collection-payment-tab';
import type { PendingExpense } from '@/lib/expenses/expenses';
import type { ExportColumn } from '@/utils/export-columns';
import { roundToTwoDecimals } from '@/utils/formats-money';

/** Column definitions for the Cash Flow xlsx exports (Ingresos/Gastos/Cobros/Pagos). xlsx-only: no PDF mode. */

const NO_DATA_LABEL = 'Sin dato';
const PERCEPTION_FALLBACK_LABEL = 'Percepción';

/** Text-only format for a party cell: "Razón social (secundario)", or just the primary line. */
function partyText(
	primary: string | null,
	secondary?: string | null,
	fallback: string = NO_DATA_LABEL
): string {
	if (!primary) return fallback;
	return secondary ? `${primary} (${secondary})` : primary;
}

/** 'YYYY-MM-DD' to a UTC-midnight Date: a real Excel date cell, independent of the browser's timezone. */
function dateOnlyToDate(v: string): Date {
	const [y, m, d] = v.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d));
}

function voucherCell(entry: IncomeExpenseEntry): string {
	return entry.voucher_number
		? `${entry.voucher_type_name} · ${entry.voucher_number}`
		: entry.voucher_type_name;
}

/** Union of perception labels across `entries`, in order of first appearance; unnamed ones share one column. */
function perceptionLabels(entries: IncomeExpenseEntry[]): string[] {
	const seen = new Set<string>();
	for (const entry of entries) {
		for (const p of entry.perceptions ?? []) {
			seen.add(p.name?.trim() || PERCEPTION_FALLBACK_LABEL);
		}
	}
	return Array.from(seen);
}

/** xlsx header for a perception label: "<name> (Percepción)", or just "Percepción" for unnamed/already-named ones. */
function perceptionHeader(label: string): string {
	return label === PERCEPTION_FALLBACK_LABEL ? label : `${label} (${PERCEPTION_FALLBACK_LABEL})`;
}

/** Numeric column for one perception label; sums same-named perceptions on a row, empty cell when absent. */
function perceptionColumn(label: string): ExportColumn<IncomeExpenseEntry> {
	return {
		key: `perception:${label}`,
		label: perceptionHeader(label),
		align: 'right',
		accessor: (entry) => {
			const matching = (entry.perceptions ?? []).filter(
				(p) => (p.name?.trim() || PERCEPTION_FALLBACK_LABEL) === label
			);
			if (matching.length === 0) return '';
			return roundToTwoDecimals(matching.reduce((sum, p) => sum + Number(p.amount || 0), 0));
		},
	};
}

/** Perception columns built fresh from the rows being exported (dynamic, since ExportColumn[] is static). */
export function buildPerceptionColumns(
	entries: IncomeExpenseEntry[]
): ExportColumn<IncomeExpenseEntry>[] {
	return perceptionLabels(entries).map(perceptionColumn);
}

/** Fixed + dynamic (perceptions) columns, in export order, for Ingresos/Gastos. `partyLabel` is "Cliente"/"Proveedor". */
export function incomeExpenseColumns(
	partyLabel: string,
	perceptionColumns: ExportColumn<IncomeExpenseEntry>[],
	showDueDate = false
): ExportColumn<IncomeExpenseEntry>[] {
	return [
		{ key: 'date', label: 'Fecha', align: 'center', accessor: (e) => dateOnlyToDate(e.date) },
		...(showDueDate
			? [
					{
						key: 'dueDate',
						label: 'Vencimiento',
						align: 'center' as const,
						accessor: (e: IncomeExpenseEntry) =>
							e.due_date ? dateOnlyToDate(e.due_date) : NO_DATA_LABEL,
					},
				]
			: []),
		{ key: 'voucher', label: 'Comprobante', align: 'center', accessor: voucherCell },
		{
			key: 'party',
			label: partyLabel,
			align: 'center',
			accessor: (e) => partyText(e.party_name, e.party_secondary_name),
		},
		{
			key: 'work',
			label: 'Obra',
			align: 'center',
			accessor: (e) => e.work_name || NO_DATA_LABEL,
		},
		{ key: 'category', label: 'Categoría', align: 'center', accessor: (e) => e.category_name },
		{
			key: 'description',
			label: 'Detalle',
			align: 'left',
			accessor: (e) => e.description || NO_DATA_LABEL,
		},
		{ key: 'net', label: 'Neto', align: 'right', accessor: (e) => e.net_amount },
		{ key: 'iva', label: 'IVA', align: 'right', accessor: (e) => e.iva_amount },
		...perceptionColumns,
		{
			key: 'paymentMethod',
			label: 'Medio de pago',
			align: 'center',
			accessor: (e) => e.payment_method_name || NO_DATA_LABEL,
		},
		{
			key: 'bankAccount',
			label: 'Cuenta bancaria',
			align: 'center',
			accessor: (e) => e.bank_account_name || NO_DATA_LABEL,
		},
		{ key: 'total', label: 'Total', align: 'right', accessor: (e) => e.total_amount },
	];
}

function detailCell(entry: CollectionPaymentEntry): string {
	const base = entry.description?.trim() || NO_DATA_LABEL;
	return entry.expense_id && entry.expense_label ? `${base} (Gasto: ${entry.expense_label})` : base;
}

/** Fixed columns, in export order, for Cobros/Pagos. No perceptions: the entity type doesn't carry them. */
export function collectionPaymentColumns(
	partyLabel: string,
	hideParty: boolean
): ExportColumn<CollectionPaymentEntry>[] {
	return [
		{ key: 'date', label: 'Fecha', align: 'center', accessor: (e) => dateOnlyToDate(e.date) },
		{
			key: 'voucher',
			label: 'Comprobante',
			align: 'center',
			accessor: (e) => e.receipt_number || NO_DATA_LABEL,
		},
		...(hideParty
			? []
			: [
					{
						key: 'party',
						label: partyLabel,
						align: 'center' as const,
						accessor: (e: CollectionPaymentEntry) =>
							partyText(e.party_name, e.party_secondary_name),
					},
				]),
		{
			key: 'work',
			label: 'Obra',
			align: 'center',
			accessor: (e) => e.work_name || NO_DATA_LABEL,
		},
		{
			key: 'category',
			label: 'Categoría',
			align: 'center',
			accessor: (e) => e.category_name || NO_DATA_LABEL,
		},
		{ key: 'description', label: 'Detalle', align: 'left', accessor: detailCell },
		{
			key: 'paymentMethod',
			label: 'Medio de pago',
			align: 'center',
			accessor: (e) => e.payment_method_name || NO_DATA_LABEL,
		},
		{
			key: 'bankAccount',
			label: 'Cuenta bancaria',
			align: 'center',
			accessor: (e) => e.bank_account_name || NO_DATA_LABEL,
		},
		{ key: 'amount', label: 'Monto', align: 'right', accessor: (e) => e.amount },
	];
}

function pendingExpenseVoucherCell(entry: PendingExpense): string {
	if (!entry.voucher_number) return entry.voucher_type_name || NO_DATA_LABEL;
	return entry.voucher_type_name
		? `${entry.voucher_type_name} · ${entry.voucher_number}`
		: entry.voucher_number;
}

/** Fixed columns, in export order, for Gastos > "Pendientes de pago" (flat, un-grouped). */
export function pendingExpenseColumns(): ExportColumn<PendingExpense>[] {
	return [
		{
			key: 'supplier',
			label: 'Proveedor',
			align: 'center',
			accessor: (e) => partyText(e.supplier_name, e.supplier_secondary_name, 'Sin proveedor'),
		},
		{
			key: 'date',
			label: 'Fecha comprobante',
			align: 'center',
			accessor: (e) => dateOnlyToDate(e.date),
		},
		{
			key: 'voucher',
			label: 'N° comprobante',
			align: 'center',
			accessor: pendingExpenseVoucherCell,
		},
		{
			key: 'dueDate',
			label: 'Vencimiento',
			align: 'center',
			accessor: (e) => (e.due_date ? dateOnlyToDate(e.due_date) : NO_DATA_LABEL),
		},
		{ key: 'amount', label: 'Importe', align: 'right', accessor: (e) => e.total_amount },
		{ key: 'balance', label: 'Saldo pendiente', align: 'right', accessor: (e) => e.balance_ars },
	];
}
