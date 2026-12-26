import {
	parseAdjustmentPercent,
	formatAdjustmentPercent,
	formatAdjustmentPercentForDisplay,
	sanitizeAdjustmentInput,
} from '@/helpers/attendance/adjustment-percent';

describe('parseAdjustmentPercent', () => {
	it('parses an empty string as 0 (no adjustment)', () => {
		expect(parseAdjustmentPercent('')).toBe(0);
	});

	it('parses a blank/whitespace-only string as 0', () => {
		expect(parseAdjustmentPercent('   ')).toBe(0);
	});

	it('parses "0" as 0', () => {
		expect(parseAdjustmentPercent('0')).toBe(0);
	});

	it('parses a plain positive integer', () => {
		expect(parseAdjustmentPercent('10')).toBe(10);
	});

	it('parses a plain negative integer', () => {
		expect(parseAdjustmentPercent('-10')).toBe(-10);
	});

	it('parses a positive decimal with a comma separator', () => {
		expect(parseAdjustmentPercent('10,5')).toBe(10.5);
	});

	it('parses a negative decimal with a comma separator', () => {
		expect(parseAdjustmentPercent('-10,5')).toBe(-10.5);
	});

	it('parses a decimal with a dot separator', () => {
		expect(parseAdjustmentPercent('10.5')).toBe(10.5);
	});

	it('accepts exactly -100 as the floor', () => {
		expect(parseAdjustmentPercent('-100')).toBe(-100);
	});

	it('rejects anything below -100', () => {
		expect(parseAdjustmentPercent('-100,01')).toBeNull();
		expect(parseAdjustmentPercent('-101')).toBeNull();
	});

	it('rejects non-numeric text', () => {
		expect(parseAdjustmentPercent('abc')).toBeNull();
	});

	it('rejects a lone "-" with no digits', () => {
		expect(parseAdjustmentPercent('-')).toBeNull();
	});

	it('rejects strings with internal spaces', () => {
		expect(parseAdjustmentPercent('1 0')).toBeNull();
	});

	it('trims surrounding spaces before validating', () => {
		expect(parseAdjustmentPercent('  10  ')).toBe(10);
	});

	it('rejects multiple leading signs', () => {
		expect(parseAdjustmentPercent('--10')).toBeNull();
		expect(parseAdjustmentPercent('-1-0')).toBeNull();
	});

	it('rejects a trailing sign', () => {
		expect(parseAdjustmentPercent('10-')).toBeNull();
	});

	it('rejects a plus-prefixed value', () => {
		expect(parseAdjustmentPercent('+10')).toBeNull();
	});
});

describe('formatAdjustmentPercent', () => {
	it('formats null as an empty string', () => {
		expect(formatAdjustmentPercent(null)).toBe('');
	});

	it('formats undefined as an empty string', () => {
		expect(formatAdjustmentPercent(undefined)).toBe('');
	});

	it('formats 0 as an empty string', () => {
		expect(formatAdjustmentPercent(0)).toBe('');
	});

	it('formats a positive integer without a decimal separator', () => {
		expect(formatAdjustmentPercent(10)).toBe('10');
	});

	it('formats a negative integer preserving the sign', () => {
		expect(formatAdjustmentPercent(-10)).toBe('-10');
	});

	it('formats a decimal using a comma separator', () => {
		expect(formatAdjustmentPercent(10.5)).toBe('10,5');
	});

	it('formats a negative decimal using a comma separator', () => {
		expect(formatAdjustmentPercent(-10.5)).toBe('-10,5');
	});

	it('round-trips through parseAdjustmentPercent', () => {
		const formatted = formatAdjustmentPercent(-100);
		expect(parseAdjustmentPercent(formatted)).toBe(-100);
	});

	it('preserves a saved value smaller than the display rounding, instead of truncating it to 0', () => {
		expect(formatAdjustmentPercent(0.004)).toBe('0,004');
	});
});

describe('formatAdjustmentPercentForDisplay', () => {
	it('formats 0/null/undefined as an empty string', () => {
		expect(formatAdjustmentPercentForDisplay(0)).toBe('');
		expect(formatAdjustmentPercentForDisplay(null)).toBe('');
		expect(formatAdjustmentPercentForDisplay(undefined)).toBe('');
	});

	it('rounds to 2 decimals for display', () => {
		expect(formatAdjustmentPercentForDisplay(10.567)).toBe('10,57');
	});

	it('rounds a tiny value down to "0" (display-only, unlike the editable formatter)', () => {
		expect(formatAdjustmentPercentForDisplay(0.004)).toBe('0');
	});
});

describe('sanitizeAdjustmentInput', () => {
	it('keeps an empty string empty', () => {
		expect(sanitizeAdjustmentInput('')).toBe('');
	});

	it('allows a lone leading "-" so the user can keep typing', () => {
		expect(sanitizeAdjustmentInput('-')).toBe('-');
	});

	it('keeps plain digits as-is', () => {
		expect(sanitizeAdjustmentInput('10')).toBe('10');
	});

	it('keeps a leading "-" with digits', () => {
		expect(sanitizeAdjustmentInput('-10')).toBe('-10');
	});

	it('keeps a comma decimal separator', () => {
		expect(sanitizeAdjustmentInput('10,5')).toBe('10,5');
	});

	it('keeps a negative comma decimal', () => {
		expect(sanitizeAdjustmentInput('-10,5')).toBe('-10,5');
	});

	it('converts a dot separator to a comma', () => {
		expect(sanitizeAdjustmentInput('10.5')).toBe('10,5');
	});

	it('strips non-numeric letters entirely', () => {
		expect(sanitizeAdjustmentInput('abc')).toBe('');
	});

	it('strips letters but keeps a leading "-"', () => {
		expect(sanitizeAdjustmentInput('-abc')).toBe('-');
	});

	it('strips internal spaces', () => {
		expect(sanitizeAdjustmentInput(' 1 0 ')).toBe('10');
	});

	it('collapses multiple leading signs into one', () => {
		expect(sanitizeAdjustmentInput('--10')).toBe('-10');
	});

	it('rejects a plus sign (not negative, not a digit/separator)', () => {
		expect(sanitizeAdjustmentInput('+10')).toBe('10');
	});

	it('drops a sign that is not at the start', () => {
		expect(sanitizeAdjustmentInput('1-0')).toBe('10');
	});

	it('treats the last of several dots as the decimal point, dropping the earlier ones', () => {
		expect(sanitizeAdjustmentInput('1.2.3')).toBe('12,3');
	});

	it('treats the last of several commas as the decimal point, dropping the earlier ones', () => {
		expect(sanitizeAdjustmentInput('1,2,3')).toBe('12,3');
	});

	it('treats the last separator as the decimal point when dots and commas are mixed', () => {
		expect(sanitizeAdjustmentInput('1.2,3')).toBe('12,3');
		expect(sanitizeAdjustmentInput('1,2.3')).toBe('12,3');
	});

	it('handles adjacent separators without leaving a stray one in the output', () => {
		expect(sanitizeAdjustmentInput('1,,5')).toBe('1,5');
	});

	it('keeps a negative sign with several separators', () => {
		expect(sanitizeAdjustmentInput('-1.2.3')).toBe('-12,3');
	});

	it('still parses correctly once re-sanitized (round-trips through parseAdjustmentPercent)', () => {
		expect(parseAdjustmentPercent(sanitizeAdjustmentInput('1.2.3'))).toBe(12.3);
	});
});
