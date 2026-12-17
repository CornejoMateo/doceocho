import { calculateIntervalHours, DaySchedule } from '@/helpers/attendance/schedule-split';

export interface HoursEntry {
	type: string;
	entry_time: string;
}

export interface HoursBreakdown {
	regular: number;
	overtime: number;
}

// Pairs in/out entries per type (FIFO) and sums worked hours. regular_in/regular_out pairs
// are split against the day's configured shifts; legacy overtime_in/overtime_out pairs count
// fully as overtime, as they did before shifts existed (not re-split).
export function calculateHours(entries: HoursEntry[], schedules: DaySchedule[]): HoursBreakdown {
	const sorted = [...entries].sort(
		(a, b) => new Date(a.entry_time).getTime() - new Date(b.entry_time).getTime()
	);

	const pendingRegularIn: HoursEntry[] = [];
	const pendingOvertimeIn: HoursEntry[] = [];
	let regular = 0;
	let overtime = 0;

	for (const entry of sorted) {
		if (entry.type === 'regular_in') {
			pendingRegularIn.push(entry);
		} else if (entry.type === 'regular_out' && pendingRegularIn.length > 0) {
			const matchingIn = pendingRegularIn.shift()!;
			const split = calculateIntervalHours(
				new Date(matchingIn.entry_time),
				new Date(entry.entry_time),
				schedules
			);
			regular += split.regular;
			overtime += split.overtime;
		} else if (entry.type === 'overtime_in') {
			pendingOvertimeIn.push(entry);
		} else if (entry.type === 'overtime_out' && pendingOvertimeIn.length > 0) {
			const matchingIn = pendingOvertimeIn.shift()!;
			const hours =
				(new Date(entry.entry_time).getTime() - new Date(matchingIn.entry_time).getTime()) /
				3_600_000;
			overtime += hours;
		}
	}

	return { regular, overtime };
}
