import { getSupabaseClient } from '../supabase-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { onlyDigits } from '@/lib/suppliers/validation';

export type Client = {
	id: number;
	created_at?: string;
	name?: string | null;
	last_name?: string | null;
	phone_number?: string | null;
	locality?: string | null;
	email?: string | null;
	cover?: string | null;
	contact_method?: string | null;
	referred_to?: string | null;
	identity_number?: string | null;
	fiscal_address?: string | null;
	work_address?: string | null;
	business_name?: string | null;
	payer_name?: string | null;
	payer_phone_number?: string | null;
	// "Es cliente de": optional link to the architect that referred/represents this client.
	architect_id?: number | null;
	architects?: {
		name?: string | null;
		last_name?: string | null;
		business_name?: string | null;
	} | null;
};

const TABLE = 'clients';

/** Keeps only digits; empty becomes null. */
function normalizeIdentityNumber(value?: string | null): string | null {
	if (!value) return null;
	return onlyDigits(value) || null;
}

export async function getClientsCount(): Promise<{ data: number; error: any }> {
	const supabase = getSupabaseClient();
	const { count, error } = await supabase.from(TABLE).select('*', { count: 'exact', head: true });
	return { data: count || 0, error };
}

export async function listClients(): Promise<{ data: Client[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select(
			'name, last_name, id, phone_number, locality, email, contact_method, referred_to, identity_number, fiscal_address, work_address, business_name, payer_name, payer_phone_number, architect_id'
		)
		.order('created_at', { ascending: false });
	return { data, error };
}

export async function getClientsByArchitectId(
	architectId: number
): Promise<{ data: Client[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('id, name, last_name, business_name, locality, phone_number, email')
		.eq('architect_id', architectId)
		.order('created_at', { ascending: false });
	return { data, error };
}

export async function getClientById(id: number): Promise<{ data: Client | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('*, architects:architect_id(name, last_name, business_name)')
		.eq('id', id)
		.single();
	return { data, error };
}

export async function createClient(
	client: Omit<Client, 'id' | 'created_at'>,
	supabaseClient?: SupabaseClient
): Promise<{ data: Client | null; error: any }> {
	// Razón social is the only required identity field; name/last_name are optional.
	if (!client.business_name?.trim()) {
		return { data: null, error: { message: 'La razón social es obligatoria' } };
	}
	const supabase = supabaseClient ?? getSupabaseClient();
	const payload = {
		...client,
		created_at: new Date().toISOString(),
	};
	if ('identity_number' in payload) {
		payload.identity_number = normalizeIdentityNumber(payload.identity_number);
	}
	const { data, error } = await supabase.from(TABLE).insert(payload).select().single();
	return { data, error };
}

export async function updateClient(
	id: number,
	changes: Partial<Client>
): Promise<{ data: Client | null; error: any }> {
	// If business_name is part of this update, it can't be cleared out.
	if ('business_name' in changes && !changes.business_name?.trim()) {
		return { data: null, error: { message: 'La razón social es obligatoria' } };
	}
	const supabase = getSupabaseClient();
	const payload = { ...changes };
	if ('identity_number' in payload) {
		payload.identity_number = normalizeIdentityNumber(payload.identity_number);
	}
	const { data, error } = await supabase.from(TABLE).update(payload).eq('id', id).select().single();
	return { data, error };
}

export async function deleteClient(id: number): Promise<{ data: null; error: any }> {
	const supabase = getSupabaseClient();

	// First, delete all files in the client's folder
	try {
		const { data: files, error: listError } = await supabase.storage
			.from('clients')
			.list(String(id));

		if (!listError && files && files.length > 0) {
			const filePaths = files.map((file) => `${String(id)}/${file.name}`);
			await supabase.storage.from('clients').remove(filePaths);
		}
	} catch (err) {
		console.error('Error deleting client folder:', err);
	}

	// Then delete the client record
	const { error } = await supabase.from(TABLE).delete().eq('id', id);
	return { data: null, error };
}

export async function createClientFolder(clientId: number, supabaseClient?: SupabaseClient) {
	const supabase = supabaseClient ?? getSupabaseClient();

	const filePath = `${String(clientId)}/.keep.txt`;

	const blob = new Blob(['Cliente creado correctamente'], {
		type: 'text/plain',
	});

	try {
		const { data, error } = await supabase.storage.from('clients').upload(filePath, blob);

		if (error) {
			console.error('Storage upload error:', error);
		}

		return { data, error };
	} catch (err) {
		return { data: null, error: err };
	}
}

export async function getClientsThisWeek(): Promise<{ data: Client[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const nowArgentina = toZonedTime(new Date(), 'America/Argentina/Buenos_Aires');

	const dayOfWeek = nowArgentina.getDay();
	const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

	const startOfWeekLocal = new Date(nowArgentina);
	startOfWeekLocal.setDate(nowArgentina.getDate() - diffToMonday);
	startOfWeekLocal.setHours(0, 0, 0, 0);

	const startOfWeekUTC = fromZonedTime(startOfWeekLocal, 'America/Argentina/Buenos_Aires');

	const { data, error } = await supabase
		.from(TABLE)
		.select(
			'name, last_name, id, phone_number, locality, email, contact_method, referred_to, identity_number, fiscal_address, work_address, business_name, payer_name, payer_phone_number, created_at'
		)
		.gte('created_at', startOfWeekUTC.toISOString())
		.order('created_at', { ascending: false });

	return { data, error };
}
