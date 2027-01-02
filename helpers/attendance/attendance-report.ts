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
import { AUTO_CLOSE_OUT_DESCRIPTION } from '@/constants/attendance/attendance';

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

// The daily cron's 23:59 auto-out for someone still clocked in: not a real exit.
function isAutoClosedPair(pair: HourPair): boolean {
	return pair.outEntry?.description === AUTO_CLOSE_OUT_DESCRIPTION;
}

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

/** Indices (within one day's pairs) whose interval overlaps a shift: entry <= shift end and exit
 * (or +Infinity while still open) >= shift start. A pair entirely inside a gap between two shifts
 * overlaps none. */
function pairsOverlappingShift(pairs: HourPair[], shiftStart: number, shiftEnd: number): number[] {
	const indices: number[] = [];
	for (let i = 0; i < pairs.length; i++) {
		const inTime = new Date(pairs[i].inEntry.entry_time).getTime();
		const outTime = pairs[i].outEntry
			? new Date(pairs[i].outEntry!.entry_time).getTime()
			: Infinity;
		if (inTime <= shiftEnd && outTime >= shiftStart) indices.push(i);
	}
	return indices;
}

/**
 * Checks each 'normal' shift of the day independently against every pair overlapping it: the
 * earliest entry among them vs the shift start (late) and the latest exit vs the shift end
 * (early, skipped if any overlapping pair is still open). A pair spanning a split shift's gap
 * (e.g. 08-17 over 08-12/14-18) is checked against both halves, so it's only flagged if it's
 * actually late into the first or early out of the second. A row flagged by more than one shift
 * accumulates the minutes. Returns all-null for a day with no 'normal' shifts.
 */
function computeLateEarlyMinutes(
	pairs: HourPair[],
	normalShifts: AttendanceSchedule[],
	dateOnly: string,
	toleranceMinutes: number
): { late: (number | null)[]; early: (number | null)[] } {
	const late: (number | null)[] = pairs.map(() => null);
	const early: (number | null)[] = pairs.map(() => null);

	for (const shift of normalShifts) {
		const shiftStart = combineArgentinaDateTime(dateOnly, shift.check_in_time).getTime();
		const shiftEnd = combineArgentinaDateTime(dateOnly, shift.check_out_time).getTime();
		const overlapping = pairsOverlappingShift(pairs, shiftStart, shiftEnd);
		if (overlapping.length === 0) continue;

		let earliestIdx = overlapping[0];
		for (const i of overlapping) {
			if (new Date(pairs[i].inEntry.entry_time) < new Date(pairs[earliestIdx].inEntry.entry_time))
				earliestIdx = i;
		}
		const lateDiff = toMinutes(
			new Date(pairs[earliestIdx].inEntry.entry_time).getTime() - shiftStart
		);
		if (lateDiff > toleranceMinutes)
			late[earliestIdx] = (late[earliestIdx] ?? 0) + Math.round(lateDiff);

		const hasOpenPair = overlapping.some((i) => !pairs[i].outEntry || isAutoClosedPair(pairs[i]));
		if (hasOpenPair) continue;

		let latestIdx = overlapping[0];
		for (const i of overlapping) {
			if (new Date(pairs[i].outEntry!.entry_time) > new Date(pairs[latestIdx].outEntry!.entry_time))
				latestIdx = i;
		}
		const earlyDiff = toMinutes(
			shiftEnd - new Date(pairs[latestIdx].outEntry!.entry_time).getTime()
		);
		if (earlyDiff > toleranceMinutes)
			early[latestIdx] = (early[latestIdx] ?? 0) + Math.round(earlyDiff);
	}

	return { late, early };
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
		const { late, early } = computeLateEarlyMinutes(
			dayPairs,
			normalShifts,
			dateOnly,
			toleranceMinutes
		);

		dayPairs.forEach((pair, i) => {
			const lateMinutes = late[i];

			let earlyMinutes: number | null = early[i];
			let noExit = false;
			let inProgress = false;
			if (!pair.outEntry) {
				earlyMinutes = null;
				// Future-dated open punch: not a problem yet, no flag at all.
				if (dateOnly === todayDateOnly) inProgress = true;
				else if (dateOnly < todayDateOnly) noExit = true;
			} else if (isAutoClosedPair(pair)) {
				// Cron-generated 23:59 out: the person never actually clocked out.
				earlyMinutes = null;
				noExit = true;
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

/** Inclusive 'HH:mm' range check; when only one bound is set it filters alone; `from > to` with
 * both set is read as an overnight range (e.g. 22:00-02:00). */
export function isTimeInRange(time: string, from: string, to: string): boolean {
	if (!from && !to) return true;
	if (!to) return time >= from;
	if (!from) return time <= to;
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
