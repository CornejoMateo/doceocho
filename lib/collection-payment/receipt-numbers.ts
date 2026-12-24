import { getSupabaseClient } from '../supabase-client';

// Backs the next-correlative-number suggestion: a fast "last 50" lookup via DB functions instead
// of paginating the whole table. Increment logic stays in TS (helpers/shared/next-receipt-number.ts).

// Cobros: collections + balance_transactions share one series, 50 most-recent rows combined.
export async function getCobrosLastReceiptNumbers(): Promise<{
	data: (string | null)[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.rpc('get_cobros_last_receipt_numbers');
	if (error) return { data: null, error };
	return {
		data: (data ?? []).map((row: { receipt_number: string | null }) => row.receipt_number),
		error: null,
	};
}

// Pagos: public.payments has its own series, last 50 rows.
export async function getPagosLastReceiptNumbers(): Promise<{
	data: (string | null)[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.rpc('get_pagos_last_receipt_numbers');
	if (error) return { data: null, error };
	return {
		data: (data ?? []).map((row: { receipt_number: string | null }) => row.receipt_number),
		error: null,
	};
}
