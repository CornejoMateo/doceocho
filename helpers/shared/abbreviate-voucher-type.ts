// Shortens a voucher type name to its usual 2-letter abbreviation for PDF cells (receipt "Tipo", payment order "Clase").

function normalize(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '');
}

export function abbreviateVoucherType(name: string | null | undefined): string {
	if (!name) return '';
	const trimmed = name.trim();
	if (!trimmed) return '';
	const normalized = normalize(trimmed);

	const facturaMatch = normalized.match(/^factura\s+([abce])(\s|$)/);
	if (facturaMatch) return `F${facturaMatch[1].toUpperCase()}`;

	if (normalized.startsWith('nota de credito')) return 'NC';
	if (normalized.startsWith('nota de debito')) return 'ND';

	return trimmed;
}
