'use client';

import { usePendingExpenses } from '@/hooks/expenses/use-pending-expenses';
import { PendingExpensesFilters } from '@/components/business/cash-flow/incomes-expenses/pending-expenses-filters';
import { PendingExpensesList } from '@/components/business/cash-flow/incomes-expenses/pending-expenses-list';

export function PendingExpensesTab() {
	const state = usePendingExpenses();

	return (
		<div className="space-y-4 min-w-0">
			<PendingExpensesFilters
				exportRows={state.visibleEntries}
				canExport={state.canExport}
				dateFrom={state.dateFrom}
				onDateFromChange={state.setDateFrom}
				dateTo={state.dateTo}
				onDateToChange={state.setDateTo}
				workId={state.workFilter}
				onWorkIdChange={state.setWorkFilter}
				works={state.works}
				worksLoading={state.worksLoading}
				worksError={state.worksError}
				onRetryWorks={state.retryWorks}
				supplierId={state.supplierFilter}
				onSupplierIdChange={state.setSupplierFilter}
				suppliers={state.suppliers}
				suppliersLoading={state.suppliersLoading}
				suppliersError={state.suppliersError}
				onRetrySuppliers={state.retrySuppliers}
				categoryId={state.categoryFilter}
				onCategoryIdChange={state.setCategoryFilter}
				categories={state.categories}
				categoriesLoading={state.categoriesLoading}
				categoriesError={state.categoriesError}
				onRetryCategories={state.retryCategories}
				dueStatus={state.dueStatusFilter}
				onDueStatusChange={state.setDueStatusFilter}
				search={state.search}
				onSearchChange={state.setSearch}
				onClear={state.clearFilters}
				activeFilterCount={state.activeFilterCount}
				filterDialogOpen={state.filterDialogOpen}
				onFilterDialogOpenChange={state.setFilterDialogOpen}
			/>

			<PendingExpensesList
				groups={state.groups}
				grandTotal={state.grandTotal}
				loading={state.loading}
				loadError={state.loadError}
				onRetry={state.refetch}
			/>
		</div>
	);
}
