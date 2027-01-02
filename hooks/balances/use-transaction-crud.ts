'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
	BalanceTransaction,
	getTransactionsByBalanceId,
	createTransaction,
	deleteTransaction,
	updateTransaction,
	BalanceTransactionWithBankAccount,
} from '@/lib/balances/balance_transactions';
import {
	BalanceWithBudget,
	updateBalance,
	markBalanceAsSettled,
	unmarkBalanceAsSettled,
} from '@/lib/balances/balances';
import { PaymentMethod, listPaymentMethods } from '@/lib/payment-methods/payment-methods';
import { CashFlowCategory, listCategories } from '@/lib/categories/categories';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { format } from 'date-fns';
import { parseArsToNumber } from '@/utils/formats-money';
import { calculateBalanceSummary } from '@/helpers/balances/balance-calculations';
import { withInactiveSelected } from '@/utils/select-options';
import { getNextCobrosReceiptNumber } from '@/helpers/collection-payment/next-receipt-number';
import { getReceiptNumberDuplicateMessage } from '@/helpers/collection-payment/receipt-number-duplicate-error';

// Same cap as the cash-flow Cobros/Pagos form (use-collection-payment-tab.ts).
const MAX_TRANSACTION_AMOUNT = 99999999.99;

export function useTransactionCrud(
	balance: BalanceWithBudget | null,
	isOpen: boolean,
	uploadFilesForTransaction?: (transactionId: number, files: File[]) => Promise<void>,
	onTransactionCreated?: () => void
) {
	const { toast } = useToast();

	const [transactions, setTransactions] = useState<BalanceTransactionWithBankAccount[]>([]);
	const [isLoading, setIsLoading] = useState(false);

	const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
	const [addingMode, setAddingMode] = useState<'transaction' | null>(null);
	const [transactionToDelete, setTransactionToDelete] = useState<BalanceTransaction | null>(null);
	const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
	const [isEditingNotes, setIsEditingNotes] = useState(false);
	const [balanceNotes, setBalanceNotes] = useState('');
	const [editingTransaction, setEditingTransaction] = useState<BalanceTransaction | null>(null);
	const [transactionFilesToUpload, setTransactionFilesToUpload] = useState<File[]>([]);
	const [isSavingTransaction, setIsSavingTransaction] = useState(false);
	const [isDeletingTransaction, setIsDeletingTransaction] = useState(false);
	const [showSettledReminder, setShowSettledReminder] = useState(false);

	const [isTogglingSettled, setIsTogglingSettled] = useState(false);
	// Guards the async receipt-number prefill so a late response never overwrites a reset/edit/cancel.
	const addSessionRef = useRef(0);

	const [transactionDate, setTransactionDate] = useState<Date>(new Date());
	const [transactionAmount, setTransactionAmount] = useState('');
	const [paymentMethodId, setPaymentMethodId] = useState('');
	const [notes, setNotes] = useState('');
	const [bankAccountId, setBankAccountId] = useState<string>('');
	const [receiptNumber, setReceiptNumber] = useState('');
	const [categoryId, setCategoryId] = useState('');

	const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
	const activePaymentMethods = useMemo(
		() => paymentMethods.filter((m) => m.is_active),
		[paymentMethods]
	);
	// Keeps a now-inactive but already-selected method visible while editing (never on create).
	const paymentMethodOptions = useMemo(
		() =>
			withInactiveSelected(
				activePaymentMethods,
				paymentMethods,
				paymentMethodId,
				!!editingTransaction
			),
		[activePaymentMethods, paymentMethods, paymentMethodId, editingTransaction]
	);

	const [categories, setCategories] = useState<CashFlowCategory[]>([]);
	const activeCategories = useMemo(() => categories.filter((c) => c.is_active), [categories]);
	const categoryOptions = useMemo(
		() => withInactiveSelected(activeCategories, categories, categoryId, !!editingTransaction),
		[activeCategories, categories, categoryId, editingTransaction]
	);

	useEffect(() => {
		if (balance && isOpen) {
			loadTransactions();
			setBalanceNotes(balance.notes ?? '');
		}
	}, [balance?.id, isOpen]);

	useEffect(() => {
		if (!isOpen) return;
		listPaymentMethods().then(({ data }) => setPaymentMethods(data ?? []));
		listCategories('collection').then(({ data }) => setCategories(data ?? []));
	}, [isOpen]);

	const loadTransactions = async (): Promise<BalanceTransactionWithBankAccount[]> => {
		if (!balance) return [];
		try {
			setIsLoading(true);
			const { data, error } = await getTransactionsByBalanceId(balance.id);
			if (error) {
				console.error('Error al cargar transacciones:', error);
				toast({
					variant: 'destructive',
					title: 'Error al cargar transacciones',
					description:
						translateError(error) ||
						'Hubo un problema al cargar las transacciones. Intente nuevamente.',
				});
				setTransactions([]);
				return [];
			}
			const fetched = data || [];
			setTransactions(fetched);
			return fetched;
		} catch (error) {
			console.error('Error inesperado al cargar transacciones:', error);
			return [];
		} finally {
			setIsLoading(false);
			setHasLoadedOnce(true);
		}
	};

	const buildSummaryFromTransactions = (txs: BalanceTransactionWithBankAccount[]) => {
		const paidArs = txs.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

		return calculateBalanceSummary({
			budgetAmountArs: balance?.balance_amount_ars,
			budgetAmountUsd: balance?.balance_amount_usd,
			budgetInitialArs: balance?.budget?.amount_ars,
			usdCurrent: balance?.usd_current,
			totalPaidArs: paidArs,
			isSettled: balance?.is_settled,
		});
	};

	const detectSettledTransition = (
		beforeType: string,
		freshTransactions: BalanceTransactionWithBankAccount[]
	) => {
		const afterType = buildSummaryFromTransactions(freshTransactions).type;

		if (beforeType !== 'Saldado' && afterType === 'Saldado' && balance?.is_settled !== true) {
			setShowSettledReminder(true);
		}
	};

	const dismissSettledReminder = () => {
		setShowSettledReminder(false);
	};

	const handleMarkAsSettled = async () => {
		if (!balance) return;

		setIsTogglingSettled(true);

		try {
			const { error } = await markBalanceAsSettled(balance.id);

			if (error) {
				toast({
					variant: 'destructive',
					title: 'Error al marcar como saldado',
					description:
						translateError(error) || 'Hubo un problema al marcar la cuenta corriente como saldada.',
				});
				return;
			}

			toast({
				title: 'Cuenta corriente saldada',
				description: 'La cuenta corriente se marcó como saldada exitosamente.',
			});

			setShowSettledReminder(false);
			onTransactionCreated?.();
		} catch (error) {
			toast({
				variant: 'destructive',
				title: 'Error inesperado',
				description: translateError(error) || 'Ocurrió un error inesperado. Intente nuevamente.',
			});
		} finally {
			setIsTogglingSettled(false);
		}
	};

	const handleUnmarkAsSettled = async () => {
		if (!balance) return;

		setIsTogglingSettled(true);

		try {
			const { error } = await unmarkBalanceAsSettled(balance.id);

			if (error) {
				toast({
					variant: 'destructive',
					title: 'Error al desmarcar como saldado',
					description:
						translateError(error) ||
						'Hubo un problema al desmarcar la cuenta corriente como saldada.',
				});
				return;
			}

			toast({
				title: 'Cuenta corriente desmarcada',
				description: 'La cuenta corriente se desmarcó como saldada exitosamente.',
			});

			onTransactionCreated?.();
		} catch (error) {
			toast({
				variant: 'destructive',
				title: 'Error inesperado',
				description: translateError(error) || 'Ocurrió un error inesperado. Intente nuevamente.',
			});
		} finally {
			setIsTogglingSettled(false);
		}
	};

	const handleAddTransaction = async () => {
		if (!balance || isSavingTransaction) return;

		if (parseArsToNumber(transactionAmount) > MAX_TRANSACTION_AMOUNT) {
			toast({
				variant: 'destructive',
				title: 'Error',
				description: 'El monto no puede superar $ 99.999.999,99',
			});
			return;
		}

		const beforeType = summary.type;

		setIsSavingTransaction(true);

		try {
			const selectedMethod = paymentMethods.find((m) => String(m.id) === paymentMethodId);
			const { data, error } = await createTransaction({
				balance_id: balance.id,
				date: format(transactionDate, 'yyyy-MM-dd'),
				amount: parseArsToNumber(transactionAmount),
				payment_method_id: paymentMethodId ? Number(paymentMethodId) : null,
				payment_method: selectedMethod?.name ?? null,
				notes: notes || null,
				bank_account_id: bankAccountId ? Number(bankAccountId) : null,
				receipt_number: receiptNumber.trim() || null,
				category_id: categoryId ? Number(categoryId) : null,
				work_id: balance.budget?.folder_budget?.work_id ?? null,
			});

			if (error) {
				const duplicateMessage = getReceiptNumberDuplicateMessage(error, 'collection');
				toast({
					variant: 'destructive',
					title: 'Error al crear transacción',
					description:
						duplicateMessage ??
						(translateError(error) ||
							'Hubo un problema al crear la transacción. Intente nuevamente.'),
				});
				return;
			}

			let fileUploadError: unknown = null;
			if (data && transactionFilesToUpload.length > 0) {
				try {
					await uploadFilesForTransaction?.(data.id, transactionFilesToUpload);
				} catch (uploadError) {
					fileUploadError = uploadError;
				}
			}

			toast({
				title: 'Transacción creada',
				description: fileUploadError
					? 'Se creó, pero hubo un problema al subir los archivos adjuntos.'
					: 'La transacción se ha creado exitosamente.',
				variant: fileUploadError ? 'destructive' : undefined,
			});

			resetTransactionForm();
			const freshTransactions = await loadTransactions();
			detectSettledTransition(beforeType, freshTransactions);
			onTransactionCreated?.();
		} catch (error) {
			toast({
				variant: 'destructive',
				title: 'Error inesperado',
				description: translateError(error) || 'Ocurrió un error inesperado. Intente nuevamente.',
			});
		} finally {
			setIsSavingTransaction(false);
		}
	};

	const handleDeleteTransaction = async () => {
		if (!transactionToDelete) return;

		const beforeType = summary.type;

		setIsDeletingTransaction(true);

		const loadingToast = toast({
			title: 'Eliminando transacción...',
		});

		try {
			const { error } = await deleteTransaction(transactionToDelete.id);

			if (error) {
				loadingToast.update({
					id: loadingToast.id,
					variant: 'destructive',
					title: 'Error al eliminar transacción',
					description:
						translateError(error) ||
						'Hubo un problema al eliminar la transacción. Intente nuevamente.',
				});
				return;
			}

			loadingToast.update({
				id: loadingToast.id,
				title: 'Transacción eliminada',
				description: 'La transacción se ha eliminado exitosamente.',
			});

			const freshTransactions = await loadTransactions();
			detectSettledTransition(beforeType, freshTransactions);
			onTransactionCreated?.();
		} catch (error) {
			loadingToast.update({
				id: loadingToast.id,
				variant: 'destructive',
				title: 'Error inesperado',
				description: translateError(error) || 'Ocurrió un error inesperado. Intente nuevamente.',
			});
		} finally {
			setIsDeleteDialogOpen(false);
			setTransactionToDelete(null);
			setIsDeletingTransaction(false);
		}
	};

	const handleUpdateBalanceNotes = async () => {
		if (!balance) return;

		try {
			const { error } = await updateBalance(balance.id, {
				notes: balanceNotes ? balanceNotes : null,
			});

			if (error) {
				toast({
					variant: 'destructive',
					title: 'Error al actualizar notas',
					description: translateError(error) || 'Hubo un problema al actualizar las notas.',
				});
				return;
			}

			toast({
				title: 'Notas actualizadas',
				description: 'Las notas se han actualizado exitosamente.',
			});

			setIsEditingNotes(false);
			onTransactionCreated?.();
		} catch (error) {
			toast({
				variant: 'destructive',
				title: 'Error inesperado',
				description: translateError(error) || 'Ocurrió un error inesperado. Intente nuevamente.',
			});
		}
	};

	const resetTransactionForm = () => {
		addSessionRef.current += 1;
		setEditingTransaction(null);
		setTransactionDate(new Date());
		setTransactionAmount('');
		setPaymentMethodId('');
		setNotes('');
		setBankAccountId('');
		setReceiptNumber('');
		setCategoryId('');
		setTransactionFilesToUpload([]);
		setAddingMode(null);
	};

	// Create-only prefill: resets the form, opens it, and fills receipt_number with the next
	// Cobros correlative number -- never on edit (handleEditTransaction always uses the row's own value).
	const handleStartAddTransaction = () => {
		resetTransactionForm();
		setAddingMode('transaction');
		const session = addSessionRef.current;
		void getNextCobrosReceiptNumber().then((next) => {
			if (session !== addSessionRef.current || !next) return;
			setReceiptNumber((current) => (current === '' ? next : current));
		});
	};

	const handleEditTransaction = (transaction: BalanceTransaction) => {
		addSessionRef.current += 1;
		setEditingTransaction(transaction);
		setTransactionDate(transaction.date ? new Date(transaction.date + 'T00:00:00') : new Date());
		setTransactionAmount(
			transaction.amount
				? transaction.amount.toLocaleString('es-AR', {
						minimumFractionDigits: 2,
						maximumFractionDigits: 2,
					})
				: ''
		);

		const matchByText = transaction.payment_method
			? paymentMethods.find((m) => m.name === transaction.payment_method)
			: undefined;
		setPaymentMethodId(
			transaction.payment_method_id
				? String(transaction.payment_method_id)
				: matchByText
					? String(matchByText.id)
					: ''
		);
		setBankAccountId(transaction.bank_account_id ? String(transaction.bank_account_id) : '');
		setNotes(transaction.notes || '');
		setReceiptNumber(transaction.receipt_number || '');
		setCategoryId(transaction.category_id ? String(transaction.category_id) : '');
		setTransactionFilesToUpload([]);
		setAddingMode('transaction');
	};

	const handleUpdateTransaction = async () => {
		if (!balance || !editingTransaction || isSavingTransaction) return;

		if (parseArsToNumber(transactionAmount) > MAX_TRANSACTION_AMOUNT) {
			toast({
				variant: 'destructive',
				title: 'Error',
				description: 'El monto no puede superar $ 99.999.999,99',
			});
			return;
		}

		const beforeType = summary.type;

		setIsSavingTransaction(true);

		try {
			const selectedMethod = paymentMethods.find((m) => String(m.id) === paymentMethodId);
			const { error } = await updateTransaction(editingTransaction.id, {
				date: format(transactionDate, 'yyyy-MM-dd'),
				amount: parseArsToNumber(transactionAmount),
				payment_method_id: paymentMethodId ? Number(paymentMethodId) : null,
				payment_method: selectedMethod?.name ?? null,
				notes: notes || null,
				bank_account_id: bankAccountId ? Number(bankAccountId) : null,
				receipt_number: receiptNumber.trim() || null,
				category_id: categoryId ? Number(categoryId) : null,
				work_id: balance.budget?.folder_budget?.work_id ?? null,
			});

			if (error) {
				const duplicateMessage = getReceiptNumberDuplicateMessage(error, 'collection');
				toast({
					variant: 'destructive',
					title: 'Error al actualizar transacción',
					description:
						duplicateMessage ??
						(translateError(error) ||
							'Hubo un problema al actualizar la transacción. Intente nuevamente.'),
				});
				return;
			}

			let fileUploadError: unknown = null;
			if (transactionFilesToUpload.length > 0) {
				try {
					await uploadFilesForTransaction?.(editingTransaction.id, transactionFilesToUpload);
				} catch (uploadError) {
					fileUploadError = uploadError;
				}
			}

			toast({
				title: 'Transacción actualizada',
				description: fileUploadError
					? 'Se actualizó, pero hubo un problema al subir los archivos adjuntos.'
					: 'La transacción se ha actualizado exitosamente.',
				variant: fileUploadError ? 'destructive' : undefined,
			});

			resetTransactionForm();
			const freshTransactions = await loadTransactions();
			detectSettledTransition(beforeType, freshTransactions);
			onTransactionCreated?.();
		} catch (error) {
			toast({
				variant: 'destructive',
				title: 'Error inesperado',
				description: translateError(error) || 'Ocurrió un error inesperado. Intente nuevamente.',
			});
		} finally {
			setIsSavingTransaction(false);
		}
	};

	const totalPaid = transactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

	const summary = calculateBalanceSummary({
		budgetAmountArs: balance?.balance_amount_ars,
		budgetAmountUsd: balance?.balance_amount_usd,
		budgetInitialArs: balance?.budget?.amount_ars,
		usdCurrent: balance?.usd_current,
		totalPaidArs: totalPaid,
		isSettled: balance?.is_settled,
	});

	const work = balance?.budget?.folder_budget?.work;

	return {
		transactions,
		isLoading,
		isInitialLoading: !hasLoadedOnce,
		addingMode,
		setAddingMode,
		transactionToDelete,
		setTransactionToDelete,
		isDeleteDialogOpen,
		setIsDeleteDialogOpen,
		isEditingNotes,
		setIsEditingNotes,
		balanceNotes,
		setBalanceNotes,
		editingTransaction,
		setEditingTransaction,
		transactionFilesToUpload,
		setTransactionFilesToUpload,
		isSavingTransaction,
		isDeletingTransaction,
		transactionDate,
		setTransactionDate,
		transactionAmount,
		setTransactionAmount,
		paymentMethodId,
		setPaymentMethodId,
		paymentMethodOptions,
		setBankAccountId,
		bankAccountId,
		notes,
		setNotes,
		receiptNumber,
		setReceiptNumber,
		categoryId,
		setCategoryId,
		categoryOptions,
		loadTransactions,
		handleAddTransaction,
		handleStartAddTransaction,
		handleDeleteTransaction,
		handleUpdateBalanceNotes,
		resetTransactionForm,
		handleEditTransaction,
		handleUpdateTransaction,
		totalPaid,
		summary,
		work,
		showSettledReminder,
		isTogglingSettled,
		dismissSettledReminder,
		handleMarkAsSettled,
		handleUnmarkAsSettled,
	};
}
