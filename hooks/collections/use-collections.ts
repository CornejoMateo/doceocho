'use client';

import {
	CollectionPaymentEntry,
	EntrySavePayload,
	useCollectionPaymentTab,
} from '@/hooks/collection-payment/use-collection-payment-tab';
import {
	CollectionWithDetails,
	createCollection,
	deleteCollection,
	listCollections,
	updateCollection,
} from '@/lib/collections/collections';
import {
	BalanceTransactionWithDetails,
	createTransaction,
	deleteTransaction,
	getIncomeCollectedTotal,
	getIncomeCollectedTotals,
	listBalanceTransactionsForYear,
	updateTransaction,
} from '@/lib/balances/balance_transactions';
import { getBalancesByClientId } from '@/lib/balances/balances';
import { getIncomeById, listIncomesByClientId } from '@/lib/incomes/incomes';
import { listClients } from '@/lib/clients/clients';
import {
	getClientDisplayName,
	getClientSecondaryName,
	getClientSearchKeywords,
} from '@/lib/clients/display-name';
import { formatCurrency, roundToTwoDecimals } from '@/utils/formats-money';
import { formatDateOnly } from '@/utils/format-date';
import { getNextCobrosReceiptNumber } from '@/helpers/collection-payment/next-receipt-number';

// "<voucher type> <voucher_number> – <date> – $<total>", optionally with "· Saldo $X" when the
// remaining balance is cheaply available (bulk-fetched by the caller, never N+1).
export function buildIncomeOptionLabel(
	income: {
		date: string;
		voucher_type_name?: string | null;
		voucher_number: string | null;
		total_amount: number;
	},
	remaining?: number | null
): string {
	const type = income.voucher_type_name || 'Comprobante';
	const number = income.voucher_number || 's/n';
	const base = `${type} ${number} – ${formatDateOnly(income.date)} – ${formatCurrency(income.total_amount)}`;
	return remaining === undefined || remaining === null
		? base
		: `${base} · Saldo ${formatCurrency(remaining)}`;
}

function toGeneralEntry(row: CollectionWithDetails): CollectionPaymentEntry {
	return {
		id: row.id,
		date: row.date,
		receipt_number: row.receipt_number,
		work_id: row.work_id,
		work_name: row.work_name,
		party_id: null,
		party_name: null,
		category_id: row.category_id,
		category_name: row.category_name,
		description: row.description,
		amount: row.amount,
		payment_method_id: row.payment_method_id,
		payment_method_name: row.payment_method_name,
		bank_account_id: row.bank_account_id,
		bank_account_name: row.bank_account_name,
		source: 'general',
		balance_id: null,
	};
}

function toClientEntry(row: BalanceTransactionWithDetails): CollectionPaymentEntry {
	return {
		id: row.id,
		date: row.date as string, // mapRowWithDetails always fills a fallback date
		created_at: row.created_at,
		receipt_number: row.receipt_number ?? null,
		work_id: row.work_id ?? null,
		work_name: row.work_name,
		party_id: row.client_id,
		party_name: row.client_name,
		party_secondary_name: row.client_secondary_name,
		category_id: row.category_id ?? null,
		category_name: row.category_name,
		description: row.notes ?? null,
		amount: Number(row.amount) || 0,
		payment_method_id: row.payment_method_id ?? null,
		payment_method_name: row.payment_method_name,
		bank_account_id: row.bank_account_id ?? null,
		bank_account_name: row.bank_account_name,
		source: 'client',
		balance_id: row.balance_id ?? null,
		// Reuses the shared expense_id/expense_label fields (built for Pagos' Gasto link) for the
		// income (factura) link here; see use-collection-payment-tab.ts's expenseLinkLabel.
		expense_id: row.income_id ?? null,
		expense_label:
			row.income_id && row.income_date
				? buildIncomeOptionLabel({
						date: row.income_date,
						voucher_type_name: row.income_voucher_type_name,
						voucher_number: row.income_voucher_number,
						total_amount: row.income_total_amount as number,
					})
				: null,
	};
}

function toCollectionInput(input: EntrySavePayload) {
	return {
		date: input.date,
		receipt_number: input.receipt_number,
		work_id: input.work_id,
		category_id: input.category_id,
		description: input.description,
		amount: input.amount,
		payment_method_id: input.payment_method_id as number,
		bank_account_id: input.bank_account_id,
	};
}

function toBalanceTransactionInput(input: EntrySavePayload) {
	return {
		balance_id: input.balance_id as number,
		date: input.date,
		amount: input.amount,
		payment_method: input.payment_method_name,
		payment_method_id: input.payment_method_id,
		notes: input.description,
		bank_account_id: input.bank_account_id,
		work_id: input.work_id,
		category_id: input.category_id,
		receipt_number: input.receipt_number,
		income_id: input.expense_id ?? null,
	};
}

