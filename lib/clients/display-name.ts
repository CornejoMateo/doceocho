export type ClientNameFields = {
	name?: string | null;
	last_name?: string | null;
	business_name?: string | null;
};

function fullName(client: ClientNameFields): string {
	return [client.last_name, client.name].filter(Boolean).join(' ').trim();
}

export function getClientDisplayName(client: ClientNameFields): string {
	return client.business_name?.trim() || fullName(client) || 'Cliente sin nombre';
}

export function getClientSecondaryName(client: ClientNameFields): string | null {
	if (!client.business_name?.trim()) return null;
	return fullName(client) || null;
}

// Single-line format for text-only surfaces (PDF, Excel, calendar, plain lists): "Razón social (Apellido Nombre)".
export function getClientTextFormat(client: ClientNameFields): string {
	const primary = getClientDisplayName(client);
	const secondary = getClientSecondaryName(client);
	return secondary ? `${primary} (${secondary})` : primary;
}

// Email/WhatsApp greetings address the person ("Nombre Apellido"), but name/last_name are optional:
// fall back to razón social, then to a generic placeholder, when there is no personal name.
export function getClientEmailGreeting(client: ClientNameFields): string {
	const personal = [client.name, client.last_name].filter(Boolean).join(' ').trim();
	return personal || client.business_name?.trim() || 'Cliente';
}

export function getClientSearchKeywords(client: ClientNameFields): string[] {
	const nameFirst = [client.name, client.last_name].filter(Boolean).join(' ').trim();
	const lastFirst = [client.last_name, client.name].filter(Boolean).join(' ').trim();
	const keywords = new Set<string>();
	if (nameFirst) keywords.add(nameFirst);
	if (lastFirst) keywords.add(lastFirst);
	if (client.business_name?.trim()) keywords.add(client.business_name.trim());
	return Array.from(keywords);
}

// Strips accents and lowercases, so search is accent- and case-insensitive.
function normalizeSearchText(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
}

// Single blob of searchable text for a client: both names plus the business name.
export function getClientSearchText(client: ClientNameFields): string {
	return [client.name, client.last_name, client.business_name].filter(Boolean).join(' ');
}

// True when every whitespace-separated token of the query appears in the client's name/business text,
// in any order, accent- and case-insensitive (e.g. "andres gomez" and "gomez andres" both match).
export function matchesClientSearch(query: string, client: ClientNameFields): boolean {
	const tokens = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return true;
	const haystack = normalizeSearchText(getClientSearchText(client));
	return tokens.every((token) => haystack.includes(token));
}
