// Pure helpers for the shared "Feriados del mes" list in the settlement screen. No Date(), no network.

const HOLIDAY_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(year: number): boolean {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// month is 1-based here, matching the regex groups below.
function daysInMonth(year: number, month: number): number {
	const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
	return days[month - 1];
}

// Format + real calendar date check (rejects e.g. 2026-02-30). String-based, so it never drifts with TZ.
export function isValidHolidayDate(value: string): boolean {
	const match = HOLIDAY_DATE_REGEX.exec(value);
	if (!match) return false;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (month < 1 || month > 12) return false;
	return day >= 1 && day <= daysInMonth(year, month);
}

// month is 0-based, matching the settlement screen's year/month selects.
export function isDateInMonth(date: string, year: number, month: number): boolean {
	if (!isValidHolidayDate(date)) return false;
	const [y, m] = date.split('-').map(Number);
	return y === year && m - 1 === month;
}

export function filterHolidaysByMonth(list: string[], year: number, month: number): string[] {
	return list.filter((date) => isDateInMonth(date, year, month));
}

// Drops invalid entries, dedupes and sorts ascending (ISO strings sort chronologically).
export function normalizeHolidayList(list: string[]): string[] {
	const valid = list.filter(isValidHolidayDate);
	return Array.from(new Set(valid)).sort();
}

// Adds the date if absent, removes it if present. No-op (returns an equivalent copy) on an invalid date.
export function toggleHoliday(set: Set<string>, date: string): Set<string> {
	const next = new Set(set);
	if (!isValidHolidayDate(date)) return next;
	if (next.has(date)) {
		next.delete(date);
	} else {
		next.add(date);
	}
	return next;
}

// 'YYYY-MM-DD' -> 'dd/mm' for the holiday chips.
export function formatHolidayDisplay(date: string): string {
	const [, month, day] = date.split('-');
	return `${day}/${month}`;
}

// Inclusive 'YYYY-MM-DD' bounds of a month, to restrict the "add holiday" date input. Month is 0-based.
export function getMonthDateRange(year: number, month: number): { min: string; max: string } {
	const mm = String(month + 1).padStart(2, '0');
	const lastDay = daysInMonth(year, month + 1);
	return { min: `${year}-${mm}-01`, max: `${year}-${mm}-${String(lastDay).padStart(2, '0')}` };
}