export function useCollections() {
	return useCollectionPaymentTab({
		categoryKind: 'collection',
		partyOptional: true,
		linkedLabel: 'Cuenta',
		expenseLinkLabel: 'Ingreso (factura)',
		getNextReceiptNumber: getNextCobrosReceiptNumber,
		listEntries: async (year) => {
			const [generalRes, clientRes] = await Promise.all([
				listCollections({ year }),
				listBalanceTransactionsForYear(year),
			]);
			if (generalRes.error) return { data: null, error: generalRes.error };
			if (clientRes.error) return { data: null, error: clientRes.error };
			const merged = [
				...(generalRes.data ?? []).map(toGeneralEntry),
				...(clientRes.data ?? []).map(toClientEntry),
			].sort((a, b) => {
				if (a.date !== b.date) return a.date < b.date ? 1 : -1;
				// Deterministic tie-break for same-day entries: newest created_at first, then id desc.
				const aCreated = a.created_at ?? '';
				const bCreated = b.created_at ?? '';
				if (aCreated !== bCreated) return aCreated < bCreated ? 1 : -1;
				if (a.id !== b.id) return b.id - a.id;
				// Final tie-break: ids can collide across source tables once merged.
				return (a.source ?? '').localeCompare(b.source ?? '');
			});
			return { data: merged, error: null };
		},
		createEntry: async (input) => {
			if (input.party_id && input.balance_id) {
				const { error } = await createTransaction(toBalanceTransactionInput(input));
				return { error };
			}
			const { error } = await createCollection(toCollectionInput(input));
			return { error };
		},
		updateEntry: async (id, input, entry) => {
			if (entry.source === 'client') {
				const { error } = await updateTransaction(id, toBalanceTransactionInput(input));
				return { error };
			}
			const { error } = await updateCollection(id, toCollectionInput(input));
			return { error };
		},
		deleteEntry: async (id, entry) => {
			if (entry.source === 'client') {
				const { error } = await deleteTransaction(id);
				return { error };
			}
			return deleteCollection(id);
		},
		listParties: async () => {
			const { data, error } = await listClients();
			if (error) return { data: null, error };
			return {
				data: (data ?? []).map((c) => ({
					id: c.id,
					name: getClientDisplayName(c),
					sublabel: getClientSecondaryName(c) ?? undefined,
					keywords: getClientSearchKeywords(c),
				})),
				error: null,
			};
		},

		// Only this client's incomes (no year scope — see listIncomesByClientId), with a bulk
		// "Saldo" suffix (one extra query, never N+1). No client selected -> empty list, matching
		// the field being hidden in that case (see showExpenseLink in collection-payment-form-dialog).
		listExpenseOptions: async (_year, clientId) => {
			if (!clientId) return { data: [], error: null };
			const { data: incomes, error } = await listIncomesByClientId(clientId);
			if (error) return { data: null, error };
			const ids = (incomes ?? []).map((i) => i.id);
			const { data: totals, error: totalsError } = await getIncomeCollectedTotals(ids);
			if (totalsError) return { data: null, error: totalsError };
			return {
				data: (incomes ?? []).map((income) => ({
					id: income.id,
					name: buildIncomeOptionLabel(
						income,
						roundToTwoDecimals(income.total_amount - (totals?.[income.id] ?? 0))
					),
				})),
				error: null,
			};
		},

		// Remaining = income.total_amount - sum of its linked cobros (excluding the one being edited).
		getExpenseRemaining: async (incomeId, excludeTransactionId) => {
			const [
				{ data: income, error: incomeError },
				{ data: collectedTotal, error: collectedError },
			] = await Promise.all([
				getIncomeById(incomeId),
				getIncomeCollectedTotal(incomeId, excludeTransactionId),
			]);
			if (incomeError || !income) return { data: null, error: incomeError };
			if (collectedError) return { data: null, error: collectedError };
			return { data: roundToTwoDecimals(income.total_amount - (collectedTotal ?? 0)), error: null };
		},

		loadAccounts: async (clientId) => {
			const { data, error } = await getBalancesByClientId(clientId);
			if (error) return { data: null, error };
			return {
				data: (data ?? []).map((balance) => {
					const work = balance.budget?.folder_budget?.work;
					const workLabel =
						work?.name || [work?.locality, work?.address].filter(Boolean).join(' - ') || null;
					const concept = balance.budget?.number ? `Presupuesto ${balance.budget.number}` : null;
					const startLabel = balance.start_date
						? `Desde ${formatDateOnly(balance.start_date)}`
						: null;
					const parts = [
						workLabel || concept,
						startLabel,
						balance.notes ? balance.notes.slice(0, 40) : null,
					].filter(Boolean);
					return {
						id: balance.id,
						name: parts.length ? parts.join(' · ') : `Cuenta #${balance.id}`,
						work_id: work?.id ?? null,
					};
				}),
				error: null,
			};
		},
		labels: {
			entityLabel: 'cobro',
			loadError: 'No se pudieron cargar los cobros.',
			saveError: 'No se pudo guardar el cobro.',
			deleteError: 'No se pudo eliminar el cobro.',
			createdToast: 'Cobro creado',
			updatedToast: 'Cobro actualizado',
			deletedToast: 'Cobro eliminado',
		},
	});
}
