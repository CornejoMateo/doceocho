import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { SupplierExpenseListItem } from '@/lib/suppliers/supplier-expenses';
import type { BankAccount } from '@/lib/cash-flow/cash-flow';
import type { PaymentMethod } from '@/lib/payment-methods/payment-methods';
import type { CashFlowCategory } from '@/lib/categories/categories';
import type { Work } from '@/lib/works/works';
import type { VoucherType } from '@/lib/voucher-types/voucher-types';
import {
	NO_BANK_ACCOUNT,
	NO_WORK,
	NO_CATEGORY,
	NO_PAYMENT_METHOD,
	NO_VOUCHER_TYPE,
} from '@/hooks/suppliers/use-purchase-payment-forms';
import { IncomeExpenseFormFields } from '@/components/business/cash-flow/shared/income-expense-form-fields';
import type { StagedFile } from '@/components/business/shared/attachments/file-attachments';
import type { PerceptionFormRow } from '@/helpers/income-expense/perceptions';
import type { PerceptionType } from '@/lib/perception-types/perception-types';

// Purchase form description field has always allowed up to 2000 chars; Gastos now matches it.
const PURCHASE_DESCRIPTION_MAX_LENGTH = 2000;

interface PurchaseFormProps {
	editingPurchase: SupplierExpenseListItem | null;
	supplierId: number;
	supplierName: string;
	purchaseDate: string;
	onDateChange: (value: string) => void;
	purchaseDueDate: string;
	onDueDateChange: (value: string) => void;
	purchaseDueDateError: boolean;
	purchaseVoucherTypeId: string;
	onVoucherTypeIdChange: (value: string) => void;
	purchaseVoucherTypeOtherName: string;
	onVoucherTypeOtherNameChange: (value: string) => void;
	purchaseVoucherTypeError: boolean;
	voucherTypes: VoucherType[];
	activeVoucherTypes: VoucherType[];
	purchaseVoucherNumber: string;
	onVoucherNumberChange: (value: string) => void;
	purchaseWorkId: string;
	onWorkIdChange: (value: string) => void;
	works: Work[];
	onWorkCreated: (work: Work) => void;
	purchaseCategoryId: string;
	onCategoryIdChange: (value: string) => void;
	purchaseCategoryOtherName: string;
	onCategoryOtherNameChange: (value: string) => void;
	purchaseCategoryError: boolean;
	expenseCategories: CashFlowCategory[];
	activeExpenseCategories: CashFlowCategory[];
	purchaseDescription: string;
	onDescriptionChange: (value: string) => void;
	purchaseNetAmount: string;
	onNetAmountChange: (value: string) => void;
	purchaseIvaPercent: number;
	onIvaPercentChange: (value: number) => void;
	purchasePerceptionRows: PerceptionFormRow[];
	purchasePerceptionsError: boolean;
	perceptionTypes: PerceptionType[];
	activePerceptionTypes: PerceptionType[];
	onAddPerceptionRow: () => void;
	onRemovePerceptionRow: (index: number) => void;
	onPerceptionTypeIdChange: (index: number, value: string) => void;
	onPerceptionOtherNameChange: (index: number, value: string) => void;
	onPerceptionAmountChange: (index: number, value: string) => void;
	purchaseTotalAmount: number;
	purchaseBankAccountId: string;
	onBankAccountChange: (value: string) => void;
	bankAccounts: BankAccount[];
	activeBankAccounts: BankAccount[];
	purchasePaymentMethodId: string;
	onPaymentMethodChange: (value: string) => void;
	paymentMethods: PaymentMethod[];
	activePaymentMethods: PaymentMethod[];
	purchaseIvaMonth: string;
	onIvaMonthChange: (value: string) => void;
	purchaseIvaMonthError: boolean;
	isSubmitting: boolean;
	stagedFiles: StagedFile[];
	onStagedChange: (files: StagedFile[]) => void;
	onSubmit: (e: React.FormEvent) => void;
	onCancel: () => void;
}

