import { formatCurrency } from '@/utils/formats-money';
import { getBudgetStatus, BUDGET_STATUS_LABELS } from '@/constants/budgets/budget-status';

// Shared by the "Presupuesto asociado" picker options and the income row detail dialog.
export function formatBudgetOptionLabel(budget: {
	id: number;
	number?: string | null;
	type?: string | null;
	amount_ars?: number | null;
	accepted?: boolean | null;
	sold?: boolean | null;
	lost?: boolean | null;
}): string {
	const status = getBudgetStatus(budget);
	const parts = [
		budget.number ? `#${budget.number}` : `#${budget.id}`,
		budget.type || null,
		formatCurrency(budget.amount_ars),
		BUDGET_STATUS_LABELS[status as keyof typeof BUDGET_STATUS_LABELS],
	].filter((part): part is string => !!part);
	return parts.join(' · ');
}
