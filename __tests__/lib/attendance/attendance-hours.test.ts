import {
	calculateHours,
	calculateHourPairs,
	recalculatePairHours,
	type HoursEntryWithMeta,
} from '@/lib/attendance/attendance-hours';
import { type DaySchedule } from '@/helpers/attendance/schedule-split';

// Fixtures use explicit -03:00 offsets. 2026-08-03 is a Monday, 2026-08-04 a Tuesday,
// 2026-08-08 a Saturday, 2026-08-09 a Sunday (verified in schedule-split.test.ts).
const MON = '2026-08-03';
const TUE = '2026-08-04';

function iso(date: string, hhmm: string): string {
	return `${date}T${hhmm}:00-03:00`;
}

function entry(
	id: number,
	type: 'regular_in' | 'regular_out',
	date: string,
	hhmm: string
): HoursEntryWithMeta {
	return { id, type, entry_time: iso(date, hhmm), description: null };
}

function schedule(
	day_group: DaySchedule['day_group'],
	shift_type: DaySchedule['shift_type'],
	check_in_time: string,
	check_out_time: string
): DaySchedule {
	return { day_group, shift_type, check_in_time, check_out_time };
}

const WEEKDAY_SCHEDULE: DaySchedule[] = [
	schedule('weekdays', 'normal', '07:00', '16:00'),
	schedule('weekdays', 'overtime_50', '16:00', '22:00'),
];

