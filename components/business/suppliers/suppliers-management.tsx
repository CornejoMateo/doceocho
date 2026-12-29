'use client';

import { EditOnly } from '@/components/permissions/edit-scope';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { useCanView } from '@/hooks/permissions/use-can-view';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PendingExpensesTab } from '@/components/business/cash-flow/incomes-expenses/pending-expenses-tab';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/components/provider/auth-provider';
import { useSuppliers } from '@/hooks/suppliers/use-suppliers';
import { Supplier, deleteSupplier, updateSupplier } from '@/lib/suppliers/suppliers';
import { getSupplierLocalities, getSupplierLocationsSearchText } from '@/lib/suppliers/locations';
import { getSupplierDisplayName, getSupplierSecondaryName } from '@/lib/suppliers/display-name';
import {
	getSuppliersAccountsSummary,
	type SupplierAccountSummary,
} from '@/lib/suppliers/account-summary';
import { Skeleton } from '@/components/ui/skeleton';
import { onlyDigits } from '@/lib/suppliers/validation';
import {
	ALL_LOCALITIES,
	SUPPLIER_STATUS_FILTERS,
	SUPPLIERS_PAGE_SIZE,
	SupplierStatusFilter,
} from '@/constants/suppliers/suppliers';
import { SuppliersTable } from '@/components/business/suppliers/suppliers-table';
import { SupplierFormDialog } from '@/components/business/suppliers/supplier-form-dialog';
import { SupplierToggleActiveDialog } from '@/components/business/suppliers/supplier-toggle-active-dialog';
import { SupplierDeleteDialog } from '@/components/business/suppliers/supplier-delete-dialog';
import { SupplierDetailsDialog } from '@/components/business/suppliers/supplier-details-dialog';
import { normalize as normalizeText } from '@/utils/normalize';
import { translateError } from '@/lib/error-translator';

const SUB_TAB_TRIGGER_CLASS =
	'shrink-0 border-b-2 border-transparent px-1 pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:border-primary focus-visible:text-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-foreground';

