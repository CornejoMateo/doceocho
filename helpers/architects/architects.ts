/** True when the error is a unique violation on identity_number. */
export function isDuplicateArchitectIdentityNumberError(error: any): boolean {
	const msg = typeof error === 'string' ? error : String(error?.message ?? '');
	const details = String(error?.details ?? '');
	const constraint = String(error?.constraint ?? '');
	return [msg, details, constraint].some((v) => v.includes('architects_identity_number'));
}

/**
 * Clients and works that depend on this architect, used to add a client-side hint before deleting.
 * `null` counts mean "failed to load" and must be reported honestly, not treated as zero.
 */
export function describeArchitectDeleteImpact(
	clientCount: number | null,
	workCount: number | null
): string | null {
	if (clientCount === null || workCount === null) {
		return 'No se pudo verificar cuántos clientes y obras usan este arquitecto. Revisá antes de eliminar.';
	}
	if (clientCount <= 0 && workCount <= 0) return null;
	const parts: string[] = [];
	if (clientCount > 0) parts.push(`${clientCount} cliente(s)`);
	if (workCount > 0) parts.push(`${workCount} obra(s)`);
	return `${parts.join(' y ')} quedarán sin arquitecto asignado.`;
}
