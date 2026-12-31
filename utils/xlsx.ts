/**
 * XLSX building via write-excel-file. Header row is bold; numbers and dates keep their
 * real cell type (never text); every string cell is typed `String`, so Excel always
 * renders it literally and never evaluates a leading '=' as a formula.
 */

import { downloadBlob } from '@/utils/download-file';
import { formatCurrency } from '@/utils/formats-money';

export type XlsxCell = string | number | Date | null | undefined;
export type XlsxAlign = 'left' | 'right' | 'center';
/** Per-column Excel display format for Number cells: 'money' (ARS, matches formatCurrency) or a literal Excel format code (e.g. '0.00'). */
export type XlsxFormat = string;

/** es-AR date display, consistent with the rest of the app. */
const DATE_FORMAT = 'dd/mm/yyyy';
const MIN_COLUMN_WIDTH = 10;
const MAX_COLUMN_WIDTH = 40;

/**
 * ARS currency format for one value, matching formatCurrency's on-screen output: "$"-literal
 * (no space) for exactly 0, otherwise "$" + non-breaking space + grouped digits with as many
 * decimals as formatCurrency actually renders (0 to 3). The cell stays a real Number; only its
 * display changes, and Excel prefixes negatives with "-" on its own.
 */
function moneyFormat(value: number): string {
	if (value === 0) return '"$"0';
	const decimals = formatCurrency(Math.abs(value)).match(/,(\d+)$/)?.[1].length ?? 0;
	return `"$\u00A0"#,##0${decimals > 0 ? `.${'0'.repeat(decimals)}` : ''}`;
}

function cellOf(value: XlsxCell, align?: XlsxAlign, format?: XlsxFormat) {
	if (value instanceof Date) return { value, type: Date, align };
	if (typeof value === 'number') {
		if (!Number.isFinite(value)) return { value: '', type: String, align };
		const resolvedFormat = format === 'money' ? moneyFormat(value) : format;
		return { value, type: Number, align, ...(resolvedFormat ? { format: resolvedFormat } : {}) };
	}
	return { value: value ?? '', type: String, align };
}

function cellLength(value: XlsxCell, format?: XlsxFormat): number {
	if (value instanceof Date) return DATE_FORMAT.length;
	if (value === null || value === undefined) return 0;
	if (format === 'money' && typeof value === 'number' && Number.isFinite(value)) {
		return formatCurrency(value).length;
	}
	return String(value).length;
}

/** Header (bold) + body rows, shaped for `writeExcelFile`. */
export function buildXlsxRows(
	headers: string[],
	rows: XlsxCell[][],
	aligns: XlsxAlign[] = [],
	formats: (XlsxFormat | undefined)[] = []
) {
	const header = headers.map((h, i) => ({
		value: h,
		type: String,
		fontWeight: 'bold' as const,
		align: aligns[i],
	}));
	return [header, ...rows.map((r) => r.map((v, i) => cellOf(v, aligns[i], formats[i])))];
}

/** Characters-wide columns: fits the widest of header/body, capped so one column can't dominate. */
export function xlsxColumnWidths(
	headers: string[],
	rows: XlsxCell[][],
	formats: (XlsxFormat | undefined)[] = []
) {
	return headers.map((h, i) => {
		const longest = rows.reduce((max, r) => Math.max(max, cellLength(r[i], formats[i])), h.length);
		return { width: Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, longest + 2)) };
	});
}

/** Lazy-loads write-excel-file (kept out of the initial bundle and out of jsdom tests) and downloads the file. */
export async function downloadXlsx(
	headers: string[],
	rows: XlsxCell[][],
	filename: string,
	aligns: XlsxAlign[] = [],
	formats: (XlsxFormat | undefined)[] = []
): Promise<void> {
	const writeXlsxFile = (await import('write-excel-file/browser')).default;
	const data = buildXlsxRows(headers, rows, aligns, formats);
	const blob = await writeXlsxFile(data, {
		columns: xlsxColumnWidths(headers, rows, formats),
		dateFormat: DATE_FORMAT,
	}).toBlob();
	downloadBlob(blob, filename);
}
