'use client';

import { toast } from 'sonner';
import { usePayments } from '@/hooks/payments/use-payments';
import { CollectionPaymentTab } from '@/components/business/cash-flow/collections-payments/collection-payment-tab';
import { CollectionPaymentEntry } from '@/hooks/collection-payment/use-collection-payment-tab';
import { getExpenseById, type ExpenseWithDetails } from '@/lib/expenses/expenses';
import { getSupplierById } from '@/lib/suppliers/suppliers';
import type { PaymentWithDetails } from '@/lib/payments/payments';
import type { SupplierExpenseListItem } from '@/lib/suppliers/supplier-expenses';
import { downloadPaymentOrder } from '@/helpers/payments/download-payment-order';

type PaymentsTabProps = {
	categoriesConfig: React.ReactNode;
};

// Builds the PaymentWithDetails the PDF needs out of the generic entry + its linked expense (if any).
function toPaymentWithDetails(
	entry: CollectionPaymentEntry,
	expense: ExpenseWithDetails | null
): PaymentWithDetails {
	return {
		id: entry.id,
		created_at: entry.created_at ?? '',
		date: entry.date,
		receipt_number: entry.receipt_number,
		work_id: entry.work_id,
		category_id: entry.category_id,
		kind: 'payment',
		description: entry.description,
		amount: entry.amount,
		payment_method_id: entry.payment_method_id,
		bank_account_id: entry.bank_account_id,
		expense_id: entry.expense_id ?? null,
		work_name: entry.work_name,
		category_name: entry.category_name,
		payment_method_name: entry.payment_method_name ?? '',
		bank_account_name: entry.bank_account_name,
		expense_date: expense?.date ?? null,
		expense_voucher_number: expense?.voucher_number ?? null,
		expense_description: expense?.description ?? null,
		expense_total_amount: expense?.total_amount ?? null,
	};
}

// Adapts the general "expenses" row to the shape the PDF expects (same one used for supplier purchases).
function toSupplierExpenseListItem(expense: ExpenseWithDetails): SupplierExpenseListItem {
	return {
		id: expense.id,
		created_at: expense.created_at,
		date: expense.date,
		voucher_number: expense.voucher_number,
		voucher_type_id: expense.voucher_type_id,
		voucher_type_name: expense.voucher_type_name,
		work_id: expense.work_id,
		work_name: expense.work_name,
		category_id: expense.category_id,
		category_name: expense.category_name,
		payment_method_id: expense.payment_method_id,
		payment_method_name: expense.payment_method_name,
		bank_account_id: expense.bank_account_id,
		bank_account_name: expense.bank_account_name,
		description: expense.description,
		net_amount: expense.net_amount,
		iva_percent: expense.iva_percent,
		iva_amount: expense.iva_amount,
		perceptions: expense.perceptions,
		perceptions_amount: expense.perceptions_amount,
		total_amount: expense.total_amount,
		due_date: expense.due_date,
		iva_month: expense.iva_month,
		// Not tracked on the general expenses route; unused by the PDF.
		totalPaidArs: 0,
		balanceArs: 0,
	};
}

export function PaymentsTab({ categoriesConfig }: PaymentsTabProps) {
	const state = usePayments();

	// Pagos (unlike Compras de proveedores) isn't supplier-scoped: the supplier only comes through
	// the linked "gasto" (expenses.supplier_id), so it has to be fetched before generating the PDF.
	const handleDownloadPaymentOrder = async (entry: CollectionPaymentEntry) => {
		if (!entry.expense_id) {
			toast.error('No se encontró el proveedor del pago');
			return;
		}
		try {
			const { data: expense, error: expenseError } = await getExpenseById(entry.expense_id);
			if (expenseError) {
				toast.error('No se pudo cargar la información del pago, reintentá');
				return;
			}
			if (!expense?.supplier_id) {
				toast.error('No se encontró el proveedor del pago');
				return;
			}
			const { data: supplier, error: supplierError } = await getSupplierById(expense.supplier_id);
			if (supplierError) {
				toast.error('No se pudo cargar la información del pago, reintentá');
				return;
			}
			if (!supplier) {
				toast.error('No se encontró el proveedor del pago');
				return;
			}
			await downloadPaymentOrder({
				payment: toPaymentWithDetails(entry, expense),
				purchase: toSupplierExpenseListItem(expense),
				supplier,
			});
		} catch {
			toast.error('No se pudo generar la orden de pago');
		}
	};

	return (
		<CollectionPaymentTab
			state={state}
			entityLabel="pago"
			partyLabel="Proveedor"
			addLabel="Nuevo pago"
			emptyLabel="No hay pagos registrados"
			monthlyGridTitle="Pagos por mes"
			categoriesConfig={categoriesConfig}
			attachmentsKind="payment"
			exportFilenameBase="pagos"
			onDownloadDocument={handleDownloadPaymentOrder}
			downloadLabel="Descargar orden de pago"
			canDownloadDocument={(entry) => entry.expense_id != null}
		/>
	);
}
