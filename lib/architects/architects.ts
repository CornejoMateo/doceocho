import { getSupabaseClient } from '../supabase-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { onlyDigits } from '@/lib/suppliers/validation';

export type Architect = {
	id: number;
	created_at?: string;
	name?: string | null;
	last_name?: string | null;
	business_name?: string | null;
	phone?: string | null;
	email?: string | null;
	locality?: string | null;
	identity_number?: string | null;
	address?: string | null;
};

const TABLE = 'architects';

/** Keeps only digits; empty becomes null. */
function normalizeIdentityNumber(value?: string | null): string | null {
	if (!value) return null;
	return onlyDigits(value) || null;
}

export async function listArchitects(): Promise<{ data: Architect[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select(
			'id, name, last_name, business_name, phone, email, locality, identity_number, address, created_at'
		)
		.order('created_at', { ascending: false });
	return { data, error };
}

export async function getArchitectById(
	id: number
): Promise<{ data: Architect | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select('*').eq('id', id).single();
	return { data, error };
}

export async function createArchitect(
	architect: Omit<Architect, 'id' | 'created_at'>,
	supabaseClient?: SupabaseClient
): Promise<{ data: Architect | null; error: any }> {
	// Razón social is the only required identity field; name/last_name are optional.
	if (!architect.business_name?.trim()) {
		return { data: null, error: { message: 'La razón social es obligatoria' } };
	}
	const supabase = supabaseClient ?? getSupabaseClient();
	const payload = {
		...architect,
		identity_number: normalizeIdentityNumber(architect.identity_number),
		created_at: new Date().toISOString(),
	};
	const { data, error } = await supabase.from(TABLE).insert(payload).select().single();
	return { data, error };
}

export async function updateArchitect(
	id: number,
	changes: Partial<Architect>
): Promise<{ data: Architect | null; error: any }> {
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

// Clients and works keep their architect_id (set to null via the FK's ON DELETE SET NULL);
// no manual cascade needed here, unlike clients (which also owns storage files).
export async function deleteArchitect(id: number): Promise<{ data: null; error: any }> {
	const supabase = getSupabaseClient();
	const { error } = await supabase.from(TABLE).delete().eq('id', id);
	return { data: null, error };
}
