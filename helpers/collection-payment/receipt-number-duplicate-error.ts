import { isDuplicateNameError } from '@/helpers/shared/resolve-other-entity';

// Stable constraint names raised by the triggers in
// schema-supabase/migrations-unify/10-collections-payments-receipt-number-unique.sql.
const RECEIPT_NUMBER_UNIQUE_CONSTRAINT_BY_KIND = {
	collection: 'cobros_receipt_number_unique',
	payment: 'pagos_receipt_number_unique',
} as const;

const RECEIPT_NUMBER_DUPLICATE_MESSAGE_BY_KIND = {
	collection: 'Ya existe un cobro con ese número de comprobante.',
	payment: 'Ya existe un pago con ese número de comprobante.',
} as const;

// Maps the DB 23505 from the receipt-number uniqueness trigger to a specific Spanish message; null if unrelated.
export function getReceiptNumberDuplicateMessage(
	error: any,
	kind: 'collection' | 'payment'
): string | null {
	return isDuplicateNameError(error, RECEIPT_NUMBER_UNIQUE_CONSTRAINT_BY_KIND[kind])
		? RECEIPT_NUMBER_DUPLICATE_MESSAGE_BY_KIND[kind]
		: null;
}
