// Pure parser/sanitizer for the per-employee settlement adjustment % input (signed, AR locale).
// Unlike formatNumber (utils/formats-money.tsx), these preserve a leading "-" instead of stripping it.

const ADJUSTMENT_PERCENT_REGEX = /^-?\d+(?:[.,]\d+)?$/;

// Parses raw text into a finite percentage >= -100, or null if malformed or out of range.
// An empty/blank string is a valid "no adjustment" and parses to 0.
export function parseAdjustmentPercent(value: string): number | null {
	const trimmed = value.trim();
	if (trimmed === '') return 0;
	if (!ADJUSTMENT_PERCENT_REGEX.test(trimmed)) return null;

	const parsed = Number(trimmed.replace(',', '.'));
	if (!Number.isFinite(parsed) || parsed < -100) return null;
	return parsed;
}

// Formats a stored percentage back into the editable string (comma decimal), preserving its full
// saved precision. 0/null/undefined render as '' so an untouched field shows no adjustment.
export function formatAdjustmentPercent(value: number | null | undefined): string {
	if (!value) return '';
	return value.toString().replace('.', ',');
}

// Display-only variant (e.g. header "Base: ... (+X%)"), rounded to 2 decimals for readability.
// Never use this to populate the editable input - it would truncate the saved value.
export function formatAdjustmentPercentForDisplay(value: number | null | undefined): string {
	if (!value) return '';
	const rounded = Math.round(value * 100) / 100;
	return rounded.toString().replace('.', ',');
}

// Sanitizes free-typed input as the user types: keeps a single leading "-", digits and one decimal
// separator. With several "." / "," typed, the LAST one is the decimal point and the rest are dropped
// (e.g. "1.234,56" -> "1234,56"), instead of leaving a stray separator in from a plain single replace.
export function sanitizeAdjustmentInput(value: string): string {
	const negative = value.trimStart().startsWith('-');
	const digitsAndSeparators = value.replace(/[^\d,.]/g, '');
	const lastSeparatorIndex = Math.max(
		digitsAndSeparators.lastIndexOf(','),
		digitsAndSeparators.lastIndexOf('.')
	);

	let body: string;
	if (lastSeparatorIndex === -1) {
		body = digitsAndSeparators;
	} else {
		const integerPart = digitsAndSeparators.slice(0, lastSeparatorIndex).replace(/[.,]/g, '');
		const decimalPart = digitsAndSeparators.slice(lastSeparatorIndex + 1).replace(/[.,]/g, '');
		body = `${integerPart},${decimalPart}`;
	}

	return negative ? `-${body}` : body;
}
