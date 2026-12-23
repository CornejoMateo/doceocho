import {
	calculateIntervalHours,
	DaySchedule,
	HoursBreakdown,
} from '@/helpers/attendance/schedule-split';

export type { HoursBreakdown };

export interface HoursEntry {
	type: string;
	entry_time: string;
}

// An entry carrying enough identity/metadata to be displayed and edited in the settlement UI.
export interface HoursEntryWithMeta extends HoursEntry {
	id: number;
	description?: string | null;
}

// One in/out punch pair with its normal/50/100 split. `outEntry` is null when the pair
// is still open (an "in" with no matching "out" yet in the period).
export interface HourPair {
	inEntry: HoursEntryWithMeta;
	outEntry: HoursEntryWithMeta | null;
	normal: number;
	overtime50: number;
	overtime100: number;
}

const ZERO_BREAKDOWN: HoursBreakdown = { normal: 0, overtime50: 0, overtime100: 0 };

// Shared FIFO pairing logic used by both calculateHourPairs and calculateHours.
// Generic over the entry type so callers keep their own in/out element types in the result.
function pairEntries<T extends HoursEntry>(
	entries: T[],
	schedules: DaySchedule[],
	holidayDates?: Set<string> | string[]
): Array<{ inEntry: T; outEntry: T | null } & HoursBreakdown> {
	const sorted = [...entries].sort(
		(a, b) => new Date(a.entry_time).getTime() - new Date(b.entry_time).getTime()
	);

	const pendingRegularIn: T[] = [];
	const pairs: Array<{ inEntry: T; outEntry: T | null } & HoursBreakdown> = [];

	for (const entry of sorted) {
		if (entry.type === 'regular_in') {
			pendingRegularIn.push(entry);
		} else if (entry.type === 'regular_out' && pendingRegularIn.length > 0) {
			const matchingIn = pendingRegularIn.shift()!;
			const split = calculateIntervalHours(
				new Date(matchingIn.entry_time),
				new Date(entry.entry_time),
				schedules,
				holidayDates
			);
			pairs.push({ inEntry: matchingIn, outEntry: entry, ...split });
		}
	}

	pendingRegularIn.forEach((inEntry) => pairs.push({ inEntry, outEntry: null, ...ZERO_BREAKDOWN }));

	return pairs.sort(
		(a, b) => new Date(a.inEntry.entry_time).getTime() - new Date(b.inEntry.entry_time).getTime()
	);
}

// Returns each in/out pair (not just totals) so the settlement UI can list/edit individual
// punches. calculateHours sums these same pairs for aggregate totals.
export function calculateHourPairs(
	entries: HoursEntryWithMeta[],
	schedules: DaySchedule[],
	holidayDates?: Set<string> | string[]
): HourPair[] {
	return pairEntries(entries, schedules, holidayDates);
}

// Recomputes a single pair's normal/50/100 split from (possibly edited) in/out instants.
export function recalculatePairHours(
	inTime: Date,
	outTime: Date | null,
	schedules: DaySchedule[],
	holidayDates?: Set<string> | string[]
): HoursBreakdown {
	if (!outTime || outTime.getTime() <= inTime.getTime()) {
		return { ...ZERO_BREAKDOWN };
	}
	return calculateIntervalHours(inTime, outTime, schedules, holidayDates);
}

// Pairs regular_in/regular_out entries (FIFO) and sums worked hours split against the day's configured shifts.
export function calculateHours(
	entries: HoursEntry[],
	schedules: DaySchedule[],
	holidayDates?: Set<string> | string[]
): HoursBreakdown {
	return pairEntries(entries, schedules, holidayDates).reduce(
		(acc, pair) => ({
			normal: acc.normal + pair.normal,
			overtime50: acc.overtime50 + pair.overtime50,
			overtime100: acc.overtime100 + pair.overtime100,
		}),
		{ ...ZERO_BREAKDOWN }
	);
}

// Suggested al-50/al-100 rates from the normal rate (×1.5 / ×2); purely advisory, editable in the UI.
export function suggestOvertimeRates(baseRate: number): { rate50: number; rate100: number } {
	return { rate50: baseRate * 1.5, rate100: baseRate * 2 };
}

export interface SettlementRates {
	normal: number;
	rate50: number;
	rate100: number;
}

export interface SettlementAmountResult {
	baseAmount: number;
	finalAmount: number;
}

export function calculateSettlementAmount(params: {
	hours: HoursBreakdown;
	rates: SettlementRates;
	adjustmentPercent: number;
}): SettlementAmountResult {
	const { hours, rates, adjustmentPercent } = params;

	if (!Number.isFinite(adjustmentPercent) || adjustmentPercent < -100) {
		throw new Error('El porcentaje de ajuste debe ser un número finito mayor o igual a -100');
	}

	const baseAmount =
		hours.normal * rates.normal +
		hours.overtime50 * rates.rate50 +
		hours.overtime100 * rates.rate100;
	const finalAmount = baseAmount * (1 + adjustmentPercent / 100);

	return { baseAmount, finalAmount };
}
