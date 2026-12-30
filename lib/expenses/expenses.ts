import { getSupabaseClient } from '../supabase-client';
import { fetchAllPages } from '@/lib/suppliers/pagination';
import { getSupplierDisplayName, getSupplierSecondaryName } from '@/lib/suppliers/display-name';
import { normalizePerceptions, type Perception } from '@/helpers/income-expense/perceptions';

export type Expense = {
	id: number;
	created_at: string;
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	work_id: number | null;
	supplier_id: number | null;
	category_id: number | null;
	kind: 'expense';
	description: string | null;
	net_amount: number;
	iva_percent: number;
	iva_amount: number;
	total_amount: number;
	payment_method_id: number | null;
	bank_account_id: number | null;
	perceptions: Perception[];
	perceptions_amount: number;
	due_date: string | null;
	iva_month: string;
};

export type ExpenseWithDetails = Expense & {
	voucher_type_name: string;
	work_name: string | null;
	supplier_name: string;
	supplier_secondary_name: string | null;
	category_name: string;
	payment_method_name: string | null;
	bank_account_name: string | null;
};

export type ExpenseInput = {
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	work_id: number | null;
	supplier_id: number | null;
	category_id: number | null;
	description: string | null;
	net_amount: number;
	iva_percent: number;
	iva_amount: number;
	total_amount: number;
	payment_method_id: number | null;
	bank_account_id: number | null;
	perceptions: Perception[];
	due_date: string | null;
	iva_month: string;
};

const TABLE = 'expenses';
const SELECT =
	'*, voucher_types(name), works(name), suppliers(name, business_name), cash_flow_categories(name), payment_methods(name), bank_accounts(name, bank)';

function mapRow(row: any): ExpenseWithDetails {
	const {
		voucher_types,
		works,
		suppliers,
		cash_flow_categories,
		payment_methods,
		bank_accounts,
		...rest
	} = row;
	return {
		...rest,
		voucher_type_name: voucher_types?.name ?? '',
		work_name: works?.name ?? null,
		supplier_name: suppliers ? getSupplierDisplayName(suppliers) : '',
		supplier_secondary_name: suppliers ? getSupplierSecondaryName(suppliers) : null,
		category_name: cash_flow_categories?.name ?? '',
		payment_method_name: payment_methods?.name ?? null,
		bank_account_name: bank_accounts ? `${bank_accounts.bank} - ${bank_accounts.name}` : null,
	};
}

export async function listExpenses(params: {
	year: number;
}): Promise<{ data: ExpenseWithDetails[] | null; error: any }> {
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

export async function getExpenseById(
	id: number
): Promise<{ data: ExpenseWithDetails | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select(SELECT).eq('id', id).maybeSingle();
	if (error) return { data: null, error };
	return { data: data ? mapRow(data) : null, error: null };
}

function normalizeInput(input: ExpenseInput) {
	return {
		...input,
		voucher_number: input.voucher_number?.trim() || null,
		description: input.description?.trim() || null,
		perceptions: normalizePerceptions(input.perceptions),
	};
}

export async function createExpense(
	input: ExpenseInput
): Promise<{ data: Expense | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.insert(normalizeInput(input))
		.select()
		.single();
	return { data, error };
}

export async function updateExpense(
	id: number,
	updates: ExpenseInput
): Promise<{ data: Expense | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.update(normalizeInput(updates))
		.eq('id', id)
		.select()
		.single();
	return { data, error };
}

export type PendingExpense = {
	id: number;
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	voucher_type_name: string | null;
	due_date: string | null;
	work_id: number | null;
	work_name: string | null;
	supplier_id: number | null;
	supplier_name: string | null;
	// Undefined when the RPC predates this column (SQL script not yet applied); treated as no secondary line.
	supplier_secondary_name?: string | null;
	category_id: number | null;
	category_name: string | null;
	total_amount: number;
	total_paid_ars: number;
	balance_ars: number;
};

const PENDING_EXPENSES_PAGE_SIZE = 1000;

export async function listPendingExpenses(): Promise<{
	data: PendingExpense[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const all: PendingExpense[] = [];
	let offset = 0;

	while (true) {
		const { data, error } = await supabase.rpc('list_pending_expenses', {
			p_limit: PENDING_EXPENSES_PAGE_SIZE,
			p_offset: offset,
		});
		if (error) return { data: null, error };

		const page = (data ?? []) as any[];
		all.push(
			...page.map((row) => ({
				id: Number(row.id),
				date: row.date,
				voucher_number: row.voucher_number,
				voucher_type_id: row.voucher_type_id === null ? null : Number(row.voucher_type_id),
				voucher_type_name: row.voucher_type_name,
				due_date: row.due_date,
				work_id: row.work_id === null ? null : Number(row.work_id),
				work_name: row.work_name,
				supplier_id: row.supplier_id === null ? null : Number(row.supplier_id),
				supplier_name: row.supplier_name,
				supplier_secondary_name: row.supplier_secondary_name ?? null,
				category_id: row.category_id === null ? null : Number(row.category_id),
				category_name: row.category_name,
				total_amount: Number(row.total_amount),
				total_paid_ars: Number(row.total_paid_ars),
				balance_ars: Number(row.balance_ars),
			}))
		);

		if (page.length < PENDING_EXPENSES_PAGE_SIZE) break;
		offset += PENDING_EXPENSES_PAGE_SIZE;
	}

	return { data: all, error: null };
}

const STORAGE_BUCKET = 'suppliers-files';
const STORAGE_REMOVE_CHUNK_SIZE = 100;

export async function deleteExpense(id: number): Promise<{ error: any; orphanedPaths?: string[] }> {
	const supabase = getSupabaseClient();
	const { data: storagePaths, error: rpcError } = await supabase.rpc('delete_purchase_supplier', {
		p_id: id,
	});
	if (rpcError) return { error: rpcError };

	const paths = (storagePaths ?? []).filter((p: unknown): p is string => !!p);
	const orphanedPaths: string[] = [];

	for (let i = 0; i < paths.length; i += STORAGE_REMOVE_CHUNK_SIZE) {
		const chunk = paths.slice(i, i + STORAGE_REMOVE_CHUNK_SIZE);
		const { error: storageError } = await supabase.storage.from(STORAGE_BUCKET).remove(chunk);
		if (storageError) {
			console.error('Failed to remove expense storage objects:', chunk, storageError);
			orphanedPaths.push(...chunk);
		}
	}

	return { error: null, ...(orphanedPaths.length > 0 ? { orphanedPaths } : {}) };
}
