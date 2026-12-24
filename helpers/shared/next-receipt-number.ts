// Computes the next correlative receipt number: finds the value whose trailing digit run is the
// largest (numerically, via BigInt to avoid precision loss on long digit strings), then increments
// it keeping its prefix and zero-padding ("0001-00000045" -> "0001-00000046", "099" -> "100").
// Values with no trailing digits are ignored. No candidates -> null.
const MAX_RECEIPT_NUMBER_LENGTH = 60;

function splitTrailingDigits(value: string): { prefix: string; digits: string } | null {
	const match = value.match(/^([\s\S]*?)(\d+)$/);
	return match ? { prefix: match[1], digits: match[2] } : null;
}

export function getNextReceiptNumber(values: Array<string | null | undefined>): string | null {
	let best: { prefix: string; digits: string; numeric: bigint } | null = null;
	for (const raw of values) {
		const trimmed = raw?.trim();
		if (!trimmed) continue;
		const split = splitTrailingDigits(trimmed);
		if (!split) continue;
		const numeric = BigInt(split.digits);
		if (!best || numeric > best.numeric) best = { ...split, numeric };
	}
	if (!best) return null;

	const incremented = (best.numeric + BigInt(1)).toString().padStart(best.digits.length, '0');
	const next = `${best.prefix}${incremented}`;
	return next.length <= MAX_RECEIPT_NUMBER_LENGTH ? next : null;
}
