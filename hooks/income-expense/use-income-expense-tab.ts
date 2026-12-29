'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
	CashFlowCategory,
	CategoryKind,
	createCategory,
	listCategories,
	reactivateCategory,
} from '@/lib/categories/categories';
import {
	VoucherType,
	createVoucherType,
	listVoucherTypes,
	reactivateVoucherType,
} from '@/lib/voucher-types/voucher-types';
import { Work, listWorks } from '@/lib/works/works';
import { BudgetOption, listBudgetsByWorkId } from '@/lib/budgets/budgets';
import { PaymentMethod, listPaymentMethods } from '@/lib/payment-methods/payment-methods';
import { BankAccount, listBankAccounts } from '@/lib/cash-flow/cash-flow';
import {
	PerceptionType,
	createPerceptionType,
	listPerceptionTypes,
	reactivatePerceptionType,
} from '@/lib/perception-types/perception-types';
import {
	OTHER_ENTITY_OPTION,
	resolveOtherEntity,
	upsertById,
} from '@/helpers/shared/resolve-other-entity';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { computeIvaAndTotal, IVA_RATES } from '@/constants/cashflow/iva';
import {
	formatCurrencyWithoutSymbol,
	parseArsToNumber,
	roundToTwoDecimals,
} from '@/utils/formats-money';
import {
	addDaysToDateOnly,
	getLocalDate,
	getLocalMonth,
	isValidIvaMonth,
} from '@/utils/format-date';
import { FUTURE_YEARS_AHEAD, PAST_YEARS_BACK } from '@/constants/cashflow/fixed-expenses';
import type { StagedFile } from '@/components/business/shared/attachments/file-attachments';
import {
	type Perception,
	type PerceptionFormRow,
	hasInvalidPerceptionRow,
	rowsToPerceptions,
	resolvePerceptionRows,
	sumPerceptionRows,
	perceptionsToRows,
} from '@/helpers/income-expense/perceptions';
import { uploadFileExpense } from '@/lib/expenses/files-expenses';
import { uploadFileIncome } from '@/lib/incomes/files-incomes';
import { pluralFiles, attachments, notAttachments } from '@/helpers/attachments/attachments';
import { getVoucherDuplicateMessage } from '@/helpers/income-expense/voucher-duplicate-error';

const UPLOAD_FILE_BY_KIND = {
	expense: uploadFileExpense,
	income: uploadFileIncome,
} as const;

export type PartyOption = {
	id: number;
	name: string;
	sublabel?: string;
	keywords?: string[];
	isSettled?: boolean;
	paymentTermsDays?: number | null;
	// Only set by Collections' loadAccounts, to auto-select the account's work; Pagos' purchases never set it.
	work_id?: number | null;
};

// Normalized shape shared by incomes and expenses; party_* is client/supplier depending on kind.
export type IncomeExpenseEntry = {
	id: number;
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	voucher_type_name: string;
	work_id: number | null;
	work_name: string | null;
	party_id: number | null;
	party_name: string;
	// Secondary line: Apellido Nombre (client) or Nombre (supplier), shown only when party_name is a business_name.
	party_secondary_name?: string | null;
	category_id: number | null;
	category_name: string;
	// Ingresos-only (Decision: budget-id-income-only); undefined/null for Gastos entries.
	budget_id?: number | null;
	budget_number?: string | null;
	budget_type?: string | null;
	budget_amount_ars?: number | null;
	budget_accepted?: boolean | null;
	budget_sold?: boolean | null;
	budget_lost?: boolean | null;
	description: string | null;
	net_amount: number;
	iva_percent: number;
	iva_amount: number;
	total_amount: number;
	payment_method_id: number | null;
	payment_method_name: string | null;
	bank_account_id: number | null;
	bank_account_name: string | null;
	perceptions: Perception[];
	due_date: string | null;
	iva_month: string;
};

// Boolean flags for fields that fail validation on submit; drives inline field errors in the dialog.
export type IncomeExpenseFormErrors = Partial<
	Record<
		'date' | 'netAmount' | 'perceptions' | 'category' | 'voucherType' | 'dueDate' | 'ivaMonth',
		boolean
	>
>;

