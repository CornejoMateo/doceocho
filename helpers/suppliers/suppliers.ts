import { normalizeMoney } from '@/utils/formats-money';
import { PurchaseStatus } from '@/constants/suppliers/suppliers';

/** True when the error is a unique violation on the tax_id index. */
export function isDuplicateTaxIdError(error: any): boolean {
	const msg = String(error?.message ?? '');
	const details = String(error?.details ?? '');
	const constraint = String(error?.constraint ?? '');
	return [msg, details, constraint].some((v) => v.includes('suppliers_tax_id_unique_idx'));
}

/** True when save_supplier_with_locations()/supplier_locations don't exist yet (migration 09 not run). */
export function isMissingLocationsMigrationError(error: any): boolean {
	const code = String(error?.code ?? '');
	const msg = String(error?.message ?? '');
	if (code === 'PGRST202' || code === '42883' || code === '42P01') return true;
	return msg.includes('save_supplier_with_locations') || msg.includes('supplier_locations');
}

/**
 * True only for "the supplier_locations table/relationship doesn't exist" errors from a
 * select embed (migration 09 not run): PostgREST's relationship-not-found/table-not-found
 * codes, or 42P01 (undefined table). Deliberately narrow — other errors (permission denied,
 * network failures, etc.) must NOT be swallowed into the legacy-columns fallback in
 * listSuppliers(), or a real failure would look like "this supplier just has no locations".
 */
export function isMissingSupplierLocationsRelationError(error: any): boolean {
	const code = String(error?.code ?? '');
	if (code === 'PGRST200' || code === 'PGRST205' || code === '42P01') return true;
	const msg = String(error?.message ?? '').toLowerCase();
	return (
		msg.includes('supplier_locations') &&
		(msg.includes('relationship') || msg.includes('schema cache') || msg.includes('does not exist'))
	);
}

export function purchaseStatus(purchase: {
	balanceArs: number;
	totalPaidArs: number;
}): PurchaseStatus {
	const balance = normalizeMoney(purchase.balanceArs);
	if (balance < 0) return 'a-favor';
	if (balance === 0) return 'pagada';
	if (purchase.totalPaidArs > 0) return 'parcial';
	return 'pendiente';
}
