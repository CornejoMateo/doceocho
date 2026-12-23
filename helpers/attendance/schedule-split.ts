import { format, fromZonedTime, toZonedTime } from 'date-fns-tz';

// Pure, timezone-aware helpers to split a worked interval into normal/al-50/al-100 hours
// based on the company's configured work shifts for the day.

const ARGENTINA_TIME_ZONE = 'America/Argentina/Buenos_Aires';

export type AttendanceDayGroup = 'weekdays' | 'saturday' | 'sunday' | 'holiday';
export type ShiftType = 'normal' | 'overtime_50';
// 'overtime_100' is never stored: anything not covered by a 'normal'/'overtime_50' tramo is al 100.
export type ShiftKind = 'normal' | 'overtime_50' | 'overtime_100';

export interface ShiftTime {
	check_in_time: string; // 'HH:mm' or 'HH:mm:ss'
	check_out_time: string;
}

export interface DaySchedule extends ShiftTime {
	day_group: AttendanceDayGroup;
	shift_type: ShiftType;
}

export interface ShiftInterval {
	start: Date;
	end: Date;
	shift_type: ShiftType;
}

export interface ScheduleSegment {
	kind: ShiftKind;
	start: Date;
	end: Date;
}

// Monday-Friday => weekdays, Saturday => saturday, Sunday => sunday (Argentina local day),
// unless the date is in holidayDates, in which case it's 'holiday' regardless of weekday.
export function getDayGroupForDate(
	date: Date,
	holidayDates?: Set<string> | string[]
): AttendanceDayGroup {
	if (holidayDates) {
		const set = holidayDates instanceof Set ? holidayDates : new Set(holidayDates);
		if (set.has(toArgentinaDateOnly(date))) return 'holiday';
	}
	const localDay = toZonedTime(date, ARGENTINA_TIME_ZONE).getDay();
	if (localDay === 0) return 'sunday';
	if (localDay === 6) return 'saturday';
	return 'weekdays';
}

function normalizeTime(time: string): string {
	return time.length === 5 ? `${time}:00` : time;
}

function isEndOfDayMarker(time: string): boolean {
	return normalizeTime(time) === '24:00:00';
}

