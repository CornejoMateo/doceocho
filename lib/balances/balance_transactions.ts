import { getSupabaseClient } from '../supabase-client';
import { BankAccount } from '@/lib/cash-flow/cash-flow';
import { getLocalDate } from '@/utils/format-date';
import { fetchAllPages } from '@/lib/suppliers/pagination';
import { getClientDisplayName, getClientSecondaryName } from '@/lib/clients/display-name';
import { normalizeMoney } from '@/utils/formats-money';

export type BalanceTransaction = {
	id: number;
	created_at: string;
	balance_id?: number | null;
	date?: string | null;
	amount?: number | null;
	payment_method?: string | null;
	notes?: string | null;
	bank_account_id?: number | null;
	payment_method_id?: number | null;
	work_id?: number | null;
	receipt_number?: string | null;
	category_id?: number | null;
	// Links a client cobro to the income (factura) it's collecting against; general collections never set this.
	income_id?: number | null;
};

export type BalanceTransactionWithBankAccount = BalanceTransaction & {
	bank_account?: BankAccount | null;
	payment_method_name?: string | null;
	category_name?: string | null;
};

export type BalanceTransactionWithDetails = BalanceTransaction & {
	client_id: number | null;
	client_name: string | null;
	client_secondary_name: string | null;
	work_name: string | null;
	category_name: string | null;
	payment_method_name: string | null;
	bank_account_name: string | null;
	// Linked income (factura), when income_id is set.
	income_date: string | null;
	income_voucher_number: string | null;
	income_voucher_type_name: string | null;
	income_total_amount: number | null;
};

const TABLE = 'balance_transactions';
const SELECT_WITH_DETAILS =
	'*, balances(client_id, clients(name, last_name, business_name)), works(name), cash_flow_categories(name), payment_methods(name), bank_accounts(name, bank), incomes(date, voucher_number, total_amount, voucher_types(name))';

function mapRowWithDetails(row: any): BalanceTransactionWithDetails {
	const {
		balances,
		works,
		cash_flow_categories,
		payment_methods,
		bank_accounts,
		incomes,
		...rest
	} = row;
	const client = balances?.clients;
	return {
		...rest,
		date: row.date ?? getLocalDate(row.created_at),
		amount: Number(row.amount) || 0,
		client_id: balances?.client_id ?? null,
		client_name: client ? getClientDisplayName(client) : null,
		client_secondary_name: client ? getClientSecondaryName(client) : null,
		work_name: works?.name ?? null,
		category_name: cash_flow_categories?.name ?? null,
		payment_method_name: payment_methods?.name ?? null,
		bank_account_name: bank_accounts ? `${bank_accounts.bank} - ${bank_accounts.name}` : null,
		income_date: incomes?.date ?? null,
		income_voucher_number: incomes?.voucher_number ?? null,
		income_voucher_type_name: incomes?.voucher_types?.name ?? null,
		income_total_amount: incomes?.total_amount ?? null,
	};
}

// Argentina-timezone year window so rows with a null `date` (filtered via created_at) are still included.
function argentinaYearBoundsUtc(year: number) {
	return {
		start: `${year}-01-01T03:00:00.000Z`,
		end: `${year + 1}-01-01T03:00:00.000Z`,
	};
}

export async function listBalanceTransactionsForYear(year: number): Promise<{
	data: BalanceTransactionWithDetails[] | null;
	error: any;
}> {
	const { start, end } = argentinaYearBoundsUtc(year);
	const { data, error } = await fetchAllPages<any>((from, to) => {
		const supabase = getSupabaseClient();
		return supabase
			.from(TABLE)
			.select(SELECT_WITH_DETAILS)
			.or(
				`and(date.gte.${year}-01-01,date.lt.${year + 1}-01-01),and(date.is.null,created_at.gte.${start},created_at.lt.${end})`
			)
			.order('date', { ascending: false })
			.order('created_at', { ascending: false })
			.order('id', { ascending: false })
			.range(from, to);
	});
	if (error) return { data: null, error };
	return { data: (data ?? []).map(mapRowWithDetails), error: null };
}

