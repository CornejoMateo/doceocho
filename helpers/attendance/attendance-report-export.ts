/**
 * Pure builders for the attendance report export (reports section), PDF and Excel.
 * No DOM, no jsPDF/write-excel-file imports here (those stay lazy-loaded at the call site).
 */

import { formatDateOnly } from '@/utils/format-date';
import { buildTableFromColumns, type ExportColumn, type ExportTable } from '@/utils/export-columns';
import type { PdfDocument, PdfSection } from '@/helpers/pdf/types';
import { pdfColumnsOf } from '@/helpers/pdf/layout';
import {
	describeAttendanceStatus,
	type AttendanceReportRow,
	type AttendanceReportSummary,
} from './attendance-report';

function reportColumns(): ExportColumn<AttendanceReportRow>[] {
	return [
		{ key: 'date', label: 'Fecha', align: 'center', accessor: (r) => formatDateOnly(r.dateOnly) },
		{ key: 'employee', label: 'Empleado', accessor: (r) => r.userName },
		{ key: 'inTime', label: 'Entrada', align: 'center', accessor: (r) => r.inTime },
		{ key: 'outTime', label: 'Salida', align: 'center', accessor: (r) => r.outTime ?? '' },
		{ key: 'status', label: 'Estado', accessor: (r) => describeAttendanceStatus(r.flags) },
		{
			key: 'inDescription',
			label: 'Descripción entrada',
			accessor: (r) => r.inDescription ?? '',
		},
		{
			key: 'outDescription',
			label: 'Descripción salida',
			accessor: (r) => r.outDescription ?? '',
		},
	];
}

export function buildAttendanceReportXlsxTable(rows: AttendanceReportRow[]): ExportTable {
	return buildTableFromColumns(rows, reportColumns(), 'csv');
}

export function buildAttendanceReportPdfDocument(
	rows: AttendanceReportRow[],
	summaries: AttendanceReportSummary[],
	opts: { scopeLabel: string; filenameBase: string; filtersDescription?: string[] }
): PdfDocument {
	const table = buildTableFromColumns(rows, reportColumns(), 'pdf');
	const sections: PdfSection[] = [
		{
			type: 'table',
			columns: pdfColumnsOf(table),
			rows: table.rows as (string | number)[][],
			emptyText: 'No hay fichajes en el período.',
		},
	];

	if (summaries.length > 0) {
		sections.push({ type: 'heading', text: 'Resumen por empleado' });
		for (const summary of summaries) {
			sections.push({
				type: 'kpis',
				items: [
					{ label: 'Empleado', value: summary.userName },
					{ label: 'Días trabajados', value: `${summary.daysWorked}` },
					{ label: 'Horas totales', value: `${summary.totalHours.toFixed(2)} h` },
					{ label: 'Llegadas tarde', value: `${summary.lateCount}` },
					{ label: 'Minutos tarde (total)', value: `${summary.lateMinutesTotal}` },
				],
			});
		}
	}

	return {
		title: 'Reporte de fichajes',
		subtitle: opts.scopeLabel,
		filtersDescription: opts.filtersDescription,
		orientation: 'landscape',
		filenameBase: opts.filenameBase,
		sections,
	};
}
