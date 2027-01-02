import { getSupabaseClient } from '../supabase-client';

export interface MonthlySettlement {
	id: number;
	created_at: string;
	updated_at: string;
	year: number;
	month: number;
	user_id: string;
	amount: number;
	number_hours: number;
	number_hours_50: number;
	number_hours_100: number;
	price_hour: number;
	price_hour_50: number;
	price_hour_100: number;
	description: string | null;
	// Snapshot of what the system computed from attendance entries at liquidation time,
	// kept separate from number_hours/number_hours_50/number_hours_100 (the values actually paid).
	calculated_number_hours: number | null;
	calculated_number_hours_50: number | null;
	calculated_number_hours_100: number | null;
	// Per-employee % adjustment over the total amount (positive or negative), e.g. -10 = 10% less.
	adjustment_percent: number;
	// 'YYYY-MM-DD' dates applied as holiday when this settlement was liquidated. Shared across the run.
	holidays: string[];
	rate_group_id: number | null;
	rate_group_name: string | null;
}

export interface MonthlySettlementWithUser extends MonthlySettlement {
	user_name: string;
}

export interface MonthlySettlementInput {
	year: number;
	month: number;
	user_id: string;
	amount: number;
	number_hours: number;
	number_hours_50: number;
	number_hours_100: number;
	price_hour: number;
	price_hour_50: number;
	price_hour_100: number;
	description?: string | null;
	calculated_number_hours?: number | null;
	calculated_number_hours_50?: number | null;
	calculated_number_hours_100?: number | null;
	adjustment_percent?: number;
	holidays?: string[];
	rate_group_id?: number | null;
	rate_group_name?: string | null;
}

/**
 * Get a single monthly settlement by user, year and month
 */

export async function getMonthlySettlement(
	userId: string,
	year: number,
	month: number
): Promise<{ data: MonthlySettlement | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.select('*')
		.eq('user_id', userId)
		.eq('year', year)
		.eq('month', month)
		.maybeSingle();

	return { data, error };
}

/**
 * Get all monthly settlements of a user
 * We're going to use this method for the “Payments” button
 */

export async function getMonthlySettlementsByUser(
	userId: string
): Promise<{ data: MonthlySettlement[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.select('*')
		.eq('user_id', userId)
		.order('year', { ascending: false })
		.order('month', { ascending: false });

	return { data, error };
}

/**
 * Get all monthly settlements of a specific month (with user names)
 */

export async function getMonthlySettlementsByMonth(
	year: number,
	month: number
): Promise<{ data: MonthlySettlementWithUser[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.select(
			`
			*,
			users (
				name,
				last_name,
				username
			)
		`
		)
		.eq('year', year)
		.eq('month', month)
		// updated_at reflects re-liquidaciones (created_at doesn't change on upsert); id breaks ties.
		.order('updated_at', { ascending: false })
		.order('id', { ascending: false });

	if (error) {
		return { data: null, error };
	}

	const settlements = data?.map((settlement: any) => ({
		...settlement,
		user_name:
			settlement.users?.username ||
			`${settlement.users?.name || ''} ${settlement.users?.last_name || ''}`.trim() ||
			'Desconocido',
	})) as MonthlySettlementWithUser[];

	return { data: settlements || null, error: null };
}

/**
 * Create a new monthly settlement
 */

export async function createMonthlySettlement(
	input: MonthlySettlementInput
): Promise<{ data: MonthlySettlement | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.insert(input)
		.select()
		.single();

	return { data, error };
}

/**
 * Update a monthly settlement
 */
export async function updateMonthlySettlement(
	id: number,
	updates: Partial<MonthlySettlementInput>
): Promise<{ data: MonthlySettlement | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.update(updates)
		.eq('id', id)
		.select()
		.single();

	return { data, error };
}

/**
 * Delete a monthly settlement
 */

export async function deleteMonthlySettlement(
	id: number
): Promise<{ data: MonthlySettlement | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.delete()
		.eq('id', id)
		.select()
		.single();

	return { data, error };
}

/**
 * Upsert monthly settlements for one or more users (create or update).
 * Accepts a batch so Postgres executes it as a single atomic statement -
 * either all rows commit or none do, avoiding partial-commit liquidations.
 */

export async function upsertMonthlySettlement(
	inputs: MonthlySettlementInput[]
): Promise<{ data: MonthlySettlement[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('monthly_settlements')
		.upsert(inputs, {
			onConflict: 'user_id,year,month',
		})
		.select();

	return { data, error };
}
