/**
 * Pure builders for the attendance detail export (settlements screen), PDF and Excel.
 * No DOM, no jsPDF/write-excel-file imports here (those stay lazy-loaded at the call site).
 *
 * One row per punch pair ("pair"), plus one "total" row per employee carrying the hours to
 * liquidate (and, when `withAmounts`, the rates/adjustment/final amount) - amounts are always
 * per employee, never attached to an individual punch.
 */

import { formatDateOnly } from '@/utils/format-date';
import { formatCurrency } from '@/utils/formats-money';
import { parseArsToNumber } from '@/utils/formats-money';
import { formatAdjustmentPercentForDisplay } from '@/helpers/attendance/adjustment-percent';
import {
	computeEmployeeAmount,
	openPairExitLabel,
	type EmployeeCalc,
	type PairState,
} from '@/components/business/clock-in/settlements/settlements-tab/employee-calc';
import {
	buildTableFromColumns,
	type ExportColumn,
	type ExportMode,
	type ExportTable,
} from '@/utils/export-columns';
import type { PdfDocument, PdfSection } from '@/helpers/pdf/types';
import { pdfColumnsOf } from '@/helpers/pdf/layout';

type SettlementExportRow =
	| { kind: 'pair'; employeeName: string; pair: PairState; holiday: boolean }
	| { kind: 'total'; employeeName: string; employee: EmployeeCalc };

/** 'YYYY-MM-DD' to a UTC-midnight Date: a real Excel date cell, independent of the browser's timezone. */
function dateOnlyToDate(v: string): Date {
	const [y, m, d] = v.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d));
}

function dateCell(row: SettlementExportRow, mode: ExportMode): string | number | Date {
	if (row.kind !== 'pair') return '';
	return mode === 'csv' ? dateOnlyToDate(row.pair.dateOnly) : formatDateOnly(row.pair.dateOnly);
}

/** Mirrors the screen: exit time, plus the "estimated/open" warning when there is no exit punch. */
function exitCell(pair: PairState): string {
	return [pair.outTime, openPairExitLabel(pair)].filter(Boolean).join(' · ');
}

function pairRowsOf(
	employee: EmployeeCalc,
	holidayDates: Set<string>
): Extract<SettlementExportRow, { kind: 'pair' }>[] {
	return employee.pairs.map((pair) => ({
		kind: 'pair',
		employeeName: employee.name,
		pair,
		holiday: holidayDates.has(pair.dateOnly),
	}));
}

function flattenRows(
	employeesList: EmployeeCalc[],
	holidayDates: Set<string>
): SettlementExportRow[] {
	const rows: SettlementExportRow[] = [];
	for (const employee of employeesList) {
		rows.push(...pairRowsOf(employee, holidayDates));
		rows.push({ kind: 'total', employeeName: employee.name, employee });
	}
	return rows;
}

/**
 * `includeEmployee` is only needed for the flat Excel sheet (one table spans every employee);
 * the PDF groups rows under a per-employee heading instead, so it drops that column.
 * Rate/adjustment/amount columns only exist at all when `withAmounts` is true, and are only
 * filled on the per-employee "total" row - never on a punch row.
 */
