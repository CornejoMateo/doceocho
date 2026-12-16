import { format, toZonedTime } from 'date-fns-tz';

const ARGENTINA_TIME_ZONE = 'America/Argentina/Buenos_Aires';

export function getLocalDate(date: Date | string | number = new Date()): string {
	return format(toZonedTime(new Date(date), ARGENTINA_TIME_ZONE), 'yyyy-MM-dd');
}

export function getLocalMonth(date: Date | string | number = new Date()): string {
	return format(toZonedTime(new Date(date), ARGENTINA_TIME_ZONE), 'yyyy-MM');
}

export function addDaysToDateOnly(dateOnly: string, days: number): string {
	const [y, m, d] = dateOnly.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

// The method we should always use to display timestampz data
export const formatCreatedAt = (dateValue: unknown) => {
	if (!dateValue) return 'N/A';
	const d = new Date(String(dateValue));
	if (isNaN(d.getTime())) return 'N/A';
	const day = String(d.getUTCDate()).padStart(2, '0');
	const month = String(d.getUTCMonth() + 1).padStart(2, '0');
	const year = d.getUTCFullYear();
	return `${day}/${month}/${year}`;
};

// For plain 'YYYY-MM-DD' date columns: splits the string instead of `new Date()`, which
// would parse it as UTC midnight and shift a day back once localized to Argentina time.
export function formatDateOnly(value: string | null | undefined) {
	if (!value) return '-';
	const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (!match) return '-';
	const [, year, month, day] = match;
	return `${day}/${month}/${year}`;
}

export function formatShortDate(value: string | null | undefined) {
	if (!value) return '-';
	try {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return '-';
		return date.toLocaleDateString('es-AR');
	} catch {
		return '-';
	}
}

export const formatCreatedAtChat = (dateValue: unknown) => {
	if (!dateValue) return 'N/A';

	const date = new Date(String(dateValue));
	if (isNaN(date.getTime())) return 'N/A';

	const now = new Date();

	const isToday =
		date.getDate() === now.getDate() &&
		date.getMonth() === now.getMonth() &&
		date.getFullYear() === now.getFullYear();

	if (isToday) {
		return date.toLocaleTimeString('es-AR', {
			hour: '2-digit',
			minute: '2-digit',
		});
	}

	return date.toLocaleString('es-AR', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
	});
};

export function formatTime(timestamp: string | Date | null | undefined): string {
	if (!timestamp) return '';

	const date = new Date(timestamp);
	if (isNaN(date.getTime())) return '';

	return new Intl.DateTimeFormat('es-AR', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	}).format(date);
}

export function formatSimpleTime(timeString: string | null | undefined): string {
	if (!timeString) return '';

	// Simple split to remove seconds if present
	const parts = timeString.split(':');
	if (parts.length >= 2) {
		return `${parts[0]}:${parts[1]}`;
	}

	// Return original string if format is unexpected
	return timeString;
}

// Used for formatting durations in seconds to mm:ss format (video)
export const formatTimeVideo = (seconds: number) => {
	// Durations can never be negative; clamp to 0 so negatives normalize to 00:00.
	const totalSeconds = Math.max(0, Math.floor(seconds));
	const m = Math.floor(totalSeconds / 60)
		.toString()
		.padStart(2, '0');
	const s = (totalSeconds % 60).toString().padStart(2, '0');
	return `${m}:${s}`;
};

/** Returns true when the value is a real calendar date in 'YYYY-MM-DD' form. */
export function isValidDateOnly(value: string | null | undefined): boolean {
	if (!value) return false;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return false;
	const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
	const check = new Date(Date.UTC(y, m - 1, d));
	return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

// Builds a local Date for the given 'YYYY-MM-DD' (Argentina today) for the picker's upper bound
export const parseToday = (value: string) => {
	const [y, m, d] = value.split('-').map(Number);
	return new Date(y, m - 1, d);
};

/** Returns true when the value is a real 'YYYY-MM' month, year between 2000 and 2200. */
export function isValidIvaMonth(value: string | null | undefined): boolean {
	if (!value) return false;
	const match = /^([0-9]{4})-(0[1-9]|1[0-2])$/.exec(value);
	if (!match) return false;
	const year = Number(match[1]);
	return year >= 2000 && year <= 2200;
}
