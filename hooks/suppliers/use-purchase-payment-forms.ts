import { useRef, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import {
	formatCurrencyWithoutSymbol,
	parseArsToNumber,
	roundToTwoDecimals,
} from '@/utils/formats-money';
import { computeIvaAndTotal, IVA_RATES } from '@/constants/cashflow/iva';
import { createExpense, updateExpense } from '@/lib/expenses/expenses';
import { createPayment, updatePayment } from '@/lib/payments/payments';
import type { SupplierExpenseListItem } from '@/lib/suppliers/supplier-expenses';
import type { PaymentWithDetails } from '@/lib/payments/payments';
import { uploadFileExpense } from '@/lib/expenses/files-expenses';
import { uploadFilePayment } from '@/lib/payments/files-payments';
import { pluralFiles, attachments, notAttachments } from '@/helpers/attachments/attachments';
import {
	addDaysToDateOnly,
	getLocalDate,
	getLocalMonth,
	isValidIvaMonth,
} from '@/utils/format-date';
import type { StagedFile } from '@/components/business/shared/attachments/file-attachments';
import {
	type PerceptionFormRow,
	hasInvalidPerceptionRow,
	perceptionsToRows,
	resolvePerceptionRows,
	rowsToPerceptions,
	sumPerceptionRows,
} from '@/helpers/income-expense/perceptions';
import {
	createPerceptionType,
	listPerceptionTypes,
	reactivatePerceptionType,
	type PerceptionType,
} from '@/lib/perception-types/perception-types';
import {
	createCategory,
	listCategories,
	reactivateCategory,
	type CashFlowCategory,
} from '@/lib/categories/categories';
import {
	createVoucherType,
	listVoucherTypes,
	reactivateVoucherType,
	type VoucherType,
} from '@/lib/voucher-types/voucher-types';
import { OTHER_ENTITY_OPTION, resolveOtherEntity } from '@/helpers/shared/resolve-other-entity';
import { getVoucherDuplicateMessage } from '@/helpers/income-expense/voucher-duplicate-error';
import { getReceiptNumberDuplicateMessage } from '@/helpers/collection-payment/receipt-number-duplicate-error';
import { getNextPagosReceiptNumber } from '@/helpers/collection-payment/next-receipt-number';

export type ViewState = 'detail' | 'purchase-form' | 'payment-form';

export const NO_BANK_ACCOUNT = '__none__';
export const NO_PAYMENT_METHOD = '__none__';
export const NO_WORK = '__none__';
export const NO_CATEGORY = '__none__';
export const NO_VOUCHER_TYPE = '__none__';

type MutationContext = { kind: 'purchase' | 'payment'; purchaseId: number };

interface UsePurchasePaymentFormsArgs {
	supplierId: number | null;
	supplierPaymentTermsDays: number | null;
	onSaved: (ctx: MutationContext) => void | Promise<void>;
	onChanged?: () => void;
	// Catalogs owned by the caller (useSupplierPaymentOptions), used to resolve "Otro" selections.
	perceptionTypes: PerceptionType[];
	onPerceptionTypeCreated: (type: PerceptionType) => void;
	expenseCategories: CashFlowCategory[];
	onExpenseCategoryCreated: (category: CashFlowCategory) => void;
	paymentCategories: CashFlowCategory[];
	onPaymentCategoryCreated: (category: CashFlowCategory) => void;
	voucherTypes: VoucherType[];
	onVoucherTypeCreated: (voucherType: VoucherType) => void;
}

export function usePurchasePaymentForms({
	supplierId,
	supplierPaymentTermsDays,
	onSaved,
	onChanged,
	perceptionTypes,
	onPerceptionTypeCreated,
	expenseCategories,
	onExpenseCategoryCreated,
	paymentCategories,
	onPaymentCategoryCreated,
	voucherTypes,
	onVoucherTypeCreated,
}: UsePurchasePaymentFormsArgs) {
	const { toast } = useToast();
	const [view, setView] = useState<ViewState>('detail');

	const [editingPurchase, setEditingPurchase] = useState<SupplierExpenseListItem | null>(null);
	const [purchaseDate, setPurchaseDateState] = useState(getLocalDate());
	const [purchaseDueDate, setPurchaseDueDateState] = useState('');
	const [purchaseDueDateError, setPurchaseDueDateError] = useState(false);
	const [purchaseDueDateTouched, setPurchaseDueDateTouched] = useState(false);
	const [purchaseVoucherTypeId, setPurchaseVoucherTypeIdState] = useState(NO_VOUCHER_TYPE);
	const [purchaseVoucherTypeOtherName, setPurchaseVoucherTypeOtherNameState] = useState('');
	const [purchaseVoucherTypeError, setPurchaseVoucherTypeError] = useState(false);
	const [purchaseVoucherNumber, setPurchaseVoucherNumber] = useState('');
	const [purchaseWorkId, setPurchaseWorkId] = useState(NO_WORK);
	const [purchaseCategoryId, setPurchaseCategoryIdState] = useState(NO_CATEGORY);
	const [purchaseCategoryOtherName, setPurchaseCategoryOtherNameState] = useState('');
	const [purchaseCategoryError, setPurchaseCategoryError] = useState(false);
	const [purchaseDescription, setPurchaseDescription] = useState('');
	const [purchaseNetAmount, setPurchaseNetAmount] = useState('');
	const [purchaseIvaPercent, setPurchaseIvaPercent] = useState<number>(IVA_RATES[0]);
	const [purchaseBankAccountId, setPurchaseBankAccountId] = useState(NO_BANK_ACCOUNT);
	const [purchaseIvaMonth, setPurchaseIvaMonthState] = useState(getLocalMonth());
	const [purchaseIvaMonthError, setPurchaseIvaMonthError] = useState(false);
	// Optional in both create and edit, so "Sin medio" is always a rendered SelectItem.
	const [purchasePaymentMethodId, setPurchasePaymentMethodId] = useState(NO_PAYMENT_METHOD);
	const [purchasePerceptionRows, setPurchasePerceptionRows] = useState<PerceptionFormRow[]>([]);
	const [purchasePerceptionsError, setPurchasePerceptionsError] = useState(false);
	const [isSubmittingPurchase, setIsSubmittingPurchase] = useState(false);
	const [stagedPurchaseFiles, setStagedPurchaseFiles] = useState<StagedFile[]>([]);

	const addPurchasePerceptionRow = () =>
		setPurchasePerceptionRows((prev) => [...prev, { typeId: '', name: '', amountStr: '' }]);
	const removePurchasePerceptionRow = (index: number) =>
		setPurchasePerceptionRows((prev) => prev.filter((_, i) => i !== index));
	// Switching type clears any leftover "Otro" name; name is only meaningful for OTHER_PERCEPTION_TYPE.
	const setPurchasePerceptionTypeId = (index: number, value: string) => {
		setPurchasePerceptionRows((prev) =>
			prev.map((row, i) => (i === index ? { ...row, typeId: value, name: '' } : row))
		);
		setPurchasePerceptionsError(false);
	};
	const setPurchasePerceptionOtherName = (index: number, value: string) => {
		setPurchasePerceptionRows((prev) =>
			prev.map((row, i) => (i === index ? { ...row, name: value } : row))
		);
		setPurchasePerceptionsError(false);
	};
	const setPurchasePerceptionAmount = (index: number, value: string) => {
		setPurchasePerceptionRows((prev) =>
			prev.map((row, i) => (i === index ? { ...row, amountStr: value } : row))
		);
		setPurchasePerceptionsError(false);
	};

	const setPurchaseDueDate = (value: string) => {
		setPurchaseDueDateState(value);
		setPurchaseDueDateError(false);
		setPurchaseDueDateTouched(true);
	};
	const setPurchaseDate = (value: string) => {
		setPurchaseDateState(value);
		if (!purchaseDueDateTouched) {
			setPurchaseDueDateState(
				value && supplierPaymentTermsDays != null
					? addDaysToDateOnly(value, supplierPaymentTermsDays)
					: ''
			);
		}
		setPurchaseDueDateError(false);
	};
	const setPurchaseVoucherTypeId = (value: string) => {
		setPurchaseVoucherTypeIdState(value);
		if (value !== OTHER_ENTITY_OPTION) setPurchaseVoucherTypeOtherNameState('');
		setPurchaseVoucherTypeError(false);
	};
	const setPurchaseVoucherTypeOtherName = (value: string) => {
		setPurchaseVoucherTypeOtherNameState(value);
		setPurchaseVoucherTypeError(false);
	};
	const setPurchaseCategoryId = (value: string) => {
		setPurchaseCategoryIdState(value);
		if (value !== OTHER_ENTITY_OPTION) setPurchaseCategoryOtherNameState('');
		setPurchaseCategoryError(false);
	};
	const setPurchaseCategoryOtherName = (value: string) => {
		setPurchaseCategoryOtherNameState(value);
		setPurchaseCategoryError(false);
	};
	const setPaymentCategoryId = (value: string) => {
		setPaymentCategoryIdState(value);
		if (value !== OTHER_ENTITY_OPTION) setPaymentCategoryOtherNameState('');
		setPaymentCategoryError(false);
	};
	const setPaymentCategoryOtherName = (value: string) => {
		setPaymentCategoryOtherNameState(value);
		setPaymentCategoryError(false);
	};
	const setPurchaseIvaMonth = (value: string) => {
		setPurchaseIvaMonthState(value);
		setPurchaseIvaMonthError(false);
	};

	const [activePurchaseForPayment, setActivePurchaseForPayment] =
		useState<SupplierExpenseListItem | null>(null);
	const [editingPayment, setEditingPayment] = useState<PaymentWithDetails | null>(null);
	const [paymentAmount, setPaymentAmount] = useState('');
	const [paymentDate, setPaymentDate] = useState(getLocalDate());
	const [paymentBankAccountId, setPaymentBankAccountId] = useState(NO_BANK_ACCOUNT);
	const [paymentMethodIdValue, setPaymentMethodIdValue] = useState(NO_PAYMENT_METHOD);
	const [paymentReceiptNumber, setPaymentReceiptNumber] = useState('');
	const [paymentCategoryId, setPaymentCategoryIdState] = useState(NO_CATEGORY);
	const [paymentCategoryOtherName, setPaymentCategoryOtherNameState] = useState('');
	const [paymentCategoryError, setPaymentCategoryError] = useState(false);
	const [paymentDescription, setPaymentDescription] = useState('');
	const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
	const [stagedPaymentFiles, setStagedPaymentFiles] = useState<StagedFile[]>([]);
	// Guards the async receipt-number prefill so a late response never overwrites an edit/cancel/reset.
	const paymentSessionRef = useRef(0);

	// Preview only; the DB trigger (expenses_compute_iva_and_total) recomputes authoritatively.
	const parsedPurchaseNetAmount = roundToTwoDecimals(parseArsToNumber(purchaseNetAmount));
	const { ivaAmount: purchaseIvaAmount } = computeIvaAndTotal(
		parsedPurchaseNetAmount,
		purchaseIvaPercent
	);
	const purchasePerceptionsTotal = sumPerceptionRows(purchasePerceptionRows);
	const purchaseTotalAmount = roundToTwoDecimals(
		parsedPurchaseNetAmount + purchaseIvaAmount + purchasePerceptionsTotal
	);

	const resetFormState = () => {
		paymentSessionRef.current += 1;
		setEditingPurchase(null);
		setPurchaseDueDateTouched(false);
		setPurchaseDate(getLocalDate());
		setPurchaseDueDateError(false);
		setPurchaseVoucherTypeId(NO_VOUCHER_TYPE);
		setPurchaseVoucherNumber('');
		setPurchaseWorkId(NO_WORK);
		setPurchaseCategoryId(NO_CATEGORY);
		setPurchaseDescription('');
		setPurchaseNetAmount('');
		setPurchaseIvaPercent(IVA_RATES[0]);
		setPurchaseBankAccountId(NO_BANK_ACCOUNT);
		setPurchasePaymentMethodId(NO_PAYMENT_METHOD);
		setPurchaseIvaMonthState(getLocalMonth());
		setPurchaseIvaMonthError(false);
		setPurchasePerceptionRows([]);
		setPurchasePerceptionsError(false);
		setActivePurchaseForPayment(null);
		setEditingPayment(null);
		setPaymentAmount('');
		setPaymentDate(getLocalDate());
		setPaymentBankAccountId(NO_BANK_ACCOUNT);
		setPaymentMethodIdValue(NO_PAYMENT_METHOD);
		setPaymentReceiptNumber('');
		setPaymentCategoryId(NO_CATEGORY);
		setPaymentDescription('');
		setStagedPurchaseFiles([]);
		setStagedPaymentFiles([]);
	};

	const resetOnClose = () => {
		setView('detail');
		resetFormState();
	};

	// Cancel never mutated anything, so it never needs to refetch.
	const cancelForm = () => {
		setView('detail');
		resetFormState();
	};

	const returnToDetail = async (ctx: MutationContext) => {
		setView('detail');
		resetFormState();
		await onSaved(ctx);
	};

	const handleNewPurchase = () => {
		setEditingPurchase(null);
		setPurchaseDueDateTouched(false);
		setPurchaseDate(getLocalDate());
		setPurchaseDueDateError(false);
		setPurchaseVoucherTypeId(NO_VOUCHER_TYPE);
		setPurchaseVoucherNumber('');
		setPurchaseWorkId(NO_WORK);
		setPurchaseCategoryId(NO_CATEGORY);
		setPurchaseDescription('');
		setPurchaseNetAmount('');
		setPurchaseIvaPercent(IVA_RATES[0]);
		setPurchaseBankAccountId(NO_BANK_ACCOUNT);
		setPurchasePaymentMethodId(NO_PAYMENT_METHOD);
		setPurchaseIvaMonthState(getLocalMonth());
		setPurchaseIvaMonthError(false);
		setPurchasePerceptionRows([]);
		setPurchasePerceptionsError(false);
		setStagedPurchaseFiles([]);
		setView('purchase-form');
	};

	const handleEditPurchase = (purchase: SupplierExpenseListItem) => {
		setEditingPurchase(purchase);
		setPurchaseDate(purchase.date);
		setPurchaseDueDate(purchase.due_date ?? '');
		setPurchaseDueDateError(false);
		setPurchaseVoucherTypeId(
			purchase.voucher_type_id ? String(purchase.voucher_type_id) : NO_VOUCHER_TYPE
		);
		setPurchaseVoucherNumber(purchase.voucher_number ?? '');
		setPurchaseWorkId(purchase.work_id ? String(purchase.work_id) : NO_WORK);
		setPurchaseCategoryId(purchase.category_id ? String(purchase.category_id) : NO_CATEGORY);
		setPurchaseDescription(purchase.description ?? '');
		setPurchaseNetAmount(formatCurrencyWithoutSymbol(purchase.net_amount));
		setPurchaseIvaPercent(purchase.iva_percent);
		setPurchaseBankAccountId(
			purchase.bank_account_id ? String(purchase.bank_account_id) : NO_BANK_ACCOUNT
		);
		setPurchasePaymentMethodId(
			purchase.payment_method_id ? String(purchase.payment_method_id) : NO_PAYMENT_METHOD
		);
		setPurchasePerceptionRows(perceptionsToRows(purchase.perceptions));
		setPurchasePerceptionsError(false);
		setPurchaseIvaMonthState(purchase.iva_month);
		setPurchaseIvaMonthError(false);
		setStagedPurchaseFiles([]);
		setView('purchase-form');
	};

	const handleNewPayment = (purchase: SupplierExpenseListItem) => {
		paymentSessionRef.current += 1;
		const session = paymentSessionRef.current;
		setActivePurchaseForPayment(purchase);
		setEditingPayment(null);
		setPaymentAmount('');
		setPaymentDate(getLocalDate());
		// Prefilled from the purchase, but still editable, since it's a sensible default.
		setPaymentBankAccountId(
			purchase.bank_account_id ? String(purchase.bank_account_id) : NO_BANK_ACCOUNT
		);
		setPaymentMethodIdValue(
			purchase.payment_method_id ? String(purchase.payment_method_id) : NO_PAYMENT_METHOD
		);
		setPaymentReceiptNumber('');
		setPaymentCategoryId(NO_CATEGORY);
		setPaymentDescription('');
		setStagedPaymentFiles([]);
		setView('payment-form');
		void getNextPagosReceiptNumber().then((next) => {
			if (session !== paymentSessionRef.current || !next) return;
			setPaymentReceiptNumber((current) => (current === '' ? next : current));
		});
	};

	const handleEditPayment = (purchase: SupplierExpenseListItem, payment: PaymentWithDetails) => {
		paymentSessionRef.current += 1;
		setActivePurchaseForPayment(purchase);
		setEditingPayment(payment);
		setPaymentAmount(formatCurrencyWithoutSymbol(payment.amount));
		setPaymentDate(payment.date ?? getLocalDate());
		setPaymentBankAccountId(
			payment.bank_account_id ? String(payment.bank_account_id) : NO_BANK_ACCOUNT
		);
		setPaymentMethodIdValue(
			payment.payment_method_id ? String(payment.payment_method_id) : NO_PAYMENT_METHOD
		);
		setPaymentReceiptNumber(payment.receipt_number ?? '');
		setPaymentCategoryId(payment.category_id ? String(payment.category_id) : NO_CATEGORY);
		setPaymentDescription(payment.description ?? '');
		setStagedPaymentFiles([]);
		setView('payment-form');
	};

	const uploadStagedFiles = async (
		staged: StagedFile[],
		entityId: number,
		kind: 'purchase' | 'payment'
	): Promise<number> => {
		let failed = 0;
		for (const entry of staged) {
			try {
				const { error } =
					kind === 'purchase'
						? await uploadFileExpense(entityId, entry.file, null, entry.fileName)
						: await uploadFilePayment(entityId, entry.file, null, entry.fileName);
				if (error) failed += 1;
			} catch {
				// Counted, not rethrown
				failed += 1;
			}
		}
		return failed;
	};

	const handleSubmitPurchase = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!supplierId) return;
		if (!isValidIvaMonth(purchaseIvaMonth)) {
			setPurchaseIvaMonthError(true);
			toast({
				title: 'Datos incompletos',
				description: 'Elegí un mes de IVA válido.',
				variant: 'destructive',
			});
			return;
		}
		if (!Number.isFinite(parsedPurchaseNetAmount) || parsedPurchaseNetAmount < 0) {
			toast({
				title: 'Datos incompletos',
				description: 'Ingresá un neto válido para la compra.',
				variant: 'destructive',
			});
			return;
		}
		if (hasInvalidPerceptionRow(purchasePerceptionRows)) {
			setPurchasePerceptionsError(true);
			toast({
				title: 'Datos incompletos',
				description: 'Cada percepción necesita un monto mayor a 0.',
				variant: 'destructive',
			});
			return;
		}
		if (purchaseDueDate && purchaseDate && purchaseDueDate < purchaseDate) {
			setPurchaseDueDateError(true);
			toast({
				title: 'Datos incompletos',
				description: 'El vencimiento no puede ser anterior a la fecha de la compra.',
				variant: 'destructive',
			});
			return;
		}
		setPurchaseDueDateError(false);
		if (purchaseVoucherTypeId === OTHER_ENTITY_OPTION && !purchaseVoucherTypeOtherName.trim()) {
			setPurchaseVoucherTypeError(true);
			toast({
				title: 'Datos incompletos',
				description: 'Ingresá un nombre para el tipo de comprobante.',
				variant: 'destructive',
			});
			return;
		}
		if (purchaseCategoryId === OTHER_ENTITY_OPTION && !purchaseCategoryOtherName.trim()) {
			setPurchaseCategoryError(true);
			toast({
				title: 'Datos incompletos',
				description: 'Ingresá un nombre para la categoría.',
				variant: 'destructive',
			});
			return;
		}
		setPurchasePerceptionsError(false);
		setIsSubmittingPurchase(true);
		try {
			let resolvedPurchasePerceptionRows = purchasePerceptionRows;
			let resolvedVoucherTypeId =
				purchaseVoucherTypeId === NO_VOUCHER_TYPE ? null : Number(purchaseVoucherTypeId);
			let resolvedCategoryId =
				purchaseCategoryId === NO_CATEGORY ? null : Number(purchaseCategoryId);
			try {
				const resolved = await resolvePerceptionRows(
					purchasePerceptionRows,
					perceptionTypes,
					(name) => createPerceptionType({ name }),
					listPerceptionTypes,
					reactivatePerceptionType
				);
				resolvedPurchasePerceptionRows = resolved.rows;
				resolved.createdTypes.forEach(onPerceptionTypeCreated);
				if (purchaseVoucherTypeId === OTHER_ENTITY_OPTION) {
					const resolvedVoucherType = await resolveOtherEntity(
						purchaseVoucherTypeOtherName,
						voucherTypes,
						(name) => createVoucherType({ name }),
						listVoucherTypes,
						reactivateVoucherType,
						'voucher_types_name_unique_idx'
					);
					onVoucherTypeCreated(resolvedVoucherType);
					resolvedVoucherTypeId = resolvedVoucherType.id;
				}
				if (purchaseCategoryId === OTHER_ENTITY_OPTION) {
					const resolvedCategory = await resolveOtherEntity(
						purchaseCategoryOtherName,
						expenseCategories,
						(name) => createCategory({ name, kind: 'expense' }),
						() => listCategories('expense'),
						reactivateCategory,
						'cash_flow_categories_kind_name_unique_idx'
					);
					onExpenseCategoryCreated(resolvedCategory);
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
			const payload = {
				date: purchaseDate,
				due_date: purchaseDueDate || null,
				voucher_number: purchaseVoucherNumber.trim() || null,
				voucher_type_id: resolvedVoucherTypeId,
				work_id: purchaseWorkId === NO_WORK ? null : Number(purchaseWorkId),
				category_id: resolvedCategoryId,
				description: purchaseDescription.trim() || null,
				net_amount: parsedPurchaseNetAmount,
				iva_percent: purchaseIvaPercent,
				iva_amount: purchaseIvaAmount,
				total_amount: purchaseTotalAmount,
				payment_method_id:
					purchasePaymentMethodId === NO_PAYMENT_METHOD ? null : Number(purchasePaymentMethodId),
				bank_account_id:
					purchaseBankAccountId === NO_BANK_ACCOUNT ? null : Number(purchaseBankAccountId),
				perceptions: rowsToPerceptions(resolvedPurchasePerceptionRows),
				iva_month: purchaseIvaMonth,
			};
			if (editingPurchase) {
				const { error } = await updateExpense(editingPurchase.id, {
					...payload,
					supplier_id: supplierId,
				});
				if (error) throw error;
				toast({ title: 'Compra actualizada' });
				onChanged?.();
				await returnToDetail({ kind: 'purchase', purchaseId: editingPurchase.id });
			} else {
				const { data, error } = await createExpense({
					...payload,
					supplier_id: supplierId,
				});
				if (error || !data) throw error;
				const staged = stagedPurchaseFiles;
				const failed = await uploadStagedFiles(staged, data.id, 'purchase');
				setStagedPurchaseFiles([]);
				if (failed > 0) {
					toast({
						variant: 'destructive',
						title: 'Archivos adjuntos pendientes',
						description: `La compra se creó, pero ${failed} de ${pluralFiles(staged.length)} ${notAttachments(failed)}. Podés reintentarlos desde la vista de edición.`,
					});
				} else if (staged.length > 0) {
					toast({
						title: 'Compra creada',
						description: `${attachments(staged.length)} ${pluralFiles(staged.length)}.`,
					});
				} else {
					toast({ title: 'Compra creada' });
				}
				onChanged?.();
				await returnToDetail({ kind: 'purchase', purchaseId: data.id });
			}
		} catch (error) {
			const duplicateMessage = getVoucherDuplicateMessage(error, 'expense');
			toast({
				title: 'Error',
				description: duplicateMessage ?? (translateError(error) || 'No se pudo guardar la compra.'),
				variant: 'destructive',
			});
		} finally {
			setIsSubmittingPurchase(false);
		}
	};

	const handleSubmitPayment = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!activePurchaseForPayment) return;
		const parsedAmount = parseArsToNumber(paymentAmount);
		if (!paymentAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
			toast({
				title: 'Datos incompletos',
				description: 'Ingresá un monto válido para el pago.',
				variant: 'destructive',
			});
			return;
		}
		if (paymentCategoryId === OTHER_ENTITY_OPTION && !paymentCategoryOtherName.trim()) {
			setPaymentCategoryError(true);
			toast({
				title: 'Datos incompletos',
				description: 'Ingresá un nombre para la categoría.',
				variant: 'destructive',
			});
			return;
		}
		if (paymentExceedsBalance) {
			toast({
				title: 'El monto supera el saldo pendiente',
				variant: 'destructive',
			});
			return;
		}
		setIsSubmittingPayment(true);
		try {
			let resolvedPaymentCategoryId =
				paymentCategoryId === NO_CATEGORY ? null : Number(paymentCategoryId);
			if (paymentCategoryId === OTHER_ENTITY_OPTION) {
				try {
					const resolvedCategory = await resolveOtherEntity(
						paymentCategoryOtherName,
						paymentCategories,
						(name) => createCategory({ name, kind: 'payment' }),
						() => listCategories('payment'),
						reactivateCategory,
						'cash_flow_categories_kind_name_unique_idx'
					);
					onPaymentCategoryCreated(resolvedCategory);
					resolvedPaymentCategoryId = resolvedCategory.id;
				} catch (error) {
					toast({
						title: 'Error',
						description: translateError(error) || 'No se pudo crear la categoría.',
						variant: 'destructive',
					});
					return;
				}
			}
			const payload = {
				date: paymentDate,
				amount: roundToTwoDecimals(parsedAmount),
				bank_account_id:
					paymentBankAccountId === NO_BANK_ACCOUNT ? null : Number(paymentBankAccountId),
				payment_method_id:
					paymentMethodIdValue === NO_PAYMENT_METHOD ? null : Number(paymentMethodIdValue),
				expense_id: activePurchaseForPayment.id,
				description: paymentDescription.trim() || null,
				receipt_number: paymentReceiptNumber.trim() || null,
				category_id: resolvedPaymentCategoryId,
				// Obra isn't asked here: it's inherited from the purchase, not chosen per-payment.
				work_id: activePurchaseForPayment.work_id ?? null,
			};
			if (editingPayment) {
				const { error } = await updatePayment(editingPayment.id, payload);
				if (error) throw error;
				toast({ title: 'Pago actualizado' });
				onChanged?.();
				await returnToDetail({ kind: 'payment', purchaseId: activePurchaseForPayment.id });
			} else {
				const { data, error } = await createPayment(payload);
				if (error || !data) throw error;
				const staged = stagedPaymentFiles;
				const failed = await uploadStagedFiles(staged, data.id, 'payment');
				setStagedPaymentFiles([]);
				if (failed > 0) {
					toast({
						variant: 'destructive',
						title: 'Archivos adjuntos pendientes',
						description: `El pago se creó, pero ${failed} de ${pluralFiles(staged.length)} ${notAttachments(failed)}. Podés reintentarlos desde la vista de edición.`,
					});
				} else if (staged.length > 0) {
					toast({
						title: 'Pago creado',
						description: `${attachments(staged.length)} ${pluralFiles(staged.length)}.`,
					});
				} else {
					toast({ title: 'Pago creado' });
				}
				onChanged?.();
				await returnToDetail({ kind: 'payment', purchaseId: activePurchaseForPayment.id });
			}
		} catch (error) {
			const duplicateMessage = getReceiptNumberDuplicateMessage(error, 'payment');
			toast({
				title: 'Error',
				description: duplicateMessage ?? (translateError(error) || 'No se pudo guardar el pago.'),
				variant: 'destructive',
			});
		} finally {
			setIsSubmittingPayment(false);
		}
	};

	// Rounded: balanceArs + a payment amount can land on a float like 300.79999999999995.
	const remainingPurchaseBalance = activePurchaseForPayment
		? roundToTwoDecimals(
				activePurchaseForPayment.balanceArs + (editingPayment ? editingPayment.amount : 0)
			)
		: 0;
	const parsedPaymentAmount = parseArsToNumber(paymentAmount);
	// No "> 0" gate on remainingPurchaseBalance: an already fully-paid purchase (remaining 0) must
	// still block any amount > 0. When editing, remaining already adds the payment's own amount back.
	const paymentExceedsBalance =
		paymentAmount.length > 0 &&
		Number.isFinite(parsedPaymentAmount) &&
		parsedPaymentAmount > remainingPurchaseBalance;

	return {
		view,
		setView,
		editingPurchase,
		purchaseDate,
		setPurchaseDate,
		purchaseDueDate,
		setPurchaseDueDate,
		purchaseDueDateError,
		purchaseVoucherTypeId,
		setPurchaseVoucherTypeId,
		purchaseVoucherTypeOtherName,
		setPurchaseVoucherTypeOtherName,
		purchaseVoucherTypeError,
		purchaseVoucherNumber,
		setPurchaseVoucherNumber,
		purchaseWorkId,
		setPurchaseWorkId,
		purchaseCategoryId,
		setPurchaseCategoryId,
		purchaseCategoryOtherName,
		setPurchaseCategoryOtherName,
		purchaseCategoryError,
		purchaseDescription,
		setPurchaseDescription,
		purchaseNetAmount,
		setPurchaseNetAmount,
		purchaseIvaPercent,
		setPurchaseIvaPercent,
		purchaseIvaAmount,
		purchaseTotalAmount,
		purchaseBankAccountId,
		setPurchaseBankAccountId,
		purchasePaymentMethodId,
		setPurchasePaymentMethodId,
		purchaseIvaMonth,
		setPurchaseIvaMonth,
		purchaseIvaMonthError,
		purchasePerceptionRows,
		purchasePerceptionsError,
		addPurchasePerceptionRow,
		removePurchasePerceptionRow,
		setPurchasePerceptionTypeId,
		setPurchasePerceptionOtherName,
		setPurchasePerceptionAmount,
		isSubmittingPurchase,
		stagedPurchaseFiles,
		setStagedPurchaseFiles,
		activePurchaseForPayment,
		editingPayment,
		paymentAmount,
		setPaymentAmount,
		paymentDate,
		setPaymentDate,
		paymentBankAccountId,
		setPaymentBankAccountId,
		paymentMethodIdValue,
		setPaymentMethodIdValue,
		paymentReceiptNumber,
		setPaymentReceiptNumber,
		paymentCategoryId,
		setPaymentCategoryId,
		paymentCategoryOtherName,
		setPaymentCategoryOtherName,
		paymentCategoryError,
		paymentDescription,
		setPaymentDescription,
		isSubmittingPayment,
		stagedPaymentFiles,
		setStagedPaymentFiles,
		remainingPurchaseBalance,
		paymentExceedsBalance,
		resetOnClose,
		cancelForm,
		returnToDetail,
		handleNewPurchase,
		handleEditPurchase,
		handleNewPayment,
		handleEditPayment,
		handleSubmitPurchase,
		handleSubmitPayment,
	};
}