function addDaysToDateOnly(dateOnly: string, days: number): string {
	const [y, m, d] = dateOnly.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// Argentina-local 'yyyy-MM-dd' for a given instant.
export function toArgentinaDateOnly(date: Date): string {
	return format(toZonedTime(date, ARGENTINA_TIME_ZONE), 'yyyy-MM-dd');
}

// Argentina-local 'HH:mm' for a given instant.
export function toArgentinaTimeOnly(date: Date): string {
	return format(toZonedTime(date, ARGENTINA_TIME_ZONE), 'HH:mm');
}

// Builds the real instant (UTC) for an Argentina-local 'yyyy-MM-dd' date + 'HH:mm' time.
// '24:00'/'24:00:00' rolls over to 00:00 of the following day instead of pinning to midnight of
// the same day, which would otherwise invert the interval.
export function combineArgentinaDateTime(dateOnly: string, time: string): Date {
	if (isEndOfDayMarker(time)) {
		return fromZonedTime(`${addDaysToDateOnly(dateOnly, 1)}T00:00:00`, ARGENTINA_TIME_ZONE);
	}
	return fromZonedTime(`${dateOnly}T${normalizeTime(time)}`, ARGENTINA_TIME_ZONE);
}

// Builds real Date instants (UTC) for the given shifts on an Argentina-local 'yyyy-MM-dd' date.
export function buildShiftIntervals(dateOnly: string, shifts: DaySchedule[]): ShiftInterval[] {
	return shifts.map((shift) => ({
		start: combineArgentinaDateTime(dateOnly, shift.check_in_time),
		end: combineArgentinaDateTime(dateOnly, shift.check_out_time),
		shift_type: shift.shift_type,
	}));
}

// Normal wins over overtime_50 on overlap; anything covered by neither is overtime_100.
export function classifyInstant(time: Date, intervals: ShiftInterval[]): ShiftKind {
	let best: ShiftKind = 'overtime_100';
	for (const interval of intervals) {
		if (time >= interval.start && time < interval.end) {
			if (interval.shift_type === 'normal') return 'normal';
			best = 'overtime_50';
		}
	}
	return best;
}

// Splits [start, end] into contiguous same-kind segments using shift boundaries as cut
// points, merging adjacent segments that end up with the same kind (e.g. back-to-back shifts).
export function splitIntoSegments(
	start: Date,
	end: Date,
	intervals: ShiftInterval[]
): ScheduleSegment[] {
	if (end.getTime() <= start.getTime()) {
		return [{ kind: classifyInstant(start, intervals), start, end }];
	}

	const boundaryTimes = new Set<number>([start.getTime(), end.getTime()]);
	intervals.forEach((interval) => {
		if (interval.start.getTime() > start.getTime() && interval.start.getTime() < end.getTime()) {
			boundaryTimes.add(interval.start.getTime());
		}
		if (interval.end.getTime() > start.getTime() && interval.end.getTime() < end.getTime()) {
			boundaryTimes.add(interval.end.getTime());
		}
	});

	const boundaries = Array.from(boundaryTimes).sort((a, b) => a - b);

	const rawSegments: ScheduleSegment[] = [];
	for (let i = 0; i < boundaries.length - 1; i++) {
		const segmentStart = new Date(boundaries[i]);
		const segmentEnd = new Date(boundaries[i + 1]);
		if (segmentEnd.getTime() <= segmentStart.getTime()) continue;

		const midpoint = new Date((segmentStart.getTime() + segmentEnd.getTime()) / 2);
		rawSegments.push({
			kind: classifyInstant(midpoint, intervals),
			start: segmentStart,
			end: segmentEnd,
		});
	}

	const merged: ScheduleSegment[] = [];
	for (const segment of rawSegments) {
		const last = merged[merged.length - 1];
		if (last && last.kind === segment.kind) {
			last.end = segment.end;
		} else {
			merged.push({ ...segment });
		}
	}

	return merged;
}

function startOfNextArgentinaDay(date: Date): Date {
	const localDateStr = format(toZonedTime(date, ARGENTINA_TIME_ZONE), 'yyyy-MM-dd');
	const [y, m, d] = localDateStr.split('-').map(Number);
	const nextDateStr = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
	return fromZonedTime(`${nextDateStr}T00:00:00`, ARGENTINA_TIME_ZONE);
}

export interface HoursBreakdown {
	normal: number;
	overtime50: number;
	overtime100: number;
}

export function calculateIntervalHours(
	start: Date,
	end: Date,
	schedules: DaySchedule[],
	holidayDates?: Set<string> | string[]
): HoursBreakdown {
	if (end.getTime() <= start.getTime()) {
		return { normal: 0, overtime50: 0, overtime100: 0 };
	}

	if (schedules.length === 0) {
		return { normal: (end.getTime() - start.getTime()) / 3_600_000, overtime50: 0, overtime100: 0 };
	}

	let normal = 0;
	let overtime50 = 0;
	let overtime100 = 0;
	let cursor = start;

	while (cursor < end) {
		const dayGroup = getDayGroupForDate(cursor, holidayDates);
		const dateOnly = format(toZonedTime(cursor, ARGENTINA_TIME_ZONE), 'yyyy-MM-dd');
		const nextDayStart = startOfNextArgentinaDay(cursor);
		const chunkEnd = nextDayStart < end ? nextDayStart : end;

		const todaysShifts = schedules
			.filter((shift) => shift.day_group === dayGroup)
			.sort((a, b) => (a.check_in_time < b.check_in_time ? -1 : 1));

		if (todaysShifts.length === 0) {
			overtime100 += (chunkEnd.getTime() - cursor.getTime()) / 3_600_000;
		} else {
			const intervals = buildShiftIntervals(dateOnly, todaysShifts);
			const segments = splitIntoSegments(cursor, chunkEnd, intervals);
			segments.forEach((segment) => {
				const hours = (segment.end.getTime() - segment.start.getTime()) / 3_600_000;
				if (segment.kind === 'normal') {
					normal += hours;
				} else if (segment.kind === 'overtime_50') {
					overtime50 += hours;
				} else {
					overtime100 += hours;
				}
			});
		}

		cursor = chunkEnd;
	}

	return { normal, overtime50, overtime100 };
}
