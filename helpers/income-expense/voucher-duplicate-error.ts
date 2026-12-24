import { isDuplicateNameError } from '@/helpers/shared/resolve-other-entity';

// Partial unique index names from schema-supabase/incomes/incomes.sql and schema-supabase/expenses/expenses.sql.
const VOUCHER_UNIQUE_INDEX_BY_KIND = {
	income: 'incomes_voucher_type_number_unique_idx',
	expense: 'expenses_supplier_voucher_type_number_unique_idx',
} as const;

const VOUCHER_DUPLICATE_MESSAGE_BY_KIND = {
	income: 'Ya existe un ingreso con ese tipo y número de comprobante.',
	expense: 'Ya existe un gasto de este proveedor con ese tipo y número de comprobante.',
} as const;

// Maps the DB 23505 from the voucher-number unique index to a specific Spanish message; null if unrelated.
export function getVoucherDuplicateMessage(error: any, kind: 'income' | 'expense'): string | null {
	return isDuplicateNameError(error, VOUCHER_UNIQUE_INDEX_BY_KIND[kind])
		? VOUCHER_DUPLICATE_MESSAGE_BY_KIND[kind]
		: null;
}
