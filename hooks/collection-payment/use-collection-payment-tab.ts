'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
	CashFlowCategory,
	CategoryKind,
	createCategory,
	listCategories,
	reactivateCategory,
} from '@/lib/categories/categories';
import { Work, listWorks } from '@/lib/works/works';
import {
	OTHER_ENTITY_OPTION,
	resolveOtherEntity,
	upsertById,
} from '@/helpers/shared/resolve-other-entity';
import { PaymentMethod, listPaymentMethods } from '@/lib/payment-methods/payment-methods';
import { BankAccount, listBankAccounts } from '@/lib/cash-flow/cash-flow';
import { PartyOption } from '@/hooks/income-expense/use-income-expense-tab';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import {
	formatCurrencyWithoutSymbol,
	parseArsToNumber,
	roundToTwoDecimals,
} from '@/utils/formats-money';
import { getLocalDate } from '@/utils/format-date';
import { FUTURE_YEARS_AHEAD, PAST_YEARS_BACK } from '@/constants/cashflow/fixed-expenses';
import type { StagedFile } from '@/components/business/shared/attachments/file-attachments';
import { uploadFilePayment } from '@/lib/payments/files-payments';
import { pluralFiles, attachments, notAttachments } from '@/helpers/attachments/attachments';
import { getReceiptNumberDuplicateMessage } from '@/helpers/collection-payment/receipt-number-duplicate-error';

export type CollectionPaymentEntry = {
	id: number;
	date: string;
	receipt_number: string | null;
	work_id: number | null;
	work_name: string | null;
	party_id: number | null;
	party_name: string | null;
	// Secondary line: Apellido Nombre (client), shown only when party_name is a business_name.
	party_secondary_name?: string | null;
	category_id: number | null;
	category_name: string | null;
	description: string | null;
	amount: number;
	payment_method_id: number | null;
	payment_method_name: string | null;
	bank_account_id: number | null;
	bank_account_name: string | null;
	source?: 'general' | 'supplier' | 'client';
	purchase_supplier_id?: number | null;
	balance_id?: number | null;
	created_at?: string;
	expense_id?: number | null;
	expense_label?: string | null;
};

export type EntrySavePayload = {
	date: string;
	receipt_number: string | null;
	work_id: number | null;
	party_id: number | null;
	purchase_supplier_id?: number | null;
	balance_id?: number | null;
	category_id: number | null;
	description: string | null;
	amount: number;
	payment_method_id: number | null;
	payment_method_name: string | null;
	bank_account_id: number | null;
	expense_id?: number | null;
};

export type EntryPrefill = {
	amount?: number;
	work_id?: number | null;
	description?: string | null;
	payment_method_id?: number | null;
	bank_account_id?: number | null;
	receipt_number?: string | null;
	expense_id?: number | null;
	expense_label?: string | null;
};

export type LinkedEntityExclude = { purchaseId: number; amount: number };

// Shared by Cobros and Pagos (this hook is shared between both).
const MAX_AMOUNT = 99999999.99;

export type CollectionPaymentFormErrors = Partial<
	Record<
		| 'date'
		| 'partyId'
		| 'purchaseId'
		| 'paymentMethodId'
		| 'amount'
		| 'amountMax'
		| 'category'
		| 'expenseAmount'
		// Blocks submit while the linked expense's remaining balance is loading or failed to load,
		// distinct from expenseAmount (which means the balance loaded fine but was exceeded).
		| 'expensePending',
		boolean
	>
>;

