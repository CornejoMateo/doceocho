/**
 * Pure logic for the attendance report (reports section): late/early detection
 * against the configured work schedule, per-employee monthly summaries, and the search/time/
 * status filters. No DOM, no network; callers pass `todayDateOnly` instead of reading the clock.
 */

import {
	calculateHourPairs,
	type HoursEntryWithMeta,
	type HourPair,
} from '@/lib/attendance/attendance-hours';
import type { AttendanceEntryWithDate } from '@/lib/attendance/attendance-entries';
import type { AttendanceSchedule } from '@/lib/attendance/attendance-schedules';
import {
	getDayGroupForDate,
	toArgentinaDateOnly,
	toArgentinaTimeOnly,
	combineArgentinaDateTime,
} from './schedule-split';
import { matchesTerm } from '@/helpers/search/match';
import { isDateInMonth } from './holidays';

export interface AttendanceReportFlags {
	/** Full minutes late beyond tolerance, or null when on time/not applicable. */
	lateMinutes: number | null;
	/** Full minutes left early beyond tolerance, or null when on time/not applicable. */
	earlyMinutes: number | null;
	/** Past day with an "in" but no matching "out". */
	noExit: boolean;
	/** Today's still-open punch: not treated as a problem. */
	inProgress: boolean;
}

export interface AttendanceReportRow {
	userId: string;
	userName: string;
	dateOnly: string;
	inTime: string;
	outTime: string | null;
	inDescription: string | null;
	outDescription: string | null;
	/** Worked hours of this pair (normal + al 50% + al 100%), for the per-employee summary. */
	hours: number;
	flags: AttendanceReportFlags;
}

export type AttendanceStatusFilter = 'all' | 'late' | 'early' | 'noExit';

export interface AttendanceReportSummary {
	userId: string;
	userName: string;
	daysWorked: number;
	totalHours: number;
	lateCount: number;
	lateMinutesTotal: number;
}

export interface AttendanceReportEntriesGroup {
	userId: string;
	userName: string;
	entries: HoursEntryWithMeta[];
}

const toMinutes = (ms: number) => ms / 60_000;

/** One per-day attendance group: entries belonging to the same employee and Argentina-local day. */
function groupPairsByDay(pairs: HourPair[]): Map<string, HourPair[]> {
	const byDay = new Map<string, HourPair[]>();
	for (const pair of pairs) {
		const dateOnly = toArgentinaDateOnly(new Date(pair.inEntry.entry_time));
		const list = byDay.get(dateOnly);
		if (list) list.push(pair);
		else byDay.set(dateOnly, [pair]);
	}
	return byDay;
}

/** The shifts (by index, ascending) a pair's interval overlaps: entry <= shift end and exit (or
 * +Infinity while still open) >= shift start. A pair entirely inside a gap between two shifts -
 * finished before the next one starts - overlaps none. */
function overlappingShiftIndices(pair: HourPair, starts: number[], ends: number[]): number[] {
	const inTime = new Date(pair.inEntry.entry_time).getTime();
	const outTime = pair.outEntry ? new Date(pair.outEntry.entry_time).getTime() : Infinity;
	const indices: number[] = [];
	for (let i = 0; i < starts.length; i++) {
		if (inTime <= ends[i] && outTime >= starts[i]) indices.push(i);
	}
	return indices;
}

/**
 * Matches each of a day's pairs to the 'normal' shift used for its late check (the earliest shift
 * it overlaps) and the shift used for its early-exit check (the latest shift it overlaps). A
 * continuous pair spanning a split shift's gap (e.g. 08-17 over 08-12/14-18) is checked for
 * lateness against the first half and for an early exit against the second half; a pair ending
 * before the next shift starts (e.g. a 13:00-13:30 break) gets null for both instead of being
 * pulled into a shift it never reaches. Returns all-null for a day with no 'normal' shifts.
 */
function matchShiftsToPairs(
	pairs: HourPair[],
	normalShifts: AttendanceSchedule[],
	dateOnly: string
): { lateShift: AttendanceSchedule | null; earlyShift: AttendanceSchedule | null }[] {
	if (normalShifts.length === 0) return pairs.map(() => ({ lateShift: null, earlyShift: null }));

	const sorted = [...normalShifts].sort((a, b) => (a.check_in_time < b.check_in_time ? -1 : 1));
	const starts = sorted.map((s) => combineArgentinaDateTime(dateOnly, s.check_in_time).getTime());
	const ends = sorted.map((s) => combineArgentinaDateTime(dateOnly, s.check_out_time).getTime());

	return pairs.map((pair) => {
		const indices = overlappingShiftIndices(pair, starts, ends);
		if (indices.length === 0) return { lateShift: null, earlyShift: null };
		return {
			lateShift: sorted[indices[0]],
			earlyShift: sorted[indices[indices.length - 1]],
		};
	});
}

