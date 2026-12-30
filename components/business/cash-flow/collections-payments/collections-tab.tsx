'use client';

import { toast } from 'sonner';
import { useCollections } from '@/hooks/collections/use-collections';
import { CollectionPaymentTab } from '@/components/business/cash-flow/collections-payments/collection-payment-tab';
import { CollectionPaymentEntry } from '@/hooks/collection-payment/use-collection-payment-tab';
import { downloadCollectionReceipt } from '@/helpers/collections/download-collection-receipt';
import { getIncomeById } from '@/lib/incomes/incomes';

type CollectionsTabProps = {
	categoriesConfig: React.ReactNode;
};

// General collections (source 'general') have no client; the receipt shows "Cliente:" empty for those.
// Client cobros linked to an income (entry.expense_id, reused from the Pagos/Gasto link field)
// load that income first and pass it as the receipt's invoice row; same abort-on-failure pattern
// as Pagos' supplier lookup in payments-tab.tsx.
const handleDownloadCollectionReceipt = async (entry: CollectionPaymentEntry) => {
	const collection = {
		id: entry.id,
		date: entry.date,
		receipt_number: entry.receipt_number,
		amount: entry.amount,
		description: entry.description,
		payment_method_name: entry.payment_method_name ?? '',
		bank_account_name: entry.bank_account_name,
	};
	const clientName = entry.source === 'client' ? entry.party_name : null;

	if (entry.source !== 'client' || !entry.expense_id) {
		await downloadCollectionReceipt({ collection, clientName });
		return;
	}

	try {
		const { data: income, error } = await getIncomeById(entry.expense_id);
		if (error || !income) {
			toast.error('No se pudo cargar la factura del cobro');
			return;
		}
		await downloadCollectionReceipt({
			collection,
			clientName,
			invoice: {
				date: income.date,
				type: income.voucher_type_name || null,
				number: income.voucher_number,
				total: income.total_amount,
			},
		});
	} catch {
		toast.error('No se pudo cargar la factura del cobro');
	}
};

export function CollectionsTab({ categoriesConfig }: CollectionsTabProps) {
	const state = useCollections();
	return (
		<CollectionPaymentTab
			state={state}
			entityLabel="cobro"
			partyLabel="Cliente"
			addLabel="Nuevo cobro"
			emptyLabel="No hay cobros registrados"
			monthlyGridTitle="Cobros por mes"
			categoriesConfig={categoriesConfig}
			exportFilenameBase="cobros"
			onDownloadDocument={handleDownloadCollectionReceipt}
			downloadLabel="Descargar recibo"
			canDownloadDocument={() => true}
		/>
	);
}
