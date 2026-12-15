import { getSupabaseClient } from '../supabase-client';

export type IvaMonthlyRow = {
	id: number;
	year: number;
	month: number;
	openingBalance: number | null;
	correctionAmount: number;
	dueDate: string | null;
	paidAmount: number;
};

type IvaMonthlyDbRow = {
	id: number | string;
	year: number | string;
	month: number | string;
	opening_balance: number | string | null;
	correction_amount: number | string;
	due_date: string | null;
	paid_amount: number | string;
};

function mapRow(row: IvaMonthlyDbRow): IvaMonthlyRow {
	return {
		id: Number(row.id),
		year: Number(row.year),
		month: Number(row.month),
		openingBalance: row.opening_balance === null ? null : Number(row.opening_balance),
		correctionAmount: Number(row.correction_amount),
		dueDate: row.due_date,
		paidAmount: Number(row.paid_amount),
	};
}

export async function listIvaMonthlyRows(
	year: number
): Promise<{ data: IvaMonthlyRow[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from('iva_monthly').select('*').eq('year', year);
	if (error) return { data: null, error };
	return { data: (data ?? []).map(mapRow), error: null };
}

export type IvaMonthlyPatch = Partial<{
	opening_balance: number;
	correction_amount: number;
	due_date: string | null;
	paid_amount: number;
}>;

// Upserts the single row for this year/month; Admin-only per RLS.
export async function upsertIvaMonthlyRow(
	year: number,
	month: number,
	patch: IvaMonthlyPatch
): Promise<{ error: any }> {
	const supabase = getSupabaseClient();
	const { error } = await supabase
		.from('iva_monthly')
		.upsert({ year, month, ...patch }, { onConflict: 'year,month' });
	return { error };
}

export type IvaSummaryRow = {
	month: number;
	outputVat: number;
	purchasesInputVat: number;
	expensesInputVat: number;
};

// Output/input VAT per month, computed server-side from incomes/expenses.iva_month.
export async function getIvaSummaryYearly(
	year: number
): Promise<{ data: IvaSummaryRow[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.rpc('iva_summary_yearly', { p_year: year });
	if (error) return { data: null, error };
	const rows = (data ?? []) as any[];
	return {
		data: rows.map((row) => ({
			month: Number(row.month),
			outputVat: Number(row.output_vat),
			purchasesInputVat: Number(row.purchases_input_vat),
			expensesInputVat: Number(row.expenses_input_vat),
		})),
		error: null,
	};
}
