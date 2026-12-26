'use client';

import { useState } from 'react';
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
import { CashFlowCategory } from '@/lib/categories/categories';
import { VoucherType } from '@/lib/voucher-types/voucher-types';
import { Work } from '@/lib/works/works';
import { BudgetOption } from '@/lib/budgets/budgets';
import { formatBudgetOptionLabel } from '@/helpers/budgets/budget-option-label';
import { PaymentMethod } from '@/lib/payment-methods/payment-methods';
import { BankAccount } from '@/lib/cash-flow/cash-flow';
import {
	PartyOption,
	IncomeExpenseFormErrors,
} from '@/hooks/income-expense/use-income-expense-tab';
import { IVA_RATES } from '@/constants/cashflow/iva';
import { formatCurrency, formatNumber } from '@/utils/formats-money';
import { EntityCombobox } from '@/components/business/cash-flow/shared/entity-combobox';
import { CreateWorkModal } from '@/components/business/cash-flow/shared/create-work-modal';
import { IvaMonthField } from '@/components/business/cash-flow/shared/iva-month-field';
import { withInactiveSelected } from '@/utils/select-options';
import {
	FileAttachments,
	type StagedFile,
} from '@/components/business/shared/attachments/file-attachments';
import { Plus, Trash2 } from 'lucide-react';
import {
	OTHER_PERCEPTION_TYPE,
	type PerceptionFormRow,
} from '@/helpers/income-expense/perceptions';
import type { PerceptionType } from '@/lib/perception-types/perception-types';
import { OTHER_ENTITY_OPTION } from '@/helpers/shared/resolve-other-entity';
import { useAuth } from '@/components/provider/auth-provider';
import { isAdminRole } from '@/constants/users/user-role';

// One permission key per kind; required map keeps every entry explicit (no hardcoded default).
const ATTACHMENTS_EDIT_KEY: Record<'expense' | 'income', string> = {
	expense: 'cash-flow',
	income: 'cash-flow',
};

export type IncomeExpenseFormFieldsProps = {
	// Only `.id` is read (withInactiveSelected + attachments entityId); accepts any editing-row shape.
	editingEntry: { id: number } | null;
	partyLabel: string;
	categories: CashFlowCategory[];
	activeCategories: CashFlowCategory[];
	voucherTypes: VoucherType[];
	activeVoucherTypes: VoucherType[];
	works: Work[];
	parties: PartyOption[];
	paymentMethods: PaymentMethod[];
	activePaymentMethods: PaymentMethod[];
	bankAccounts: BankAccount[];
	activeBankAccounts: BankAccount[];
	date: string;
	setDate: (value: string) => void;
	dueDate: string;
	setDueDate: (value: string) => void;
	voucherNumber: string;
	setVoucherNumber: (value: string) => void;
	voucherTypeId: string;
	setVoucherTypeId: (value: string) => void;
	voucherTypeOtherName: string;
	setVoucherTypeOtherName: (value: string) => void;
	workId: string;
	setWorkId: (value: string) => void;
	// Ingresos-only ("Presupuesto asociado"); omitted by Gastos/Compras callers.
	budgets?: BudgetOption[];
	budgetId?: string;
	setBudgetId?: (value: string) => void;
	partyId: string;
	setPartyId: (value: string) => void;
	categoryId: string;
	setCategoryId: (value: string) => void;
	categoryOtherName: string;
	setCategoryOtherName: (value: string) => void;
	description: string;
	setDescription: (value: string) => void;
	netAmount: string;
	setNetAmount: (value: string) => void;
	ivaPercent: number;
	setIvaPercent: (value: number) => void;
	perceptionTypes: PerceptionType[];
	activePerceptionTypes: PerceptionType[];
	perceptionRows: PerceptionFormRow[];
	addPerceptionRow: () => void;
	removePerceptionRow: (index: number) => void;
	setPerceptionTypeId: (index: number, value: string) => void;
	setPerceptionOtherName: (index: number, value: string) => void;
	setPerceptionAmount: (index: number, value: string) => void;
	totalAmount: number;
	paymentMethodId: string;
	setPaymentMethodId: (value: string) => void;
	bankAccountId: string;
	setBankAccountId: (value: string) => void;
	ivaMonth: string;
	setIvaMonth: (value: string) => void;
	errors: IncomeExpenseFormErrors;
	attachmentsKind?: 'expense' | 'income';
	stagedFiles?: StagedFile[];
	onStagedFilesChange?: (files: StagedFile[]) => void;
	descriptionMaxLength?: number;
	onWorkCreated?: (work: Work) => void;
	// Compras: party is the fixed supplier, shown read-only (no selector, no "Quitar", no "(opcional)").
	partyDisabled?: boolean;
	partyOptional?: boolean;
	// Compras has no "+ Nueva obra" button and no client-based work filtering it implies.
	showAddWork?: boolean;
};