function settlementColumns(
	withAmounts: boolean,
	includeEmployee: boolean
): ExportColumn<SettlementExportRow>[] {
	const columns: ExportColumn<SettlementExportRow>[] = [];
	if (includeEmployee) {
		columns.push(
			{ key: 'employee', label: 'Empleado', accessor: (r) => r.employeeName },
			{
				key: 'rateGroup',
				label: 'Grupo',
				accessor: (r) => (r.kind === 'total' ? r.employee.rateGroupName : ''),
			}
		);
	}
	columns.push(
		{ key: 'date', label: 'Fecha', align: 'center', accessor: (r, mode) => dateCell(r, mode) },
		{
			key: 'holiday',
			label: 'Feriado',
			align: 'center',
			accessor: (r) => (r.kind === 'pair' ? (r.holiday ? 'Sí' : 'No') : ''),
		},
		{
			key: 'inTime',
			label: 'Entrada',
			accessor: (r) => (r.kind === 'pair' ? r.pair.inTime : 'Total liquidado'),
		},
		{
			key: 'inDescription',
			label: 'Descripción entrada',
			accessor: (r) => (r.kind === 'pair' ? (r.pair.inDescription ?? '') : ''),
		},
		{
			key: 'outTime',
			label: 'Salida',
			accessor: (r) => (r.kind === 'pair' ? exitCell(r.pair) : ''),
		},
		{
			key: 'outDescription',
			label: 'Descripción salida',
			accessor: (r) => (r.kind === 'pair' ? (r.pair.outDescription ?? '') : ''),
		},
		{
			key: 'normal',
			label: 'Horas normales',
			align: 'right',
			format: '0.00',
			accessor: (r, mode) => {
				const v = r.kind === 'pair' ? r.pair.normal : parseArsToNumber(r.employee.toPayNormal);
				return mode === 'pdf' ? v.toFixed(2) : v;
			},
		},
		{
			key: 'overtime50',
			label: 'Horas 50%',
			align: 'right',
			format: '0.00',
			accessor: (r, mode) => {
				const v = r.kind === 'pair' ? r.pair.overtime50 : parseArsToNumber(r.employee.toPay50);
				return mode === 'pdf' ? v.toFixed(2) : v;
			},
		},
		{
			key: 'overtime100',
			label: 'Horas 100%',
			align: 'right',
			format: '0.00',
			accessor: (r, mode) => {
				const v = r.kind === 'pair' ? r.pair.overtime100 : parseArsToNumber(r.employee.toPay100);
				return mode === 'pdf' ? v.toFixed(2) : v;
			},
		}
	);
	if (withAmounts) {
		columns.push(
			{
				key: 'rateNormal',
				label: 'Tarifa normal',
				align: 'right',
				format: 'money',
				accessor: (r) => (r.kind === 'total' ? parseArsToNumber(r.employee.priceHour) : ''),
			},
			{
				key: 'rate50',
				label: 'Tarifa 50%',
				align: 'right',
				format: 'money',
				accessor: (r) => (r.kind === 'total' ? parseArsToNumber(r.employee.priceHour50) : ''),
			},
			{
				key: 'rate100',
				label: 'Tarifa 100%',
				align: 'right',
				format: 'money',
				accessor: (r) => (r.kind === 'total' ? parseArsToNumber(r.employee.priceHour100) : ''),
			},
			{
				key: 'adjustment',
				label: 'Ajuste (%)',
				align: 'right',
				format: '0.00',
				accessor: (r) =>
					r.kind === 'total' ? computeEmployeeAmount(r.employee).adjustmentPercent : '',
			},
			{
				key: 'finalAmount',
				label: 'Monto final',
				align: 'right',
				format: 'money',
				accessor: (r) => (r.kind === 'total' ? computeEmployeeAmount(r.employee).finalAmount : ''),
			}
		);
	}
	return columns;
}

/** Flat table (one sheet): every employee's punches plus a settled-total row each. */
export function buildSettlementXlsxTable(
	employeesList: EmployeeCalc[],
	holidayDates: Set<string>,
	withAmounts: boolean
): ExportTable {
	const rows = flattenRows(employeesList, holidayDates);
	return buildTableFromColumns(rows, settlementColumns(withAmounts, true), 'csv');
}

export function buildSettlementPdfDocument(
	employeesList: EmployeeCalc[],
	holidayDates: Set<string>,
	withAmounts: boolean,
	opts: { scopeLabel: string; filenameBase: string }
): PdfDocument {
	const columns = settlementColumns(false, false);
	const sections: PdfSection[] = [];

	for (const employee of employeesList) {
		sections.push({ type: 'heading', text: employee.name });
		const t = buildTableFromColumns(pairRowsOf(employee, holidayDates), columns, 'pdf');
		sections.push({
			type: 'table',
			columns: pdfColumnsOf(t),
			rows: t.rows as (string | number)[][], // 'pdf' mode never emits Date cells
			emptyText: 'No hay fichajes en el período.',
		});

		const kpis: { label: string; value: string }[] = [
			{ label: 'Grupo', value: employee.rateGroupName || '—' },
			{
				label: 'Horas normales a liquidar',
				value: `${parseArsToNumber(employee.toPayNormal).toFixed(2)} h`,
			},
			{
				label: 'Horas 50% a liquidar',
				value: `${parseArsToNumber(employee.toPay50).toFixed(2)} h`,
			},
			{
				label: 'Horas 100% a liquidar',
				value: `${parseArsToNumber(employee.toPay100).toFixed(2)} h`,
			},
		];
		if (withAmounts) {
			const amount = computeEmployeeAmount(employee);
			kpis.push(
				{ label: 'Tarifa normal', value: formatCurrency(parseArsToNumber(employee.priceHour)) },
				{ label: 'Tarifa 50%', value: formatCurrency(parseArsToNumber(employee.priceHour50)) },
				{ label: 'Tarifa 100%', value: formatCurrency(parseArsToNumber(employee.priceHour100)) },
				{
					label: 'Ajuste (%)',
					value: `${formatAdjustmentPercentForDisplay(amount.adjustmentPercent) || '0'}%`,
				},
				{ label: 'Monto final', value: formatCurrency(amount.finalAmount) }
			);
		}
		sections.push({ type: 'kpis', items: kpis });
	}

	return {
		title: 'Detalle de fichajes',
		subtitle: opts.scopeLabel,
		orientation: 'landscape',
		filenameBase: opts.filenameBase,
		sections:
			sections.length > 0
				? sections
				: [{ type: 'paragraph', text: 'No hay empleados para exportar.' }],
	};
}
