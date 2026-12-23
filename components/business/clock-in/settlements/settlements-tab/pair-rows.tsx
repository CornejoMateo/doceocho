import { Input } from '@/components/ui/input';
import { formatCreatedAt } from '@/utils/format-date';
import type { EmployeeCalc } from './employee-calc';

interface PairRowsProps {
	employee: EmployeeCalc;
	holidayDates: Set<string>;
	onPairTimeChange: (
		userId: string,
		pairKey: string,
		field: 'inTime' | 'outTime',
		value: string
	) => void;
	onPairHolidayToggle: (dateOnly: string) => void;
}

// Shared pair-detail rows for one employee; rendered as-is in the right column, either directly
// (single employee) or inside a collapsible block (every employee, in "Todos" mode).
export function PairRows({
	employee,
	holidayDates,
	onPairTimeChange,
	onPairHolidayToggle,
}: PairRowsProps) {
	if (employee.pairs.length === 0) {
		return <p className="text-xs text-gray-500">No hay fichajes en el período</p>;
	}
	return (
		<>
			{employee.pairs.map((pair) => (
				<div key={pair.key} className="flex flex-wrap items-center gap-2 text-xs">
					<span className="text-gray-500">{formatCreatedAt(pair.dateOnly)}</span>
					<label className="flex items-center gap-1 text-gray-500">
						<input
							type="checkbox"
							aria-label={`Feriado ${pair.dateOnly}`}
							checked={holidayDates.has(pair.dateOnly)}
							onChange={() => onPairHolidayToggle(pair.dateOnly)}
							className="h-3 w-3"
						/>
						Feriado
					</label>
					<Input
						type="time"
						value={pair.inTime}
						onChange={(e) => onPairTimeChange(employee.userId, pair.key, 'inTime', e.target.value)}
						className="h-7 w-24 px-1"
					/>
					<span>→</span>
					<Input
						type="time"
						value={pair.outTime}
						onChange={(e) => onPairTimeChange(employee.userId, pair.key, 'outTime', e.target.value)}
						className="h-7 w-24 px-1"
					/>
					{!pair.outEntryId && (
						<span className="text-amber-600">
							{pair.outTime ? 'Salida sin registrar (estimada)' : 'Fichaje abierto'}
						</span>
					)}
					<span className="text-gray-500">
						{pair.normal.toFixed(2)}h normales · {pair.overtime50.toFixed(2)}h al 50% ·{' '}
						{pair.overtime100.toFixed(2)}h al 100%
					</span>
				</div>
			))}
		</>
	);
}
