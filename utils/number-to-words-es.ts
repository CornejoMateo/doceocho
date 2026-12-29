// Spanish (Argentina) number-to-words, used to spell out amounts on receipts/orders.

const ONES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const TEENS = [
	'diez',
	'once',
	'doce',
	'trece',
	'catorce',
	'quince',
	'dieciséis',
	'diecisiete',
	'dieciocho',
	'diecinueve',
];
const TWENTIES = [
	'veinte',
	'veintiuno',
	'veintidós',
	'veintitrés',
	'veinticuatro',
	'veinticinco',
	'veintiséis',
	'veintisiete',
	'veintiocho',
	'veintinueve',
];
const TENS = [
	'',
	'',
	'',
	'treinta',
	'cuarenta',
	'cincuenta',
	'sesenta',
	'setenta',
	'ochenta',
	'noventa',
];
const HUNDREDS: Record<number, string> = {
	2: 'doscientos',
	3: 'trescientos',
	4: 'cuatrocientos',
	5: 'quinientos',
	6: 'seiscientos',
	7: 'setecientos',
	8: 'ochocientos',
	9: 'novecientos',
};

// 1-99.
function convertTens(n: number): string {
	if (n < 10) return ONES[n];
	if (n < 20) return TEENS[n - 10];
	if (n < 30) return TWENTIES[n - 20];
	const tens = Math.floor(n / 10);
	const unit = n % 10;
	return unit === 0 ? TENS[tens] : `${TENS[tens]} y ${ONES[unit]}`;
}

// 0-999.
function convertGroup(n: number): string {
	if (n === 0) return '';
	const hundreds = Math.floor(n / 100);
	const remainder = n % 100;
	let result = '';
	if (hundreds === 1) result = remainder === 0 ? 'cien' : 'ciento';
	else if (hundreds > 1) result = HUNDREDS[hundreds];
	if (remainder > 0)
		result = result ? `${result} ${convertTens(remainder)}` : convertTens(remainder);
	return result;
}

// Apocopates a trailing "uno" before a following noun (mil/millón/millones): "uno" -> "un",
// "veintiuno" -> "veintiún", "treinta y uno" -> "treinta y un", "ciento uno" -> "ciento un".
function apocopeUno(phrase: string): string {
	if (phrase.endsWith('veintiuno')) return `${phrase.slice(0, -9)}veintiún`;
	if (phrase.endsWith('uno')) return `${phrase.slice(0, -2)}n`;
	return phrase;
}

// 0 to 999.999.999.999 (no "billón": AR usage keeps "mil millones" for the 10^9 group).
function convertInteger(n: number): string {
	if (n === 0) return 'cero';
	const milesDeMillones = Math.floor(n / 1_000_000_000) % 1000;
	const millions = Math.floor(n / 1_000_000) % 1000;
	const thousands = Math.floor(n / 1000) % 1000;
	const rest = n % 1000;

	const parts: string[] = [];
	if (milesDeMillones > 0) {
		parts.push(
			milesDeMillones === 1
				? 'mil millones'
				: `${apocopeUno(convertGroup(milesDeMillones))} mil millones`
		);
	}
	if (millions > 0) {
		parts.push(millions === 1 ? 'un millón' : `${apocopeUno(convertGroup(millions))} millones`);
	}
	if (thousands > 0) {
		parts.push(thousands === 1 ? 'mil' : `${apocopeUno(convertGroup(thousands))} mil`);
	}
	if (rest > 0) parts.push(convertGroup(rest));
	return parts.join(' ');
}

// Rounds to the cents Intl.NumberFormat would display with 2 decimals (es-AR), matching
// formatAmount's rounding exactly. Plain Math.round(amount * 100) can disagree for borderline
// values (e.g. 1.005 -> 100 via float drift, while the formatted "1,01" implies 101).
function roundToDisplayedCents(amount: number): number {
	const formatted = new Intl.NumberFormat('es-AR', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	}).format(Math.abs(amount));
	const [intPart, fracPart] = formatted.replace(/\./g, '').split(',');
	return parseInt(intPart, 10) * 100 + parseInt(fracPart, 10);
}

// Largest amount convertInteger can spell out: 999.999.999.999,99.
const MAX_WORDS_CENTS = 99_999_999_999_999;
const WORDS_FALLBACK = 'Importe no disponible en palabras';

// Spells out an ARS amount in Spanish words, e.g. 463669.87 -> "cuatrocientos sesenta y tres mil
// seiscientos sesenta y nueve con 87/100". Never throws: NaN/Infinity/out-of-range amounts fall
// back to a safe placeholder instead.
export function amountToWordsEs(amount: number): string {
	if (!Number.isFinite(amount)) return WORDS_FALLBACK;
	const totalCents = roundToDisplayedCents(amount);
	if (totalCents > MAX_WORDS_CENTS) return WORDS_FALLBACK;
	const integerPart = Math.floor(totalCents / 100);
	const centsPart = totalCents % 100;
	const sign = amount < 0 ? 'menos ' : '';
	return `${sign}${convertInteger(integerPart)} con ${String(centsPart).padStart(2, '0')}/100`;
}
