'use client';

import {
	EntrySavePayload,
	IncomeExpenseEntry,
	useIncomeExpenseTab,
} from '@/hooks/income-expense/use-income-expense-tab';
import {
	IncomeWithDetails,
	createIncome,
	deleteIncome,
	listIncomes,
	updateIncome,
} from '@/lib/incomes/incomes';
import { listClients } from '@/lib/clients/clients';
import {
	getClientDisplayName,
	getClientSecondaryName,
	getClientSearchKeywords,
} from '@/lib/clients/display-name';

function toEntry(row: IncomeWithDetails): IncomeExpenseEntry {
	return {
		id: row.id,
		date: row.date,
		voucher_number: row.voucher_number,
		voucher_type_id: row.voucher_type_id,
		voucher_type_name: row.voucher_type_name,
		work_id: row.work_id,
		work_name: row.work_name,
		party_id: row.client_id,
		party_name: row.client_name,
		party_secondary_name: row.client_secondary_name,
		category_id: row.category_id,
		category_name: row.category_name,
		budget_id: row.budget_id,
		budget_number: row.budget_number,
		budget_type: row.budget_type,
		budget_amount_ars: row.budget_amount_ars,
		budget_accepted: row.budget_accepted,
		budget_sold: row.budget_sold,
		budget_lost: row.budget_lost,
		description: row.description,
		net_amount: row.net_amount,
		iva_percent: row.iva_percent,
		iva_amount: row.iva_amount,
		total_amount: row.total_amount,
		payment_method_id: row.payment_method_id,
		payment_method_name: row.payment_method_name,
		bank_account_id: row.bank_account_id,
		bank_account_name: row.bank_account_name,
		perceptions: row.perceptions,
		due_date: null,
		iva_month: row.iva_month,
	};
}

function toIncomeInput(input: EntrySavePayload) {
	return {
		date: input.date,
		voucher_number: input.voucher_number,
		voucher_type_id: input.voucher_type_id,
		work_id: input.work_id,
		client_id: input.party_id,
		category_id: input.category_id,
		budget_id: input.budget_id,
		description: input.description,
		net_amount: input.net_amount,
		iva_percent: input.iva_percent,
		iva_amount: input.iva_amount,
		total_amount: input.total_amount,
		payment_method_id: input.payment_method_id,
		bank_account_id: input.bank_account_id,
		perceptions: input.perceptions,
		iva_month: input.iva_month,
	};
}

export function useIncomes() {
	return useIncomeExpenseTab({
		categoryKind: 'income',
		attachmentsKind: 'income',
		supportsBudget: true,
		listEntries: async (year) => {
			const { data, error } = await listIncomes({ year });
			if (error) return { data: null, error };
			return { data: (data ?? []).map(toEntry), error: null };
		},
		createEntry: async (input) => {
			const { data, error } = await createIncome(toIncomeInput(input));
			return { data, error };
		},
		updateEntry: async (id, input) => {
			const { error } = await updateIncome(id, toIncomeInput(input));
			return { error };
		},
		deleteEntry: deleteIncome,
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
		labels: {
			entityLabel: 'ingreso',
			loadError: 'No se pudieron cargar los ingresos.',
			saveError: 'No se pudo guardar el ingreso.',
			deleteError: 'No se pudo eliminar el ingreso.',
			createdToast: 'Ingreso creado',
			updatedToast: 'Ingreso actualizado',
			deletedToast: 'Ingreso eliminado',
		},
	});
}