/** Index ranges (ascending) of pairs sharing the same matched shift, within one day. */
function bucketsByShift(matchedShifts: (AttendanceSchedule | null)[]): number[][] {
	const buckets = new Map<AttendanceSchedule | null, number[]>();
	matchedShifts.forEach((shift, i) => {
		const list = buckets.get(shift);
		if (list) list.push(i);
		else buckets.set(shift, [i]);
	});
	return matchedShifts.map((shift) => buckets.get(shift)!);
}

/** One employee's punches for the month, turned into report rows with late/early/open flags. */
export function buildAttendanceReportRowsForUser(
	userId: string,
	userName: string,
	entries: HoursEntryWithMeta[],
	schedules: AttendanceSchedule[],
	holidayDates: Set<string>,
	toleranceMinutes: number,
	todayDateOnly: string
): AttendanceReportRow[] {
	const pairs = calculateHourPairs(entries, schedules, holidayDates);
	if (pairs.length === 0) return [];

	const rows: AttendanceReportRow[] = [];

	for (const [dateOnly, dayPairs] of groupPairsByDay(pairs)) {
		const dayGroup = getDayGroupForDate(new Date(dayPairs[0].inEntry.entry_time), holidayDates);
		const normalShifts = schedules.filter(
			(s) => s.day_group === dayGroup && s.shift_type === 'normal'
		);
		const matched = matchShiftsToPairs(dayPairs, normalShifts, dateOnly);
		const lateShifts = matched.map((m) => m.lateShift);
		const earlyShifts = matched.map((m) => m.earlyShift);
		const lateBuckets = bucketsByShift(lateShifts);
		const earlyBuckets = bucketsByShift(earlyShifts);

		dayPairs.forEach((pair, i) => {
			const lateShift = lateShifts[i];
			const earlyShift = earlyShifts[i];
			const isEarliestInLateBucket = lateBuckets[i][0] === i;
			const earlyBucket = earlyBuckets[i];
			const isLatestInEarlyBucket = earlyBucket[earlyBucket.length - 1] === i;

			let lateMinutes: number | null = null;
			if (lateShift && isEarliestInLateBucket) {
				const shiftStart = combineArgentinaDateTime(dateOnly, lateShift.check_in_time);
				const diff = toMinutes(new Date(pair.inEntry.entry_time).getTime() - shiftStart.getTime());
				if (diff > toleranceMinutes) lateMinutes = Math.round(diff);
			}

			let earlyMinutes: number | null = null;
			let noExit = false;
			let inProgress = false;
			if (!pair.outEntry) {
				if (dateOnly === todayDateOnly) inProgress = true;
				else noExit = true;
			} else if (earlyShift && isLatestInEarlyBucket) {
				const shiftEnd = combineArgentinaDateTime(dateOnly, earlyShift.check_out_time);
				const diff = toMinutes(shiftEnd.getTime() - new Date(pair.outEntry.entry_time).getTime());
				if (diff > toleranceMinutes) earlyMinutes = Math.round(diff);
			}

			rows.push({
				userId,
				userName,
				dateOnly,
				inTime: toArgentinaTimeOnly(new Date(pair.inEntry.entry_time)),
				outTime: pair.outEntry ? toArgentinaTimeOnly(new Date(pair.outEntry.entry_time)) : null,
				inDescription: pair.inEntry.description ?? null,
				outDescription: pair.outEntry?.description ?? null,
				hours: pair.normal + pair.overtime50 + pair.overtime100,
				flags: { lateMinutes, earlyMinutes, noExit, inProgress },
			});
		});
	}

	return rows.sort((a, b) =>
		a.dateOnly === b.dateOnly
			? a.inTime.localeCompare(b.inTime)
			: a.dateOnly.localeCompare(b.dateOnly)
	);
}

/** Groups a month's raw attendance entries by employee, ready for `buildAttendanceReportRowsForUser`. */
export function groupEntriesByUser(
	entries: AttendanceEntryWithDate[]
): AttendanceReportEntriesGroup[] {
	const byUser = new Map<string, AttendanceReportEntriesGroup>();
	for (const entry of entries) {
		if (!entry.user_id) continue;
		const group = byUser.get(entry.user_id);
		if (group) group.entries.push(entry);
		else
			byUser.set(entry.user_id, {
				userId: entry.user_id,
				userName: entry.user_name || 'Desconocido',
				entries: [entry],
			});
	}
	return Array.from(byUser.values());
}

