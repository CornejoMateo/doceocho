/**
 * XLSX building via write-excel-file. Header row is bold; numbers and dates keep their
 * real cell type (never text); every string cell is typed `String`, so Excel always
 * renders it literally and never evaluates a leading '=' as a formula.
 */

import { downloadBlob } from '@/utils/download-file';

export type XlsxCell = string | number | Date | null | undefined;
export type XlsxAlign = 'left' | 'right' | 'center';

/** es-AR date display, consistent with the rest of the app. */
const DATE_FORMAT = 'dd/mm/yyyy';
const MIN_COLUMN_WIDTH = 10;
const MAX_COLUMN_WIDTH = 40;

function cellOf(value: XlsxCell, align?: XlsxAlign) {
	if (value instanceof Date) return { value, type: Date, align };
	if (typeof value === 'number') {
		return Number.isFinite(value)
			? { value, type: Number, align }
			: { value: '', type: String, align };
	}
	return { value: value ?? '', type: String, align };
}

function cellLength(value: XlsxCell): number {
	if (value instanceof Date) return DATE_FORMAT.length;
	if (value === null || value === undefined) return 0;
	return String(value).length;
}

/** Header (bold) + body rows, shaped for `writeExcelFile`. */
export function buildXlsxRows(headers: string[], rows: XlsxCell[][], aligns: XlsxAlign[] = []) {
	const header = headers.map((h, i) => ({
		value: h,
		type: String,
		fontWeight: 'bold' as const,
		align: aligns[i],
	}));
	return [header, ...rows.map((r) => r.map((v, i) => cellOf(v, aligns[i])))];
}

/** Characters-wide columns: fits the widest of header/body, capped so one column can't dominate. */
export function xlsxColumnWidths(headers: string[], rows: XlsxCell[][]) {
	return headers.map((h, i) => {
		const longest = rows.reduce((max, r) => Math.max(max, cellLength(r[i])), h.length);
		return { width: Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, longest + 2)) };
	});
}

/** Lazy-loads write-excel-file (kept out of the initial bundle and out of jsdom tests) and downloads the file. */
export async function downloadXlsx(
	headers: string[],
	rows: XlsxCell[][],
	filename: string,
	aligns: XlsxAlign[] = []
): Promise<void> {
	const writeXlsxFile = (await import('write-excel-file/browser')).default;
	const data = buildXlsxRows(headers, rows, aligns);
	const blob = await writeXlsxFile(data, {
		columns: xlsxColumnWidths(headers, rows),
		dateFormat: DATE_FORMAT,
	}).toBlob();
	downloadBlob(blob, filename);
}
