import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Filter } from 'lucide-react';
import { CashFlowCategory } from '@/lib/categories/categories';
import { Work } from '@/lib/works/works';
import { PendingExpense } from '@/lib/expenses/expenses';
import { DueStatusFilter } from '@/hooks/expenses/use-pending-expenses';
import { PendingExpensesFilterDialog } from '@/components/business/cash-flow/incomes-expenses/pending-expenses-filter-dialog';
import { CashFlowExportButton } from '@/components/business/cash-flow/cash-flow-export-button';
import { buildPendingExpensesXlsxTable } from '@/helpers/cash-flow/cash-flow-export';

type PendingExpensesFiltersProps = {
	exportRows: PendingExpense[];
	canExport: boolean;
	dateFrom: string;
	onDateFromChange: (value: string) => void;
	dateTo: string;
	onDateToChange: (value: string) => void;
	workId: string;
	onWorkIdChange: (value: string) => void;
	works: Work[];
	worksLoading: boolean;
	worksError: boolean;
	onRetryWorks: () => void;
	supplierId: string;
	onSupplierIdChange: (value: string) => void;
	suppliers: { id: number; name: string }[];
	suppliersLoading: boolean;
	suppliersError: boolean;
	onRetrySuppliers: () => void;
	categoryId: string;
	onCategoryIdChange: (value: string) => void;
	categories: CashFlowCategory[];
	categoriesLoading: boolean;
	categoriesError: boolean;
	onRetryCategories: () => void;
	dueStatus: DueStatusFilter;
	onDueStatusChange: (value: DueStatusFilter) => void;
	search: string;
	onSearchChange: (value: string) => void;
	onClear: () => void;
	activeFilterCount: number;
	filterDialogOpen: boolean;
	onFilterDialogOpenChange: (open: boolean) => void;
};

export function PendingExpensesFilters({
	exportRows,
	canExport,
	dateFrom,
	onDateFromChange,
	dateTo,
	onDateToChange,
	workId,
	onWorkIdChange,
	works,
	worksLoading,
	worksError,
	onRetryWorks,
	supplierId,
	onSupplierIdChange,
	suppliers,
	suppliersLoading,
	suppliersError,
	onRetrySuppliers,
	categoryId,
	onCategoryIdChange,
	categories,
	categoriesLoading,
	categoriesError,
	onRetryCategories,
	dueStatus,
	onDueStatusChange,
	search,
	onSearchChange,
	onClear,
	activeFilterCount,
	filterDialogOpen,
	onFilterDialogOpenChange,
}: PendingExpensesFiltersProps) {
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Input
				placeholder="N° comprobante"
				value={search}
				onChange={(e) => onSearchChange(e.target.value)}
				className="flex-1 min-w-0 sm:min-w-[220px]"
			/>

			<Button
				type="button"
				variant={activeFilterCount > 0 ? 'default' : 'outline'}
				onClick={() => onFilterDialogOpenChange(true)}
				className="gap-2"
			>
				<Filter className="h-4 w-4" />
				Filtros
				{activeFilterCount > 0 && (
					<Badge variant="secondary" className="rounded-full px-1.5">
						{activeFilterCount}
					</Badge>
				)}
			</Button>

			<CashFlowExportButton
				buildTable={() => buildPendingExpensesXlsxTable(exportRows)}
				filenameBase="pendientes-de-pago"
				disabled={!canExport || exportRows.length === 0}
			/>

			<PendingExpensesFilterDialog
				open={filterDialogOpen}
				onOpenChange={onFilterDialogOpenChange}
				dateFrom={dateFrom}
				onDateFromChange={onDateFromChange}
				dateTo={dateTo}
				onDateToChange={onDateToChange}
				workId={workId}
				onWorkIdChange={onWorkIdChange}
				works={works}
				worksLoading={worksLoading}
				worksError={worksError}
				onRetryWorks={onRetryWorks}
				supplierId={supplierId}
				onSupplierIdChange={onSupplierIdChange}
				suppliers={suppliers}
				suppliersLoading={suppliersLoading}
				suppliersError={suppliersError}
				onRetrySuppliers={onRetrySuppliers}
				categoryId={categoryId}
				onCategoryIdChange={onCategoryIdChange}
				categories={categories}
				categoriesLoading={categoriesLoading}
				categoriesError={categoriesError}
				onRetryCategories={onRetryCategories}
				dueStatus={dueStatus}
				onDueStatusChange={onDueStatusChange}
				onClear={onClear}
			/>
		</div>
	);
}
