import { renderHook, act } from '@testing-library/react';
import { useTransactionCrud } from '@/hooks/balances/use-transaction-crud';
import {
	getTransactionsByBalanceId,
	createTransaction,
	deleteTransaction,
	updateTransaction,
} from '@/lib/balances/balance_transactions';
import { updateBalance } from '@/lib/balances/balances';
import { listPaymentMethods } from '@/lib/payment-methods/payment-methods';
import { listCategories } from '@/lib/categories/categories';

jest.mock('@/lib/balances/balance_transactions', () => ({
	getTransactionsByBalanceId: jest.fn(),
	createTransaction: jest.fn(),
	deleteTransaction: jest.fn(),
	updateTransaction: jest.fn(),
}));

jest.mock('@/lib/balances/balances', () => ({
	updateBalance: jest.fn(),
	markBalanceAsSettled: jest.fn(),
	unmarkBalanceAsSettled: jest.fn(),
}));

jest.mock('@/lib/payment-methods/payment-methods', () => ({
	listPaymentMethods: jest.fn(),
}));

jest.mock('@/lib/categories/categories', () => ({
	listCategories: jest.fn(),
}));

const mockPaymentMethods = [
	{ id: 1, created_at: '2024-01-01', name: 'Efectivo', is_active: true },
	{ id: 2, created_at: '2024-01-01', name: 'Transferencia', is_active: true },
];

const mockCategories = [
	{ id: 1, created_at: '2024-01-01', name: 'Alquiler', kind: 'collection', is_active: true },
	{ id: 2, created_at: '2024-01-01', name: 'Materiales', kind: 'collection', is_active: true },
];

jest.mock('@/components/ui/use-toast', () => ({
	useToast: jest.fn(),
}));

jest.mock('@/lib/error-translator', () => ({
	translateError: (e: any) => `translated: ${e?.message || e}`,
}));

jest.mock('@/helpers/balances/balance-calculations', () => ({
	calculateBalanceSummary: jest.fn(() => ({
		budgetArsInitial: 0,
		budgetUsd: 0,
		budgetArsCurrent: 0,
		totalPaidArs: 0,
		remainingArs: 0,
		progressPercentage: 0,
		type: 'Saldado',
	})),
}));

const mockBalance = {
	id: 1,
	created_at: '2024-01-01',
	client_id: 5,
	budget: {
		id: 10,
		created_at: '2024-01-01',
		amount_ars: 100000,
		amount_usd: 5000,
		folder_budget: {
			id: 20,
			work_id: 42,
			work: { address: 'Calle 123', locality: 'Springfield' },
		},
	},
} as any;

