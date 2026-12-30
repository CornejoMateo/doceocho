// Computes the next correlative receipt number as "PPPP-NNNN...": splits each value on its LAST
// hyphen into point of sale (PPPP) and sequence (NNNN...), picks the largest point of sale
// (numerically via BigInt when it's all digits), then within that point of sale the largest
// sequence, and increments it, zero-padded to `sequenceDigits`. The point of sale is never
// auto-incremented: if the incremented sequence would overflow `sequenceDigits`, returns null so
// the field is left empty for the user to type the next point of sale by hand. Values without a
// hyphen (legacy/odd formats, e.g. "45" or "OP-099") are grouped separately and compared by their
// trailing digit run, kept only as a fallback used when no numeric-point-of-sale value exists
// (and padded to their own digit length, not `sequenceDigits`, to preserve old behavior). Empty/
// null/whitespace values ignored; no candidates -> null. 60-char max length guard kept.
const MAX_RECEIPT_NUMBER_LENGTH = 60;

function splitTrailingDigits(value: string): { prefix: string; digits: string } | null {
	const match = value.match(/^([\s\S]*?)(\d+)$/);
	return match ? { prefix: match[1], digits: match[2] } : null;
}

type PosCandidate = { pos: string; digits: string; posNumeric: bigint; seqNumeric: bigint };
type LegacyCandidate = { prefix: string; digits: string; numeric: bigint };

export function getNextReceiptNumber(
	values: Array<string | null | undefined>,
	options?: { sequenceDigits?: number }
): string | null {
	let bestPos: PosCandidate | null = null;
	let bestLegacy: LegacyCandidate | null = null;

	for (const raw of values) {
		const trimmed = raw?.trim();
		if (!trimmed) continue;

		const lastHyphen = trimmed.lastIndexOf('-');
		const pos = lastHyphen >= 0 ? trimmed.slice(0, lastHyphen) : '';
		const sequencePart = lastHyphen >= 0 ? trimmed.slice(lastHyphen + 1) : '';
		if (lastHyphen >= 0 && /^\d+$/.test(pos) && /^\d+$/.test(sequencePart)) {
			const posNumeric = BigInt(pos);
			const seqNumeric = BigInt(sequencePart);
			if (
				!bestPos ||
				posNumeric > bestPos.posNumeric ||
				(posNumeric === bestPos.posNumeric && seqNumeric > bestPos.seqNumeric)
			) {
				bestPos = { pos, digits: sequencePart, posNumeric, seqNumeric };
			}
			continue;
		}

		const split = splitTrailingDigits(trimmed);
		if (!split) continue;
		const numeric = BigInt(split.digits);
		if (!bestLegacy || numeric > bestLegacy.numeric) bestLegacy = { ...split, numeric };
	}

	// Numeric-point-of-sale values win over legacy ones whenever any exist.
	if (bestPos) {
		const sequenceDigits = options?.sequenceDigits ?? bestPos.digits.length;
		const incrementedDigits = (bestPos.seqNumeric + BigInt(1)).toString();
		if (incrementedDigits.length > sequenceDigits) return null;
		const incremented = incrementedDigits.padStart(sequenceDigits, '0');
		const next = `${bestPos.pos}-${incremented}`;
		return next.length <= MAX_RECEIPT_NUMBER_LENGTH ? next : null;
	}

	if (!bestLegacy) return null;
	const incremented = (bestLegacy.numeric + BigInt(1))
		.toString()
		.padStart(bestLegacy.digits.length, '0');
	const next = `${bestLegacy.prefix}${incremented}`;
	return next.length <= MAX_RECEIPT_NUMBER_LENGTH ? next : null;
}
