import { getSupabaseClient } from '../supabase-client';

export type CompanySettings = {
	business_name: string | null;
	tax_id: string | null;
	vat_condition: string | null;
	gross_income_number: string | null;
	address: string | null;
	locality: string | null;
	phone: string | null;
	email: string | null;
};

const TABLE = 'company_settings';
const SELECT =
	'business_name, tax_id, vat_condition, gross_income_number, address, locality, phone, email';

export async function getCompanySettings(): Promise<{ data: CompanySettings | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select(SELECT).eq('id', 1).maybeSingle();
	return { data: data ?? null, error };
}

function normalizeInput(input: CompanySettings): CompanySettings {
	return {
		business_name: input.business_name?.trim() || null,
		tax_id: input.tax_id?.trim() || null,
		vat_condition: input.vat_condition?.trim() || null,
		gross_income_number: input.gross_income_number?.trim() || null,
		address: input.address?.trim() || null,
		locality: input.locality?.trim() || null,
		phone: input.phone?.trim() || null,
		email: input.email?.trim() || null,
	};
}

export async function saveCompanySettings(
	input: CompanySettings
): Promise<{ data: CompanySettings | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.upsert(
			{ id: 1, ...normalizeInput(input), updated_at: new Date().toISOString() },
			{ onConflict: 'id' }
		)
		.select(SELECT)
		.single();
	return { data, error };
}
