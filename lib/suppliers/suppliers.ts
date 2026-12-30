import { getSupabaseClient } from '../supabase-client';
import { isMissingSupplierLocationsRelationError } from '@/helpers/suppliers/suppliers';
import { getSupplierDisplayName } from '@/lib/suppliers/display-name';

export type SupplierLocation = {
	id: number;
	created_at: string;
	supplier_id: number;
	name: string | null;
	address: string | null;
	locality: string | null;
	province: string | null;
};

export type Supplier = {
	id: number;
	created_at: string;
	name: string;
	business_name: string | null;
	tax_id: string | null;
	vat_condition: string | null;
	gross_income_number: string | null;
	whatsapp: string | null;
	email: string | null;
	category: string | null;
	locality: string | null;
	address: string | null;
	payment_terms_days: number | null;
	notes: string | null;
	is_active: boolean;
	// `null` means the join failed (migration not applied); `undefined` only in older callers/fixtures.
	locations?: SupplierLocation[] | null;
};

export type SupplierInput = Omit<Supplier, 'id' | 'created_at' | 'locations'>;

export type SupplierLocationInput = {
	name: string | null;
	address: string | null;
	locality: string | null;
	province: string | null;
};

// Fields saved through the save_supplier_with_locations() RPC (everything but is_active,
// which the RPC ignores on update, and the legacy locality/address, no longer written to).
export type SupplierCoreInput = {
	name: string;
	business_name: string | null;
	tax_id: string | null;
	vat_condition: string | null;
	gross_income_number: string | null;
	whatsapp: string | null;
	email: string | null;
	category: string | null;
	payment_terms_days: number | null;
	notes: string | null;
};

const TABLE = 'suppliers';

// Case/accent-insensitive sort by the name actually shown in the UI (business_name, falling back to name).
function byDisplayName(a: Supplier, b: Supplier): number {
	return getSupplierDisplayName(a).localeCompare(getSupplierDisplayName(b), undefined, {
		sensitivity: 'base',
	});
}

export async function listSuppliers(): Promise<{ data: Supplier[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('*, supplier_locations(*)')
		.order('id', { referencedTable: 'supplier_locations', ascending: true });

	if (error) {
		// Only degrade to the legacy columns when the join failed because the table/relationship
		// genuinely doesn't exist yet (migration 09 not run). Any other error (permission denied,
		// network, etc.) must surface normally — silently swallowing it would make saving later
		// wipe locations that were simply never fetched (see lib/suppliers/locations.ts and the
		// null-locations guard in supplier-form-dialog.tsx).
		if (!isMissingSupplierLocationsRelationError(error)) {
			return { data: null, error };
		}
		const fallback = await supabase.from(TABLE).select('*');
		if (fallback.error) return { data: null, error: fallback.error };
		return {
			data: (fallback.data ?? []).map((s: any) => ({ ...s, locations: null })).sort(byDisplayName),
			error: null,
		};
	}

	return {
		data: (data ?? [])
			.map((row: any) => {
				const { supplier_locations, ...supplier } = row;
				return { ...supplier, locations: supplier_locations ?? [] };
			})
			.sort(byDisplayName),
		error: null,
	};
}

// Same select/mapping as listSuppliers, scoped to a single id (used to resolve a payment's
// supplier without paging through listSuppliers' 1000-row cap). null data (no error) means the
// supplier id doesn't exist (e.g. deleted); callers treat that as "not found".
export async function getSupplierById(id: number): Promise<{ data: Supplier | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('*, supplier_locations(*)')
		.eq('id', id)
		.order('id', { referencedTable: 'supplier_locations', ascending: true })
		.maybeSingle();

	if (error) {
		if (!isMissingSupplierLocationsRelationError(error)) {
			return { data: null, error };
		}
		const fallback = await supabase.from(TABLE).select('*').eq('id', id).maybeSingle();
		if (fallback.error) return { data: null, error: fallback.error };
		return {
			data: fallback.data ? { ...fallback.data, locations: null } : null,
			error: null,
		};
	}

	if (!data) return { data: null, error: null };
	const { supplier_locations, ...supplier } = data as any;
	return { data: { ...supplier, locations: supplier_locations ?? [] }, error: null };
}

// Atomically creates (p_id null) or updates a supplier together with its full set of locations
// (old locations are replaced, never merged). Avoids duplicating the supplier on a retry: there's
// a single round trip, so a network failure can't leave a supplier created without its locations.
export async function saveSupplierWithLocations(
	id: number | null,
	supplier: SupplierCoreInput,
	locations: SupplierLocationInput[],
	isActive: boolean
): Promise<{ data: { id: number } | null; error: any }> {
	if (!supplier.business_name?.trim()) {
		return { data: null, error: { message: 'La razón social es obligatoria' } };
	}
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.rpc('save_supplier_with_locations', {
		p_id: id,
		p_name: supplier.name,
		p_business_name: supplier.business_name,
		p_tax_id: supplier.tax_id,
		p_vat_condition: supplier.vat_condition,
		p_gross_income_number: supplier.gross_income_number,
		p_whatsapp: supplier.whatsapp,
		p_email: supplier.email,
		p_category: supplier.category,
		p_payment_terms_days: supplier.payment_terms_days,
		p_notes: supplier.notes,
		p_is_active: isActive,
		p_locations: locations,
	});
	if (error) return { data: null, error };
	return { data: { id: data as number }, error: null };
}

export async function createSupplier(
	supplier: SupplierInput
): Promise<{ data: Supplier | null; error: any }> {
	// Razón social is the only required identity field; name is optional.
	if (!supplier.business_name?.trim()) {
		return { data: null, error: { message: 'La razón social es obligatoria' } };
	}
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).insert(supplier).select().single();
	return { data, error };
}

export async function updateSupplier(
	id: number,
	updates: Partial<SupplierInput>
): Promise<{ data: Supplier | null; error: any }> {
	// If business_name is part of this update, it can't be cleared out.
	if ('business_name' in updates && !updates.business_name?.trim()) {
		return { data: null, error: { message: 'La razón social es obligatoria' } };
	}
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).update(updates).eq('id', id).select().single();
	return { data, error };
}

export async function deleteSupplier(id: number): Promise<{ error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).delete().eq('id', id).select('id');
	if (error) return { error };
	if (!data || data.length === 0) {
		return {
			error: { message: 'No se pudo eliminar el proveedor (no existe o no tenés permisos)' },
		};
	}
	return { error: null };
}
