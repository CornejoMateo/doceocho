import {
	isValidHolidayDate,
	isDateInMonth,
	filterHolidaysByMonth,
	normalizeHolidayList,
	toggleHoliday,
	formatHolidayDisplay,
	getMonthDateRange,
} from '@/helpers/attendance/holidays';

describe('isValidHolidayDate', () => {
	it('accepts a plain valid date', () => {
		expect(isValidHolidayDate('2026-08-17')).toBe(true);
	});

	it('accepts the first and last day of a 31-day month', () => {
		expect(isValidHolidayDate('2026-08-01')).toBe(true);
		expect(isValidHolidayDate('2026-08-31')).toBe(true);
	});

	it('rejects day 31 of a 30-day month', () => {
		expect(isValidHolidayDate('2026-09-31')).toBe(false);
	});

	it('accepts February 29 on a leap year', () => {
		expect(isValidHolidayDate('2024-02-29')).toBe(true);
	});

	it('rejects February 29 on a non-leap year', () => {
		expect(isValidHolidayDate('2026-02-29')).toBe(false);
	});

	it('rejects February 30 outright', () => {
		expect(isValidHolidayDate('2026-02-30')).toBe(false);
	});

	it('accepts February 29 on a 400-divisible leap year (2000)', () => {
		expect(isValidHolidayDate('2000-02-29')).toBe(true);
	});

	it('rejects February 29 on a 100-divisible, non-400-divisible year (2100)', () => {
		expect(isValidHolidayDate('2100-02-29')).toBe(false);
	});

	it('rejects month 00 and month 13', () => {
		expect(isValidHolidayDate('2026-00-10')).toBe(false);
		expect(isValidHolidayDate('2026-13-10')).toBe(false);
	});

	it('rejects day 00', () => {
		expect(isValidHolidayDate('2026-08-00')).toBe(false);
	});

	it('rejects malformed strings', () => {
		expect(isValidHolidayDate('2026-8-17')).toBe(false);
		expect(isValidHolidayDate('17-08-2026')).toBe(false);
		expect(isValidHolidayDate('2026/08/17')).toBe(false);
		expect(isValidHolidayDate('not-a-date')).toBe(false);
		expect(isValidHolidayDate('')).toBe(false);
	});

	it('rejects a date with a time component', () => {
		expect(isValidHolidayDate('2026-08-17T00:00:00')).toBe(false);
	});
});

describe('isDateInMonth', () => {
	it('matches year and 0-based month', () => {
		expect(isDateInMonth('2026-08-17', 2026, 7)).toBe(true);
	});

	it('rejects a different month in the same year', () => {
		expect(isDateInMonth('2026-09-01', 2026, 7)).toBe(false);
	});

	it('rejects the same month/day in a different year', () => {
		expect(isDateInMonth('2025-08-17', 2026, 7)).toBe(false);
	});

	it('rejects an invalid date outright', () => {
		expect(isDateInMonth('2026-02-30', 2026, 1)).toBe(false);
	});

	it('matches on the first and last day of the month (boundaries)', () => {
		expect(isDateInMonth('2026-08-01', 2026, 7)).toBe(true);
		expect(isDateInMonth('2026-08-31', 2026, 7)).toBe(true);
	});
});

describe('filterHolidaysByMonth', () => {
	it('keeps only the dates within the given year/month', () => {
		const list = ['2026-08-05', '2026-09-01', '2025-08-05', '2026-08-17'];
		expect(filterHolidaysByMonth(list, 2026, 7)).toEqual(['2026-08-05', '2026-08-17']);
	});

	it('drops invalid dates silently', () => {
		expect(filterHolidaysByMonth(['2026-02-30', '2026-08-05'], 2026, 7)).toEqual(['2026-08-05']);
	});

	it('returns an empty array when nothing matches', () => {
		expect(filterHolidaysByMonth(['2026-09-01'], 2026, 7)).toEqual([]);
	});

	it('returns an empty array for an empty input', () => {
		expect(filterHolidaysByMonth([], 2026, 7)).toEqual([]);
	});
});

describe('normalizeHolidayList', () => {
	it('sorts dates ascending', () => {
		expect(normalizeHolidayList(['2026-08-17', '2026-08-05', '2026-08-25'])).toEqual([
			'2026-08-05',
			'2026-08-17',
			'2026-08-25',
		]);
	});

	it('dedupes repeated dates', () => {
		expect(normalizeHolidayList(['2026-08-05', '2026-08-05', '2026-08-17'])).toEqual([
			'2026-08-05',
			'2026-08-17',
		]);
	});

	it('drops invalid entries', () => {
		expect(normalizeHolidayList(['2026-08-05', '2026-02-30', 'garbage'])).toEqual(['2026-08-05']);
	});

	it('returns an empty array for an empty or fully-invalid input', () => {
		expect(normalizeHolidayList([])).toEqual([]);
		expect(normalizeHolidayList(['nope', '2026-13-01'])).toEqual([]);
	});

	it('sorts across months/years correctly (ISO strings sort chronologically)', () => {
		expect(normalizeHolidayList(['2027-01-01', '2026-12-31', '2026-01-01'])).toEqual([
			'2026-01-01',
			'2026-12-31',
			'2027-01-01',
		]);
	});
});

describe('toggleHoliday', () => {
	it('adds a date that is absent', () => {
		const result = toggleHoliday(new Set(), '2026-08-17');
		expect(Array.from(result)).toEqual(['2026-08-17']);
	});

	it('removes a date that is present', () => {
		const result = toggleHoliday(new Set(['2026-08-17']), '2026-08-17');
		expect(Array.from(result)).toEqual([]);
	});

	it('leaves other dates untouched', () => {
		const result = toggleHoliday(new Set(['2026-08-05']), '2026-08-17');
		expect(Array.from(result).sort()).toEqual(['2026-08-05', '2026-08-17']);
	});

	it('does not mutate the input set', () => {
		const original = new Set(['2026-08-05']);
		toggleHoliday(original, '2026-08-17');
		expect(Array.from(original)).toEqual(['2026-08-05']);
	});

	it('is a no-op on an invalid date', () => {
		const result = toggleHoliday(new Set(['2026-08-05']), '2026-02-30');
		expect(Array.from(result)).toEqual(['2026-08-05']);
	});
});

describe('formatHolidayDisplay', () => {
	it('formats as dd/mm', () => {
		expect(formatHolidayDisplay('2026-08-05')).toBe('05/08');
	});

	it('keeps leading zeros on both day and month', () => {
		expect(formatHolidayDisplay('2026-01-09')).toBe('09/01');
	});
});

describe('getMonthDateRange', () => {
	it('returns the bounds of a 31-day month', () => {
		expect(getMonthDateRange(2026, 7)).toEqual({ min: '2026-08-01', max: '2026-08-31' });
	});

	it('returns the bounds of a 30-day month', () => {
		expect(getMonthDateRange(2026, 8)).toEqual({ min: '2026-09-01', max: '2026-09-30' });
	});

	it('returns 28 days for February on a non-leap year', () => {
		expect(getMonthDateRange(2026, 1)).toEqual({ min: '2026-02-01', max: '2026-02-28' });
	});

	it('returns 29 days for February on a leap year', () => {
		expect(getMonthDateRange(2024, 1)).toEqual({ min: '2024-02-01', max: '2024-02-29' });
	});

	it('returns the bounds of December', () => {
		expect(getMonthDateRange(2026, 11)).toEqual({ min: '2026-12-01', max: '2026-12-31' });
	});
});
