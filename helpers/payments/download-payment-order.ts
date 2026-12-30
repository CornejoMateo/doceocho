import { toast } from 'sonner';
import type { PaymentWithDetails } from '@/lib/payments/payments';
import type { SupplierExpenseListItem } from '@/lib/suppliers/supplier-expenses';
import type { Supplier } from '@/lib/suppliers/suppliers';
import { getCompanySettings } from '@/lib/company-settings/company-settings';
import { generatePaymentOrderPDF } from '@/helpers/payments/generate-payment-order-pdf';

type DownloadPaymentOrderArgs = {
	payment: PaymentWithDetails;
	purchase: SupplierExpenseListItem | null;
	supplier: Supplier;
};

// Loads the company data (falls back to null/warns if missing) and downloads the payment order.
export async function downloadPaymentOrder({
	payment,
	purchase,
	supplier,
}: DownloadPaymentOrderArgs): Promise<void> {
	try {
		const { data, error } = await getCompanySettings();
		if (error) {
			toast.error('No se pudieron cargar los datos de la empresa');
		} else if (!data?.business_name) {
			toast.warning('Completá los datos de la empresa en Configuración y usuarios > Empresa');
		}
		await generatePaymentOrderPDF({ payment, purchase, supplier, company: error ? null : data });
	} catch {
		toast.error('No se pudo generar la orden de pago');
	}
}