// No va a hacer falta seguramente
export async function listTransactions(): Promise<{
	data: BalanceTransactionWithBankAccount[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('*, bank_account:bank_accounts(*)')
		.order('created_at', { ascending: false });

	return { data, error };
}

// No va a hacer falta seguramente
export async function getTransactionById(
	id: number
): Promise<{ data: BalanceTransaction | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select('*').eq('id', id).single();
	return { data, error };
}

export async function getTransactionsByBalanceId(
	balanceId: number
): Promise<{ data: BalanceTransactionWithBankAccount[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('*, bank_account:bank_accounts(*), payment_methods(name), cash_flow_categories(name)')
		.eq('balance_id', balanceId)
		.order('date', { ascending: false });
	if (error) return { data: null, error };
	return {
		data: (data ?? []).map((row: any) => {
			const { payment_methods, cash_flow_categories, ...rest } = row;
			return {
				...rest,
				payment_method_name: payment_methods?.name ?? null,
				category_name: cash_flow_categories?.name ?? null,
			};
		}),
		error: null,
	};
}

export async function createTransaction(
	transaction: Omit<BalanceTransaction, 'id' | 'created_at'>
): Promise<{ data: BalanceTransaction | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).insert(transaction).select().single();
	return { data, error };
}

export async function updateTransaction(
	id: number,
	changes: Partial<Omit<BalanceTransaction, 'id' | 'created_at'>>
): Promise<{ data: BalanceTransaction | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).update(changes).eq('id', id).select().single();
	return { data, error };
}

export async function deleteTransaction(id: number): Promise<{ data: null; error: any }> {
	const supabase = getSupabaseClient();

	// Fetch associated files
	const { data: files, error: fetchError } = await supabase
		.from('files_client')
		.select('id, path')
		.eq('balance_transaction_id', id);

	if (fetchError) {
		return { data: null, error: fetchError };
	}

	if (files && files.length > 0) {
		// Delete from storage
		const paths = files.map((f: { path: string | null }) => f.path).filter(Boolean) as string[];
		if (paths.length > 0) {
			const { error: storageError } = await supabase.storage.from('clients').remove(paths);
			if (storageError) {
				return { data: null, error: storageError };
			}
		}

		// Delete files_client rows
		const fileIds = files.map((f: { id: number }) => f.id);
		const { error: filesDeleteError } = await supabase
			.from('files_client')
			.delete()
			.in('id', fileIds);
		if (filesDeleteError) {
			return { data: null, error: filesDeleteError };
		}
	}

	// Delete the transaction
	const { error } = await supabase.from(TABLE).delete().eq('id', id);
	return { data: null, error };
}

export async function getTotalByBalanceId(balanceId: number): Promise<{
	data: {
		totalAmount: number;
	} | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const { data: transactions, error } = await supabase
		.from(TABLE)
		.select('amount')
		.eq('balance_id', balanceId);

	if (error) {
		return { data: null, error };
	}

	const totalAmount = (transactions || []).reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

	return {
		data: { totalAmount },
		error: null,
	};
}

export async function getTotalsByBalanceIds(balanceIds: number[]): Promise<{
	data: Record<
		number,
		{
			totalAmount: number;
		}
	> | null;
	error: any;
}> {
	if (!balanceIds.length) return { data: {}, error: null };
	const supabase = getSupabaseClient();
	const { data: transactions, error } = await supabase
		.from(TABLE)
		.select('balance_id, amount')
		.in('balance_id', balanceIds);

	if (error) {
		return { data: null, error };
	}

	const totals: Record<
		number,
		{
			totalAmount: number;
		}
	> = {};
	for (const t of transactions || []) {
		const id = Number((t as any).balance_id || '');
		if (!id) continue;
		if (!totals[id])
			totals[id] = {
				totalAmount: 0,
			};
		totals[id].totalAmount += Number((t as any).amount) || 0;
	}

	return { data: totals, error: null };
}

// Sum of a single income's linked cobros (balance_transactions.income_id); excludeTransactionId
// lets an edit compute the total without counting its own amount. Mirrors getExpensePaidTotal
// in lib/payments/payments.ts, but lives here (not lib/incomes) since balance_transactions is
// the table doing the summing, same as payments.ts owns the sum over its own expense_id column.
export async function getIncomeCollectedTotal(
	incomeId: number,
	excludeTransactionId?: number
): Promise<{ data: number | null; error: any }> {
	const supabase = getSupabaseClient();
	let query = supabase.from(TABLE).select('amount').eq('income_id', incomeId);
	if (excludeTransactionId) query = query.neq('id', excludeTransactionId);
	const { data, error } = await query;
	if (error) return { data: null, error };
	const total = (data ?? []).reduce((sum, row: any) => sum + Number(row.amount), 0);
	return { data: normalizeMoney(total), error: null };
}

// Bulk variant for the income picker list (avoids N+1 when showing "Saldo" per option).
export async function getIncomeCollectedTotals(
	incomeIds: number[]
): Promise<{ data: Record<number, number> | null; error: any }> {
	if (!incomeIds.length) return { data: {}, error: null };
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select('income_id, amount')
		.in('income_id', incomeIds);
	if (error) return { data: null, error };
	const totals: Record<number, number> = {};
	for (const row of data ?? []) {
		const id = Number((row as any).income_id || '');
		if (!id) continue;
		totals[id] = normalizeMoney((totals[id] ?? 0) + (Number((row as any).amount) || 0));
	}
	return { data: totals, error: null };
}
