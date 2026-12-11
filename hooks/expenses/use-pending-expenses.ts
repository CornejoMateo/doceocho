'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase-client';
import { listPendingExpenses, type PendingExpense } from '@/lib/expenses/expenses';
import { listSuppliers } from '@/lib/suppliers/suppliers';
import { getSupplierDisplayName } from '@/lib/suppliers/display-name';
import { listWorks, type Work } from '@/lib/works/works';
import { listCategories, type CashFlowCategory } from '@/lib/categories/categories';
import { addDaysToDateOnly, getLocalDate } from '@/utils/format-date';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';

export type DueStatusFilter = 'all' | 'overdue' | 'due_7' | 'due_15' | 'due_30';

export const SIN_PROVEEDOR = '__sin_proveedor__';

export type PendingExpenseGroup = {
	key: string;
	supplierName: string;
	rows: PendingExpense[];
	subtotal: number;
};

/** "vence en N" = today through today+N inclusive, excluding anything already overdue. */
function matchesDueStatus(dueDate: string | null, status: DueStatusFilter, today: string): boolean {
	if (status === 'all') return true;
	if (!dueDate) return false;
	if (status === 'overdue') return dueDate < today;
	const days = status === 'due_7' ? 7 : status === 'due_15' ? 15 : 30;
	return dueDate >= today && dueDate <= addDaysToDateOnly(today, days);
}

export function usePendingExpenses() {
	const { toast } = useToast();
	const [entries, setEntries] = useState<PendingExpense[]>([]);
	const [loading, setLoading] = useState(false);
	const [loadError, setLoadError] = useState(false);
	const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
	const [works, setWorks] = useState<Work[]>([]);
	const [categories, setCategories] = useState<CashFlowCategory[]>([]);
	const requestIdRef = useRef(0);

	const fetchEntries = async () => {
		const requestId = ++requestIdRef.current;
		setLoading(true);
		setLoadError(false);
		try {
			const { data, error } = await listPendingExpenses();
			if (error) throw error;
			if (requestId !== requestIdRef.current) return;
			setEntries(data ?? []);
		} catch (error) {
			if (requestId !== requestIdRef.current) return;
			setLoadError(true);
			toast({
				title: 'Error',
				description:
					translateError(error) || 'No se pudieron cargar los gastos pendientes de pago.',
				variant: 'destructive',
			});
		} finally {
			if (requestId === requestIdRef.current) setLoading(false);
		}
	};

	useEffect(() => {
		void fetchEntries();
		void listSuppliers().then(({ data }) =>
			setSuppliers((data ?? []).map((s) => ({ id: s.id, name: getSupplierDisplayName(s) })))
		);
		void listWorks().then(({ data }) => setWorks(data ?? []));
		void listCategories('expense').then(({ data }) => setCategories(data ?? []));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Refreshes whenever an expense or a payment changes anywhere in the app (balances derive from both).
	useEffect(() => {
		const supabase = getSupabaseClient();
		const channel = supabase
			.channel('pending-expenses-realtime')
			.on(
				'postgres_changes',
				{ event: '*', schema: 'public', table: 'expenses' },
				() => void fetchEntries()
			)
			.on(
				'postgres_changes',
				{ event: '*', schema: 'public', table: 'payments' },
				() => void fetchEntries()
			)
			.subscribe();
		return () => {
			supabase.removeChannel(channel);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const [supplierFilter, setSupplierFilter] = useState('');
	const [dueStatusFilter, setDueStatusFilter] = useState<DueStatusFilter>('all');
	const [workFilter, setWorkFilter] = useState('');
	const [categoryFilter, setCategoryFilter] = useState('');
	const [dateFrom, setDateFrom] = useState('');
	const [dateTo, setDateTo] = useState('');
	const [search, setSearch] = useState('');
	const [filterDialogOpen, setFilterDialogOpen] = useState(false);

	const activeFilterCount = [
		supplierFilter,
		dueStatusFilter !== 'all' ? dueStatusFilter : '',
		workFilter,
		categoryFilter,
		dateFrom,
		dateTo,
	].filter(Boolean).length;

	const clearFilters = () => {
		setSupplierFilter('');
		setDueStatusFilter('all');
		setWorkFilter('');
		setCategoryFilter('');
		setDateFrom('');
		setDateTo('');
	};

	const today = useMemo(() => getLocalDate(), []);

	const visibleEntries = useMemo(() => {
		return entries.filter((entry) => {
			if (supplierFilter) {
				if (supplierFilter === SIN_PROVEEDOR) {
					if (entry.supplier_id !== null) return false;
				} else if (String(entry.supplier_id ?? '') !== supplierFilter) {
					return false;
				}
			}
			if (!matchesDueStatus(entry.due_date, dueStatusFilter, today)) return false;
			if (workFilter && String(entry.work_id ?? '') !== workFilter) return false;
			if (categoryFilter && String(entry.category_id ?? '') !== categoryFilter) return false;
			if (dateFrom && entry.date < dateFrom) return false;
			if (dateTo && entry.date > dateTo) return false;
			if (search) {
				const term = search.trim().toLowerCase();
				if (term && !(entry.voucher_number ?? '').toLowerCase().includes(term)) return false;
			}
			return true;
		});
	}, [
		entries,
		supplierFilter,
		dueStatusFilter,
		workFilter,
		categoryFilter,
		dateFrom,
		dateTo,
		search,
		today,
	]);

	const groups = useMemo<PendingExpenseGroup[]>(() => {
		const map = new Map<string, PendingExpenseGroup>();
		for (const entry of visibleEntries) {
			const key = entry.supplier_id !== null ? String(entry.supplier_id) : SIN_PROVEEDOR;
			const supplierName = entry.supplier_name ?? 'Sin proveedor';
			if (!map.has(key)) map.set(key, { key, supplierName, rows: [], subtotal: 0 });
			const group = map.get(key)!;
			group.rows.push(entry);
			group.subtotal += entry.balance_ars;
		}
		return Array.from(map.values()).sort((a, b) => {
			if (a.key === SIN_PROVEEDOR) return 1;
			if (b.key === SIN_PROVEEDOR) return -1;
			return a.supplierName.localeCompare(b.supplierName);
		});
	}, [visibleEntries]);

	const grandTotal = useMemo(
		() => visibleEntries.reduce((sum, e) => sum + e.balance_ars, 0),
		[visibleEntries]
	);

	return {
		loading,
		loadError,
		entries,
		visibleEntries,
		groups,
		grandTotal,
		suppliers,
		works,
		categories,
		supplierFilter,
		setSupplierFilter,
		dueStatusFilter,
		setDueStatusFilter,
		workFilter,
		setWorkFilter,
		categoryFilter,
		setCategoryFilter,
		dateFrom,
		setDateFrom,
		dateTo,
		setDateTo,
		search,
		setSearch,
		clearFilters,
		activeFilterCount,
		filterDialogOpen,
		setFilterDialogOpen,
		refetch: fetchEntries,
	};
}