// Optional overrides applied over the blank defaults when opening the create form (e.g. from a fixed expense).
export type EntryPrefill = {
	date?: string;
	description?: string | null;
	net_amount?: number;
	iva_percent?: number;
	category_id?: number | null;
};

export type EntrySavePayload = {
	date: string;
	voucher_number: string | null;
	voucher_type_id: number | null;
	work_id: number | null;
	party_id: number | null;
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
	due_date: string | null;
	iva_month: string;
};

type UseIncomeExpenseTabConfig = {
	categoryKind: CategoryKind;
	listEntries: (year: number) => Promise<{ data: IncomeExpenseEntry[] | null; error: any }>;
	createEntry: (input: EntrySavePayload) => Promise<{ data?: { id: number } | null; error: any }>;
	updateEntry: (id: number, input: EntrySavePayload) => Promise<{ error: any }>;
	deleteEntry: (id: number) => Promise<{ error: any; orphanedPaths?: string[] }>;
	listParties: () => Promise<{ data: PartyOption[] | null; error: any }>;
	onEntryCreated?: (id: number) => void;
	attachmentsKind?: 'expense' | 'income';
	// Ingresos-only: enables fetching/clearing budgets by selected work. Gastos omits this.
	supportsBudget?: boolean;
	// Caps the description field; defaults to 300. Gastos sets 2000 (expenses.description).
	descriptionMaxLength?: number;
	labels: {
		entityLabel: string;
		loadError: string;
		saveError: string;
		deleteError: string;
		createdToast: string;
		updatedToast: string;
		deletedToast: string;
	};
};

