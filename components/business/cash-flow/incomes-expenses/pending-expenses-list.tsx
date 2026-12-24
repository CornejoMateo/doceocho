import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatCurrency } from '@/utils/formats-money';
import { formatDateOnly } from '@/utils/format-date';
import { PendingExpenseGroup } from '@/hooks/expenses/use-pending-expenses';
import { TwoLineName } from '@/components/ui/two-line-name';

function voucherCell(voucherTypeName: string | null, voucherNumber: string | null): string {
	if (!voucherNumber) return voucherTypeName || '-';
	return voucherTypeName ? `${voucherTypeName} · ${voucherNumber}` : voucherNumber;
}

type PendingExpensesListProps = {
	groups: PendingExpenseGroup[];
	grandTotal: number;
	loading: boolean;
	loadError: boolean;
	onRetry: () => void;
};

export function PendingExpensesList({
	groups,
	grandTotal,
	loading,
	loadError,
	onRetry,
}: PendingExpensesListProps) {
	if (loading) {
		return (
			<Card className="bg-card border-border p-8 text-center text-muted-foreground">
				Cargando...
			</Card>
		);
	}

	if (loadError) {
		return (
			<Card className="bg-card border-border p-8 text-center space-y-3">
				<p className="text-destructive">No se pudieron cargar los gastos pendientes de pago.</p>
				<Button type="button" variant="outline" onClick={onRetry}>
					Reintentar
				</Button>
			</Card>
		);
	}

	if (groups.length === 0) {
		return (
			<Card className="bg-card border-border p-8 text-center text-muted-foreground">
				No hay gastos pendientes de pago
			</Card>
		);
	}

	return (
		<div className="space-y-4 min-w-0">
			<Card className="bg-card border-border p-4 flex items-center justify-between gap-2">
				<p className="font-medium">Total pendiente de pago</p>
				<p className="text-lg font-semibold">{formatCurrency(grandTotal)}</p>
			</Card>

			{groups.map((group) => (
				<Card key={group.key} className="bg-card border-border overflow-hidden">
					<div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
						<TwoLineName primary={group.supplierName} secondary={group.supplierSecondaryName} />
						<p className="text-sm font-semibold">Subtotal: {formatCurrency(group.subtotal)}</p>
					</div>

					<div className="hidden md:block overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="text-center">Fecha comprobante</TableHead>
									<TableHead className="text-center">N° comprobante</TableHead>
									<TableHead className="text-center">Vencimiento</TableHead>
									<TableHead className="text-center">Importe</TableHead>
									<TableHead className="text-center">Saldo pendiente</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{group.rows.map((row) => (
									<TableRow key={row.id}>
										<TableCell className="text-center whitespace-nowrap">
											{formatDateOnly(row.date)}
										</TableCell>
										<TableCell className="text-center">
											{voucherCell(row.voucher_type_name, row.voucher_number)}
										</TableCell>
										<TableCell className="text-center whitespace-nowrap">
											{formatDateOnly(row.due_date)}
										</TableCell>
										<TableCell className="text-center">
											{formatCurrency(row.total_amount)}
										</TableCell>
										<TableCell className="text-center font-medium">
											{formatCurrency(row.balance_ars)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>

					<div className="md:hidden space-y-3 p-3">
						{group.rows.map((row) => (
							<Card key={row.id} className="bg-card border-border p-4 space-y-2">
								<div className="flex items-center justify-between gap-2">
									<span className="font-medium">{formatDateOnly(row.date)}</span>
									<span className="font-semibold">{formatCurrency(row.balance_ars)}</span>
								</div>
								<dl className="space-y-1 text-sm">
									<div className="flex justify-between gap-2">
										<dt className="text-muted-foreground">N° comprobante</dt>
										<dd className="text-right">
											{voucherCell(row.voucher_type_name, row.voucher_number)}
										</dd>
									</div>
									<div className="flex justify-between gap-2">
										<dt className="text-muted-foreground">Vencimiento</dt>
										<dd className="text-right">{formatDateOnly(row.due_date)}</dd>
									</div>
									<div className="flex justify-between gap-2">
										<dt className="text-muted-foreground">Importe</dt>
										<dd>{formatCurrency(row.total_amount)}</dd>
									</div>
								</dl>
							</Card>
						))}
					</div>
				</Card>
			))}
		</div>
	);
}
