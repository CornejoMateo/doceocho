import { calculateIntervalHours, DaySchedule } from '@/helpers/attendance/schedule-split';

export interface HoursEntry {
	type: string;
	entry_time: string;
}

export interface HoursBreakdown {
	regular: number;
	overtime: number;
}

// An entry carrying enough identity/metadata to be displayed and edited in the settlement UI.
export interface HoursEntryWithMeta extends HoursEntry {
	id: number;
	description?: string | null;
}

// One in/out punch pair with its regular/overtime split. `outEntry` is null when the pair
// is still open (an "in" with no matching "out" yet in the period).
export interface HourPair {
	inEntry: HoursEntryWithMeta;
	outEntry: HoursEntryWithMeta | null;
	regular: number;
	overtime: number;
}

// Shared FIFO pairing logic used by both calculateHourPairs and calculateHours.
// Generic over the entry type so callers keep their own in/out element types in the result.
function pairEntries<T extends HoursEntry>(
	entries: T[],
	schedules: DaySchedule[]
): Array<{ inEntry: T; outEntry: T | null; regular: number; overtime: number }> {
	const sorted = [...entries].sort(
		(a, b) => new Date(a.entry_time).getTime() - new Date(b.entry_time).getTime()
	);

	const pendingRegularIn: T[] = [];
	const pairs: Array<{
		inEntry: T;
		outEntry: T | null;
		regular: number;
		overtime: number;
	}> = [];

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
			pairs.push({
				inEntry: matchingIn,
				outEntry: entry,
				regular: split.regular,
				overtime: split.overtime,
			});
		}
	}

	pendingRegularIn.forEach((inEntry) =>
		pairs.push({ inEntry, outEntry: null, regular: 0, overtime: 0 })
	);

	return pairs.sort(
		(a, b) => new Date(a.inEntry.entry_time).getTime() - new Date(b.inEntry.entry_time).getTime()
	);
}

// Returns each in/out pair (not just totals) so the settlement UI can list/edit individual
// punches. calculateHours sums these same pairs for aggregate totals.
export function calculateHourPairs(
	entries: HoursEntryWithMeta[],
	schedules: DaySchedule[]
): HourPair[] {
	return pairEntries(entries, schedules);
}

// Recomputes a single pair's regular/overtime split from (possibly edited) in/out instants.
export function recalculatePairHours(
	inTime: Date,
	outTime: Date | null,
	schedules: DaySchedule[]
): HoursBreakdown {
	if (!outTime || outTime.getTime() <= inTime.getTime()) {
		return { regular: 0, overtime: 0 };
	}
	return calculateIntervalHours(inTime, outTime, schedules);
}

// Pairs regular_in/regular_out entries (FIFO) and sums worked hours split against the day's configured shifts.
export function calculateHours(entries: HoursEntry[], schedules: DaySchedule[]): HoursBreakdown {
	return pairEntries(entries, schedules).reduce(
		(acc, pair) => ({
			regular: acc.regular + pair.regular,
			overtime: acc.overtime + pair.overtime,
		}),
		{ regular: 0, overtime: 0 }
	);
}
