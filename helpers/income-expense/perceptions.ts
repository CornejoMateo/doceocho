import { roundToTwoDecimals, parseArsToNumber } from '@/utils/formats-money';

// One tax perception line on an income/expense: optional free-text name + amount (>0, 2 decimals).
export type Perception = { name: string | null; amount: number };

// Row shape used by forms while typing (amount kept as a formatted string, like netAmount).
export type PerceptionFormRow = { name: string; amountStr: string };

export function sumPerceptions(perceptions: Perception[]): number {
	return roundToTwoDecimals(perceptions.reduce((sum, p) => sum + Number(p.amount || 0), 0));
}

export function sumPerceptionRows(rows: PerceptionFormRow[]): number {
	return roundToTwoDecimals(rows.reduce((sum, r) => sum + parseArsToNumber(r.amountStr), 0));
}

// Trims/rounds for submission; DB trigger is still the authoritative validator.
export function normalizePerceptions(perceptions: Perception[]): Perception[] {
	return perceptions.map((p) => ({
		name: p.name?.trim() || null,
		amount: roundToTwoDecimals(Number(p.amount) || 0),
	}));
}

export function perceptionsToRows(perceptions: Perception[]): PerceptionFormRow[] {
	return perceptions.map((p) => ({ name: p.name ?? '', amountStr: amountToInputString(p.amount) }));
}

function amountToInputString(amount: number): string {
	// Mirrors formatCurrencyWithoutSymbol's 2-decimal shape without the thousands grouping quirks.
	return amount.toFixed(2).replace('.', ',');
}

// Converts form rows to persisted Perceptions; drops rows the user left completely empty.
export function rowsToPerceptions(rows: PerceptionFormRow[]): Perception[] {
	return rows
		.filter((r) => r.name.trim() !== '' || r.amountStr.trim() !== '')
		.map((r) => ({
			name: r.name.trim() || null,
			amount: roundToTwoDecimals(parseArsToNumber(r.amountStr)),
		}));
}

// True if any non-empty row has an invalid (non-positive) amount; used to block submit.
export function hasInvalidPerceptionRow(rows: PerceptionFormRow[]): boolean {
	return rowsToPerceptions(rows).some((p) => !Number.isFinite(p.amount) || p.amount <= 0);
}
