import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { CashFlowCategory } from '@/lib/categories/categories';
import { Work } from '@/lib/works/works';
import { DueStatusFilter, SIN_PROVEEDOR } from '@/hooks/expenses/use-pending-expenses';

type PendingExpensesFilterDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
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
	onClear: () => void;
};

const ALL = '__all__';

const DUE_STATUS_LABELS: Record<DueStatusFilter, string> = {
	all: 'Todas',
	overdue: 'Vencidas',
	due_7: 'Vence en 7 días',
	due_15: 'Vence en 15 días',
	due_30: 'Vence en 30 días',
};

function LookupRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
	return (
		<div className="flex items-center justify-between gap-2 text-xs text-destructive">
			<span>{message}</span>
			<Button type="button" variant="outline" size="sm" onClick={onRetry}>
				Reintentar
			</Button>
		</div>
	);
}

export function PendingExpensesFilterDialog({
	open,
	onOpenChange,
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
	onClear,
}: PendingExpensesFilterDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="!sm:max-w-[500px]">
				<DialogHeader>
					<DialogTitle>Filtros</DialogTitle>
					<DialogDescription>
						Filtrá por proveedor, vencimiento, obra, categoría y fecha del comprobante
					</DialogDescription>
				</DialogHeader>
				<div className="grid gap-4 py-4 sm:grid-cols-2">
					<div className="space-y-1">
						<Label htmlFor="pending-filter-supplier">Proveedor</Label>
						<Select
							value={supplierId || ALL}
							onValueChange={(v) => onSupplierIdChange(v === ALL ? '' : v)}
							disabled={suppliersError}
						>
							<SelectTrigger id="pending-filter-supplier">
								<SelectValue placeholder={suppliersLoading ? 'Cargando...' : 'Todos'} />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={ALL}>Todos</SelectItem>
								<SelectItem value={SIN_PROVEEDOR}>Sin proveedor</SelectItem>
								{suppliers.map((supplier) => (
									<SelectItem key={supplier.id} value={String(supplier.id)}>
										{supplier.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{suppliersError && (
							<LookupRetry
								message="No se pudieron cargar los proveedores"
								onRetry={onRetrySuppliers}
							/>
						)}
					</div>
					<div className="space-y-1">
						<Label htmlFor="pending-filter-due-status">Estado de vencimiento</Label>
						<Select
							value={dueStatus}
							onValueChange={(v) => onDueStatusChange(v as DueStatusFilter)}
						>
							<SelectTrigger id="pending-filter-due-status">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{Object.entries(DUE_STATUS_LABELS).map(([value, label]) => (
									<SelectItem key={value} value={value}>
										{label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="space-y-1">
						<Label htmlFor="pending-filter-work">Obra</Label>
						<Select
							value={workId || ALL}
							onValueChange={(v) => onWorkIdChange(v === ALL ? '' : v)}
							disabled={worksError}
						>
							<SelectTrigger id="pending-filter-work">
								<SelectValue placeholder={worksLoading ? 'Cargando...' : 'Todas'} />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={ALL}>Todas</SelectItem>
								{works.map((work) => (
									<SelectItem key={work.id} value={String(work.id)}>
										{work.name || `Obra #${work.id}`}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{worksError && (
							<LookupRetry message="No se pudieron cargar las obras" onRetry={onRetryWorks} />
						)}
					</div>
					<div className="space-y-1">
						<Label htmlFor="pending-filter-category">Categoría</Label>
						<Select
							value={categoryId || ALL}
							onValueChange={(v) => onCategoryIdChange(v === ALL ? '' : v)}
							disabled={categoriesError}
						>
							<SelectTrigger id="pending-filter-category">
								<SelectValue placeholder={categoriesLoading ? 'Cargando...' : 'Todas'} />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={ALL}>Todas</SelectItem>
								{categories.map((category) => (
									<SelectItem key={category.id} value={String(category.id)}>
										{category.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{categoriesError && (
							<LookupRetry
								message="No se pudieron cargar las categorías"
								onRetry={onRetryCategories}
							/>
						)}
					</div>
					<div className="space-y-1">
						<Label htmlFor="pending-filter-date-from">Fecha comprobante desde</Label>
						<Input
							id="pending-filter-date-from"
							type="date"
							value={dateFrom}
							onChange={(e) => onDateFromChange(e.target.value)}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="pending-filter-date-to">Fecha comprobante hasta</Label>
						<Input
							id="pending-filter-date-to"
							type="date"
							value={dateTo}
							onChange={(e) => onDateToChange(e.target.value)}
						/>
					</div>
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={onClear}>
						Limpiar filtros
					</Button>
					<Button onClick={() => onOpenChange(false)}>Aceptar</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
