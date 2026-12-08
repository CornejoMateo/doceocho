/** True when the error is a unique violation on identity_number. */
export function isDuplicateIdentityNumberError(error: any): boolean {
	const msg = typeof error === 'string' ? error : String(error?.message ?? '');
	const details = String(error?.details ?? '');
	const constraint = String(error?.constraint ?? '');
	return [msg, details, constraint].some((v) => v.includes('clients_identity_number'));
}
