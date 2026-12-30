'use client';

import { useState } from 'react';
import {
	Dialog,
	DialogContent,
	DialogDescription,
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
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle } from 'lucide-react';
import { CashFlowCategory } from '@/lib/categories/categories';
import { Work } from '@/lib/works/works';
import { PaymentMethod } from '@/lib/payment-methods/payment-methods';
import { BankAccount } from '@/lib/cash-flow/cash-flow';
import { PartyOption } from '@/hooks/income-expense/use-income-expense-tab';
import {
	CollectionPaymentEntry,
	CollectionPaymentFormErrors,
} from '@/hooks/collection-payment/use-collection-payment-tab';
import { formatCurrency, formatCurrencyWithoutSymbol, formatNumber } from '@/utils/formats-money';
import { EntityCombobox } from '@/components/business/cash-flow/shared/entity-combobox';
import { CreateWorkModal } from '@/components/business/cash-flow/shared/create-work-modal';
import { withInactiveSelected } from '@/utils/select-options';
import {
	FileAttachments,
	type StagedFile,
} from '@/components/business/shared/attachments/file-attachments';
import { OTHER_ENTITY_OPTION } from '@/helpers/shared/resolve-other-entity';
import { useAuth } from '@/components/provider/auth-provider';
import { isAdminRole } from '@/constants/users/user-role';

type CollectionPaymentFormDialogProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	editingEntry: CollectionPaymentEntry | null;
	entityLabel: string;
	partyLabel: string;
	categories: CashFlowCategory[];
	activeCategories: CashFlowCategory[];
	works: Work[];
	parties: PartyOption[];
	paymentMethods: PaymentMethod[];
	activePaymentMethods: PaymentMethod[];
	bankAccounts: BankAccount[];
	activeBankAccounts: BankAccount[];
	date: string;
	setDate: (value: string) => void;
	receiptNumber: string;
	setReceiptNumber: (value: string) => void;
	workId: string;
	setWorkId: (value: string) => void;
	partyId: string;
	setPartyId: (value: string) => void;
	categoryId: string;
	setCategoryId: (value: string) => void;
	categoryOtherName: string;
	setCategoryOtherName: (value: string) => void;
	description: string;
	setDescription: (value: string) => void;
	amount: string;
	setAmount: (value: string) => void;
	paymentMethodId: string;
	setPaymentMethodId: (value: string) => void;
	// Only Pagos sets this; Cobros keeps payment_method_id required (medio-de-pago-optional.md).
	paymentMethodOptional?: boolean;
	bankAccountId: string;
	setBankAccountId: (value: string) => void;
	saving: boolean;
	onSubmit: (e: React.FormEvent) => void;
	errors: CollectionPaymentFormErrors;
	partyOptional?: boolean;
	// Hides the party select (and the dependent linked-purchase select); used when the caller's
	// flow has no supplier, e.g. "Agregar pago" from a Gasto.
	hideParty?: boolean;
	purchaseId?: string;
	setPurchaseId?: (value: string) => void;
	purchases?: PartyOption[];
	purchasesLoading?: boolean;
	descriptionMaxLength?: number;
	linkedLabel?: string;
	supportsExpenseLink?: boolean;
	// "Gasto" for Pagos (default), "Ingreso (factura)" for Cobros.
	expenseLinkLabel?: string;
	expenseId?: string;
	setExpenseId?: (value: string) => void;
	expenseOptions?: PartyOption[];
	expenseOptionsLoading?: boolean;
	expenseRemaining?: number | null;
	expenseRemainingLoading?: boolean;
	expenseRemainingError?: boolean;
	onRetryExpenseRemaining?: () => void;
	// Pagos-only; Cobros never sets this (unified-expenses-payments-single-table.md).
	attachmentsKind?: 'payment';
	// Only meaningful when attachmentsKind is set; staged-attachments-on-create.md.
	stagedFiles?: StagedFile[];
	onStagedFilesChange?: (files: StagedFile[]) => void;
	onWorkCreated?: (work: Work) => void;
};

