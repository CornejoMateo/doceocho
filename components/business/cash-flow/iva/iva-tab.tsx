'use client';

import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import { useScopedCanEdit } from '@/components/permissions/edit-scope';
import { useIva } from '@/hooks/iva/use-iva';
import { VatMonthResult, VatStatus } from '@/utils/iva-calculations';
import { formatCurrency, formatCurrencyWithoutSymbol, parseArsAmount } from '@/utils/formats-money';
import { formatDateOnly } from '@/utils/format-date';
import { monthNames } from '@/constants/date';
import { cn } from '@/lib/utils';

const ESTADO_LABEL: Record<VatStatus, string> = {
	paid: 'Pagado',
	partial: 'Parcial',
	pending: 'Pendiente',
	overdue: 'Vencido',
};

// Light/dark-safe status colors, same convention as supplier-balance-badge.tsx.
const ESTADO_STYLE: Record<VatStatus, string> = {
	paid: 'border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
	partial: 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
	pending: 'border-transparent bg-muted text-muted-foreground',
	overdue: 'border-transparent bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
};

function SaldoAmount({ value }: { value: number }) {
	if (value === 0) return <span>{formatCurrency(0)}</span>;
	return (
		<span className={value > 0 ? 'text-green-600 dark:text-green-400' : 'text-destructive'}>
			{formatCurrency(value)}
		</span>
	);
}

type MoneyCellProps = {
	value: number;
	editable: boolean;
	saving: boolean;
	signed?: boolean;
	// When set, shown as a title/visual cue that the value is inherited rather than manually saved.
	inheritedTitle?: string;
	onSave: (value: number) => Promise<boolean>;
};

// Editable money cell: free text while focused, saved on blur. Read-only cells just show the amount.
function MoneyCell({
	value,
	editable,
	saving,
	signed = false,
	inheritedTitle,
	onSave,
}: MoneyCellProps) {
	const [draft, setDraft] = useState(formatCurrencyWithoutSymbol(value));
	const [invalid, setInvalid] = useState(false);
	useEffect(() => {
		setDraft(formatCurrencyWithoutSymbol(value));
		setInvalid(false);
	}, [value]);

	if (!editable) return <SaldoAmount value={value} />;

	return (
		<div className="flex flex-col items-end gap-0.5">
			<Input
				type="text"
				inputMode="decimal"
				className={cn(
					'h-8 w-28 text-right',
					inheritedTitle && 'border-dashed text-muted-foreground'
				)}
				value={draft}
				disabled={saving}
				title={inheritedTitle}
				aria-invalid={invalid}
				onChange={(e) => {
					setDraft(e.target.value);
					if (parseArsAmount(e.target.value, { signed }) !== null) setInvalid(false);
				}}
				onBlur={async () => {
					const parsed = parseArsAmount(draft, { signed });
					if (parsed === null) {
						setInvalid(true);
						return;
					}
					setInvalid(false);
					if (parsed === value) return;
					const success = await onSave(parsed);
					if (!success) setDraft(formatCurrencyWithoutSymbol(value));
				}}
				aria-label="Monto"
			/>
			{invalid && <span className="text-destructive text-xs">Monto inválido</span>}
		</div>
	);
}

type DateCellProps = {
	value: string | null;
	editable: boolean;
	saving: boolean;
	onSave: (value: string | null) => Promise<boolean>;
};

function DateCell({ value, editable, saving, onSave }: DateCellProps) {
	const [draft, setDraft] = useState(value ?? '');
	useEffect(() => setDraft(value ?? ''), [value]);

	if (!editable) return <span>{formatDateOnly(value)}</span>;

	return (
		<Input
			type="date"
			className="h-8 w-36"
			value={draft}
			disabled={saving}
			onChange={(e) => setDraft(e.target.value)}
			onBlur={async () => {
				const next = draft || null;
				if (next === value) return;
				const success = await onSave(next);
				if (!success) setDraft(value ?? '');
			}}
			aria-label="Vencimiento"
		/>
	);
}