describe('calculateHours', () => {
	it('returns all zeros for an empty entry list', () => {
		expect(calculateHours([], [])).toEqual({ normal: 0, overtime50: 0, overtime100: 0 });
	});

	it('treats everything as normal when there are no schedules (legacy behavior)', () => {
		const entries = [entry(1, 'regular_in', MON, '08:00'), entry(2, 'regular_out', MON, '18:00')];
		expect(calculateHours(entries, [])).toEqual({ normal: 10, overtime50: 0, overtime100: 0 });
	});

	it('splits a single pair against the configured schedule', () => {
		const entries = [entry(1, 'regular_in', MON, '18:00'), entry(2, 'regular_out', MON, '23:00')];
		expect(calculateHours(entries, WEEKDAY_SCHEDULE)).toEqual({
			normal: 0,
			overtime50: 4,
			overtime100: 1,
		});
	});

	it('sums multiple pairs on the same day', () => {
		const entries = [
			entry(1, 'regular_in', MON, '08:00'),
			entry(2, 'regular_out', MON, '12:00'),
			entry(3, 'regular_in', MON, '18:00'),
			entry(4, 'regular_out', MON, '20:00'),
		];
		expect(calculateHours(entries, WEEKDAY_SCHEDULE)).toEqual({
			normal: 4,
			overtime50: 2,
			overtime100: 0,
		});
	});

	it('sums pairs across multiple days in a month', () => {
		const entries = [
			entry(1, 'regular_in', MON, '08:00'),
			entry(2, 'regular_out', MON, '12:00'),
			entry(3, 'regular_in', TUE, '18:00'),
			entry(4, 'regular_out', TUE, '23:00'),
		];
		expect(calculateHours(entries, WEEKDAY_SCHEDULE)).toEqual({
			normal: 4,
			overtime50: 4,
			overtime100: 1,
		});
	});

	it('ignores an unmatched regular_out', () => {
		const entries = [entry(1, 'regular_out', MON, '18:00')];
		expect(calculateHours(entries, WEEKDAY_SCHEDULE)).toEqual({
			normal: 0,
			overtime50: 0,
			overtime100: 0,
		});
	});

	it('counts an open regular_in (no matching out) as zero', () => {
		const entries = [entry(1, 'regular_in', MON, '08:00')];
		expect(calculateHours(entries, WEEKDAY_SCHEDULE)).toEqual({
			normal: 0,
			overtime50: 0,
			overtime100: 0,
		});
	});

	it('is unaffected by input order (sorts by entry_time first)', () => {
		const entries = [entry(2, 'regular_out', MON, '12:00'), entry(1, 'regular_in', MON, '08:00')];
		expect(calculateHours(entries, WEEKDAY_SCHEDULE)).toEqual({
			normal: 4,
			overtime50: 0,
			overtime100: 0,
		});
	});

	it('applies holiday priority through holidayDates', () => {
		const entries = [entry(1, 'regular_in', MON, '08:00'), entry(2, 'regular_out', MON, '12:00')];
		const schedules = [...WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '10:00', '14:00')];
		expect(calculateHours(entries, schedules, new Set([MON]))).toEqual({
			normal: 2,
			overtime50: 0,
			overtime100: 2,
		});
	});

	it('equals the sum of calculateHourPairs for the same input', () => {
		const entries: HoursEntryWithMeta[] = [
			entry(1, 'regular_in', MON, '08:00'),
			entry(2, 'regular_out', MON, '12:00'),
			entry(3, 'regular_in', MON, '18:00'),
			entry(4, 'regular_out', MON, '23:30'),
			entry(5, 'regular_in', TUE, '09:00'),
		];

		const totals = calculateHours(entries, WEEKDAY_SCHEDULE);
		const pairsSum = calculateHourPairs(entries, WEEKDAY_SCHEDULE).reduce(
			(acc, pair) => ({
				normal: acc.normal + pair.normal,
				overtime50: acc.overtime50 + pair.overtime50,
				overtime100: acc.overtime100 + pair.overtime100,
			}),
			{ normal: 0, overtime50: 0, overtime100: 0 }
		);

		expect(totals.normal).toBeCloseTo(pairsSum.normal, 10);
		expect(totals.overtime50).toBeCloseTo(pairsSum.overtime50, 10);
		expect(totals.overtime100).toBeCloseTo(pairsSum.overtime100, 10);
	});

	describe('a single punch crossing midnight between different day groups', () => {
		// SAT/SUN/MON chain: 2026-08-08 Saturday, 2026-08-09 Sunday, 2026-08-10 the Monday after.
		// 2026-08-07 is the Friday right before that Saturday.
		const SAT = '2026-08-08';
		const SUN = '2026-08-09';
		const MON_AFTER_SUN = '2026-08-10';
		const FRI_BEFORE_SAT = '2026-08-07';

		it('Sat 22:00 -> Sun 02:00, with a Saturday normal tramo 20-23, splits 1h normal + 3h al100', () => {
			const schedules = [schedule('saturday', 'normal', '20:00', '23:00')];
			const entries = [entry(1, 'regular_in', SAT, '22:00'), entry(2, 'regular_out', SUN, '02:00')];
			expect(calculateHours(entries, schedules)).toEqual({
				normal: 1,
				overtime50: 0,
				overtime100: 3,
			});
		});

		it('Sun 23:00 -> Mon 08:00, with a Monday normal tramo 07-16, splits 1h normal + 8h al100', () => {
			const schedules = [schedule('weekdays', 'normal', '07:00', '16:00')];
			const entries = [
				entry(1, 'regular_in', SUN, '23:00'),
				entry(2, 'regular_out', MON_AFTER_SUN, '08:00'),
			];
			expect(calculateHours(entries, schedules)).toEqual({
				normal: 1,
				overtime50: 0,
				overtime100: 8,
			});
		});

		it('Fri 20:00 -> Sat 06:00 crossing into a Saturday marked as holiday with its own tramo', () => {
			const schedules = [...WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '00:00', '06:00')];
			const entries = [
				entry(1, 'regular_in', FRI_BEFORE_SAT, '20:00'),
				entry(2, 'regular_out', SAT, '06:00'),
			];
			// Fri 20-22 al50 (weekday tramo) + 22-24 al100; Sat 00-06 fully inside the holiday tramo.
			expect(calculateHours(entries, schedules, new Set([SAT]))).toEqual({
				normal: 6,
				overtime50: 2,
				overtime100: 2,
			});
		});
	});
});

