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