type UseCollectionPaymentTabConfig = {
	categoryKind: CategoryKind;
	listEntries: (year: number) => Promise<{ data: CollectionPaymentEntry[] | null; error: any }>;
	createEntry: (input: EntrySavePayload) => Promise<{ data?: { id: number } | null; error: any }>;
	attachmentsKind?: 'payment';
	updateEntry: (
		id: number,
		input: EntrySavePayload,
		entry: CollectionPaymentEntry
	) => Promise<{ error: any }>;
	deleteEntry: (id: number, entry: CollectionPaymentEntry) => Promise<{ error: any }>;
	listParties?: () => Promise<{ data: PartyOption[] | null; error: any }>;
	partyOptional?: boolean;
	paymentMethodOptional?: boolean;
	hideParty?: boolean;
	// partyId is the currently selected party in the form (number, or null when none/cleared).
	// Pagos' adapter ignores it (its options are year-scoped only, not party-scoped); Collections'
	// adapter uses it to scope the list to the selected client's incomes.
	listExpenseOptions?: (
		year: number,
		partyId: number | null
	) => Promise<{ data: PartyOption[] | null; error: any }>;
	// Gated by listExpenseOptions being set: linked entity's total_amount minus its linked rows so far.
	// (expense.total_amount - payments for Pagos; income.total_amount - cobros for Cobros).
	getExpenseRemaining?: (
		expenseId: number,
		excludePaymentId?: number
	) => Promise<{ data: number | null; error: any }>;
	// Label for the link field ("Gasto" for Pagos, "Ingreso (factura)" for Cobros). Also used,
	// lowercased on its first word, for the field's placeholder/empty/loading/error copy.
	expenseLinkLabel?: string;
	loadPurchases?: (
		partyId: number,
		exclude?: LinkedEntityExclude
	) => Promise<{ data: PartyOption[] | null; error: any }>;
	loadAccounts?: (
		partyId: number,
		exclude?: LinkedEntityExclude
	) => Promise<{ data: PartyOption[] | null; error: any }>;
	linkedLabel?: string;
	// Called on create (not edit) whenever the prefill doesn't explicitly set receipt_number;
	// result fills the field only if the user hasn't already typed something in the meantime.
	getNextReceiptNumber?: () => Promise<string | null>;
	// Effective max is 2000 on the linked-entity route; otherwise this (default 300).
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

export function useCollectionPaymentTab(config: UseCollectionPaymentTabConfig) {
	const { toast } = useToast();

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

	const [entries, setEntries] = useState<CollectionPaymentEntry[]>([]);
	const [loadingList, setLoadingList] = useState(false);
	// Year of the last successful, still-current fetch; null/stale until then, so export can't run
	// against a previous year's entries while a new year is loading or after a failed fetch.
	const [loadedYear, setLoadedYear] = useState<number | null>(null);
	const entriesRequestIdRef = useRef(0);
	const formSessionRef = useRef(0);
	const submittingRef = useRef(false);

	const [categories, setCategories] = useState<CashFlowCategory[]>([]);
	const [works, setWorks] = useState<Work[]>([]);
	const pinnedWorksRef = useRef<Map<number, Work>>(new Map());
	const [parties, setParties] = useState<PartyOption[]>([]);
	const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
	const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
	const [expenseOptions, setExpenseOptions] = useState<PartyOption[]>([]);
	const [expenseOptionsLoading, setExpenseOptionsLoading] = useState(false);
	const supportsExpenseLink = !!config.listExpenseOptions;
	// Options pinned by the current add/edit session's own linked option (possibly outside the
	// fetched year), tagged with the client it belongs to (null when there's no client scope, e.g.
	// Pagos). Cleared at the start of every handleAdd/handleEdit so a previous session's pin never
	// leaks into a later one; kept across a fetch so a response that resolves later never drops the
	// currently selected expense -- but only while partyId still matches the pin's own client.
	const pinnedExpenseOptionsRef = useRef<
		Map<number, { option: PartyOption; partyId: number | null }>
	>(new Map());
	// Pinned options still valid for targetPartyId (its own scope, or no scope at all).
	const pinnedExpenseOptionsForScope = (targetPartyId: number | null) =>
		Array.from(pinnedExpenseOptionsRef.current.values())
			.filter((p) => p.partyId === targetPartyId)
			.map((p) => p.option);
	const expenseOptionsRequestIdRef = useRef(0);
	// Remaining balance of the selected expense (Restante shortcut + exceeds-balance validation).
	const [expenseRemaining, setExpenseRemaining] = useState<number | null>(null);
	const [expenseRemainingLoading, setExpenseRemainingLoading] = useState(false);
	// True only when the lookup itself failed; distinct from "no expense selected" (also null).
	const [expenseRemainingError, setExpenseRemainingError] = useState(false);
	const expenseRemainingRequestIdRef = useRef(0);
	// Bumped by the dialog's Reintentar action to re-run the balance fetch below.
	const [expenseRemainingRetryTick, setExpenseRemainingRetryTick] = useState(0);

	const activeCategories = useMemo(() => categories.filter((c) => c.is_active), [categories]);
	const activePaymentMethods = useMemo(
		() => paymentMethods.filter((m) => m.is_active),
		[paymentMethods]
	);
	const activeBankAccounts = useMemo(() => bankAccounts.filter((b) => b.is_active), [bankAccounts]);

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

	const fetchParties = async () => {
		if (!config.listParties) return;
		const { data, error } = await config.listParties();
		if (error) return;
		setParties(data ?? []);
	};

	const fetchPaymentMethods = async () => {
		const { data, error } = await listPaymentMethods();
		if (error) return;
		setPaymentMethods(data ?? []);
	};

	// Fetches all accounts (not just active) so an edit can still show an account that was deactivated later.
	const fetchBankAccounts = async () => {
		const { data, error } = await listBankAccounts();
		if (error) return;
		setBankAccounts(data ?? []);
	};

	const fetchExpenseOptions = async (targetYear: number, targetPartyId: number | null) => {
		if (!config.listExpenseOptions) return;
		const requestId = ++expenseOptionsRequestIdRef.current;
		setExpenseOptionsLoading(true);
		try {
			const { data, error } = await config.listExpenseOptions(targetYear, targetPartyId);
			if (requestId !== expenseOptionsRequestIdRef.current) return;
			if (error) return;
			const fetched = data ?? [];
			// Merge, never replace: keep this session's own pinned option (if it's still in scope)
			// missing from this fetch; the fetched label wins when the same id appears in both.
			const fetchedIds = new Set(fetched.map((o) => o.id));
			const stillPinned = pinnedExpenseOptionsForScope(targetPartyId).filter(
				(o) => !fetchedIds.has(o.id)
			);
			setExpenseOptions([...fetched, ...stillPinned]);
		} finally {
			if (requestId === expenseOptionsRequestIdRef.current) setExpenseOptionsLoading(false);
		}
	};

	useEffect(() => {
		void fetchCategories();
		void fetchWorks();
		void fetchParties();
		void fetchPaymentMethods();
		void fetchBankAccounts();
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
	const [filterPaymentMethodId, setFilterPaymentMethodId] = useState('');
	const [search, setSearch] = useState('');
	const [filterDialogOpen, setFilterDialogOpen] = useState(false);

	const activeFilterCount = useMemo(() => {
		return [
			dateFrom,
			dateTo,
			filterWorkId,
			filterPartyId,
			filterCategoryId,
			filterPaymentMethodId,
		].filter(Boolean).length;
	}, [dateFrom, dateTo, filterWorkId, filterPartyId, filterCategoryId, filterPaymentMethodId]);

	const visibleEntries = useMemo(() => {
		return entries.filter((entry) => {
			if (dateFrom && entry.date < dateFrom) return false;
			if (dateTo && entry.date > dateTo) return false;
			if (filterWorkId && String(entry.work_id ?? '') !== filterWorkId) return false;
			if (filterPartyId && String(entry.party_id ?? '') !== filterPartyId) return false;
			if (filterCategoryId && String(entry.category_id ?? '') !== filterCategoryId) return false;
			if (filterPaymentMethodId && String(entry.payment_method_id ?? '') !== filterPaymentMethodId)
				return false;
			if (search) {
				const term = search.trim().toLowerCase();
				const haystack =
					`${entry.receipt_number ?? ''} ${entry.description ?? ''} ${entry.party_name ?? ''} ${entry.party_secondary_name ?? ''}`.toLowerCase();
				if (term && !haystack.includes(term)) return false;
			}
			return true;
		});
	}, [
		entries,
		dateFrom,
		dateTo,
		filterWorkId,
		filterPartyId,
		filterCategoryId,
		filterPaymentMethodId,
		search,
	]);

	const summary = useMemo(() => {
		const count = visibleEntries.length;
		const total = visibleEntries.reduce((sum, e) => sum + Number(e.amount), 0);
		const max = visibleEntries.reduce((m, e) => Math.max(m, Number(e.amount)), 0);
		return { count, total, average: count > 0 ? total / count : 0, max };
	}, [visibleEntries]);

	// Clears only the modal filters, not search (mirrors balances-tab's resetFilters leaving searchTerm untouched).
	const clearFilters = () => {
		setDateFrom('');
		setDateTo('');
		setFilterWorkId('');
		setFilterPartyId('');
		setFilterCategoryId('');
		setFilterPaymentMethodId('');
	};

	// Form dialog state
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [editingEntry, setEditingEntry] = useState<CollectionPaymentEntry | null>(null);
	const [date, setDate] = useState(getLocalDate());
	const [receiptNumber, setReceiptNumber] = useState('');
	const [workId, setWorkId] = useState('');
	const [partyId, setPartyId] = useState('');
	const [categoryId, setCategoryId] = useState('');
	const [categoryOtherName, setCategoryOtherName] = useState('');
	const [description, setDescription] = useState('');
	const [amount, setAmount] = useState('');
	const paymentMethodOptional = !!config.paymentMethodOptional;
	// 'none' (not ''): when optional, "Sin medio" is always a real SelectItem, same pattern as
	// use-income-expense-tab.ts. Required (Cobros) keeps '' so Radix shows its native placeholder.
	const [paymentMethodId, setPaymentMethodId] = useState(paymentMethodOptional ? 'none' : '');
	const [bankAccountId, setBankAccountId] = useState('none');
	const [expenseId, setExpenseId] = useState('');
	const [saving, setSaving] = useState(false);
	const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
	const partyOptional = !!config.partyOptional;

	const ensureExpenseOption = (id: number, label: string, scopePartyId: number | null) => {
		pinnedExpenseOptionsRef.current.set(id, { option: { id, name: label }, partyId: scopePartyId });
		setExpenseOptions((prev) =>
			prev.some((o) => o.id === id) ? prev : [...prev, { id, name: label }]
		);
	};
	const [errors, setErrors] = useState<CollectionPaymentFormErrors>({});
	const clearError = (field: keyof CollectionPaymentFormErrors) => {
		setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
	};

	// Separate from the entries fetch above: Collections' income options are scoped to the
	// currently selected client (partyId), not just the year, so this re-runs on partyId changes
	// too, without re-fetching the (unrelated, expensive) full entries list. Pagos' partyId never
	// changes (hideParty), so this still only ever fires on year change there, same as before.
	useEffect(() => {
		const targetPartyId = partyId ? Number(partyId) : null;
		// Drop the previous scope's options immediately -- never leave a client's options visible
		// while the new scope loads or if that fetch fails -- but keep this session's own pin if
		// it's still in scope, so it doesn't flicker away while the fetch is in flight.
		setExpenseOptions(pinnedExpenseOptionsForScope(targetPartyId));
		void fetchExpenseOptions(year, targetPartyId);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [year, partyId]);

	// Linked-entity picker options for the currently selected party (purchases for Payments, balances for Collections).
	const [purchaseId, setPurchaseId] = useState('');
	const [purchases, setPurchases] = useState<PartyOption[]>([]);
	const [purchasesLoading, setPurchasesLoading] = useState(false);
	// Avoids clearing a just-prefilled purchaseId/expenseId (handleEdit) when its effect reacts to the partyId change.
	const skipPurchaseResetRef = useRef(false);

	const loadLinkedOptions = config.loadPurchases ?? config.loadAccounts;

	useEffect(() => {
		if (!partyOptional || !loadLinkedOptions) return;
		if (!partyId) {
			setPurchases([]);
			if (!skipPurchaseResetRef.current) {
				setPurchaseId('');
				if (supportsExpenseLink) setExpenseId('');
			}
			skipPurchaseResetRef.current = false;
			return;
		}
		if (!skipPurchaseResetRef.current) {
			setPurchaseId('');
			if (supportsExpenseLink) setExpenseId('');
		}
		skipPurchaseResetRef.current = false;
		// Drop the previous client's options immediately -- never leave them visible (and
		// selectable) while the new client's list loads or if that fetch fails.
		setPurchases([]);
		const targetPartyId = Number(partyId);
		// Only Payments entries ever carry purchase_supplier_id; Collections editingEntry never does.
		const exclude: LinkedEntityExclude | undefined = editingEntry?.purchase_supplier_id
			? { purchaseId: editingEntry.purchase_supplier_id, amount: editingEntry.amount }
			: undefined;
		setPurchasesLoading(true);
		void loadLinkedOptions(targetPartyId, exclude)
			.then(({ data, error }) => {
				if (error) {
					setPurchases([]);
					return;
				}
				setPurchases(data ?? []);
			})
			.finally(() => setPurchasesLoading(false));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [partyId]);

	// Recomputes the selected expense's remaining balance (Restante shortcut + exceeds validation).
	// Excludes editingEntry's own amount only when it's a payment already linked to that same expense.
	useEffect(() => {
		if (!config.getExpenseRemaining || !expenseId) {
			expenseRemainingRequestIdRef.current += 1;
			setExpenseRemaining(null);
			setExpenseRemainingLoading(false);
			setExpenseRemainingError(false);
			return;
		}
		const requestId = ++expenseRemainingRequestIdRef.current;
		const excludePaymentId =
			editingEntry?.expense_id === Number(expenseId) ? editingEntry.id : undefined;
		// Reset immediately: ties the shown balance to the just-selected expense id instead of
		// leaving the previous expense's balance visible (and validatable against) while this loads.
		setExpenseRemaining(null);
		setExpenseRemainingError(false);
		setExpenseRemainingLoading(true);
		void config
			.getExpenseRemaining(Number(expenseId), excludePaymentId)
			.then(({ data, error }) => {
				if (requestId !== expenseRemainingRequestIdRef.current) return;
				if (error) {
					setExpenseRemaining(null);
					setExpenseRemainingError(true);
				} else {
					setExpenseRemaining(data ?? null);
					setExpenseRemainingError(false);
				}
			})
			.catch(() => {
				if (requestId !== expenseRemainingRequestIdRef.current) return;
				setExpenseRemaining(null);
				setExpenseRemainingError(true);
			})
			.finally(() => {
				if (requestId === expenseRemainingRequestIdRef.current) setExpenseRemainingLoading(false);
			});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [expenseId, editingEntry, expenseRemainingRetryTick]);

	const retryExpenseRemaining = () => setExpenseRemainingRetryTick((t) => t + 1);

	// Amount is capped to 2 decimals (mirrors Neto in incomes/expenses).
	const parsedAmount = roundToTwoDecimals(parseArsToNumber(amount));

	// Single source of truth for the description cap: the linked-entity route (balance_transactions
	// notes) always allows 2000; otherwise it's config.descriptionMaxLength (default 300). Used both
	// for the value returned to the dialog and for the slice on submit, so they can never diverge.
	const getDescriptionMaxLength = (isLinkedEntityRoute: boolean) =>
		isLinkedEntityRoute ? 2000 : (config.descriptionMaxLength ?? 300);

	const resetForm = () => {
		setDate(getLocalDate());
		setReceiptNumber('');
		setWorkId('');
		setPartyId('');
		setPurchaseId('');
		setPurchases([]);
		setCategoryId('');
		setCategoryOtherName('');
		setDescription('');
		setAmount('');
		setPaymentMethodId(paymentMethodOptional ? 'none' : '');
		setBankAccountId('none');
		setExpenseId('');
		setErrors({});
		setStagedFiles([]);
	};

	const handleAdd = (prefill?: EntryPrefill) => {
		formSessionRef.current += 1;
		const session = formSessionRef.current;
		setEditingEntry(null);
		resetForm();
		// New session: any pin from a previous add/edit no longer applies.
		pinnedExpenseOptionsRef.current.clear();
		if (prefill) {
			if (prefill.amount !== undefined) setAmount(formatCurrencyWithoutSymbol(prefill.amount));
			if (prefill.work_id !== undefined) setWorkId(prefill.work_id ? String(prefill.work_id) : '');
			if (prefill.description !== undefined) setDescription(prefill.description ?? '');
			if (prefill.payment_method_id !== undefined)
				setPaymentMethodId(
					prefill.payment_method_id
						? String(prefill.payment_method_id)
						: paymentMethodOptional
							? 'none'
							: ''
				);
			if (prefill.bank_account_id !== undefined)
				setBankAccountId(prefill.bank_account_id ? String(prefill.bank_account_id) : 'none');
			if (prefill.receipt_number !== undefined) setReceiptNumber(prefill.receipt_number ?? '');
			if (prefill.expense_id) {
				setExpenseId(String(prefill.expense_id));
				// Pagos-only (no client scope): pin is never tied to a party.
				if (prefill.expense_label)
					ensureExpenseOption(prefill.expense_id, prefill.expense_label, null);
			}
		}
		setIsFormOpen(true);
		// Only auto-fill when the caller didn't explicitly decide the receipt_number (including
		// explicit null/''), and never clobber something the user already typed by the time it resolves.
		if (prefill?.receipt_number === undefined && config.getNextReceiptNumber) {
			void config.getNextReceiptNumber().then((next) => {
				if (session !== formSessionRef.current || !next) return;
				setReceiptNumber((current) => (current === '' ? next : current));
			});
		}
	};

	const handleEdit = (entry: CollectionPaymentEntry) => {
		formSessionRef.current += 1;
		// New session: any pin from a previous add/edit (possibly a different client) no longer applies.
		pinnedExpenseOptionsRef.current.clear();
		setEditingEntry(entry);
		setDate(entry.date);
		setReceiptNumber(entry.receipt_number ?? '');
		setWorkId(entry.work_id ? String(entry.work_id) : '');
		skipPurchaseResetRef.current = true;
		setPartyId(entry.party_id ? String(entry.party_id) : '');
		setPurchaseId(
			entry.purchase_supplier_id
				? String(entry.purchase_supplier_id)
				: entry.balance_id
					? String(entry.balance_id)
					: ''
		);
		setCategoryId(entry.category_id ? String(entry.category_id) : '');
		setCategoryOtherName('');
		setDescription(entry.description ?? '');
		setAmount(formatCurrencyWithoutSymbol(entry.amount));
		setPaymentMethodId(
			entry.payment_method_id
				? String(entry.payment_method_id)
				: paymentMethodOptional
					? 'none'
					: ''
		);
		setBankAccountId(entry.bank_account_id ? String(entry.bank_account_id) : 'none');
		setExpenseId(entry.expense_id ? String(entry.expense_id) : '');
		// Pin is scoped to the entry's own client; it only stays offered while partyId still matches it.
		if (entry.expense_id && entry.expense_label)
			ensureExpenseOption(entry.expense_id, entry.expense_label, entry.party_id ?? null);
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
		setWorkId(String(work.id));
	};

	const uploadStagedFiles = async (staged: StagedFile[], entityId: number): Promise<number> => {
		let failed = 0;
		for (const entry of staged) {
			try {
				const { error } = await uploadFilePayment(entityId, entry.file, null, entry.fileName);
				if (error) failed += 1;
			} catch {
				failed += 1;
			}
		}
		return failed;
	};

	// re-fetch so edits made in CategoriesConfig show up immediately
	useEffect(() => {
		if (!isFormOpen) return;
		void fetchCategories();
		void fetchPaymentMethods();
		void fetchBankAccounts();
	}, [isFormOpen]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (submittingRef.current) return;
		submittingRef.current = true;
		const nextErrors: CollectionPaymentFormErrors = {};
		if (!date) nextErrors.date = true;
		if (!paymentMethodOptional && !paymentMethodId) nextErrors.paymentMethodId = true;
		if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) nextErrors.amount = true;
		else if (parsedAmount > MAX_AMOUNT) nextErrors.amountMax = true;
		// Blocks submit while the linked expense's balance is loading or failed to load, so a
		// payment can't skip the over-balance check just because the lookup hasn't resolved yet.
		else if (supportsExpenseLink && expenseId && (expenseRemainingLoading || expenseRemainingError))
			nextErrors.expensePending = true;
		else if (
			supportsExpenseLink &&
			expenseId &&
			expenseRemaining !== null &&
			parsedAmount > expenseRemaining
		)
			nextErrors.expenseAmount = true;
		if (!config.hideParty && !partyOptional && !partyId) nextErrors.partyId = true;
		if (partyOptional && partyId && !purchaseId) nextErrors.purchaseId = true;
		if (categoryId === OTHER_ENTITY_OPTION && !categoryOtherName.trim()) nextErrors.category = true;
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
			let resolvedCategoryId = categoryId ? Number(categoryId) : null;
			if (categoryId === OTHER_ENTITY_OPTION) {
				try {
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
				} catch (error) {
					toast({
						title: 'Error',
						description: translateError(error) || 'No se pudo crear la categoría.',
						variant: 'destructive',
					});
					return;
				}
			}
			const isLinkedEntityRoute = partyOptional && !!partyId;
			const trimmedDescription = description.trim();
			const normalizedDescription = trimmedDescription.slice(
				0,
				getDescriptionMaxLength(isLinkedEntityRoute)
			);
			const payload: EntrySavePayload = {
				date,
				receipt_number: receiptNumber.trim() || null,
				work_id: workId ? Number(workId) : null,
				party_id: partyId ? Number(partyId) : null,
				purchase_supplier_id: partyOptional && partyId ? Number(purchaseId) : null,
				balance_id: partyOptional && partyId ? Number(purchaseId) : null,
				category_id: resolvedCategoryId,
				description: normalizedDescription || null,
				amount: parsedAmount,
				// 'none'/'' (optional, cleared) must resolve to null, never Number('none') === NaN.
				payment_method_id: paymentMethodOptional
					? paymentMethodId && paymentMethodId !== 'none'
						? Number(paymentMethodId)
						: null
					: Number(paymentMethodId),
				payment_method_name:
					paymentMethods.find((m) => String(m.id) === paymentMethodId)?.name ?? null,
				bank_account_id: bankAccountId === 'none' ? null : Number(bankAccountId),
				expense_id: expenseId ? Number(expenseId) : null,
			};
			if (editingEntry) {
				const { error } = await config.updateEntry(editingEntry.id, payload, editingEntry);
				if (error) throw error;
				toast({ title: config.labels.updatedToast });
			} else {
				const { data, error } = await config.createEntry(payload);
				if (error) throw error;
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
			await fetchEntries(year);
		} catch (error) {
			const duplicateMessage = getReceiptNumberDuplicateMessage(
				error,
				config.categoryKind as 'collection' | 'payment'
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
	const [entryToDelete, setEntryToDelete] = useState<CollectionPaymentEntry | null>(null);
	const [deleting, setDeleting] = useState(false);

	const confirmDelete = async () => {
		if (!entryToDelete) return;
		setDeleting(true);
		try {
			const { error } = await config.deleteEntry(entryToDelete.id, entryToDelete);
			if (error) throw error;
			toast({ title: config.labels.deletedToast });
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

	const descriptionMaxLength = getDescriptionMaxLength(partyOptional && !!partyId);

	return {
		year,
		setYear,
		yearOptions,
		partyOptional,
		hideParty: !!config.hideParty,
		linkedLabel: config.linkedLabel ?? 'Compra',
		purchaseId,
		// User-initiated only (the Select's onValueChange): auto-selects the account's work, without
		// touching workId when the account has none (user can still change the work afterward).
		// handleEdit/handleAdd prefill via the raw setPurchaseId above, so saved/prefilled work is untouched.
		setPurchaseId: (value: string) => {
			setPurchaseId(value);
			clearError('purchaseId');
			const workIdOfSelected = purchases.find((p) => String(p.id) === value)?.work_id;
			if (workIdOfSelected) setWorkId(String(workIdOfSelected));
		},
		purchases,
		purchasesLoading,
		descriptionMaxLength,
		loadingList,
		canExport: !loadingList && loadedYear === year,
		entries,
		visibleEntries,
		fetchEntries,
		categories,
		activeCategories,
		works,
		parties,
		paymentMethods,
		activePaymentMethods,
		bankAccounts,
		activeBankAccounts,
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
		filterPaymentMethodId,
		setFilterPaymentMethodId,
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
		},
		receiptNumber,
		setReceiptNumber,
		workId,
		setWorkId,
		partyId,
		setPartyId: (value: string) => {
			// User-driven only: clears a skip flag that may have been left set by handleEdit
			// re-opening an edit for the same client (whose effect never consumed it, since partyId
			// didn't actually change), so this change always resets purchaseId/expenseId normally.
			skipPurchaseResetRef.current = false;
			setPartyId(value);
			clearError('partyId');
			clearError('purchaseId');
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
		amount,
		setAmount: (value: string) => {
			setAmount(value);
			clearError('amount');
			clearError('amountMax');
			clearError('expenseAmount');
		},
		paymentMethodId,
		setPaymentMethodId: (value: string) => {
			setPaymentMethodId(value);
			clearError('paymentMethodId');
		},
		paymentMethodOptional,
		bankAccountId,
		setBankAccountId,
		supportsExpenseLink,
		expenseLinkLabel: config.expenseLinkLabel ?? 'Gasto',
		expenseId,
		setExpenseId: (value: string) => {
			setExpenseId(value);
			clearError('expenseAmount');
		},
		expenseOptions,
		expenseOptionsLoading,
		expenseRemaining,
		expenseRemainingLoading,
		expenseRemainingError,
		retryExpenseRemaining,
		errors,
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