export function PurchaseForm({
	editingPurchase,
	supplierId,
	supplierName,
	purchaseDate,
	onDateChange,
	purchaseDueDate,
	onDueDateChange,
	purchaseDueDateError,
	purchaseVoucherTypeId,
	onVoucherTypeIdChange,
	purchaseVoucherTypeOtherName,
	onVoucherTypeOtherNameChange,
	purchaseVoucherTypeError,
	voucherTypes,
	activeVoucherTypes,
	purchaseVoucherNumber,
	onVoucherNumberChange,
	purchaseWorkId,
	onWorkIdChange,
	works,
	onWorkCreated,
	purchaseCategoryId,
	onCategoryIdChange,
	purchaseCategoryOtherName,
	onCategoryOtherNameChange,
	purchaseCategoryError,
	expenseCategories,
	activeExpenseCategories,
	purchaseDescription,
	onDescriptionChange,
	purchaseNetAmount,
	onNetAmountChange,
	purchaseIvaPercent,
	onIvaPercentChange,
	purchasePerceptionRows,
	purchasePerceptionsError,
	perceptionTypes,
	activePerceptionTypes,
	onAddPerceptionRow,
	onRemovePerceptionRow,
	onPerceptionTypeIdChange,
	onPerceptionOtherNameChange,
	onPerceptionAmountChange,
	purchaseTotalAmount,
	purchaseBankAccountId,
	onBankAccountChange,
	bankAccounts,
	activeBankAccounts,
	purchasePaymentMethodId,
	onPaymentMethodChange,
	paymentMethods,
	activePaymentMethods,
	purchaseIvaMonth,
	onIvaMonthChange,
	purchaseIvaMonthError,
	isSubmitting,
	stagedFiles,
	onStagedChange,
	onSubmit,
	onCancel,
}: PurchaseFormProps) {
	return (
		<>
			<DialogHeader>
				<DialogTitle>{editingPurchase ? 'Editar compra' : 'Nueva compra'}</DialogTitle>
				<DialogDescription>
					{editingPurchase
						? 'Modifica los datos de la compra'
						: `Registra una nueva compra para ${supplierName}`}
				</DialogDescription>
			</DialogHeader>
			<form onSubmit={onSubmit} className="min-w-0 space-y-4">
				<IncomeExpenseFormFields
					editingEntry={editingPurchase}
					partyLabel="Proveedor"
					partyDisabled
					partyOptional={false}
					categories={expenseCategories}
					activeCategories={activeExpenseCategories}
					voucherTypes={voucherTypes}
					activeVoucherTypes={activeVoucherTypes}
					works={works}
					parties={[{ id: supplierId, name: supplierName }]}
					paymentMethods={paymentMethods}
					activePaymentMethods={activePaymentMethods}
					bankAccounts={bankAccounts}
					activeBankAccounts={activeBankAccounts}
					date={purchaseDate}
					setDate={onDateChange}
					dueDate={purchaseDueDate}
					setDueDate={onDueDateChange}
					voucherNumber={purchaseVoucherNumber}
					setVoucherNumber={onVoucherNumberChange}
					voucherTypeId={purchaseVoucherTypeId === NO_VOUCHER_TYPE ? '' : purchaseVoucherTypeId}
					setVoucherTypeId={(v) => onVoucherTypeIdChange(v === '' ? NO_VOUCHER_TYPE : v)}
					voucherTypeOtherName={purchaseVoucherTypeOtherName}
					setVoucherTypeOtherName={onVoucherTypeOtherNameChange}
					workId={purchaseWorkId === NO_WORK ? '' : purchaseWorkId}
					setWorkId={(v) => onWorkIdChange(v === '' ? NO_WORK : v)}
					onWorkCreated={onWorkCreated}
					partyId={String(supplierId)}
					setPartyId={() => {}}
					categoryId={purchaseCategoryId === NO_CATEGORY ? '' : purchaseCategoryId}
					setCategoryId={(v) => onCategoryIdChange(v === '' ? NO_CATEGORY : v)}
					categoryOtherName={purchaseCategoryOtherName}
					setCategoryOtherName={onCategoryOtherNameChange}
					description={purchaseDescription}
					setDescription={onDescriptionChange}
					descriptionMaxLength={PURCHASE_DESCRIPTION_MAX_LENGTH}
					netAmount={purchaseNetAmount}
					setNetAmount={onNetAmountChange}
					ivaPercent={purchaseIvaPercent}
					setIvaPercent={onIvaPercentChange}
					perceptionTypes={perceptionTypes}
					activePerceptionTypes={activePerceptionTypes}
					perceptionRows={purchasePerceptionRows}
					addPerceptionRow={onAddPerceptionRow}
					removePerceptionRow={onRemovePerceptionRow}
					setPerceptionTypeId={onPerceptionTypeIdChange}
					setPerceptionOtherName={onPerceptionOtherNameChange}
					setPerceptionAmount={onPerceptionAmountChange}
					totalAmount={purchaseTotalAmount}
					paymentMethodId={
						purchasePaymentMethodId === NO_PAYMENT_METHOD ? 'none' : purchasePaymentMethodId
					}
					setPaymentMethodId={(v) => onPaymentMethodChange(v === 'none' ? NO_PAYMENT_METHOD : v)}
					bankAccountId={purchaseBankAccountId === NO_BANK_ACCOUNT ? 'none' : purchaseBankAccountId}
					setBankAccountId={(v) => onBankAccountChange(v === 'none' ? NO_BANK_ACCOUNT : v)}
					ivaMonth={purchaseIvaMonth}
					setIvaMonth={onIvaMonthChange}
					errors={{
						dueDate: purchaseDueDateError,
						voucherType: purchaseVoucherTypeError,
						category: purchaseCategoryError,
						perceptions: purchasePerceptionsError,
						ivaMonth: purchaseIvaMonthError,
					}}
					attachmentsKind="expense"
					stagedFiles={stagedFiles}
					onStagedFilesChange={onStagedChange}
				/>

				<div className="flex gap-2">
					<Button type="submit" disabled={isSubmitting} className="flex-1">
						{isSubmitting ? 'Guardando...' : editingPurchase ? 'Actualizar' : 'Crear'}
					</Button>
					<Button type="button" variant="outline" onClick={onCancel}>
						{editingPurchase ? 'Volver' : 'Cancelar'}
					</Button>
				</div>
			</form>
		</>
	);
}