export function buildAttendanceReportRows(
	groups: AttendanceReportEntriesGroup[],
	schedules: AttendanceSchedule[],
	holidayDates: Set<string>,
	toleranceMinutes: number,
	todayDateOnly: string
): AttendanceReportRow[] {
	return groups.flatMap(({ userId, userName, entries }) =>
		buildAttendanceReportRowsForUser(
			userId,
			userName,
			entries,
			schedules,
			holidayDates,
			toleranceMinutes,
			todayDateOnly
		)
	);
}

// Entries are fetched with a day of context on each side (getAttendanceEntriesForMonthWithNeighborDays)
// so a pair crossing the month boundary still finds its match; this drops the resulting rows that
// actually belong to the neighbor day, keeping only the ones whose own entry date is in the
// selected month - callers apply this before building summaries too.
export function filterAttendanceReportRowsByMonth(
	rows: AttendanceReportRow[],
	year: number,
	month: number
): AttendanceReportRow[] {
	return rows.filter((row) => isDateInMonth(row.dateOnly, year, month));
}

export function buildAttendanceReportSummaries(
	rows: AttendanceReportRow[]
): AttendanceReportSummary[] {
	const byUser = new Map<string, AttendanceReportSummary & { days: Set<string> }>();
	for (const row of rows) {
		let entry = byUser.get(row.userId);
		if (!entry) {
			entry = {
				userId: row.userId,
				userName: row.userName,
				daysWorked: 0,
				totalHours: 0,
				lateCount: 0,
				lateMinutesTotal: 0,
				days: new Set(),
			};
			byUser.set(row.userId, entry);
		}
		entry.days.add(row.dateOnly);
		entry.totalHours += row.hours;
		if (row.flags.lateMinutes !== null) {
			entry.lateCount += 1;
			entry.lateMinutesTotal += row.flags.lateMinutes;
		}
	}
	return Array.from(byUser.values())
		.map(({ days, ...summary }) => ({ ...summary, daysWorked: days.size }))
		.sort((a, b) => a.userName.localeCompare(b.userName));
}

/** Inclusive 'HH:mm' range check; `from > to` is read as an overnight range (e.g. 22:00-02:00). */
export function isTimeInRange(time: string, from: string, to: string): boolean {
	if (!from || !to) return true;
	return from <= to ? time >= from && time <= to : time >= from || time <= to;
}

export interface AttendanceReportFilters {
	search: string;
	status: AttendanceStatusFilter;
	fromTime: string;
	toTime: string;
}

/** Name, in-description or out-description, so "llegó" or a customer name in a punch note also matches. */
function rowMatchesSearch(row: AttendanceReportRow, search: string): boolean {
	if (!search.trim()) return true;
	return matchesTerm(search, row.userName, row.inDescription, row.outDescription);
}

export function filterAttendanceReportRows(
	rows: AttendanceReportRow[],
	filters: AttendanceReportFilters
): AttendanceReportRow[] {
	const { search, status, fromTime, toTime } = filters;
	return rows.filter((row) => {
		if (!rowMatchesSearch(row, search)) return false;
		if (status === 'late' && row.flags.lateMinutes === null) return false;
		if (status === 'early' && row.flags.earlyMinutes === null) return false;
		if (status === 'noExit' && !row.flags.noExit) return false;
		if (!isTimeInRange(row.inTime, fromTime, toTime)) return false;
		return true;
	});
}

/**
 * Rows of every employee who has at least one row matching the search (by name or punch
 * description), but the employee's full month — never just the matching rows — so the summary
 * keeps reporting whole-period totals.
 */
export function filterAttendanceReportRowsForSummary(
	rows: AttendanceReportRow[],
	search: string
): AttendanceReportRow[] {
	if (!search.trim()) return rows;
	const matchingUserIds = new Set(
		rows.filter((row) => rowMatchesSearch(row, search)).map((row) => row.userId)
	);
	return rows.filter((row) => matchingUserIds.has(row.userId));
}

/** The "Estado" column text: every applicable flag, in order, or "A horario" when none apply. */
export function describeAttendanceStatus(flags: AttendanceReportFlags): string {
	const parts: string[] = [];
	if (flags.lateMinutes !== null) parts.push(`Tarde ${flags.lateMinutes} min`);
	if (flags.earlyMinutes !== null) parts.push(`Salida ${flags.earlyMinutes} min antes`);
	if (flags.inProgress) parts.push('En curso');
	if (flags.noExit) parts.push('Sin salida');
	return parts.length > 0 ? parts.join(' · ') : 'A horario';
}