const NO_CATEGORY = '__none__';
const NO_EXPENSE = 0;

// Short red inline message shown under a field once it's marked invalid.
function FieldError({ message }: { message: string }) {
	return <p className="text-destructive text-xs">{message}</p>;
}

export function CollectionPaymentFormDialog({
	open,
	onOpenChange,
	editingEntry,
	entityLabel,
	partyLabel,
	categories,
	activeCategories,
	works,
	parties,
	paymentMethods,
	activePaymentMethods,
	bankAccounts,
	activeBankAccounts,
	date,
	setDate,
	receiptNumber,
	setReceiptNumber,
	workId,
	setWorkId,
	partyId,
	setPartyId,
	categoryId,
	setCategoryId,
	categoryOtherName,
	setCategoryOtherName,
	description,
	setDescription,
	amount,
	setAmount,
	paymentMethodId,
	setPaymentMethodId,
	paymentMethodOptional = false,
	bankAccountId,
	setBankAccountId,
	saving,
	onSubmit,
	errors,
	partyOptional = false,
	hideParty = false,
	purchaseId = '',
	setPurchaseId,
	purchases = [],
	purchasesLoading = false,
	descriptionMaxLength = 300,
	linkedLabel = 'Compra',
	supportsExpenseLink = false,
	expenseLinkLabel = 'Gasto',
	expenseId = '',
	setExpenseId,
	expenseOptions = [],
	expenseOptionsLoading = false,
	expenseRemaining = null,
	expenseRemainingLoading = false,
	expenseRemainingError = false,
	onRetryExpenseRemaining,
	attachmentsKind,
	stagedFiles = [],
	onStagedFilesChange,
	onWorkCreated = () => {},
}: CollectionPaymentFormDialogProps) {
	const { user } = useAuth();
	const isAdmin = isAdminRole(user?.role);
	const [createWorkOpen, setCreateWorkOpen] = useState(false);
	// Works only belong to a client, so filtering by counterpart only makes sense for Cliente (not Proveedor).
	const filterWorksByParty = partyLabel === 'Cliente';
	const selectedPartyId = partyId ? Number(partyId) : null;
	// Origin is locked on edit to avoid moving a collection row between `collections` and `balance_transactions`.
	const partyDisabled = partyOptional && !!editingEntry && editingEntry.source === 'general';
	const canClearParty = partyOptional && !editingEntry;
	const purchaseOptions = purchases.map((purchase) => ({ id: purchase.id, label: purchase.name }));
	const selectedPurchase = purchases.find((purchase) => String(purchase.id) === purchaseId);
	const filteredWorks =
		filterWorksByParty && selectedPartyId
			? works.filter((work) => work.client_id === selectedPartyId || String(work.id) === workId)
			: works;
	const workOptions = filteredWorks.map((work) => ({
		id: work.id,
		label: work.name || `Obra #${work.id}`,
	}));
	const workPlaceholder =
		filterWorksByParty && !selectedPartyId
			? 'Elegí un cliente primero'
			: filterWorksByParty && workOptions.length === 0
				? 'Sin obras para este cliente'
				: 'Sin obra';
	const workDisabled = filterWorksByParty && !selectedPartyId;

	const handlePartyChange = (newPartyId: string) => {
		setPartyId(newPartyId);
		if (!filterWorksByParty || !workId) return;
		const newPartyIdNum = newPartyId ? Number(newPartyId) : null;
		const currentWork = works.find((work) => String(work.id) === workId);
		if (!currentWork || currentWork.client_id !== newPartyIdNum) {
			setWorkId('');
		}
	};

	const partyOptions = parties.map((party) => ({
		id: party.id,
		label: party.name,
		sublabel: party.sublabel,
	}));
	// On create only active options show; on edit the saved-but-inactive one stays visible too.
	const categoryOptions = withInactiveSelected(
		activeCategories,
		categories,
		categoryId,
		!!editingEntry
	);
	const paymentMethodOptions = withInactiveSelected(
		activePaymentMethods,
		paymentMethods,
		paymentMethodId,
		!!editingEntry
	);
	const bankAccountOptions = withInactiveSelected(
		activeBankAccounts,
		bankAccounts,
		bankAccountId,
		!!editingEntry
	);
	// Pagos (partyOptional false here, hideParty): always available. Cobros (partyOptional true):
	// only once a client is selected — general cobros never get this field.
	const showExpenseLink = supportsExpenseLink && (!partyOptional || !!partyId);
	// First word only ("Ingreso" out of "Ingreso (factura)") for the lowercase grammar below.
	const expenseLinkWord = expenseLinkLabel.split(' ')[0].toLowerCase();
	// Blocks submit while the linked expense's balance hasn't resolved yet, so a payment can't
	// skip the over-balance check during the lookup or after it failed.
	const expenseBalancePending =
		supportsExpenseLink && !!expenseId && (expenseRemainingLoading || expenseRemainingError);
	const expenseComboboxOptions = [
		{ id: NO_EXPENSE, label: `Sin ${expenseLinkWord}` },
		...expenseOptions.map((expense) => ({ id: expense.id, label: expense.name })),
	];

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-[560px] max-h-[85vh] min-w-0 overflow-x-hidden overflow-y-auto">
				<DialogHeader>
					<DialogTitle>
						{editingEntry ? `Editar ${entityLabel}` : `Nuevo ${entityLabel}`}
					</DialogTitle>
					<DialogDescription>
						{editingEntry
							? `Modifica los datos del ${entityLabel}`
							: `Registra un nuevo ${entityLabel}`}
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={onSubmit} className="min-w-0 space-y-4">
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="cp-date">Fecha</Label>
							<Input
								id="cp-date"
								type="date"
								value={date}
								onChange={(e) => setDate(e.target.value)}
								aria-invalid={!!errors.date}
								required
							/>
							{errors.date && <FieldError message="Elegí una fecha" />}
						</div>
						<div className="space-y-2">
							<Label htmlFor="cp-receipt-number">N° comprobante/recibo</Label>
							<Input
								id="cp-receipt-number"
								value={receiptNumber}
								onChange={(e) => setReceiptNumber(e.target.value)}
								maxLength={60}
							/>
						</div>
					</div>

					{!hideParty && (
						<div className="space-y-2">
							<Label htmlFor="cp-party">
								{partyLabel}
								{partyOptional && ' (opcional)'}
							</Label>
							<div className="flex gap-2">
								<div className="flex-1 min-w-0">
									<EntityCombobox
										id="cp-party"
										value={partyId}
										onValueChange={handlePartyChange}
										options={partyOptions}
										placeholder={`Selecciona un/a ${partyLabel.toLowerCase()}`}
										searchPlaceholder={`Buscar ${partyLabel.toLowerCase()}...`}
										emptyLabel="No se encontraron resultados"
										disabled={partyDisabled}
										invalid={!!errors.partyId}
									/>
								</div>
								{canClearParty && partyId && (
									<Button type="button" variant="outline" onClick={() => handlePartyChange('')}>
										Quitar
									</Button>
								)}
							</div>
							{errors.partyId && <FieldError message={`Elegí un ${partyLabel.toLowerCase()}`} />}
						</div>
					)}

					{!hideParty && partyOptional && partyId && (
						<div className="space-y-2">
							<Label htmlFor="cp-purchase">{linkedLabel}</Label>
							<EntityCombobox
								id="cp-purchase"
								value={purchaseId}
								onValueChange={(v) => setPurchaseId?.(v)}
								options={purchaseOptions}
								placeholder={
									purchasesLoading
										? `Cargando ${linkedLabel.toLowerCase()}s...`
										: `Selecciona una ${linkedLabel.toLowerCase()}`
								}
								searchPlaceholder={`Buscar ${linkedLabel.toLowerCase()}...`}
								emptyLabel={`Sin ${linkedLabel.toLowerCase()}s para este ${partyLabel.toLowerCase()}`}
								invalid={!!errors.purchaseId}
								disabled={purchasesLoading}
							/>
							{errors.purchaseId && (
								<FieldError message={`Elegí una ${linkedLabel.toLowerCase()}`} />
							)}
							{selectedPurchase?.isSettled && (
								<Alert className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
									<AlertTriangle className="h-4 w-4" />
									<AlertDescription className="text-amber-800 dark:text-amber-300">
										Esta {linkedLabel.toLowerCase()} ya está saldada. Si registrás otro pago,
										quedará un saldo a favor del proveedor.
									</AlertDescription>
								</Alert>
							)}
						</div>
					)}

					<div className="space-y-2">
						<Label htmlFor="cp-work">Obra (opcional)</Label>
						<div className="flex gap-2">
							<div className="flex-1 min-w-0">
								<EntityCombobox
									id="cp-work"
									value={workId}
									onValueChange={setWorkId}
									options={workOptions}
									placeholder={workPlaceholder}
									searchPlaceholder="Buscar obra..."
									emptyLabel="No se encontraron obras"
									disabled={workDisabled}
								/>
							</div>
							{workId && (
								<Button type="button" variant="outline" onClick={() => setWorkId('')}>
									Quitar
								</Button>
							)}
							{isAdmin && (
								<Button type="button" variant="outline" onClick={() => setCreateWorkOpen(true)}>
									+ Nueva obra
								</Button>
							)}
						</div>
					</div>

					<div className="space-y-2">
						<Label htmlFor="cp-category">Categoría (opcional)</Label>
						<div className="flex flex-wrap gap-2">
							<Select
								value={categoryId || NO_CATEGORY}
								onValueChange={(v) => setCategoryId(v === NO_CATEGORY ? '' : v)}
							>
								<SelectTrigger id="cp-category" className="min-w-0 flex-1">
									<SelectValue placeholder="Sin categoría" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={NO_CATEGORY}>Sin categoría</SelectItem>
									{categoryOptions.map((category) => (
										<SelectItem key={category.id} value={String(category.id)}>
											{category.name}
											{!category.is_active && ' (inactivo)'}
										</SelectItem>
									))}
									<SelectItem value={OTHER_ENTITY_OPTION}>Otro</SelectItem>
								</SelectContent>
							</Select>
							{categoryId === OTHER_ENTITY_OPTION && (
								<Input
									placeholder="Nombre de la categoría"
									value={categoryOtherName}
									onChange={(e) => setCategoryOtherName(e.target.value)}
									maxLength={60}
									aria-label="Nombre de la categoría"
									aria-invalid={!!errors.category}
								/>
							)}
						</div>
						{errors.category && <FieldError message="Ingresá un nombre para la categoría" />}
					</div>

					{showExpenseLink && (
						<div className="space-y-2">
							<Label htmlFor="cp-expense">{expenseLinkLabel} (opcional)</Label>
							<EntityCombobox
								id="cp-expense"
								value={expenseId || String(NO_EXPENSE)}
								onValueChange={(v) => setExpenseId?.(v === String(NO_EXPENSE) ? '' : v)}
								options={expenseComboboxOptions}
								placeholder={
									expenseOptionsLoading
										? `Cargando ${expenseLinkWord}s...`
										: `Selecciona un ${expenseLinkWord}`
								}
								searchPlaceholder={`Buscar ${expenseLinkWord}...`}
								emptyLabel={`No se encontraron ${expenseLinkWord}s`}
								disabled={expenseOptionsLoading}
							/>
							{expenseId && expenseRemainingError && (
								<div className="flex items-center justify-between gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive">
									<span>No se pudo cargar el saldo del {expenseLinkWord}.</span>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={onRetryExpenseRemaining}
									>
										Reintentar
									</Button>
								</div>
							)}
						</div>
					)}

					<div className="space-y-2">
						<Label htmlFor="cp-description">Detalle</Label>
						<Input
							id="cp-description"
							value={description}
							onChange={(e) => setDescription(e.target.value)}
							maxLength={descriptionMaxLength}
						/>
					</div>

					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="cp-amount">Monto</Label>
							<div className="flex flex-col gap-2">
								<Input
									id="cp-amount"
									type="text"
									placeholder="0,00"
									value={amount}
									onChange={(e) => {
										const formatted = formatNumber(e.target.value);
										// Cap to 2 decimals while typing (DB amount is money, no 3rd decimal)
										const [intPart, decPart] = formatted.split(',');
										setAmount(
											decPart !== undefined ? `${intPart},${decPart.slice(0, 2)}` : formatted
										);
									}}
									aria-invalid={!!errors.amount || !!errors.amountMax || !!errors.expenseAmount}
									className="w-full"
									required
								/>
								{showExpenseLink &&
									expenseId &&
									!expenseRemainingLoading &&
									!!expenseRemaining &&
									expenseRemaining > 0 && (
										<Button
											type="button"
											variant="outline"
											size="sm"
											className="min-h-11 w-full sm:min-h-9 sm:w-auto sm:self-start"
											onClick={() => setAmount(formatCurrencyWithoutSymbol(expenseRemaining))}
										>
											Restante ({formatCurrency(expenseRemaining)})
										</Button>
									)}
							</div>
							{errors.amount && <FieldError message="Ingresá un monto mayor a 0" />}
							{errors.amountMax && (
								<FieldError message="El monto no puede superar $ 99.999.999,99" />
							)}
							{errors.expensePending && (
								<FieldError
									message={`Esperá a que cargue el saldo del ${expenseLinkWord} antes de guardar.`}
								/>
							)}
							{errors.expenseAmount && (
								<FieldError
									message={`El monto supera el saldo pendiente del ${expenseLinkWord} (${formatCurrency(expenseRemaining)}).`}
								/>
							)}
						</div>
						<div className="space-y-2">
							<Label htmlFor="cp-payment-method">
								Medio de pago{paymentMethodOptional && ' (opcional)'}
							</Label>
							<Select
								value={paymentMethodId}
								onValueChange={setPaymentMethodId}
								required={!paymentMethodOptional}
							>
								<SelectTrigger id="cp-payment-method" aria-invalid={!!errors.paymentMethodId}>
									<SelectValue placeholder="Selecciona un medio" />
								</SelectTrigger>
								<SelectContent>
									{paymentMethodOptional && <SelectItem value="none">Sin medio</SelectItem>}
									{paymentMethodOptions.map((method) => (
										<SelectItem key={method.id} value={String(method.id)}>
											{method.name}
											{!method.is_active && ' (inactivo)'}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{errors.paymentMethodId && <FieldError message="Elegí un medio de pago" />}
						</div>
					</div>

					<div className="space-y-2">
						<Label htmlFor="cp-bank-account">Cuenta bancaria (opcional)</Label>
						<Select value={bankAccountId} onValueChange={setBankAccountId}>
							<SelectTrigger id="cp-bank-account">
								<SelectValue placeholder="Selecciona una cuenta" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="none">Sin cuenta</SelectItem>
								{bankAccountOptions.map((account) => (
									<SelectItem key={account.id} value={String(account.id)}>
										{account.bank} - {account.name}
										{!account.is_active && ' (inactiva)'}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					{attachmentsKind && (
						<FileAttachments
							kind={attachmentsKind}
							entityId={editingEntry?.id}
							staged={stagedFiles}
							onStagedChange={onStagedFilesChange}
							editKey="cash-flow"
						/>
					)}

					<div className="flex gap-2">
						<Button type="submit" disabled={saving || expenseBalancePending} className="flex-1">
							{saving ? 'Guardando...' : editingEntry ? 'Actualizar' : 'Crear'}
						</Button>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={saving}
						>
							Cancelar
						</Button>
					</div>
				</form>
				<CreateWorkModal
					open={createWorkOpen}
					onOpenChange={setCreateWorkOpen}
					clientId={filterWorksByParty && selectedPartyId ? selectedPartyId : null}
					onCreated={(work) => {
						if (
							filterWorksByParty &&
							!selectedPartyId &&
							!partyDisabled &&
							work.client_id != null
						) {
							handlePartyChange(String(work.client_id));
						}
						onWorkCreated(work);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
