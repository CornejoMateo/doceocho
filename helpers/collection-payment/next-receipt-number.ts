import { getNextReceiptNumber } from '@/helpers/shared/next-receipt-number';
import {
	getCobrosLastReceiptNumbers,
	getPagosLastReceiptNumbers,
} from '@/lib/collection-payment/receipt-numbers';

// Cobros: collections + balance_transactions share one correlative series (see KB decision
// voucher-numbers-unique-flujo-fondos), looked up via a DB function limited to the last 50 rows
// combined -- plenty for the increment logic below, and much faster than paginating the table.
// On any fetch error (e.g. the migration hasn't been run yet), returns null so the field is just
// left empty/editable rather than blocking the form.
export async function getNextCobrosReceiptNumber(): Promise<string | null> {
	const { data, error } = await getCobrosLastReceiptNumbers();
	if (error) return null;
	return getNextReceiptNumber(data ?? [], { sequenceDigits: 8 });
}

// Pagos: public.payments has its own correlative series, same "last 50" lookup.
export async function getNextPagosReceiptNumber(): Promise<string | null> {
	const { data, error } = await getPagosLastReceiptNumbers();
	if (error) return null;
	return getNextReceiptNumber(data ?? [], { sequenceDigits: 10 });
}
