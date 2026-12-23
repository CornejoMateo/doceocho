import {
	getDayGroupForDate,
	classifyInstant,
	splitIntoSegments,
	calculateIntervalHours,
	buildShiftIntervals,
	combineArgentinaDateTime,
	type DaySchedule,
} from '@/helpers/attendance/schedule-split';

// All fixtures use explicit -03:00 offsets (Argentina standard time) so the tests are
// independent of the runner's local TZ. Dates picked and verified: 2026-08-03 Monday,
// 2026-08-04 Tuesday, 2026-08-08 Saturday, 2026-08-09 Sunday.
const MON = '2026-08-03';
const TUE = '2026-08-04';
const SAT = '2026-08-08';
const SUN = '2026-08-09';

function at(date: string, hhmm: string): Date {
	return new Date(`${date}T${hhmm}:00-03:00`);
}

function schedule(
	day_group: DaySchedule['day_group'],
	shift_type: DaySchedule['shift_type'],
	check_in_time: string,
	check_out_time: string
): DaySchedule {
	return { day_group, shift_type, check_in_time, check_out_time };
}

const WEEKDAY_NORMAL = schedule('weekdays', 'normal', '07:00', '16:00');
const WEEKDAY_50 = schedule('weekdays', 'overtime_50', '16:00', '22:00');
const FULL_WEEKDAY_SCHEDULE = [WEEKDAY_NORMAL, WEEKDAY_50];

describe('getDayGroupForDate', () => {
	it('returns weekdays for Monday-Friday', () => {
		expect(getDayGroupForDate(at(MON, '10:00'))).toBe('weekdays');
		expect(getDayGroupForDate(at(TUE, '10:00'))).toBe('weekdays');
	});

	it('returns saturday/sunday for the weekend', () => {
		expect(getDayGroupForDate(at(SAT, '10:00'))).toBe('saturday');
		expect(getDayGroupForDate(at(SUN, '10:00'))).toBe('sunday');
	});

	it('returns holiday when the date is in holidayDates, overriding weekday/weekend', () => {
		expect(getDayGroupForDate(at(MON, '10:00'), new Set([MON]))).toBe('holiday');
		expect(getDayGroupForDate(at(SAT, '10:00'), new Set([SAT]))).toBe('holiday');
		expect(getDayGroupForDate(at(SUN, '10:00'), new Set([SUN]))).toBe('holiday');
	});

	it('accepts holidayDates as a plain string array', () => {
		expect(getDayGroupForDate(at(MON, '10:00'), [MON])).toBe('holiday');
	});

	it('does not mark a neighboring non-holiday date', () => {
		expect(getDayGroupForDate(at(TUE, '10:00'), new Set([MON]))).toBe('weekdays');
	});
});

describe('classifyInstant', () => {
	it('classifies normal wins over overtime_50 on overlap', () => {
		const intervals = buildShiftIntervals(MON, [
			schedule('weekdays', 'normal', '09:00', '13:00'),
			schedule('weekdays', 'overtime_50', '11:00', '15:00'),
		]);
		expect(classifyInstant(at(MON, '12:00'), intervals)).toBe('normal');
	});

	it('classifies overtime_100 outside any tramo', () => {
		const intervals = buildShiftIntervals(MON, FULL_WEEKDAY_SCHEDULE);
		expect(classifyInstant(at(MON, '23:00'), intervals)).toBe('overtime_100');
		expect(classifyInstant(at(MON, '05:00'), intervals)).toBe('overtime_100');
	});
});

