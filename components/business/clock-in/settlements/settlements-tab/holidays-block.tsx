import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatHolidayDisplay } from '@/helpers/attendance/holidays';

interface HolidaysBlockProps {
	holidayWarning: string | null;
	holidayDates: Set<string>;
	monthRange: { min: string; max: string };
	onAddHoliday: (date: string) => boolean;
	onRemoveHoliday: (date: string) => void;
}

export function HolidaysBlock({
	holidayWarning,
	holidayDates,
	monthRange,
	onAddHoliday,
	onRemoveHoliday,
}: HolidaysBlockProps) {
	// Local to this block: it unmounts/remounts on period change (calculatedHours resets), which
	// resets this to '' the same way the previous shared state did.
	const [newHolidayDate, setNewHolidayDate] = useState('');

	const handleAddHoliday = () => {
		const consumed = onAddHoliday(newHolidayDate);
		if (consumed) setNewHolidayDate('');
	};

	return (
		<div className="space-y-2 rounded-md border p-2">
			<Label className="text-xs">Feriados del mes</Label>
			{holidayWarning && <p className="text-xs text-amber-600">{holidayWarning}</p>}
			{holidayDates.size > 0 && (
				<div className="flex max-h-[4rem] flex-wrap gap-1 overflow-y-auto">
					{Array.from(holidayDates)
						.sort()
						.map((date) => (
							<span
								key={date}
								className="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs"
							>
								{formatHolidayDisplay(date)}
								<button
									type="button"
									aria-label={`Quitar feriado ${formatHolidayDisplay(date)}`}
									onClick={() => onRemoveHoliday(date)}
									className="text-gray-500 hover:text-gray-700"
								>
									×
								</button>
							</span>
						))}
				</div>
			)}
			<div className="flex items-center gap-2">
				<Input
					type="date"
					aria-label="Nuevo feriado"
					value={newHolidayDate}
					min={monthRange.min}
					max={monthRange.max}
					onChange={(e) => setNewHolidayDate(e.target.value)}
					className="h-7 w-auto px-1 text-xs"
				/>
				<Button type="button" variant="outline" size="sm" onClick={handleAddHoliday}>
					Agregar
				</Button>
			</div>
		</div>
	);
}
