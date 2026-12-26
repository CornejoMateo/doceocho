// Same two-tier display pattern as clients/suppliers: see .kb/decisions/supplier-display-name-fallback.md
export type ArchitectNameFields = {
	name?: string | null;
	last_name?: string | null;
	business_name?: string | null;
};

function fullName(architect: ArchitectNameFields): string {
	return [architect.last_name, architect.name].filter(Boolean).join(' ').trim();
}

export function getArchitectDisplayName(architect: ArchitectNameFields): string {
	return architect.business_name?.trim() || fullName(architect) || 'Arquitecto sin nombre';
}

export function getArchitectSecondaryName(architect: ArchitectNameFields): string | null {
	if (!architect.business_name?.trim()) return null;
	return fullName(architect) || null;
}

// Single-line format for text-only surfaces: "Razón social (Apellido Nombre)".
export function getArchitectTextFormat(architect: ArchitectNameFields): string {
	const primary = getArchitectDisplayName(architect);
	const secondary = getArchitectSecondaryName(architect);
	return secondary ? `${primary} (${secondary})` : primary;
}

export function getArchitectSearchKeywords(architect: ArchitectNameFields): string[] {
	const nameFirst = [architect.name, architect.last_name].filter(Boolean).join(' ').trim();
	const lastFirst = [architect.last_name, architect.name].filter(Boolean).join(' ').trim();
	const keywords = new Set<string>();
	if (nameFirst) keywords.add(nameFirst);
	if (lastFirst) keywords.add(lastFirst);
	if (architect.business_name?.trim()) keywords.add(architect.business_name.trim());
	return Array.from(keywords);
}

// Strips accents and lowercases, so search is accent- and case-insensitive.
function normalizeSearchText(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
}

export function getArchitectSearchText(architect: ArchitectNameFields): string {
	return [architect.name, architect.last_name, architect.business_name].filter(Boolean).join(' ');
}

export function matchesArchitectSearch(query: string, architect: ArchitectNameFields): boolean {
	const tokens = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return true;
	const haystack = normalizeSearchText(getArchitectSearchText(architect));
	return tokens.every((token) => haystack.includes(token));
}
