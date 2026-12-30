import { toast } from 'sonner';
import type { CollectionWithDetails } from '@/lib/collections/collections';
import { getCompanySettings } from '@/lib/company-settings/company-settings';
import { generateCollectionReceiptPDF } from '@/helpers/collections/generate-collection-receipt-pdf';

type CollectionReceiptInvoice = {
	date: string;
	type: string | null;
	number: string | null;
	total: number;
};

type DownloadCollectionReceiptArgs = {
	collection: Pick<
		CollectionWithDetails,
		| 'id'
		| 'date'
		| 'receipt_number'
		| 'amount'
		| 'description'
		| 'payment_method_name'
		| 'bank_account_name'
	>;
	clientName: string | null;
	// Not wired yet; a later feature will pass the linked invoice here.
	invoice?: CollectionReceiptInvoice | null;
};

// Loads the company data (falls back to null/warns if missing) and downloads the collection receipt.
export async function downloadCollectionReceipt({
	collection,
	clientName,
	invoice = null,
}: DownloadCollectionReceiptArgs): Promise<void> {
	try {
		const { data, error } = await getCompanySettings();
		if (error) {
			toast.error('No se pudieron cargar los datos de la empresa');
		} else if (!data?.business_name) {
			toast.warning('Completá los datos de la empresa en Configuración y usuarios > Empresa');
		}
		await generateCollectionReceiptPDF({
			collection,
			clientName,
			invoice,
			company: error ? null : data,
		});
	} catch {
		toast.error('No se pudo generar el recibo');
	}
}