export function IvaTab() {
	// Same permission mechanism as the other cash-flow tabs; EditScope already scopes this to cash-flow.
	const isAdmin = useScopedCanEdit('cash-flow');
	const state = useIva();

	return (
		<div className="space-y-4 min-w-0">
			<div className="flex items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-3 text-xs">
					<span className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-full bg-green-600 dark:bg-green-400" />A favor
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-full bg-destructive" />A pagar
					</span>
				</div>
				<div className="flex items-center gap-2">
					{state.refreshing && <Spinner className="size-4" aria-label="Actualizando" />}
					<Select value={String(state.year)} onValueChange={(v) => state.setYear(Number(v))}>
						<SelectTrigger className="w-28" aria-label="Año">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{state.yearOptions.map((option) => (
								<SelectItem key={option} value={String(option)}>
									{option}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>

			{state.error ? (
				<Alert variant="destructive">
					<AlertCircle />
					<AlertTitle>No se pudo cargar la liquidación de IVA</AlertTitle>
					<AlertDescription className="space-y-2">
						<p>{state.error}</p>
						<Button variant="outline" size="sm" onClick={state.retry} disabled={state.loading}>
							Reintentar
						</Button>
					</AlertDescription>
				</Alert>
			) : state.loading ? (
				<div className="flex justify-center py-8">
					<Spinner className="size-8" aria-label="Cargando liquidación de IVA" />
				</div>
			) : (
				<>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="bg-background sticky left-0 z-10">Concepto</TableHead>
								{state.months.map((m: VatMonthResult) => (
									<TableHead key={m.month} className="text-right">
										{monthNames[m.month - 1].slice(0, 3)}
									</TableHead>
								))}
							</TableRow>
						</TableHeader>
						<TableBody>
							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Saldo inicial
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{m.month === 1 ? (
											<MoneyCell
												value={m.openingBalance}
												editable={isAdmin}
												signed
												saving={state.isSaving('1-opening_balance')}
												inheritedTitle={
													state.openingBalanceInherited
														? `Heredado del saldo a favor de diciembre de ${state.year - 1}`
														: undefined
												}
												onSave={(value) =>
													state.saveField(1, 'opening_balance', { opening_balance: value })
												}
											/>
										) : (
											<SaldoAmount value={m.openingBalance} />
										)}
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Débito fiscal - ventas
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{formatCurrency(m.outputVat)}
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Crédito fiscal - compras
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{formatCurrency(m.purchasesInputVat)}
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Crédito fiscal - gastos
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{formatCurrency(m.expensesInputVat)}
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Monto de corrección
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										<MoneyCell
											value={m.adjustment}
											editable={isAdmin}
											signed
											saving={state.isSaving(`${m.month}-correction_amount`)}
											onSave={(value) =>
												state.saveField(m.month, 'correction_amount', { correction_amount: value })
											}
										/>
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Saldo a favor/a pagar
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										<SaldoAmount value={m.balance} />
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Vencimiento
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										<DateCell
											value={m.dueDate}
											editable={isAdmin}
											saving={state.isSaving(`${m.month}-due_date`)}
											onSave={(value) => state.saveField(m.month, 'due_date', { due_date: value })}
										/>
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									A ingresar
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{formatCurrency(m.amountDue)}
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Estado de pago
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{m.status && (
											<Badge className={ESTADO_STYLE[m.status]}>{ESTADO_LABEL[m.status]}</Badge>
										)}
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Pagado
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										<MoneyCell
											value={m.paid}
											editable={isAdmin}
											saving={state.isSaving(`${m.month}-paid_amount`)}
											onSave={(value) =>
												state.saveField(m.month, 'paid_amount', { paid_amount: value })
											}
										/>
									</TableCell>
								))}
							</TableRow>

							<TableRow>
								<TableCell className="bg-background sticky left-0 z-10 font-medium">
									Pendiente
								</TableCell>
								{state.months.map((m) => (
									<TableCell key={m.month} className="text-right">
										{formatCurrency(m.outstanding)}
									</TableCell>
								))}
							</TableRow>
						</TableBody>
					</Table>

					<Card className="bg-card border-border">
						<CardHeader>
							<CardTitle className="text-base">Resumen anual</CardTitle>
						</CardHeader>
						<CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
							<SummaryItem
								label="Total débito fiscal"
								value={formatCurrency(state.annualSummary.totalOutputVat)}
							/>
							<SummaryItem
								label="Total crédito fiscal"
								value={formatCurrency(state.annualSummary.totalInputVat)}
							/>
							<SummaryItem label="Saldo del año">
								<SaldoAmount value={state.annualSummary.yearBalance} />
							</SummaryItem>
							<SummaryItem
								label="Total a ingresar"
								value={formatCurrency(state.annualSummary.totalAmountDue)}
							/>
							<SummaryItem
								label="Total pagado"
								value={formatCurrency(state.annualSummary.totalPaid)}
							/>
							<SummaryItem
								label="Pendiente de pago"
								value={formatCurrency(state.annualSummary.outstandingAmount)}
							/>
							<SummaryItem
								label="Meses a pagar"
								value={String(state.annualSummary.monthsPayable)}
							/>
							<SummaryItem
								label="Meses a favor"
								value={String(state.annualSummary.monthsInCredit)}
							/>
						</CardContent>
					</Card>
				</>
			)}
		</div>
	);
}

function SummaryItem({
	label,
	value,
	children,
}: {
	label: string;
	value?: string;
	children?: React.ReactNode;
}) {
	return (
		<div className="space-y-1">
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="text-base font-semibold">{children ?? value}</p>
		</div>
	);
}
