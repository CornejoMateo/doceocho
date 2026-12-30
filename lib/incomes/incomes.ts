import { getSupabaseClient } from '../supabase-client';
import { fetchAllPages } from '@/lib/suppliers/pagination';
import { normalizePerceptions, type Perception } from '@/helpers/income-expense/perceptions';
import { getClientDisplayName, getClientSecondaryName } from '@/lib/clients/display-name';

export type Income = {
	id: number;
	created_at: string;
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	work_id: number | null;
	client_id: number | null;
	category_id: number | null;
	budget_id: number | null;
	kind: 'income';
	description: string | null;
	net_amount: number;
	iva_percent: number;
	iva_amount: number;
	total_amount: number;
	payment_method_id: number | null;
	bank_account_id: number | null;
	perceptions: Perception[];
	perceptions_amount: number;
	iva_month: string;
};

export type IncomeWithDetails = Income & {
	voucher_type_name: string;
	work_name: string | null;
	client_name: string;
	client_secondary_name: string | null;
	category_name: string;
	payment_method_name: string | null;
	bank_account_name: string | null;
	budget_number: string | null;
	budget_type: string | null;
	budget_amount_ars: number | null;
	budget_accepted: boolean | null;
	budget_sold: boolean | null;
	budget_lost: boolean | null;
};

export type IncomeInput = {
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	work_id: number | null;
	client_id: number | null;
	category_id: number | null;
	budget_id: number | null;
	description: string | null;
	net_amount: number;
	iva_percent: number;
	iva_amount: number;
	total_amount: number;
	payment_method_id: number | null;
	bank_account_id: number | null;
	perceptions: Perception[];
	iva_month: string;
};

const TABLE = 'incomes';
const SELECT =
	'*, voucher_types(name), works(name), clients(name, last_name, business_name), cash_flow_categories(name), payment_methods(name), bank_accounts(name, bank), budgets(number, type, amount_ars, accepted, sold, lost)';

function mapRow(row: any): IncomeWithDetails {
	const {
		voucher_types,
		works,
		clients,
		cash_flow_categories,
		payment_methods,
		bank_accounts,
		budgets,
		...rest
	} = row;
	return {
		...rest,
		voucher_type_name: voucher_types?.name ?? '',
		work_name: works?.name ?? null,
		client_name: clients ? getClientDisplayName(clients) : '',
		client_secondary_name: clients ? getClientSecondaryName(clients) : null,
		category_name: cash_flow_categories?.name ?? '',
		payment_method_name: payment_methods?.name ?? null,
		bank_account_name: bank_accounts ? `${bank_accounts.bank} - ${bank_accounts.name}` : null,
		budget_number: budgets?.number ?? null,
		budget_type: budgets?.type ?? null,
		budget_amount_ars: budgets?.amount_ars ?? null,
		budget_accepted: budgets?.accepted ?? null,
		budget_sold: budgets?.sold ?? null,
		budget_lost: budgets?.lost ?? null,
	};
}

export async function listIncomes(params: {
	year: number;
}): Promise<{ data: IncomeWithDetails[] | null; error: any }> {
	const { year } = params;
	const { data, error } = await fetchAllPages<any>((from, to) => {
		const supabase = getSupabaseClient();
		return supabase
			.from(TABLE)
			.select(SELECT)
			.gte('date', `${year}-01-01`)
			.lt('date', `${year + 1}-01-01`)
			.order('date', { ascending: false })
			.order('id', { ascending: false })
			.range(from, to);
	});
	if (error) return { data: null, error };
	return { data: data ? data.map(mapRow) : null, error: null };
}

export async function getIncomeById(
	id: number
): Promise<{ data: IncomeWithDetails | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select(SELECT).eq('id', id).maybeSingle();
	if (error) return { data: null, error };
	return { data: data ? mapRow(data) : null, error: null };
}

// All of a client's incomes, unscoped by year (the cobro→factura picker needs the full history,
// not just the current year), ordered newest first. Mirrors getBalancesByClientId/listPurchasesSuppliers.
export async function listIncomesByClientId(
	clientId: number
): Promise<{ data: IncomeWithDetails[] | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select(SELECT)
		.eq('client_id', clientId)
		.order('date', { ascending: false })
		.order('id', { ascending: false });
	if (error) return { data: null, error };
	return { data: (data ?? []).map(mapRow), error: null };
}

function normalizeInput(input: IncomeInput) {
	return {
		...input,
		voucher_number: input.voucher_number?.trim() || null,
		description: input.description?.trim() || null,
		perceptions: normalizePerceptions(input.perceptions),
	};
}

export async function createIncome(
	input: IncomeInput
): Promise<{ data: Income | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.insert(normalizeInput(input))
		.select()
		.single();
	return { data, error };
}

export async function updateIncome(
	id: number,
	updates: IncomeInput
): Promise<{ data: Income | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.update(normalizeInput(updates))
		.eq('id', id)
		.select()
		.single();
	return { data, error };
}

const STORAGE_BUCKET = 'suppliers-files';
const STORAGE_REMOVE_CHUNK_SIZE = 100;

export async function deleteIncome(id: number): Promise<{ error: any; orphanedPaths?: string[] }> {
	const supabase = getSupabaseClient();
	const { data: storagePaths, error: rpcError } = await supabase.rpc('delete_income', {
		p_id: id,
	});
	if (rpcError) return { error: rpcError };

	const paths = (storagePaths ?? []).filter((p: unknown): p is string => !!p);
	const orphanedPaths: string[] = [];

	for (let i = 0; i < paths.length; i += STORAGE_REMOVE_CHUNK_SIZE) {
		const chunk = paths.slice(i, i + STORAGE_REMOVE_CHUNK_SIZE);
		const { data: removed, error: storageError } = await supabase.storage
			.from(STORAGE_BUCKET)
			.remove(chunk);
		if (storageError || (removed && removed.length < chunk.length)) {
			console.error('Failed to remove income storage objects:', chunk, storageError);
			orphanedPaths.push(...chunk);
		}
	}

	return { error: null, ...(orphanedPaths.length > 0 ? { orphanedPaths } : {}) };
}
