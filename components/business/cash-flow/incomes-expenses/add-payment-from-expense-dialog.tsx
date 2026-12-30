'use client';

import { useEffect, useRef } from 'react';
import { IncomeExpenseEntry } from '@/hooks/income-expense/use-income-expense-tab';
import { buildExpenseOptionLabel, usePayments } from '@/hooks/payments/use-payments';
import { CollectionPaymentFormDialog } from '@/components/business/cash-flow/collections-payments/collection-payment-form-dialog';
import { getExpensePaidTotal } from '@/lib/payments/payments';
import { roundToTwoDecimals } from '@/utils/formats-money';

type AddPaymentFromExpenseDialogProps = {
	expense: IncomeExpenseEntry;
	onClose: () => void;
};

export function AddPaymentFromExpenseDialog({
	expense,
	onClose,
}: AddPaymentFromExpenseDialogProps) {
	const paymentsState = usePayments();
	const hasOpenedRef = useRef(false);

	useEffect(() => {
		let cancelled = false;
		void (async () => {
			// Prefill with what's still owed, not the full total; await before handleAdd so the
			// dialog never flashes the wrong amount. Any failure (including a thrown rejection,
			// not just a returned error) falls back to the full total.
			let remaining = expense.total_amount;
			try {
				const { data: paidTotal, error } = await getExpensePaidTotal(expense.id);
				if (!error && paidTotal !== null)
					remaining = roundToTwoDecimals(expense.total_amount - paidTotal);
			} catch {
				// remaining stays at expense.total_amount
			}
			if (cancelled) return;
			paymentsState.handleAdd({
				// Omitted (not 0) when already fully paid, so the amount field starts empty instead
				// of a value that would immediately trip the exceeds-balance validation.
				...(remaining > 0 ? { amount: remaining } : {}),
				work_id: expense.work_id,
				description: expense.description,
				payment_method_id: expense.payment_method_id,
				bank_account_id: expense.bank_account_id,
				// receipt_number intentionally omitted: usePayments' getNextReceiptNumber fills in the
				// Pagos correlative number instead of the expense's own voucher number.
				expense_id: expense.id,
				expense_label: buildExpenseOptionLabel({
					date: expense.date,
					voucher_number: expense.voucher_number,
					description: expense.description,
					total_amount: expense.total_amount,
				}),
			});
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	useEffect(() => {
		if (paymentsState.isFormOpen) {
			hasOpenedRef.current = true;
		} else if (hasOpenedRef.current) {
			onClose();
		}
	}, [paymentsState.isFormOpen]);

	return (
		<CollectionPaymentFormDialog
			open={paymentsState.isFormOpen}
			onOpenChange={paymentsState.handleFormOpenChange}
			editingEntry={paymentsState.editingEntry}
			entityLabel="pago"
			partyLabel="Proveedor"
			hideParty
			categories={paymentsState.categories}
			activeCategories={paymentsState.activeCategories}
			works={paymentsState.works}
			parties={paymentsState.parties}
			paymentMethods={paymentsState.paymentMethods}
			activePaymentMethods={paymentsState.activePaymentMethods}
			bankAccounts={paymentsState.bankAccounts}
			activeBankAccounts={paymentsState.activeBankAccounts}
			date={paymentsState.date}
			setDate={paymentsState.setDate}
			receiptNumber={paymentsState.receiptNumber}
			setReceiptNumber={paymentsState.setReceiptNumber}
			workId={paymentsState.workId}
			setWorkId={paymentsState.setWorkId}
			partyId={paymentsState.partyId}
			setPartyId={paymentsState.setPartyId}
			categoryId={paymentsState.categoryId}
			setCategoryId={paymentsState.setCategoryId}
			categoryOtherName={paymentsState.categoryOtherName}
			setCategoryOtherName={paymentsState.setCategoryOtherName}
			description={paymentsState.description}
			setDescription={paymentsState.setDescription}
			amount={paymentsState.amount}
			setAmount={paymentsState.setAmount}
			paymentMethodId={paymentsState.paymentMethodId}
			setPaymentMethodId={paymentsState.setPaymentMethodId}
			paymentMethodOptional={paymentsState.paymentMethodOptional}
			bankAccountId={paymentsState.bankAccountId}
			setBankAccountId={paymentsState.setBankAccountId}
			saving={paymentsState.saving}
			onSubmit={paymentsState.handleSubmit}
			errors={paymentsState.errors}
			partyOptional={paymentsState.partyOptional}
			linkedLabel={paymentsState.linkedLabel}
			purchaseId={paymentsState.purchaseId}
			setPurchaseId={paymentsState.setPurchaseId}
			purchases={paymentsState.purchases}
			purchasesLoading={paymentsState.purchasesLoading}
			descriptionMaxLength={paymentsState.descriptionMaxLength}
			supportsExpenseLink={paymentsState.supportsExpenseLink}
			expenseId={paymentsState.expenseId}
			setExpenseId={paymentsState.setExpenseId}
			expenseOptions={paymentsState.expenseOptions}
			expenseOptionsLoading={paymentsState.expenseOptionsLoading}
			expenseRemaining={paymentsState.expenseRemaining}
			expenseRemainingLoading={paymentsState.expenseRemainingLoading}
			attachmentsKind="payment"
			stagedFiles={paymentsState.stagedFiles}
			onStagedFilesChange={paymentsState.setStagedFiles}
			onWorkCreated={paymentsState.handleWorkCreated}
		/>
	);
}