export function useIncomeExpenseTab(config: UseIncomeExpenseTabConfig) {
	const { toast } = useToast();

	// Year-scoped fetch; other filters stay in-memory.
	const currentYear = Number(getLocalDate().slice(0, 4));
	const yearOptions = useMemo(
		() =>
			Array.from(
				{ length: FUTURE_YEARS_AHEAD + PAST_YEARS_BACK + 1 },
				(_, i) => currentYear + FUTURE_YEARS_AHEAD - i
			),
		[currentYear]
	);
	const [year, setYear] = useState(currentYear);

	const [entries, setEntries] = useState<IncomeExpenseEntry[]>([]);
	const [loadingList, setLoadingList] = useState(false);
	const [loadedYear, setLoadedYear] = useState<number | null>(null);
	const entriesRequestIdRef = useRef(0);
	const formSessionRef = useRef(0);
	const submittingRef = useRef(false);

	const [categories, setCategories] = useState<CashFlowCategory[]>([]);
	const [voucherTypes, setVoucherTypes] = useState<VoucherType[]>([]);
	const [works, setWorks] = useState<Work[]>([]);
	const pinnedWorksRef = useRef<Map<number, Work>>(new Map());
	const [budgets, setBudgets] = useState<BudgetOption[]>([]);
	const [loadingBudgets, setLoadingBudgets] = useState(false);
	const pinnedBudgetsRef = useRef<Map<number, BudgetOption>>(new Map());
	const budgetsRequestIdRef = useRef(0);
	const [parties, setParties] = useState<PartyOption[]>([]);
	const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
	const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
	const [perceptionTypes, setPerceptionTypes] = useState<PerceptionType[]>([]);

	const activeCategories = useMemo(() => categories.filter((c) => c.is_active), [categories]);
	const activeVoucherTypes = useMemo(() => voucherTypes.filter((v) => v.is_active), [voucherTypes]);
	const activePaymentMethods = useMemo(
		() => paymentMethods.filter((m) => m.is_active),
		[paymentMethods]
	);
	const activeBankAccounts = useMemo(() => bankAccounts.filter((b) => b.is_active), [bankAccounts]);
	const activePerceptionTypes = useMemo(
		() => perceptionTypes.filter((p) => p.is_active),
		[perceptionTypes]
	);

	const fetchEntries = async (targetYear: number) => {
		const requestId = ++entriesRequestIdRef.current;
		setLoadingList(true);
		setLoadedYear(null);
		try {
			const { data, error } = await config.listEntries(targetYear);
			if (error) throw error;
			if (requestId !== entriesRequestIdRef.current) return;
			setEntries(data ?? []);
			setLoadedYear(targetYear);
		} catch (error) {
			if (requestId !== entriesRequestIdRef.current) return;
			toast({
				title: 'Error',
				description: translateError(error) || config.labels.loadError,
				variant: 'destructive',
			});
		} finally {
			if (requestId === entriesRequestIdRef.current) setLoadingList(false);
		}
	};

	const fetchCategories = async () => {
		const { data, error } = await listCategories(config.categoryKind);
		if (error) return;
		setCategories(data ?? []);
	};

	const fetchVoucherTypes = async () => {
		const { data, error } = await listVoucherTypes();
		if (error) return;
		setVoucherTypes(data ?? []);
	};

	const fetchWorks = async () => {
		const { data, error } = await listWorks();
		if (error) return;
		const fetched = data ?? [];
		const fetchedIds = new Set(fetched.map((w) => w.id));
		const stillPinned = Array.from(pinnedWorksRef.current.values()).filter(
			(w) => !fetchedIds.has(w.id)
		);
		setWorks([...fetched, ...stillPinned]);
	};

	// Candidate budgets for the "Presupuesto asociado" picker, scoped to the selected work.
	// Keeps any pinned (currently-selected, possibly lost) budget visible even if it's not in
	// the fresh fetch, and on error/stale response falls back to the pinned set instead of
	// silently dropping the saved budget_id.
	const fetchBudgetsForWork = async (workIdValue: string) => {
		if (!config.supportsBudget) return;
		const requestId = ++budgetsRequestIdRef.current;
		if (!workIdValue) {
			setBudgets(Array.from(pinnedBudgetsRef.current.values()));
			setLoadingBudgets(false);
			return;
		}
		setLoadingBudgets(true);
		try {
			const { data, error } = await listBudgetsByWorkId(Number(workIdValue));
			if (requestId !== budgetsRequestIdRef.current) return;
			if (error) {
				setBudgets(Array.from(pinnedBudgetsRef.current.values()));
				return;
			}
			const fetched = data ?? [];
			const fetchedIds = new Set(fetched.map((b) => b.id));
			const stillPinned = Array.from(pinnedBudgetsRef.current.values()).filter(
				(b) => !fetchedIds.has(b.id)
			);
			setBudgets([...fetched, ...stillPinned]);
		} finally {
			if (requestId === budgetsRequestIdRef.current) setLoadingBudgets(false);
		}
	};

	const fetchParties = async () => {
		const { data, error } = await config.listParties();
		if (error) return;
		setParties(data ?? []);
	};

	const fetchPaymentMethods = async () => {
		const { data, error } = await listPaymentMethods();
		if (error) {
			// Surface the failure; otherwise the selector stays empty with no explanation on submit.
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudieron cargar los medios de pago',
				variant: 'destructive',
			});
			return;
		}
		setPaymentMethods(data ?? []);
	};

	// Fetches all accounts (not just active) so an edit can still show an account that was deactivated later.
	const fetchBankAccounts = async () => {
		const { data, error } = await listBankAccounts();
		if (error) return;
		setBankAccounts(data ?? []);
	};

	const fetchPerceptionTypes = async () => {
		const { data, error } = await listPerceptionTypes();
		if (error) return;
		setPerceptionTypes(data ?? []);
	};

	useEffect(() => {
		void fetchCategories();
		void fetchVoucherTypes();
		void fetchWorks();
		void fetchParties();
		void fetchPaymentMethods();
		void fetchBankAccounts();
		void fetchPerceptionTypes();
	}, []);

	useEffect(() => {
		void fetchEntries(year);
	}, [year]);

	// Filters (applied in-memory over the fetched list)
	const [dateFrom, setDateFrom] = useState('');
	const [dateTo, setDateTo] = useState('');
	const [filterWorkId, setFilterWorkId] = useState('');
	const [filterPartyId, setFilterPartyId] = useState('');
	const [filterCategoryId, setFilterCategoryId] = useState('');
	const [search, setSearch] = useState('');
	const [filterDialogOpen, setFilterDialogOpen] = useState(false);

	const activeFilterCount = useMemo(() => {
		return [dateFrom, dateTo, filterWorkId, filterPartyId, filterCategoryId].filter(Boolean).length;
	}, [dateFrom, dateTo, filterWorkId, filterPartyId, filterCategoryId]);

	const visibleEntries = useMemo(() => {
		return entries.filter((entry) => {
			if (dateFrom && entry.date < dateFrom) return false;
			if (dateTo && entry.date > dateTo) return false;
			if (filterWorkId && String(entry.work_id ?? '') !== filterWorkId) return false;
			if (filterPartyId && String(entry.party_id) !== filterPartyId) return false;
			if (filterCategoryId && String(entry.category_id) !== filterCategoryId) return false;
			if (search) {
				const term = search.trim().toLowerCase();
				const haystack =
					`${entry.voucher_number ?? ''} ${entry.description ?? ''} ${entry.party_name} ${entry.party_secondary_name ?? ''}`.toLowerCase();
				if (term && !haystack.includes(term)) return false;
			}
			return true;
		});
	}, [entries, dateFrom, dateTo, filterWorkId, filterPartyId, filterCategoryId, search]);

	const summary = useMemo(() => {
		const count = visibleEntries.length;
		const totalNet = visibleEntries.reduce((sum, e) => sum + Number(e.net_amount), 0);
		const totalIva = visibleEntries.reduce((sum, e) => sum + Number(e.iva_amount), 0);
		const totalGross = visibleEntries.reduce((sum, e) => sum + Number(e.total_amount), 0);
		return { count, totalNet, totalIva, totalGross, average: count > 0 ? totalGross / count : 0 };
	}, [visibleEntries]);

	// Clears only the modal filters, not search (mirrors balances-tab's resetFilters leaving searchTerm untouched).
	const clearFilters = () => {
		setDateFrom('');
		setDateTo('');
		setFilterWorkId('');
		setFilterPartyId('');
		setFilterCategoryId('');
	};

	// Form dialog state
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingEntry, setEditingEntry] = useState<IncomeExpenseEntry | null>(null);
	const [date, setDate] = useState(getLocalDate());
	const [dueDate, setDueDate] = useState('');
	const [dueDateTouched, setDueDateTouched] = useState(false);
	const [voucherNumber, setVoucherNumber] = useState('');
	const [voucherTypeId, setVoucherTypeId] = useState('');
	const [workId, setWorkIdState] = useState('');
	const [budgetId, setBudgetIdState] = useState('');
	const [partyId, setPartyId] = useState('');
	const [categoryId, setCategoryId] = useState('');
	const [categoryOtherName, setCategoryOtherName] = useState('');
	const [voucherTypeOtherName, setVoucherTypeOtherName] = useState('');
	const [description, setDescription] = useState('');
	const [netAmount, setNetAmount] = useState('');
	const [ivaPercent, setIvaPercent] = useState<number>(IVA_RATES[0]);
	const [paymentMethodId, setPaymentMethodId] = useState('none');
	const [bankAccountId, setBankAccountId] = useState('none');
	const [ivaMonth, setIvaMonthState] = useState(getLocalMonth());
	const [perceptionRows, setPerceptionRows] = useState<PerceptionFormRow[]>([]);
	const [saving, setSaving] = useState(false);
	const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
	const [errors, setErrors] = useState<IncomeExpenseFormErrors>({});
	const clearError = (field: keyof IncomeExpenseFormErrors) => {
		setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
	};

	const addPerceptionRow = () =>
		setPerceptionRows((prev) => [...prev, { typeId: '', name: '', amountStr: '' }]);
	const removePerceptionRow = (index: number) =>
		setPerceptionRows((prev) => prev.filter((_, i) => i !== index));
	// Switching type clears any leftover "Otro" name; name is only meaningful for OTHER_PERCEPTION_TYPE.
	const setPerceptionTypeId = (index: number, value: string) => {
		setPerceptionRows((prev) =>
			prev.map((row, i) => (i === index ? { ...row, typeId: value, name: '' } : row))
		);
		clearError('perceptions');
	};
	const setPerceptionOtherName = (index: number, value: string) => {
		setPerceptionRows((prev) =>
			prev.map((row, i) => (i === index ? { ...row, name: value } : row))
		);
		clearError('perceptions');
	};
	const setPerceptionAmount = (index: number, value: string) => {
		setPerceptionRows((prev) =>
			prev.map((row, i) => (i === index ? { ...row, amountStr: value } : row))
		);
		clearError('perceptions');
	};

	const parsedNetAmount = roundToTwoDecimals(parseArsToNumber(netAmount));
	const { ivaAmount } = computeIvaAndTotal(parsedNetAmount, ivaPercent);
	const perceptionsTotal = sumPerceptionRows(perceptionRows);
	const totalAmount = roundToTwoDecimals(parsedNetAmount + ivaAmount + perceptionsTotal);
	const descriptionMaxLength = config.descriptionMaxLength ?? 300;

	const suggestDueDate = (dateValue: string, partyIdValue: string): string => {
		const termsDays = parties.find((p) => String(p.id) === partyIdValue)?.paymentTermsDays;
		if (!dateValue || termsDays == null) return '';
		return addDaysToDateOnly(dateValue, termsDays);
	};

	const resetForm = () => {
		setDate(getLocalDate());
		setDueDate('');
		setDueDateTouched(false);
		setVoucherNumber('');
		setVoucherTypeId('');
		setVoucherTypeOtherName('');
		setWorkIdState('');
		setBudgetIdState('');
		// A pinned budget belongs to the entry/work it was pinned for; it must not survive into
		// the next (blank) create session.
		if (config.supportsBudget) pinnedBudgetsRef.current.clear();
		setPartyId('');
		setCategoryId('');
		setCategoryOtherName('');
		setDescription('');
		setNetAmount('');
		setIvaPercent(IVA_RATES[0]);
		setPaymentMethodId('none');
		setBankAccountId('none');
		setIvaMonthState(getLocalMonth());
		setPerceptionRows([]);
		setErrors({});
		setStagedFiles([]);
	};

	const handleAdd = (prefill?: EntryPrefill) => {
		formSessionRef.current += 1;
		setEditingEntry(null);
		resetForm();
		if (prefill) {
			if (prefill.date !== undefined) setDate(prefill.date);
			if (prefill.description !== undefined) setDescription(prefill.description ?? '');
			if (prefill.net_amount !== undefined)
				setNetAmount(formatCurrencyWithoutSymbol(prefill.net_amount));
			if (prefill.iva_percent !== undefined) setIvaPercent(prefill.iva_percent);
			if (prefill.category_id !== undefined)
				setCategoryId(prefill.category_id ? String(prefill.category_id) : '');
		}
		setIsFormOpen(true);
	};

	const handleEdit = (entry: IncomeExpenseEntry) => {
		formSessionRef.current += 1;
		setEditingEntry(entry);
		setDate(entry.date);
		setDueDate(entry.due_date ?? '');
		setDueDateTouched(true);
		setVoucherNumber(entry.voucher_number ?? '');
		setVoucherTypeId(entry.voucher_type_id ? String(entry.voucher_type_id) : '');
		setVoucherTypeOtherName('');
		setWorkIdState(entry.work_id ? String(entry.work_id) : '');
		if (config.supportsBudget) {
			// Drop any pin left over from a previously-edited entry/work before (maybe) pinning
			// this entry's own budget -- otherwise it leaks into whatever work is edited next.
			pinnedBudgetsRef.current.clear();
			if (entry.budget_id) {
				const pinned: BudgetOption = {
					id: entry.budget_id,
					number: entry.budget_number ?? null,
					type: entry.budget_type ?? null,
					amount_ars: entry.budget_amount_ars ?? null,
					accepted: entry.budget_accepted ?? null,
					sold: entry.budget_sold ?? null,
					lost: entry.budget_lost ?? null,
				};
				pinnedBudgetsRef.current.set(pinned.id, pinned);
				setBudgets([pinned]);
				setBudgetIdState(String(entry.budget_id));
			} else {
				setBudgets([]);
				setBudgetIdState('');
			}
		}
		setPartyId(entry.party_id ? String(entry.party_id) : '');
		setCategoryId(entry.category_id ? String(entry.category_id) : '');
		setCategoryOtherName('');
		setDescription(entry.description ?? '');
		setNetAmount(formatCurrencyWithoutSymbol(entry.net_amount));
		setIvaPercent(entry.iva_percent);
		setPaymentMethodId(entry.payment_method_id ? String(entry.payment_method_id) : 'none');
		setBankAccountId(entry.bank_account_id ? String(entry.bank_account_id) : 'none');
		setIvaMonthState(entry.iva_month);
		setPerceptionRows(perceptionsToRows(entry.perceptions));
		setErrors({});
		setStagedFiles([]);
		setIsFormOpen(true);
	};

	const handleFormOpenChange = (open: boolean) => {
		if (!open && saving) return;
		setIsFormOpen(open);
		if (!open) {
			formSessionRef.current += 1;
			setEditingEntry(null);
			setStagedFiles([]);
		}
	};

	// From the "+ Nueva obra" modal: adds the new work to the list and selects it.
	const handleWorkCreated = (work: Work) => {
		pinnedWorksRef.current.set(work.id, work);
		setWorks((prev) => upsertById(prev, [work]));
		setWorkIdState(String(work.id));
		// New work: any previously-selected budget belonged to the old work.
		if (config.supportsBudget) {
			setBudgetIdState('');
			pinnedBudgetsRef.current.clear();
		}
	};

	// Exposed setter for the Obra field: a user-driven work change/clear invalidates the budget pick.
	const handleWorkIdChange = (value: string) => {
		setWorkIdState(value);
		if (config.supportsBudget) {
			setBudgetIdState('');
			pinnedBudgetsRef.current.clear();
		}
	};

	const uploadStagedFiles = async (staged: StagedFile[], entityId: number): Promise<number> => {
		const uploadFile = config.attachmentsKind ? UPLOAD_FILE_BY_KIND[config.attachmentsKind] : null;
		if (!uploadFile) return 0;
		let failed = 0;
		for (const entry of staged) {
			try {
				const { error } = await uploadFile(entityId, entry.file, null, entry.fileName);
				if (error) failed += 1;
			} catch {
				failed += 1;
			}
		}
		return failed;
	};

	useEffect(() => {
		if (!isFormOpen) return;
		void fetchCategories();
		void fetchVoucherTypes();
		void fetchPaymentMethods();
		void fetchBankAccounts();
		void fetchPerceptionTypes();
	}, [isFormOpen]);

	useEffect(() => {
		void fetchBudgetsForWork(workId);
	}, [workId]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (submittingRef.current) return;
		submittingRef.current = true;
		const nextErrors: IncomeExpenseFormErrors = {};
		if (!isValidIvaMonth(ivaMonth)) nextErrors.ivaMonth = true;
		if (!date) nextErrors.date = true;
		if (dueDate && date && dueDate < date) nextErrors.dueDate = true;
		if (!Number.isFinite(parsedNetAmount) || parsedNetAmount < 0) nextErrors.netAmount = true;
		if (hasInvalidPerceptionRow(perceptionRows)) nextErrors.perceptions = true;
		if (categoryId === OTHER_ENTITY_OPTION && !categoryOtherName.trim()) nextErrors.category = true;
		if (voucherTypeId === OTHER_ENTITY_OPTION && !voucherTypeOtherName.trim())
			nextErrors.voucherType = true;
		if (Object.keys(nextErrors).length > 0) {
			setErrors(nextErrors);
			toast({ title: 'Completá los campos obligatorios', variant: 'destructive' });
			submittingRef.current = false;
			return;
		}
		setErrors({});
		const submissionSession = formSessionRef.current;
		const stagedAtSubmit = stagedFiles;
		setSaving(true);
		try {
			let resolvedPerceptionRows = perceptionRows;
			let resolvedVoucherTypeId = voucherTypeId ? Number(voucherTypeId) : null;
			let resolvedCategoryId = categoryId ? Number(categoryId) : null;
			try {
				const resolved = await resolvePerceptionRows(
					perceptionRows,
					perceptionTypes,
					(name) => createPerceptionType({ name }),
					listPerceptionTypes,
					reactivatePerceptionType
				);
				resolvedPerceptionRows = resolved.rows;
				if (resolved.createdTypes.length > 0) {
					setPerceptionTypes((prev) => upsertById(prev, resolved.createdTypes));
				}
				if (voucherTypeId === OTHER_ENTITY_OPTION) {
					const resolvedVoucherType = await resolveOtherEntity(
						voucherTypeOtherName,
						voucherTypes,
						(name) => createVoucherType({ name }),
						listVoucherTypes,
						reactivateVoucherType,
						'voucher_types_name_unique_idx'
					);
					setVoucherTypes((prev) => upsertById(prev, [resolvedVoucherType]));
					resolvedVoucherTypeId = resolvedVoucherType.id;
				}
				if (categoryId === OTHER_ENTITY_OPTION) {
					const resolvedCategory = await resolveOtherEntity(
						categoryOtherName,
						categories,
						(name) => createCategory({ name, kind: config.categoryKind }),
						() => listCategories(config.categoryKind),
						reactivateCategory,
						'cash_flow_categories_kind_name_unique_idx'
					);
					setCategories((prev) => upsertById(prev, [resolvedCategory]));
					resolvedCategoryId = resolvedCategory.id;
				}
			} catch (error) {
				toast({
					title: 'Error',
					description: translateError(error) || 'No se pudo crear el registro.',
					variant: 'destructive',
				});
				return;
			}
			const payload: EntrySavePayload = {
				date,
				due_date: dueDate || null,
				voucher_number: voucherNumber.trim() || null,
				voucher_type_id: resolvedVoucherTypeId,
				work_id: workId ? Number(workId) : null,
				party_id: partyId ? Number(partyId) : null,
				category_id: resolvedCategoryId,
				budget_id: config.supportsBudget && budgetId ? Number(budgetId) : null,
				description: description.trim().slice(0, descriptionMaxLength) || null,
				net_amount: parsedNetAmount,
				iva_percent: ivaPercent,
				iva_amount: ivaAmount,
				total_amount: totalAmount,
				payment_method_id: paymentMethodId === 'none' ? null : Number(paymentMethodId),
				bank_account_id: bankAccountId === 'none' ? null : Number(bankAccountId),
				perceptions: rowsToPerceptions(resolvedPerceptionRows),
				iva_month: ivaMonth,
			};
			if (editingEntry) {
				const { error } = await config.updateEntry(editingEntry.id, payload);
				if (error) throw error;
				toast({ title: config.labels.updatedToast });
			} else {
				const { data, error } = await config.createEntry(payload);
				if (error) throw error;
				if (data?.id !== undefined) config.onEntryCreated?.(data.id);
				if (!config.attachmentsKind) {
					toast({ title: config.labels.createdToast });
				} else if (data?.id === undefined && stagedAtSubmit.length > 0) {
					throw new Error(
						`No se pudo obtener el identificador del ${config.labels.entityLabel} creado; los archivos adjuntos no se subieron.`
					);
				} else {
					const failed =
						data?.id !== undefined && stagedAtSubmit.length > 0
							? await uploadStagedFiles(stagedAtSubmit, data.id)
							: 0;
					if (submissionSession === formSessionRef.current) setStagedFiles([]);
					if (failed > 0) {
						toast({
							variant: 'destructive',
							title: 'Archivos adjuntos pendientes',
							description: `El ${config.labels.entityLabel} se creó, pero ${failed} de ${pluralFiles(stagedAtSubmit.length)} ${notAttachments(failed)}. Podés reintentarlos desde la vista de edición.`,
						});
					} else if (stagedAtSubmit.length > 0) {
						toast({
							title: config.labels.createdToast,
							description: `${attachments(stagedAtSubmit.length)} ${pluralFiles(stagedAtSubmit.length)}.`,
						});
					} else {
						toast({ title: config.labels.createdToast });
					}
				}
			}
			if (submissionSession === formSessionRef.current) {
				setIsFormOpen(false);
				setEditingEntry(null);
			}
			// `year` is the one from this submit's render; the dialog blocks changing it while saving.
			await fetchEntries(year);
		} catch (error) {
			const duplicateMessage = getVoucherDuplicateMessage(
				error,
				config.categoryKind as 'income' | 'expense'
			);
			toast({
				title: 'Error',
				description: duplicateMessage ?? (translateError(error) || config.labels.saveError),
				variant: 'destructive',
			});
		} finally {
			setSaving(false);
			submittingRef.current = false;
		}
	};

	// Delete confirm state
	const [entryToDelete, setEntryToDelete] = useState<IncomeExpenseEntry | null>(null);
	const [deleting, setDeleting] = useState(false);

	const confirmDelete = async () => {
		if (!entryToDelete) return;
		setDeleting(true);
		try {
			const { error, orphanedPaths } = await config.deleteEntry(entryToDelete.id);
			if (error) throw error;
			toast({ title: config.labels.deletedToast });
			if (orphanedPaths && orphanedPaths.length > 0) {
				toast({
					title: 'Archivos no eliminados',
					description: `${orphanedPaths.length} ${orphanedPaths.length === 1 ? 'no se pudo' : 'no se pudieron'} eliminar del almacenamiento.`,
					variant: 'destructive',
				});
			}
			await fetchEntries(year);
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || config.labels.deleteError,
				variant: 'destructive',
			});
		} finally {
			setDeleting(false);
			setEntryToDelete(null);
		}
	};

	return {
		year,
		setYear,
		yearOptions,
		loadingList,
		canExport: !loadingList && loadedYear === year,
		entries,
		visibleEntries,
		fetchEntries,
		categories,
		activeCategories,
		voucherTypes,
		activeVoucherTypes,
		works,
		budgets,
		loadingBudgets,
		parties,
		paymentMethods,
		activePaymentMethods,
		bankAccounts,
		activeBankAccounts,
		perceptionTypes,
		activePerceptionTypes,
		descriptionMaxLength,
		summary,
		dateFrom,
		setDateFrom,
		dateTo,
		setDateTo,
		filterWorkId,
		setFilterWorkId,
		filterPartyId,
		setFilterPartyId,
		filterCategoryId,
		setFilterCategoryId,
		search,
		setSearch,
		clearFilters,
		activeFilterCount,
		filterDialogOpen,
		setFilterDialogOpen,
		isFormOpen,
		editingEntry,
		date,
		setDate: (value: string) => {
			setDate(value);
			clearError('date');
			clearError('dueDate');
			if (!dueDateTouched) setDueDate(suggestDueDate(value, partyId));
		},
		dueDate,
		setDueDate: (value: string) => {
			setDueDate(value);
			setDueDateTouched(true);
			clearError('dueDate');
		},
		voucherNumber,
		setVoucherNumber,
		voucherTypeId,
		setVoucherTypeId: (value: string) => {
			setVoucherTypeId(value);
			if (value !== OTHER_ENTITY_OPTION) setVoucherTypeOtherName('');
			clearError('voucherType');
		},
		voucherTypeOtherName,
		setVoucherTypeOtherName: (value: string) => {
			setVoucherTypeOtherName(value);
			clearError('voucherType');
		},
		workId,
		setWorkId: handleWorkIdChange,
		budgetId,
		setBudgetId: (value: string) => setBudgetIdState(value === 'none' ? '' : value),
		partyId,
		setPartyId: (value: string) => {
			setPartyId(value);
			if (!dueDateTouched) setDueDate(suggestDueDate(date, value));
			clearError('dueDate');
		},
		categoryId,
		setCategoryId: (value: string) => {
			setCategoryId(value);
			if (value !== OTHER_ENTITY_OPTION) setCategoryOtherName('');
			clearError('category');
		},
		categoryOtherName,
		setCategoryOtherName: (value: string) => {
			setCategoryOtherName(value);
			clearError('category');
		},
		description,
		setDescription,
		netAmount,
		setNetAmount: (value: string) => {
			setNetAmount(value);
			clearError('netAmount');
		},
		errors,
		ivaPercent,
		setIvaPercent,
		ivaAmount,
		perceptionRows,
		addPerceptionRow,
		removePerceptionRow,
		setPerceptionTypeId,
		setPerceptionOtherName,
		setPerceptionAmount,
		totalAmount,
		paymentMethodId,
		setPaymentMethodId,
		bankAccountId,
		setBankAccountId,
		ivaMonth,
		setIvaMonth: (value: string) => {
			setIvaMonthState(value);
			clearError('ivaMonth');
		},
		saving,
		stagedFiles,
		setStagedFiles,
		handleAdd,
		handleEdit,
		handleFormOpenChange,
		handleWorkCreated,
		handleSubmit,
		entryToDelete,
		setEntryToDelete,
		deleting,
		confirmDelete,
	};
}
