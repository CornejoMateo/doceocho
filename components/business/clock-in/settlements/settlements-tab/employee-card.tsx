import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatCurrency } from '@/utils/formats-money';
import { formatAdjustmentPercentForDisplay } from '@/helpers/attendance/adjustment-percent';
import type { SettlementRates } from '@/lib/attendance/attendance-hours';
import { type EmployeeCalc, computeEmployeeAmount, isEmployeeAdjusted } from './employee-calc';

interface EmployeeCardProps {
	employee: EmployeeCalc;
	rates: SettlementRates;
	onToPayChange: (
		userId: string,
		field: 'toPayNormal' | 'toPay50' | 'toPay100',
		value: string
	) => void;
	onAdjustmentChange: (userId: string, value: string) => void;
	onDescriptionChange: (userId: string, value: string) => void;
	onReset: (userId: string) => void;
}

export function EmployeeCard({
	employee,
	rates,
	onToPayChange,
	onAdjustmentChange,
	onDescriptionChange,
	onReset,
}: EmployeeCardProps) {
	const adjusted = isEmployeeAdjusted(employee);
	const amountResult = computeEmployeeAmount(employee, rates);

	return (
		<div className="rounded-lg border p-3 space-y-3">
			<div className="space-y-1">
				<div className="flex items-center justify-between gap-2">
					<div className="flex items-center gap-2">
						<div className="font-medium">{employee.name}</div>
						{employee.hasExistingSettlement && (
							<span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
								Liquidación existente
							</span>
						)}
					</div>
					<div className="text-right">
						<div className="font-semibold">{formatCurrency(amountResult.finalAmount)}</div>
						{amountResult.adjustmentPercent !== 0 && (
							<div className="text-xs text-gray-500">
								{`Base: ${formatCurrency(amountResult.baseAmount)} (${
									amountResult.adjustmentPercent > 0 ? '+' : ''
								}${formatAdjustmentPercentForDisplay(amountResult.adjustmentPercent)}%)`}
							</div>
						)}
					</div>
				</div>
				<div className="text-xs text-gray-500">
					Calculadas: {employee.calculatedHours.normal.toFixed(2)}h normales ·{' '}
					{employee.calculatedHours.overtime50.toFixed(2)}h al 50% ·{' '}
					{employee.calculatedHours.overtime100.toFixed(2)}h al 100%
				</div>
			</div>

			<div className="grid grid-cols-3 gap-3">
				<div className="space-y-1">
					<Label htmlFor={`to-pay-normal-${employee.userId}`} className="text-xs">
						Horas normales a liquidar
					</Label>
					<Input
						id={`to-pay-normal-${employee.userId}`}
						type="text"
						inputMode="decimal"
						value={employee.toPayNormal}
						onChange={(e) => onToPayChange(employee.userId, 'toPayNormal', e.target.value)}
					/>
				</div>
				<div className="space-y-1">
					<Label htmlFor={`to-pay-50-${employee.userId}`} className="text-xs">
						Horas al 50% a liquidar
					</Label>
					<Input
						id={`to-pay-50-${employee.userId}`}
						type="text"
						inputMode="decimal"
						value={employee.toPay50}
						onChange={(e) => onToPayChange(employee.userId, 'toPay50', e.target.value)}
					/>
				</div>
				<div className="space-y-1">
					<Label htmlFor={`to-pay-100-${employee.userId}`} className="text-xs">
						Horas al 100% a liquidar
					</Label>
					<Input
						id={`to-pay-100-${employee.userId}`}
						type="text"
						inputMode="decimal"
						value={employee.toPay100}
						onChange={(e) => onToPayChange(employee.userId, 'toPay100', e.target.value)}
					/>
				</div>
			</div>

			{adjusted && (
				<div className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">
					Las horas a liquidar difieren de las calculadas. Para mantener la consistencia, es
					recomendable corregir también el fichaje correspondiente en el historial de fichajes.
				</div>
			)}

			<div>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={() => onReset(employee.userId)}
					disabled={!adjusted}
				>
					Restablecer
				</Button>
			</div>

			<div className="space-y-3">
				<div className="space-y-1">
					<Label htmlFor={`adjustment-${employee.userId}`} className="text-xs">
						Ajuste (%)
					</Label>
					<Input
						id={`adjustment-${employee.userId}`}
						type="text"
						inputMode="decimal"
						value={employee.adjustmentPercent}
						onChange={(e) => onAdjustmentChange(employee.userId, e.target.value)}
						placeholder="0"
					/>
				</div>
				<div className="space-y-1">
					<Label htmlFor={`description-${employee.userId}`} className="text-xs">
						Descripción (opcional)
					</Label>
					<Textarea
						id={`description-${employee.userId}`}
						value={employee.description}
						onChange={(e) => onDescriptionChange(employee.userId, e.target.value)}
						placeholder="Observaciones de la liquidación"
						rows={2}
					/>
				</div>
			</div>
		</div>
	);
}