describe('useTransactionCrud', () => {
	let mockToast: jest.Mock;
	const mockUploadFiles = jest.fn();
	const mockOnTransactionCreated = jest.fn();

	beforeEach(() => {
		jest.clearAllMocks();
		mockToast = jest.fn().mockReturnValue({
			id: 'mock-toast-id',
			dismiss: jest.fn(),
			update: jest.fn(),
		});
		(jest.requireMock('@/components/ui/use-toast').useToast as jest.Mock).mockReturnValue({
			toast: mockToast,
		});
		(getTransactionsByBalanceId as jest.Mock).mockResolvedValue({ data: [], error: null });
		(listPaymentMethods as jest.Mock).mockResolvedValue({ data: mockPaymentMethods, error: null });
		(listCategories as jest.Mock).mockResolvedValue({ data: mockCategories, error: null });
	});

	it('loads transactions when balance and isOpen are provided', async () => {
		const transactions = [{ id: 1, amount: 500 }];
		(getTransactionsByBalanceId as jest.Mock).mockResolvedValue({
			data: transactions,
			error: null,
		});

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		expect(getTransactionsByBalanceId).toHaveBeenCalledWith(1);
		expect(result.current.transactions).toEqual(transactions);
	});

	it('does not load transactions when isOpen is false', async () => {
		renderHook(() =>
			useTransactionCrud(mockBalance, false, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		expect(getTransactionsByBalanceId).not.toHaveBeenCalled();
	});

	it('creates a transaction successfully', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 1 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(createTransaction).toHaveBeenCalled();
		expect(result.current.isSavingTransaction).toBe(false);
		expect(mockOnTransactionCreated).toHaveBeenCalled();
	});

	it('sends both payment_method_id and the resolved payment_method name when creating', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 1 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
			result.current.setPaymentMethodId('2');
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(createTransaction).toHaveBeenCalledWith(
			expect.objectContaining({ payment_method_id: 2, payment_method: 'Transferencia' })
		);
	});

	it('sends receipt_number, category_id and work_id when creating with those fields set', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 1 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
			result.current.setReceiptNumber('  A-0001  ');
			result.current.setCategoryId('1');
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(createTransaction).toHaveBeenCalledWith(
			expect.objectContaining({
				receipt_number: 'A-0001',
				category_id: 1,
				work_id: 42,
			})
		);
	});

	it('sends null receipt_number when creating with a whitespace-only value', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 1 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
			result.current.setReceiptNumber('   ');
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(createTransaction).toHaveBeenCalledWith(
			expect.objectContaining({ receipt_number: null })
		);
	});

	it('sends null receipt_number and category_id when creating with those fields empty', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 1 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(createTransaction).toHaveBeenCalledWith(
			expect.objectContaining({
				receipt_number: null,
				category_id: null,
			})
		);
	});

	it('shows error toast when createTransaction returns error', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({
			data: null,
			error: new Error('DB Error'),
		});

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
	});

	it('uploads files when transaction is created with files', async () => {
		(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 1 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionAmount('500');
		});

		act(() => {
			result.current.setTransactionFilesToUpload([new File([''], 'test.pdf')]);
		});

		await act(async () => {
			await result.current.handleAddTransaction();
		});

		expect(mockUploadFiles).toHaveBeenCalledWith(1, [expect.any(File)]);
	});

	it('deletes a transaction successfully', async () => {
		(deleteTransaction as jest.Mock).mockResolvedValue({ error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setTransactionToDelete({ id: 5 } as any);
		});

		await act(async () => {
			await result.current.handleDeleteTransaction();
		});

		expect(deleteTransaction).toHaveBeenCalledWith(5);
		expect(result.current.isDeleteDialogOpen).toBe(false);
		expect(result.current.transactionToDelete).toBeNull();
	});

	it('does nothing when delete is called with no transaction selected', async () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		await act(async () => {
			await result.current.handleDeleteTransaction();
		});

		expect(deleteTransaction).not.toHaveBeenCalled();
	});

	it('updates balance notes', async () => {
		(updateBalance as jest.Mock).mockResolvedValue({ error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setBalanceNotes('New notes');
		});

		await act(async () => {
			await result.current.handleUpdateBalanceNotes();
		});

		expect(updateBalance).toHaveBeenCalledWith(1, { notes: 'New notes' });
		expect(result.current.isEditingNotes).toBe(false);
	});

	it('edits a transaction by populating the form', async () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		const tx = {
			id: 5,
			date: '2024-06-15',
			amount: 500,
			payment_method_id: 2,
			payment_method: 'Transferencia',
			notes: 'Test note',
		} as any;

		act(() => {
			result.current.handleEditTransaction(tx);
		});

		expect(result.current.editingTransaction).toEqual(tx);
		expect(result.current.addingMode).toBe('transaction');
		expect(result.current.transactionAmount).toBe('500,00');
		expect(result.current.paymentMethodId).toBe('2');
	});

	it('prefills receiptNumber and categoryId when editing a transaction that has them', async () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.handleEditTransaction({
				id: 8,
				receipt_number: 'B-0002',
				category_id: 2,
			} as any);
		});

		expect(result.current.receiptNumber).toBe('B-0002');
		expect(result.current.categoryId).toBe('2');
	});

	it('prefills receiptNumber and categoryId as empty when editing a transaction without them', async () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.handleEditTransaction({ id: 9 } as any);
		});

		expect(result.current.receiptNumber).toBe('');
		expect(result.current.categoryId).toBe('');
	});

	it('preselects the payment method by exact name match when the legacy row has no payment_method_id', async () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.handleEditTransaction({
				id: 6,
				payment_method_id: null,
				payment_method: 'Transferencia',
			} as any);
		});

		expect(result.current.paymentMethodId).toBe('2');
	});

	it('leaves the payment method select empty when the legacy text has no exact match', async () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.handleEditTransaction({
				id: 7,
				payment_method_id: null,
				payment_method: 'TRANSFERENCIA BANCARIA VIEJA',
			} as any);
		});

		expect(result.current.paymentMethodId).toBe('');
	});

	it('updates a transaction successfully', async () => {
		(updateTransaction as jest.Mock).mockResolvedValue({ data: { id: 5 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setEditingTransaction({ id: 5 } as any);
			result.current.setTransactionAmount('500');
		});

		await act(async () => {
			await result.current.handleUpdateTransaction();
		});

		expect(updateTransaction).toHaveBeenCalledWith(5, expect.any(Object));
		expect(result.current.isSavingTransaction).toBe(false);
	});

	it('sends receipt_number, category_id and work_id when updating with those fields set', async () => {
		(updateTransaction as jest.Mock).mockResolvedValue({ data: { id: 5 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setEditingTransaction({ id: 5 } as any);
			result.current.setTransactionAmount('500');
			result.current.setReceiptNumber('  C-0003  ');
			result.current.setCategoryId('2');
		});

		await act(async () => {
			await result.current.handleUpdateTransaction();
		});

		expect(updateTransaction).toHaveBeenCalledWith(
			5,
			expect.objectContaining({
				receipt_number: 'C-0003',
				category_id: 2,
				work_id: 42,
			})
		);
	});

	it('sends null receipt_number when updating with a whitespace-only value', async () => {
		(updateTransaction as jest.Mock).mockResolvedValue({ data: { id: 5 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setEditingTransaction({ id: 5 } as any);
			result.current.setTransactionAmount('500');
			result.current.setReceiptNumber('   ');
		});

		await act(async () => {
			await result.current.handleUpdateTransaction();
		});

		expect(updateTransaction).toHaveBeenCalledWith(
			5,
			expect.objectContaining({ receipt_number: null })
		);
	});

	it('sends null receipt_number and category_id when updating with those fields empty', async () => {
		(updateTransaction as jest.Mock).mockResolvedValue({ data: { id: 5 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setEditingTransaction({ id: 5 } as any);
			result.current.setTransactionAmount('500');
		});

		await act(async () => {
			await result.current.handleUpdateTransaction();
		});

		expect(updateTransaction).toHaveBeenCalledWith(
			5,
			expect.objectContaining({
				receipt_number: null,
				category_id: null,
			})
		);
	});

	it('uploads files on update when files are present', async () => {
		(updateTransaction as jest.Mock).mockResolvedValue({ data: { id: 5 }, error: null });

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		act(() => {
			result.current.setEditingTransaction({ id: 5 } as any);
			result.current.setTransactionAmount('500');
			result.current.setTransactionFilesToUpload([new File([''], 'doc.pdf')]);
		});

		await act(async () => {
			await result.current.handleUpdateTransaction();
		});

		expect(mockUploadFiles).toHaveBeenCalledWith(5, [expect.any(File)]);
	});

	it('resets the form', () => {
		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		act(() => {
			result.current.setTransactionAmount('500');
			result.current.setAddingMode('transaction');
			result.current.setEditingTransaction({ id: 5 } as any);
			result.current.setTransactionFilesToUpload([new File([''], 't.pdf')]);
			result.current.setReceiptNumber('A-0001');
			result.current.setCategoryId('1');
		});

		act(() => {
			result.current.resetTransactionForm();
		});

		expect(result.current.transactionAmount).toBe('');
		expect(result.current.addingMode).toBeNull();
		expect(result.current.editingTransaction).toBeNull();
		expect(result.current.transactionFilesToUpload).toEqual([]);
		expect(result.current.receiptNumber).toBe('');
		expect(result.current.categoryId).toBe('');
	});

	it('computes totalPaid from all transactions', async () => {
		(getTransactionsByBalanceId as jest.Mock).mockResolvedValue({
			data: [{ amount: 1000 }, { amount: 2000 }, { amount: 500 }],
			error: null,
		});

		const { result } = renderHook(() =>
			useTransactionCrud(mockBalance, true, mockUploadFiles, mockOnTransactionCreated)
		);

		await act(async () => {});

		expect(result.current.totalPaid).toBe(3500);
	});

	describe('loading and refetch behavior', () => {
		const renderWithBalance = (balance: any) =>
			renderHook(
				({ balance: b }) => useTransactionCrud(b, true, mockUploadFiles, mockOnTransactionCreated),
				{ initialProps: { balance } }
			);

		it('does not refetch when the parent passes a new balance object with the same id', async () => {
			const { rerender } = renderWithBalance({ ...mockBalance });

			await act(async () => {});
			expect(getTransactionsByBalanceId).toHaveBeenCalledTimes(1);

			// This is what refreshBalance() in balance-details-modal.tsx does after a
			// mutation: getBalanceById -> setCurrentBalance(data) -> brand new object,
			// same id. It must not trigger a second load.
			await act(async () => {
				rerender({ balance: { ...mockBalance } });
			});

			expect(getTransactionsByBalanceId).toHaveBeenCalledTimes(1);
		});

		it('loads transactions exactly twice for the full add-transaction flow', async () => {
			(createTransaction as jest.Mock).mockResolvedValue({ data: { id: 99 }, error: null });

			const { result, rerender } = renderWithBalance({ ...mockBalance });

			// 1st load: initial mount.
			await act(async () => {});
			expect(getTransactionsByBalanceId).toHaveBeenCalledTimes(1);

			act(() => {
				result.current.setTransactionAmount('500');
			});

			// 2nd load: inside handleAddTransaction, required by detectSettledTransition.
			await act(async () => {
				await result.current.handleAddTransaction();
			});

			// Parent reacts to onTransactionCreated by re-fetching the balance.
			await act(async () => {
				rerender({ balance: { ...mockBalance } });
			});

			expect(getTransactionsByBalanceId).toHaveBeenCalledTimes(2);
		});

		it('still refetches when the balance id actually changes', async () => {
			const { rerender } = renderWithBalance({ ...mockBalance });

			await act(async () => {});
			expect(getTransactionsByBalanceId).toHaveBeenCalledTimes(1);

			await act(async () => {
				rerender({ balance: { ...mockBalance, id: 2 } });
			});

			expect(getTransactionsByBalanceId).toHaveBeenCalledTimes(2);
			expect(getTransactionsByBalanceId).toHaveBeenLastCalledWith(2);
		});

		it('keeps isInitialLoading true until the first load settles', async () => {
			let resolveLoad: (value: any) => void = () => {};
			(getTransactionsByBalanceId as jest.Mock).mockReturnValue(
				new Promise((resolve) => {
					resolveLoad = resolve;
				})
			);

			const { result } = renderWithBalance({ ...mockBalance });

			// First paint: totals/summary are still derived from an empty array, so the
			// modal must be gated.
			expect(result.current.isInitialLoading).toBe(true);

			await act(async () => {
				resolveLoad({ data: [{ id: 1, amount: 500 }], error: null });
			});

			expect(result.current.isInitialLoading).toBe(false);
		});

		it('does not re-gate the whole modal while a later reload is in flight', async () => {
			const { result } = renderWithBalance({ ...mockBalance });

			await act(async () => {});
			expect(result.current.isInitialLoading).toBe(false);

			// Make the next load hang, simulating a reload triggered by a mutation.
			let resolveReload: (value: any) => void = () => {};
			(getTransactionsByBalanceId as jest.Mock).mockReturnValue(
				new Promise((resolve) => {
					resolveReload = resolve;
				})
			);

			let pending: Promise<unknown> = Promise.resolve();
			act(() => {
				pending = result.current.loadTransactions();
			});

			// isLoading drives only the transactions table spinner; the modal-wide gate
			// must stay open so the whole dialog does not flash on every mutation.
			expect(result.current.isLoading).toBe(true);
			expect(result.current.isInitialLoading).toBe(false);

			await act(async () => {
				resolveReload({ data: [], error: null });
				await pending;
			});

			expect(result.current.isLoading).toBe(false);
			expect(result.current.isInitialLoading).toBe(false);
		});
	});
});