describe('calculateIntervalHours', () => {
	it('counts everything as normal when there are no schedules at all', () => {
		expect(calculateIntervalHours(at(MON, '08:00'), at(MON, '12:00'), [])).toEqual({
			normal: 4,
			overtime50: 0,
			overtime100: 0,
		});
	});

	it('no schedules at all also applies on a holiday date', () => {
		expect(calculateIntervalHours(at(MON, '08:00'), at(MON, '12:00'), [], new Set([MON]))).toEqual({
			normal: 4,
			overtime50: 0,
			overtime100: 0,
		});
	});

	describe('weekdays configured (normal 7-16, al 50 16-22)', () => {
		it('08:00-12:00 is entirely normal', () => {
			expect(
				calculateIntervalHours(at(MON, '08:00'), at(MON, '12:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 4, overtime50: 0, overtime100: 0 });
		});

		it('15:30-16:30 splits 30min normal + 30min al 50', () => {
			const result = calculateIntervalHours(
				at(MON, '15:30'),
				at(MON, '16:30'),
				FULL_WEEKDAY_SCHEDULE
			);
			expect(result.normal).toBeCloseTo(0.5, 10);
			expect(result.overtime50).toBeCloseTo(0.5, 10);
			expect(result.overtime100).toBe(0);
		});

		it('21:00-23:00 splits 1h al 50 + 1h al 100', () => {
			expect(
				calculateIntervalHours(at(MON, '21:00'), at(MON, '23:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 0, overtime50: 1, overtime100: 1 });
		});

		it('06:00-08:00 splits 1h al 100 + 1h normal', () => {
			expect(
				calculateIntervalHours(at(MON, '06:00'), at(MON, '08:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 1, overtime50: 0, overtime100: 1 });
		});

		it('07:00-23:00 (full day) splits 9 normal + 6 al 50 + 1 al 100', () => {
			expect(
				calculateIntervalHours(at(MON, '07:00'), at(MON, '23:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 9, overtime50: 6, overtime100: 1 });
		});
	});

	describe('near-midnight long shift (5:00-23:59)', () => {
		// Cron closes pending entries at 23:59 AR (see attendance_entries.sql); work after
		// midnight is loaded by the Admin separately, so this interval never crosses days.
		it('on a weekday splits 2h al 100 + 9h normal + 6h al 50 + 1.9833h al 100', () => {
			const result = calculateIntervalHours(
				at(MON, '05:00'),
				at(MON, '23:59'),
				FULL_WEEKDAY_SCHEDULE
			);
			expect(result.normal).toBeCloseTo(9, 10);
			expect(result.overtime50).toBeCloseTo(6, 10);
			expect(result.overtime100).toBeCloseTo(2 + 119 / 60, 10);
			expect(result.normal + result.overtime50 + result.overtime100).toBeCloseTo(18 + 59 / 60, 10);
		});

		it('on a sunday (no sunday tramos configured) is entirely al 100', () => {
			const result = calculateIntervalHours(
				at(SUN, '05:00'),
				at(SUN, '23:59'),
				FULL_WEEKDAY_SCHEDULE
			);
			expect(result).toEqual({ normal: 0, overtime50: 0, overtime100: result.overtime100 });
			expect(result.overtime100).toBeCloseTo(18 + 59 / 60, 10);
		});

		it('on a holiday (no holiday tramos configured) is entirely al 100', () => {
			const result = calculateIntervalHours(
				at(MON, '05:00'),
				at(MON, '23:59'),
				FULL_WEEKDAY_SCHEDULE,
				new Set([MON])
			);
			expect(result).toEqual({ normal: 0, overtime50: 0, overtime100: result.overtime100 });
			expect(result.overtime100).toBeCloseTo(18 + 59 / 60, 10);
		});
	});

	it('handles multiple normal shifts in a day with a gap counted as al 100', () => {
		const schedules = [
			schedule('weekdays', 'normal', '08:00', '12:00'),
			schedule('weekdays', 'normal', '14:00', '18:00'),
		];
		expect(calculateIntervalHours(at(MON, '08:00'), at(MON, '18:00'), schedules)).toEqual({
			normal: 8,
			overtime50: 0,
			overtime100: 2,
		});
	});

	describe('saturday', () => {
		it('with its own tramos classifies inside/outside them', () => {
			const schedules = [schedule('saturday', 'normal', '09:00', '13:00')];
			expect(calculateIntervalHours(at(SAT, '08:00'), at(SAT, '14:00'), schedules)).toEqual({
				normal: 4,
				overtime50: 0,
				overtime100: 2,
			});
		});

		it('without its own tramos is entirely al 100 when other groups have rows', () => {
			expect(
				calculateIntervalHours(at(SAT, '08:00'), at(SAT, '12:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 0, overtime50: 0, overtime100: 4 });
		});
	});

	describe('sunday', () => {
		it('without its own tramos is entirely al 100 when other groups have rows', () => {
			expect(
				calculateIntervalHours(at(SUN, '08:00'), at(SUN, '12:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 0, overtime50: 0, overtime100: 4 });
		});

		it('with its own tramos classifies inside/outside them', () => {
			const schedules = [schedule('sunday', 'normal', '10:00', '12:00')];
			expect(calculateIntervalHours(at(SUN, '09:00'), at(SUN, '13:00'), schedules)).toEqual({
				normal: 2,
				overtime50: 0,
				overtime100: 2,
			});
		});
	});

	describe('holiday', () => {
		it('without any holiday tramo is entirely al 100 (weekday date marked as holiday)', () => {
			expect(
				calculateIntervalHours(
					at(MON, '08:00'),
					at(MON, '12:00'),
					FULL_WEEKDAY_SCHEDULE,
					new Set([MON])
				)
			).toEqual({ normal: 0, overtime50: 0, overtime100: 4 });
		});

		it('with its own tramos classifies inside/outside them', () => {
			const schedules = [...FULL_WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '10:00', '14:00')];
			expect(
				calculateIntervalHours(at(MON, '08:00'), at(MON, '16:00'), schedules, new Set([MON]))
			).toEqual({ normal: 4, overtime50: 0, overtime100: 4 });
		});

		it('takes priority over saturday when the same date is flagged as a holiday', () => {
			const schedules = [
				schedule('saturday', 'normal', '09:00', '13:00'),
				schedule('holiday', 'normal', '10:00', '12:00'),
			];
			expect(
				calculateIntervalHours(at(SAT, '08:00'), at(SAT, '14:00'), schedules, new Set([SAT]))
			).toEqual({ normal: 2, overtime50: 0, overtime100: 4 });
		});

		it('takes priority over sunday when the same date is flagged as a holiday', () => {
			const schedules = [
				schedule('sunday', 'normal', '09:00', '13:00'),
				schedule('holiday', 'normal', '10:00', '12:00'),
			];
			expect(
				calculateIntervalHours(at(SUN, '08:00'), at(SUN, '14:00'), schedules, new Set([SUN]))
			).toEqual({ normal: 2, overtime50: 0, overtime100: 4 });
		});

		it('takes priority over weekdays when the same date is flagged as a holiday', () => {
			const schedules = [...FULL_WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '10:00', '12:00')];
			expect(
				calculateIntervalHours(at(MON, '08:00'), at(MON, '14:00'), schedules, new Set([MON]))
			).toEqual({ normal: 2, overtime50: 0, overtime100: 4 });
		});

		it('a holiday date and its non-holiday neighbor classify differently with the same schedules/times', () => {
			const schedules = [...FULL_WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '10:00', '14:00')];

			const holidayResult = calculateIntervalHours(
				at(MON, '08:00'),
				at(MON, '12:00'),
				schedules,
				new Set([MON])
			);
			const neighborResult = calculateIntervalHours(
				at(TUE, '08:00'),
				at(TUE, '12:00'),
				schedules,
				new Set([MON])
			);

			expect(holidayResult).toEqual({ normal: 2, overtime50: 0, overtime100: 2 });
			expect(neighborResult).toEqual({ normal: 4, overtime50: 0, overtime100: 0 });
		});
	});

	it('normal wins over overtime_50 when tramos overlap within the same day group', () => {
		const schedules = [
			schedule('weekdays', 'normal', '09:00', '13:00'),
			schedule('weekdays', 'overtime_50', '11:00', '15:00'),
		];
		expect(calculateIntervalHours(at(MON, '09:00'), at(MON, '15:00'), schedules)).toEqual({
			normal: 4,
			overtime50: 2,
			overtime100: 0,
		});
	});

	describe('exact boundaries', () => {
		it('entrada = inicio de tramo and salida = fin de tramo is fully normal', () => {
			expect(
				calculateIntervalHours(at(MON, '07:00'), at(MON, '16:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 9, overtime50: 0, overtime100: 0 });
		});

		it('salida justo a las 22:00 is fully al 50 (boundary is exclusive at the far end)', () => {
			expect(
				calculateIntervalHours(at(MON, '16:00'), at(MON, '22:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 0, overtime50: 6, overtime100: 0 });
		});
	});

	describe('open/invalid pairs', () => {
		it('salida <= entrada returns all zeros without throwing', () => {
			expect(
				calculateIntervalHours(at(MON, '12:00'), at(MON, '10:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 0, overtime50: 0, overtime100: 0 });
		});

		it('zero duration returns all zeros', () => {
			expect(
				calculateIntervalHours(at(MON, '12:00'), at(MON, '12:00'), FULL_WEEKDAY_SCHEDULE)
			).toEqual({ normal: 0, overtime50: 0, overtime100: 0 });
		});
	});

	describe('decimal precision', () => {
		it('splits a 30-minute boundary crossing precisely', () => {
			const result = calculateIntervalHours(
				at(MON, '15:45'),
				at(MON, '16:15'),
				FULL_WEEKDAY_SCHEDULE
			);
			expect(result.normal).toBeCloseTo(0.25, 10);
			expect(result.overtime50).toBeCloseTo(0.25, 10);
		});

		it('handles a 45-minute interval entirely inside al 50', () => {
			const result = calculateIntervalHours(
				at(MON, '21:15'),
				at(MON, '22:00'),
				FULL_WEEKDAY_SCHEDULE
			);
			expect(result.overtime50).toBeCloseTo(0.75, 10);
			expect(result.normal).toBe(0);
			expect(result.overtime100).toBe(0);
		});

		it('handles a 15-minute interval entirely inside al 100', () => {
			const result = calculateIntervalHours(
				at(MON, '22:15'),
				at(MON, '22:30'),
				FULL_WEEKDAY_SCHEDULE
			);
			expect(result.overtime100).toBeCloseTo(0.25, 10);
		});
	});

	it('property: normal + overtime50 + overtime100 always equals the total duration (15-minute grid over a full day)', () => {
		const schedules = [...FULL_WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '10:00', '14:00')];
		const stepMinutes = 15;
		for (let minute = 0; minute < 24 * 60; minute += stepMinutes) {
			const hh = String(Math.floor(minute / 60)).padStart(2, '0');
			const mm = String(minute % 60).padStart(2, '0');
			const nextMinute = minute + stepMinutes;
			const nhh = String(Math.floor(nextMinute / 60) % 24).padStart(2, '0');
			const nmm = String(nextMinute % 60).padStart(2, '0');

			const start = at(MON, `${hh}:${mm}`);
			const end = nextMinute >= 24 * 60 ? at(TUE, `${nhh}:${nmm}`) : at(MON, `${nhh}:${nmm}`);

			const { normal, overtime50, overtime100 } = calculateIntervalHours(start, end, schedules);
			expect(normal + overtime50 + overtime100).toBeCloseTo(stepMinutes / 60, 10);
		}
	});
});

describe('calculateIntervalHours: midnight crossing between different day groups', () => {
	// SAT 2026-08-08 / SUN 2026-08-09 are the file's verified weekend pair; the Monday right after
	// SUN is 2026-08-10, and the Friday right before SAT is 2026-08-07.
	const MON_AFTER_SUN = '2026-08-10';
	const FRI_BEFORE_SAT = '2026-08-07';

	it('Sat 22:00 -> Sun 02:00, with a Saturday normal tramo 20-23, splits 1h normal + 3h al100', () => {
		const schedules = [schedule('saturday', 'normal', '20:00', '23:00')];
		expect(calculateIntervalHours(at(SAT, '22:00'), at(SUN, '02:00'), schedules)).toEqual({
			normal: 1,
			overtime50: 0,
			overtime100: 3,
		});
	});

	it('Sun 23:00 -> Mon 08:00, with a Monday normal tramo 07-16, splits 1h normal + 8h al100', () => {
		const schedules = [schedule('weekdays', 'normal', '07:00', '16:00')];
		expect(calculateIntervalHours(at(SUN, '23:00'), at(MON_AFTER_SUN, '08:00'), schedules)).toEqual(
			{ normal: 1, overtime50: 0, overtime100: 8 }
		);
	});

	it('Fri 20:00 -> Sat 06:00 crossing into a Saturday marked as holiday with its own tramo', () => {
		const schedules = [...FULL_WEEKDAY_SCHEDULE, schedule('holiday', 'normal', '00:00', '06:00')];
		const result = calculateIntervalHours(
			at(FRI_BEFORE_SAT, '20:00'),
			at(SAT, '06:00'),
			schedules,
			new Set([SAT])
		);
		// Fri 20-22 al50 (weekday tramo) + 22-24 al100; Sat 00-06 fully inside the holiday tramo.
		expect(result).toEqual({ normal: 6, overtime50: 2, overtime100: 2 });
	});
});

describe('"24:00" as an end-of-day marker', () => {
	it('combineArgentinaDateTime rolls "24:00" over to 00:00 of the following day', () => {
		expect(combineArgentinaDateTime(MON, '24:00')).toEqual(at(TUE, '00:00'));
		expect(combineArgentinaDateTime(MON, '24:00:00')).toEqual(at(TUE, '00:00'));
	});

	it('buildShiftIntervals does not invert a tramo ending at "24:00"', () => {
		const [interval] = buildShiftIntervals(MON, [
			schedule('weekdays', 'overtime_50', '16:00', '24:00'),
		]);
		expect(interval.start < interval.end).toBe(true);
		expect(classifyInstant(at(MON, '23:00'), [interval])).toBe('overtime_50');
	});

	it('a shift normal 16:00-24:00 classifies 16-22 al 50% and 22-24 al 100%, without inversion', () => {
		const schedules = [schedule('weekdays', 'overtime_50', '16:00', '22:00')];
		const result = calculateIntervalHours(
			at(MON, '16:00'),
			combineArgentinaDateTime(MON, '24:00'),
			schedules
		);
		expect(result).toEqual({ normal: 0, overtime50: 6, overtime100: 2 });
	});
});

describe('splitIntoSegments', () => {
	it('merges adjacent same-kind segments (back-to-back shifts)', () => {
		const intervals = buildShiftIntervals(MON, [
			schedule('weekdays', 'normal', '08:00', '12:00'),
			schedule('weekdays', 'normal', '12:00', '16:00'),
		]);
		const segments = splitIntoSegments(at(MON, '08:00'), at(MON, '16:00'), intervals);
		expect(segments).toHaveLength(1);
		expect(segments[0].kind).toBe('normal');
	});
});