describe('calculateHourPairs', () => {
	it('returns one pair per matched in/out, sorted by in time', () => {
		const entries: HoursEntryWithMeta[] = [
			entry(3, 'regular_in', MON, '18:00'),
			entry(4, 'regular_out', MON, '20:00'),
			entry(1, 'regular_in', MON, '08:00'),
			entry(2, 'regular_out', MON, '12:00'),
		];

		const pairs = calculateHourPairs(entries, WEEKDAY_SCHEDULE);

		expect(pairs).toHaveLength(2);
		expect(pairs[0].inEntry.id).toBe(1);
		expect(pairs[0].outEntry?.id).toBe(2);
		expect(pairs[0].normal).toBe(4);
		expect(pairs[1].inEntry.id).toBe(3);
		expect(pairs[1].outEntry?.id).toBe(4);
		expect(pairs[1].overtime50).toBe(2);
	});

	it('returns a zero-hours pair with outEntry null for an open in', () => {
		const entries: HoursEntryWithMeta[] = [entry(1, 'regular_in', MON, '08:00')];
		const pairs = calculateHourPairs(entries, WEEKDAY_SCHEDULE);

		expect(pairs).toHaveLength(1);
		expect(pairs[0].outEntry).toBeNull();
		expect(pairs[0]).toMatchObject({ normal: 0, overtime50: 0, overtime100: 0 });
	});

	it('returns zero hours for a zero-duration pair', () => {
		const entries: HoursEntryWithMeta[] = [
			entry(1, 'regular_in', MON, '08:00'),
			entry(2, 'regular_out', MON, '08:00'),
		];
		const pairs = calculateHourPairs(entries, WEEKDAY_SCHEDULE);

		expect(pairs[0]).toMatchObject({ normal: 0, overtime50: 0, overtime100: 0 });
	});
});

describe('recalculatePairHours', () => {
	it('matches the split calculateHourPairs produced for the same in/out instants', () => {
		const inTime = new Date(iso(MON, '18:00'));
		const outTime = new Date(iso(MON, '23:00'));

		const [pair] = calculateHourPairs(
			[entry(1, 'regular_in', MON, '18:00'), entry(2, 'regular_out', MON, '23:00')],
			WEEKDAY_SCHEDULE
		);
		const recalculated = recalculatePairHours(inTime, outTime, WEEKDAY_SCHEDULE);

		expect(recalculated).toEqual({
			normal: pair.normal,
			overtime50: pair.overtime50,
			overtime100: pair.overtime100,
		});
	});

	it('returns all zeros when outTime is null (open pair)', () => {
		expect(recalculatePairHours(new Date(iso(MON, '08:00')), null, WEEKDAY_SCHEDULE)).toEqual({
			normal: 0,
			overtime50: 0,
			overtime100: 0,
		});
	});

	it('returns all zeros when outTime is before or equal to inTime', () => {
		expect(
			recalculatePairHours(
				new Date(iso(MON, '12:00')),
				new Date(iso(MON, '10:00')),
				WEEKDAY_SCHEDULE
			)
		).toEqual({ normal: 0, overtime50: 0, overtime100: 0 });

		expect(
			recalculatePairHours(
				new Date(iso(MON, '12:00')),
				new Date(iso(MON, '12:00')),
				WEEKDAY_SCHEDULE
			)
		).toEqual({ normal: 0, overtime50: 0, overtime100: 0 });
	});

	it('respects holidayDates', () => {
		const schedules = [...WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '10:00', '14:00')];
		const result = recalculatePairHours(
			new Date(iso(MON, '08:00')),
			new Date(iso(MON, '12:00')),
			schedules,
			new Set([MON])
		);
		expect(result).toEqual({ normal: 2, overtime50: 0, overtime100: 2 });
	});
});

describe('timezone invariance', () => {
	// These helpers derive everything from explicit UTC-offset instants via date-fns-tz's
	// Argentina-zone conversions, so the result must not depend on the test runner's local TZ.
	// Cross-checked by running the full suite with TZ=UTC / America/Argentina/Buenos_Aires / Asia/Tokyo.
	it('produces the same split regardless of process.env.TZ', () => {
		const entries = [entry(1, 'regular_in', MON, '18:00'), entry(2, 'regular_out', MON, '23:00')];
		const originalTz = process.env.TZ;
		try {
			process.env.TZ = 'Asia/Tokyo';
			const tokyoResult = calculateHours(entries, WEEKDAY_SCHEDULE);
			process.env.TZ = 'UTC';
			const utcResult = calculateHours(entries, WEEKDAY_SCHEDULE);
			expect(tokyoResult).toEqual(utcResult);
			expect(utcResult).toEqual({ normal: 0, overtime50: 4, overtime100: 1 });
		} finally {
			process.env.TZ = originalTz;
		}
	});
});