export function SuppliersManagement() {
	const { user, loading: authLoading } = useAuth();
	const { toast } = useToast();
	// Seeing suppliers needs the view; the action buttons below check the edit permission.
	const isAuthorized = useCanView()('cash-flow');
	const { suppliers, loading, error, refresh } = useSuppliers(isAuthorized);

	const [activeSubTab, setActiveSubTab] = useState<'suppliers' | 'pending'>('suppliers');
	const [search, setSearch] = useState('');
	const [status, setStatus] = useState<SupplierStatusFilter>('active');
	const [locality, setLocality] = useState<string>(ALL_LOCALITIES);
	const [page, setPage] = useState(1);
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editing, setEditing] = useState<Supplier | null>(null);
	const [toToggle, setToToggle] = useState<Supplier | null>(null);
	const [toDelete, setToDelete] = useState<Supplier | null>(null);
	const [busy, setBusy] = useState(false);
	const [selectedSupplier, setSelectedSupplier] = useState<{
		id: number;
		supplier: Supplier;
		name: string;
		secondaryName: string | null;
		paymentTermsDays: number | null;
	} | null>(null);

	const [balances, setBalances] = useState<Map<number, SupplierAccountSummary> | null>(null);
	const [balancesLoading, setBalancesLoading] = useState(true);
	const [balancesError, setBalancesError] = useState(false);
	// Guards against a late response (e.g. after a quick refetch on dialog close) overwriting fresher data.
	const balancesRequestIdRef = useRef(0);

	const fetchBalances = async () => {
		const requestId = ++balancesRequestIdRef.current;
		setBalancesLoading(true);
		let result: Awaited<ReturnType<typeof getSuppliersAccountsSummary>>;
		try {
			result = await getSuppliersAccountsSummary();
		} catch (err) {
			result = { data: null, error: err };
		}
		const { data, error } = result;
		if (requestId !== balancesRequestIdRef.current) return;
		if (error) {
			setBalancesError(true);
			setBalancesLoading(false);
			return;
		}
		setBalancesError(false);
		setBalances(new Map((data ?? []).map((s) => [s.supplier_id, s])));
		setBalancesLoading(false);
	};

	useEffect(() => {
		void fetchBalances();
	}, []);

	useEffect(() => setPage(1), [search, status, locality]);

	const localities = useMemo(
		() =>
			Array.from(
				new Set(
					suppliers.flatMap((s) => getSupplierLocalities(s)).filter((l) => l !== ALL_LOCALITIES)
				)
			).sort((a, b) => a.localeCompare(b)),
		[suppliers]
	);

	// Fall back to "all" when the selected locality no longer exists (e.g. after edits/deletes).
	const effectiveLocality =
		locality !== ALL_LOCALITIES && !localities.includes(locality) ? ALL_LOCALITIES : locality;

	const filtered = useMemo(() => {
		const term = normalizeText(search.trim());
		const termDigits = onlyDigits(term);
		const digitsMatch = termDigits.length >= 4;
		const has = (value: string | null) => normalizeText(value ?? '').includes(term);
		return suppliers.filter((s) => {
			if (status === 'active' && !s.is_active) return false;
			if (status === 'inactive' && s.is_active) return false;
			if (
				effectiveLocality !== ALL_LOCALITIES &&
				!getSupplierLocalities(s).includes(effectiveLocality)
			)
				return false;
			if (!term) return true;
			return (
				has(s.name) ||
				has(s.business_name) ||
				has(s.category) ||
				has(s.email) ||
				has(getSupplierLocationsSearchText(s)) ||
				(digitsMatch &&
					((s.tax_id ?? '').includes(termDigits) || (s.whatsapp ?? '').includes(termDigits)))
			);
		});
	}, [suppliers, search, status, effectiveLocality]);

	const totalPages = Math.max(1, Math.ceil(filtered.length / SUPPLIERS_PAGE_SIZE));
	const currentPage = Math.min(page, totalPages);
	const pageItems = filtered.slice(
		(currentPage - 1) * SUPPLIERS_PAGE_SIZE,
		currentPage * SUPPLIERS_PAGE_SIZE
	);

	if (authLoading) {
		return (
			<div className="space-y-4" aria-busy="true">
				<Skeleton className="h-8 w-48" />
				<Skeleton className="h-40 w-full" />
			</div>
		);
	}

	if (!isAuthorized) {
		return (
			<Card className="p-12 bg-card border-border text-center">
				<p className="text-muted-foreground">No tenés permisos para ver esta sección.</p>
			</Card>
		);
	}

	const openForm = (supplier: Supplier | null) => {
		setEditing(supplier);
		setIsFormOpen(true);
	};

	const handleFormOpenChange = (open: boolean) => {
		setIsFormOpen(open);
		if (!open) setEditing(null);
	};

	const handleSupplierDetailsOpenChange = (open: boolean) => {
		if (!open) setSelectedSupplier(null);
	};

	const handleSupplierDetailsClosed = (changed: boolean) => {
		if (changed) void fetchBalances();
	};

	const handleSaved = async () => {
		handleFormOpenChange(false);
		await reloadList();
	};

	const reloadList = async () => {
		const { ok, message } = await refresh();
		if (!ok) {
			toast({
				title: 'No se pudo actualizar la lista',
				description: message ?? 'Los cambios se guardaron, pero no se pudo recargar el listado.',
				variant: 'destructive',
			});
		}
	};

	const confirmToggleActive = async () => {
		if (!toToggle || busy) return;
		const supplier = toToggle;
		setBusy(true);
		const next = !supplier.is_active;
		try {
			const { error } = await updateSupplier(supplier.id, { is_active: next });
			if (error) throw error;
			toast({ title: next ? 'Proveedor activado' : 'Proveedor desactivado' });
			setToToggle(null);
			await reloadList();
		} catch (error) {
			toast({
				title: 'Error',
				description:
					translateError(error) || 'Ocurrió un error inesperado, por favor volvé a intentarlo.',
				variant: 'destructive',
			});
		} finally {
			setBusy(false);
		}
	};

	const confirmDelete = async () => {
		if (!toDelete) return;
		setBusy(true);
		try {
			const { error } = await deleteSupplier(toDelete.id);
			if (error) throw error;
			toast({ title: 'Proveedor eliminado' });
			setToDelete(null);
			await reloadList();
		} catch (error) {
			toast({
				title: 'No se pudo eliminar',
				description:
					translateError(error) || 'Ocurrió un error inesperado, por favor volvé a intentarlo.',
				variant: 'destructive',
			});
		} finally {
			setBusy(false);
		}
	};

	return (
		<TabsPrimitive.Root
			value={activeSubTab}
			onValueChange={(value) => setActiveSubTab(value as 'suppliers' | 'pending')}
			className="space-y-4"
		>
			<div className="overflow-x-auto">
				<TabsPrimitive.List className="flex w-max gap-6 border-b border-border">
					<TabsPrimitive.Trigger value="suppliers" className={SUB_TAB_TRIGGER_CLASS}>
						Proveedores
					</TabsPrimitive.Trigger>
					<TabsPrimitive.Trigger value="pending" className={SUB_TAB_TRIGGER_CLASS}>
						Pendientes de pago
					</TabsPrimitive.Trigger>
				</TabsPrimitive.List>
			</div>

			<TabsPrimitive.Content value="suppliers" className="space-y-4">
				<div className="flex justify-end">
					<EditOnly edit="cash-flow">
						<Button onClick={() => openForm(null)} className="gap-2">
							<Plus className="h-4 w-4" />
							Nuevo proveedor
						</Button>
					</EditOnly>
				</div>

				<div className="flex flex-col gap-3 sm:flex-row">
					<div className="relative flex-1">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<Input
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder="Buscar por nombre, razón social, CUIT, rubro, email o ubicación"
							className="pl-9"
						/>
					</div>
					<Select value={status} onValueChange={(v) => setStatus(v as SupplierStatusFilter)}>
						<SelectTrigger className="sm:w-[160px]">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{SUPPLIER_STATUS_FILTERS.map((f) => (
								<SelectItem key={f.value} value={f.value}>
									{f.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					{(localities.length > 0 || effectiveLocality !== ALL_LOCALITIES) && (
						<Select value={effectiveLocality} onValueChange={setLocality}>
							<SelectTrigger className="sm:w-[180px]">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={ALL_LOCALITIES}>Todas las localidades</SelectItem>
								{localities.map((l) => (
									<SelectItem key={l} value={l}>
										{l}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</div>

				{loading ? (
					<Card className="p-8 text-center text-muted-foreground">Cargando proveedores...</Card>
				) : error ? (
					<Card className="p-8 text-center space-y-3">
						<p className="text-destructive">{error}</p>
						<Button variant="outline" onClick={() => refresh()}>
							Reintentar
						</Button>
					</Card>
				) : filtered.length === 0 ? (
					<Card className="bg-card border-border p-8 text-center text-muted-foreground">
						{suppliers.length === 0
							? 'Todavía no hay proveedores registrados'
							: 'No hay proveedores que coincidan con la búsqueda'}
					</Card>
				) : (
					<>
						<SuppliersTable
							suppliers={pageItems}
							busy={busy}
							onEdit={openForm}
							onToggleActive={(supplier) => setToToggle((current) => current ?? supplier)}
							onDelete={setToDelete}
							onSupplierClick={(supplier) =>
								setSelectedSupplier({
									id: supplier.id,
									supplier,
									name: getSupplierDisplayName(supplier),
									secondaryName: getSupplierSecondaryName(supplier),
									paymentTermsDays: supplier.payment_terms_days,
								})
							}
							balances={balances}
							balancesLoading={balancesLoading}
							balancesError={balancesError}
						/>
						<PaginationControls
							currentPage={currentPage}
							totalPages={totalPages}
							totalItems={filtered.length}
							itemsPerPage={SUPPLIERS_PAGE_SIZE}
							onPageChange={setPage}
							itemLabel="proveedores"
						/>
					</>
				)}

				<SupplierFormDialog
					open={isFormOpen}
					supplier={editing}
					onOpenChange={handleFormOpenChange}
					onSaved={handleSaved}
				/>
				<SupplierToggleActiveDialog
					supplier={toToggle}
					loading={busy}
					onConfirm={confirmToggleActive}
					onCancel={() => setToToggle(null)}
				/>
				<SupplierDeleteDialog
					supplier={toDelete}
					loading={busy}
					onConfirm={confirmDelete}
					onCancel={() => setToDelete(null)}
				/>
				<SupplierDetailsDialog
					supplierId={selectedSupplier?.id ?? null}
					supplier={selectedSupplier?.supplier ?? null}
					supplierName={selectedSupplier?.name ?? ''}
					supplierSecondaryName={selectedSupplier?.secondaryName ?? null}
					supplierPaymentTermsDays={selectedSupplier?.paymentTermsDays ?? null}
					open={!!selectedSupplier}
					onOpenChange={handleSupplierDetailsOpenChange}
					onClosed={handleSupplierDetailsClosed}
				/>
			</TabsPrimitive.Content>

			<TabsPrimitive.Content value="pending">
				<PendingExpensesTab />
			</TabsPrimitive.Content>
		</TabsPrimitive.Root>
	);
}