function FieldError({ message }: { message: string }) {
	return <p className="text-destructive text-xs">{message}</p>;
}

// Shared field markup for the Gastos/Ingresos dialog and the Compras (purchase) form. No dialog
// chrome, no <form> wrapper, no submit/cancel buttons: those stay owned by each caller.
export function IncomeExpenseFormFields({
	editingEntry,
	partyLabel,
	categories,
	activeCategories,
	voucherTypes,
	activeVoucherTypes,
	works,
	parties,
	paymentMethods,
	activePaymentMethods,
	bankAccounts,
	activeBankAccounts,
	date,
	setDate,
	dueDate,
	setDueDate,
	voucherNumber,
	setVoucherNumber,
	voucherTypeId,
	setVoucherTypeId,
	voucherTypeOtherName,
	setVoucherTypeOtherName,
	workId,
	setWorkId,
	budgets = [],
	budgetId = '',
	setBudgetId = () => {},
	partyId,
	setPartyId,
	categoryId,
	setCategoryId,
	categoryOtherName,
	setCategoryOtherName,
	description,
	setDescription,
	netAmount,
	setNetAmount,
	ivaPercent,
	setIvaPercent,
	perceptionTypes,
	activePerceptionTypes,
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
	setIvaMonth,
	errors,
	attachmentsKind,
	stagedFiles = [],
	onStagedFilesChange,
	descriptionMaxLength = 300,
	onWorkCreated = () => {},
	partyDisabled = false,
	partyOptional = true,
	showAddWork = true,
}: IncomeExpenseFormFieldsProps) {
	const { user } = useAuth();
	const isAdmin = isAdminRole(user?.role);
	const [createWorkOpen, setCreateWorkOpen] = useState(false);
	const filterWorksByParty = partyLabel === 'Cliente';
	const selectedPartyId = partyId ? Number(partyId) : null;
	const filteredWorks =
		filterWorksByParty && selectedPartyId
			? works.filter((work) => work.client_id === selectedPartyId || String(work.id) === workId)
			: works;
	const workOptions = filteredWorks.map((work) => ({
		id: work.id,
		label: work.name || `Obra #${work.id}`,
	}));
	// Party is optional now, so no party selected just shows every work instead of blocking the field.
	const workPlaceholder =
		filterWorksByParty && selectedPartyId && workOptions.length === 0
			? 'Sin obras para este cliente'
			: 'Sin obra';
	// Lost budgets are hidden from new picks but the already-saved one stays visible on edit.
	const budgetOptions = budgets.filter((budget) => !budget.lost || String(budget.id) === budgetId);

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
		keywords: party.keywords,
	}));
	// On create only active options show; on edit the saved-but-inactive one stays visible too.
	const categoryOptions = withInactiveSelected(
		activeCategories,
		categories,
		categoryId,
		!!editingEntry
	);
	const voucherTypeOptions = withInactiveSelected(
		activeVoucherTypes,
		voucherTypes,
		voucherTypeId,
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

	return (
		<>
			{attachmentsKind === 'expense' ? (
				<>
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="ie-voucher-type">Tipo de comprobante (opcional)</Label>
							<div className="flex flex-wrap gap-2">
								<Select
									value={voucherTypeId}
									onValueChange={(v) => setVoucherTypeId(v === 'none' ? '' : v)}
								>
									<SelectTrigger id="ie-voucher-type" className="min-w-0 flex-1">
										<SelectValue placeholder="Selecciona un tipo" />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="none">Sin tipo de comprobante</SelectItem>
										{voucherTypeOptions.map((voucherType) => (
											<SelectItem key={voucherType.id} value={String(voucherType.id)}>
												{voucherType.name}
												{!voucherType.is_active && ' (inactivo)'}
											</SelectItem>
										))}
										<SelectItem value={OTHER_ENTITY_OPTION}>Otro</SelectItem>
									</SelectContent>
								</Select>
								{voucherTypeId === OTHER_ENTITY_OPTION && (
									<Input
										placeholder="Nombre del tipo"
										value={voucherTypeOtherName}
										onChange={(e) => setVoucherTypeOtherName(e.target.value)}
										maxLength={60}
										aria-label="Nombre del tipo de comprobante"
										aria-invalid={!!errors.voucherType}
									/>
								)}
							</div>
							{errors.voucherType && <FieldError message="Ingresá un nombre para el tipo" />}
						</div>
						<div className="space-y-2">
							<Label htmlFor="ie-voucher-number">N° comprobante</Label>
							<Input
								id="ie-voucher-number"
								value={voucherNumber}
								onChange={(e) => setVoucherNumber(e.target.value)}
								maxLength={60}
							/>
						</div>
					</div>

					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="ie-date">Fecha</Label>
							<Input
								id="ie-date"
								type="date"
								value={date}
								onChange={(e) => setDate(e.target.value)}
								aria-invalid={!!errors.date}
								required
							/>
							{errors.date && <FieldError message="Elegí una fecha" />}
						</div>
						<div className="space-y-2">
							<Label htmlFor="ie-due-date">Fecha de vencimiento (opcional)</Label>
							<Input
								id="ie-due-date"
								type="date"
								value={dueDate}
								onChange={(e) => setDueDate(e.target.value)}
								aria-invalid={!!errors.dueDate}
							/>
							{errors.dueDate && (
								<FieldError message="No puede ser anterior a la fecha del comprobante" />
							)}
						</div>
					</div>
				</>
			) : (
				<>
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="ie-date">Fecha</Label>
							<Input
								id="ie-date"
								type="date"
								value={date}
								onChange={(e) => setDate(e.target.value)}
								aria-invalid={!!errors.date}
								required
							/>
							{errors.date && <FieldError message="Elegí una fecha" />}
						</div>
						<div className="space-y-2">
							<Label htmlFor="ie-voucher-number">N° comprobante</Label>
							<Input
								id="ie-voucher-number"
								value={voucherNumber}
								onChange={(e) => setVoucherNumber(e.target.value)}
								maxLength={60}
							/>
						</div>
					</div>

					<div className="space-y-2">
						<Label htmlFor="ie-voucher-type">Tipo de comprobante (opcional)</Label>
						<div className="flex flex-wrap gap-2">
							<Select
								value={voucherTypeId}
								onValueChange={(v) => setVoucherTypeId(v === 'none' ? '' : v)}
							>
								<SelectTrigger id="ie-voucher-type" className="min-w-0 flex-1">
									<SelectValue placeholder="Selecciona un tipo" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="none">Sin tipo de comprobante</SelectItem>
									{voucherTypeOptions.map((voucherType) => (
										<SelectItem key={voucherType.id} value={String(voucherType.id)}>
											{voucherType.name}
											{!voucherType.is_active && ' (inactivo)'}
										</SelectItem>
									))}
									<SelectItem value={OTHER_ENTITY_OPTION}>Otro</SelectItem>
								</SelectContent>
							</Select>
							{voucherTypeId === OTHER_ENTITY_OPTION && (
								<Input
									placeholder="Nombre del tipo"
									value={voucherTypeOtherName}
									onChange={(e) => setVoucherTypeOtherName(e.target.value)}
									maxLength={60}
									aria-label="Nombre del tipo de comprobante"
									aria-invalid={!!errors.voucherType}
								/>
							)}
						</div>
						{errors.voucherType && <FieldError message="Ingresá un nombre para el tipo" />}
					</div>
				</>
			)}

			<div className="space-y-2">
				<Label htmlFor="ie-party">{partyOptional ? `${partyLabel} (opcional)` : partyLabel}</Label>
				<div className="flex gap-2">
					<div className="flex-1 min-w-0">
						<EntityCombobox
							id="ie-party"
							value={partyId}
							onValueChange={handlePartyChange}
							options={partyOptions}
							placeholder={`Selecciona un/a ${partyLabel.toLowerCase()}`}
							searchPlaceholder={`Buscar ${partyLabel.toLowerCase()}...`}
							emptyLabel="No se encontraron resultados"
							disabled={partyDisabled}
						/>
					</div>
					{!partyDisabled && partyId && (
						<Button type="button" variant="outline" onClick={() => handlePartyChange('')}>
							Quitar
						</Button>
					)}
				</div>
			</div>

			<div className="space-y-2">
				<Label htmlFor="ie-work">Obra (opcional)</Label>
				<div className="flex gap-2">
					<div className="flex-1 min-w-0">
						<EntityCombobox
							id="ie-work"
							value={workId}
							onValueChange={setWorkId}
							options={workOptions}
							placeholder={workPlaceholder}
							searchPlaceholder="Buscar obra..."
							emptyLabel="No se encontraron obras"
						/>
					</div>
					{workId && (
						<Button type="button" variant="outline" onClick={() => setWorkId('')}>
							Quitar
						</Button>
					)}
					{showAddWork && isAdmin && (
						<Button type="button" variant="outline" onClick={() => setCreateWorkOpen(true)}>
							+ Nueva obra
						</Button>
					)}
				</div>
			</div>

			{attachmentsKind === 'income' && (
				<div className="space-y-2">
					<Label htmlFor="ie-budget">Presupuesto asociado (opcional)</Label>
					<Select
						value={budgetId || 'none'}
						onValueChange={(v) => setBudgetId(v === 'none' ? '' : v)}
						disabled={!workId}
					>
						<SelectTrigger id="ie-budget" className="w-full">
							<SelectValue
								placeholder={!workId ? 'Elegí una obra primero' : 'Selecciona un presupuesto'}
							/>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="none">Sin presupuesto asociado</SelectItem>
							{budgetOptions.map((budget) => (
								<SelectItem key={budget.id} value={String(budget.id)}>
									{formatBudgetOptionLabel(budget)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					{workId && budgetOptions.length === 0 && (
						<p className="text-muted-foreground text-xs">Esta obra no tiene presupuestos.</p>
					)}
				</div>
			)}

			<div className="space-y-2">
				<Label htmlFor="ie-category">Categoría (opcional)</Label>
				<div className="flex flex-wrap gap-2">
					<Select value={categoryId} onValueChange={(v) => setCategoryId(v === 'none' ? '' : v)}>
						<SelectTrigger id="ie-category" className="min-w-0 flex-1">
							<SelectValue placeholder="Selecciona una categoría" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="none">Sin categoría</SelectItem>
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

			<IvaMonthField
				id="ie-iva-month"
				value={ivaMonth}
				onChange={setIvaMonth}
				error={!!errors.ivaMonth}
			/>

			<div className="space-y-2">
				<Label htmlFor="ie-description">Detalle</Label>
				<Input
					id="ie-description"
					value={description}
					onChange={(e) => setDescription(e.target.value)}
					maxLength={descriptionMaxLength}
				/>
			</div>

			<div className="grid gap-4 sm:grid-cols-3">
				<div className="space-y-2">
					<Label htmlFor="ie-net-amount">Neto</Label>
					<Input
						id="ie-net-amount"
						type="text"
						placeholder="0,00"
						value={netAmount}
						onChange={(e) => {
							const formatted = formatNumber(e.target.value);
							// Cap to 2 decimals while typing (DB net_amount check requires it)
							const [intPart, decPart] = formatted.split(',');
							setNetAmount(decPart !== undefined ? `${intPart},${decPart.slice(0, 2)}` : formatted);
						}}
						aria-invalid={!!errors.netAmount}
						required
					/>
					{errors.netAmount && <FieldError message="Ingresá un monto mayor a 0" />}
				</div>
				<div className="space-y-2">
					<Label htmlFor="ie-iva-percent">IVA %</Label>
					<Select value={String(ivaPercent)} onValueChange={(v) => setIvaPercent(Number(v))}>
						<SelectTrigger id="ie-iva-percent">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{IVA_RATES.map((rate) => (
								<SelectItem key={rate} value={String(rate)}>
									{rate}%
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="space-y-2">
					<Label>Total</Label>
					<Input value={formatCurrency(totalAmount)} readOnly disabled />
				</div>
			</div>

			<div className="space-y-2">
				<div className="flex items-center justify-between">
					<Label>Percepciones (opcional)</Label>
					<Button type="button" variant="outline" size="sm" onClick={addPerceptionRow}>
						<Plus className="h-4 w-4" />
						Agregar percepción
					</Button>
				</div>
				{activePerceptionTypes.length === 0 && (
					<p className="text-muted-foreground text-xs">
						No hay tipos de percepción, crealos en Configuración.
					</p>
				)}
				{perceptionRows.map((row, index) => {
					const perceptionTypeOptions = withInactiveSelected(
						activePerceptionTypes,
						perceptionTypes,
						row.typeId,
						!!editingEntry
					);
					return (
						<div key={index} className="flex flex-wrap gap-2">
							<Select value={row.typeId} onValueChange={(v) => setPerceptionTypeId(index, v)}>
								<SelectTrigger
									className="min-w-0 flex-1"
									aria-label={`Tipo de percepción ${index + 1}`}
								>
									<SelectValue placeholder="Selecciona un tipo" />
								</SelectTrigger>
								<SelectContent>
									{perceptionTypeOptions.map((type) => (
										<SelectItem key={type.id} value={String(type.id)}>
											{type.name}
											{!type.is_active && ' (inactivo)'}
										</SelectItem>
									))}
									<SelectItem value={OTHER_PERCEPTION_TYPE}>Otro</SelectItem>
								</SelectContent>
							</Select>
							{row.typeId === OTHER_PERCEPTION_TYPE && (
								<Input
									placeholder="Nombre del tipo"
									value={row.name}
									onChange={(e) => setPerceptionOtherName(index, e.target.value)}
									maxLength={120}
									aria-label={`Nombre del tipo de percepción ${index + 1}`}
								/>
							)}
							<Input
								type="text"
								placeholder="0,00"
								className="w-32"
								value={row.amountStr}
								onChange={(e) => {
									const formatted = formatNumber(e.target.value);
									const [intPart, decPart] = formatted.split(',');
									setPerceptionAmount(
										index,
										decPart !== undefined ? `${intPart},${decPart.slice(0, 2)}` : formatted
									);
								}}
								aria-invalid={!!errors.perceptions}
								aria-label={`Monto de percepción ${index + 1}`}
							/>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label="Quitar percepción"
								onClick={() => removePerceptionRow(index)}
							>
								<Trash2 className="h-4 w-4" />
							</Button>
						</div>
					);
				})}
				{errors.perceptions && (
					<FieldError message="Cada percepción necesita un tipo y un monto mayor a 0" />
				)}
			</div>

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-2">
					<Label htmlFor="ie-payment-method">Medio de pago (opcional)</Label>
					<Select value={paymentMethodId} onValueChange={setPaymentMethodId}>
						<SelectTrigger id="ie-payment-method">
							<SelectValue placeholder="Selecciona un medio" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="none">Sin medio</SelectItem>
							{paymentMethodOptions.map((method) => (
								<SelectItem key={method.id} value={String(method.id)}>
									{method.name}
									{!method.is_active && ' (inactivo)'}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="space-y-2">
					<Label htmlFor="ie-bank-account">Cuenta bancaria (opcional)</Label>
					<Select value={bankAccountId} onValueChange={setBankAccountId}>
						<SelectTrigger id="ie-bank-account">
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
			</div>

			{attachmentsKind && (
				<FileAttachments
					kind={attachmentsKind}
					entityId={editingEntry?.id}
					staged={stagedFiles}
					onStagedChange={onStagedFilesChange}
					editKey={ATTACHMENTS_EDIT_KEY[attachmentsKind]}
				/>
			)}

			{showAddWork && (
				<CreateWorkModal
					open={createWorkOpen}
					onOpenChange={setCreateWorkOpen}
					clientId={filterWorksByParty && selectedPartyId ? selectedPartyId : null}
					onCreated={(work) => {
						if (filterWorksByParty && !selectedPartyId && work.client_id != null) {
							handlePartyChange(String(work.client_id));
						}
						onWorkCreated(work);
					}}
				/>
			)}
		</>
	);
}
