'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, ChevronUp, Download, Loader2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { getLocalDate } from '@/utils/format-date';
import { exportFilename } from '@/utils/export-filename';
import { downloadXlsx } from '@/utils/xlsx';
import {
	getAttendanceEntriesForMonthWithNeighborDays,
	mapAttendanceEntries,
} from '@/lib/attendance/attendance-entries';
import { getSchedules, type AttendanceSchedule } from '@/lib/attendance/attendance-schedules';
import { getAttendanceSettings } from '@/lib/attendance/attendance-settings';
import { listHolidays } from '@/lib/calendar/holidays';
import { filterHolidaysByMonth, normalizeHolidayList } from '@/helpers/attendance/holidays';
import { MONTHS } from '@/constants/attendance/settlements';
import {
	buildAttendanceReportRows,
	buildAttendanceReportSummaries,
	filterAttendanceReportRows,
	filterAttendanceReportRowsByMonth,
	filterAttendanceReportRowsForSummary,
	groupEntriesByUser,
	type AttendanceReportRow,
	type AttendanceStatusFilter,
} from '@/helpers/attendance/attendance-report';
import {
	buildAttendanceReportPdfDocument,
	buildAttendanceReportXlsxTable,
} from '@/helpers/attendance/attendance-report-export';
import { AttendanceReportFilters } from './attendance-report-filters';
import { AttendanceReportSummaryCards } from './attendance-report-summary-cards';
import { AttendanceReportTable } from './attendance-report-table';

// Attendance report (in the reports section, Admin-only): year/month first, then search/time/status
// filters over the month's punches, with a per-employee summary and PDF/Excel export.
export function AttendanceReportTab() {
	const [year, setYear] = useState(new Date().getFullYear().toString());
	const [month, setMonth] = useState(new Date().getMonth().toString());
	const [search, setSearch] = useState('');
	const [fromTime, setFromTime] = useState('');
	const [toTime, setToTime] = useState('');
	const [status, setStatus] = useState<AttendanceStatusFilter>('all');
	const [rawRows, setRawRows] = useState<AttendanceReportRow[]>([]);
	// Tracks which period's rows are currently shown; loading is derived by comparing to year/month
	// so it's true on mount, right after year/month change, and again if a finished period reloads.
	const [loadedPeriod, setLoadedPeriod] = useState('');
	const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
	const [summaryOpen, setSummaryOpen] = useState(false);
	const loading = loadedPeriod !== `${year}-${month}`;

	// Guards a late response from an earlier year/month overwriting a newer selection's rows.
	const requestIdRef = useRef(0);

	useEffect(() => {
		const load = async () => {
			const requestId = ++requestIdRef.current;
			setLoadedPeriod('');
			// Clear immediately so the summary doesn't keep showing the previous period's totals
			// while this one is still loading.
			setRawRows([]);
			try {
				const yearNum = Number(year);
				const monthNum = Number(month);
				const [
					{ data: entriesData, error: entriesError },
					{ data: schedulesData, error: schedulesError },
					{ data: settingsData, error: settingsError },
					{ data: holidaysData, error: holidaysError },
				] = await Promise.all([
					getAttendanceEntriesForMonthWithNeighborDays(yearNum, monthNum),
					getSchedules(),
					getAttendanceSettings(),
					listHolidays(yearNum),
				]);

				if (requestId !== requestIdRef.current) return;

				const fatalError = entriesError || schedulesError || settingsError;
				if (fatalError) {
					toast({
						title: 'Error',
						description: translateError(fatalError) || 'No se pudo cargar el reporte de fichajes',
						variant: 'destructive',
					});
					setRawRows([]);
					return;
				}

				if (holidaysError) {
					toast({
						title: 'Aviso',
						description:
							'No se pudieron cargar los feriados automáticos; revisá las llegadas tarde en feriados a mano',
					});
				}

				const holidaySet = new Set(
					normalizeHolidayList(
						filterHolidaysByMonth(
							(holidaysData || []).filter((h) => h.type !== 'puente').map((h) => h.date),
							yearNum,
							monthNum
						)
					)
				);

				const groups = groupEntriesByUser(mapAttendanceEntries(entriesData || []));
				const tolerance = settingsData?.tolerance_quantity_minutes ?? 0;
				const rows = buildAttendanceReportRows(
					groups,
					(schedulesData || []) as AttendanceSchedule[],
					holidaySet,
					tolerance,
					getLocalDate()
				);
				// Entries included a day of context on each side so a pair crossing the month
				// boundary still finds its match; keep only the rows actually in the selected month.
				setRawRows(filterAttendanceReportRowsByMonth(rows, yearNum, monthNum));
			} catch (error) {
				if (requestId !== requestIdRef.current) return;
				toast({
					title: 'Error',
					description: translateError(error) || 'No se pudo cargar el reporte de fichajes',
					variant: 'destructive',
				});
				setRawRows([]);
			} finally {
				if (requestId === requestIdRef.current) setLoadedPeriod(`${year}-${month}`);
			}
		};

		load();
	}, [year, month]);

	// Search narrows which employees the summary covers, but each covered employee keeps their
	// whole-month totals (not just the matching rows); time/status only drill into the table below.
	const summaryRows = useMemo(
		() => filterAttendanceReportRowsForSummary(rawRows, search),
		[rawRows, search]
	);
	const summaries = useMemo(() => buildAttendanceReportSummaries(summaryRows), [summaryRows]);
	const filteredRows = useMemo(
		() => filterAttendanceReportRows(rawRows, { search, status, fromTime, toTime }),
		[rawRows, search, status, fromTime, toTime]
	);

	const periodLabel = `${MONTHS.find((m) => m.value === month)?.label ?? ''} ${year}`;

	const handleDownloadXlsx = async () => {
		setExporting('xlsx');
		try {
			const t = buildAttendanceReportXlsxTable(filteredRows);
			await downloadXlsx(
				t.headers,
				t.rows,
				exportFilename('reporte-fichajes', 'xlsx'),
				t.aligns,
				t.formats
			);
			toast({ title: 'Excel generado' });
		} catch (error) {
			console.error('Error exporting attendance report to xlsx', error);
			toast({ variant: 'destructive', title: 'No se pudo exportar el reporte' });
		} finally {
			setExporting(null);
		}
	};

	const handleDownloadPdf = async () => {
		setExporting('pdf');
		try {
			// Lazy: keeps jsPDF out of the initial bundle (and out of jsdom tests).
			const { generatePdf } = await import('@/helpers/pdf/generate-pdf');
			await generatePdf(
				buildAttendanceReportPdfDocument(filteredRows, summaries, {
					scopeLabel: periodLabel,
					filenameBase: 'reporte-fichajes',
				})
			);
			toast({ title: 'PDF generado' });
		} catch (error) {
			console.error('Error exporting attendance report to pdf', error);
			toast({ variant: 'destructive', title: 'No se pudo exportar el reporte' });
		} finally {
			setExporting(null);
		}
	};

	return (
		<div className="space-y-4">
			<AttendanceReportFilters
				year={year}
				month={month}
				onYearChange={setYear}
				onMonthChange={setMonth}
				search={search}
				onSearchChange={setSearch}
				fromTime={fromTime}
				toTime={toTime}
				onFromTimeChange={setFromTime}
				onToTimeChange={setToTime}
				status={status}
				onStatusChange={setStatus}
			/>

			<Collapsible
				open={summaryOpen}
				onOpenChange={setSummaryOpen}
				className="rounded-lg border bg-card text-card-foreground"
			>
				<CollapsibleTrigger asChild>
					<button
						type="button"
						className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
					>
						<span className="font-medium">
							Resumen del período
							{!loading && ` (${summaries.length} empleado${summaries.length === 1 ? '' : 's'})`}
						</span>
						{summaryOpen ? (
							<ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
						) : (
							<ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
						)}
					</button>
				</CollapsibleTrigger>
				<CollapsibleContent className="px-4 pb-4">
					<AttendanceReportSummaryCards summaries={summaries} loading={loading} />
				</CollapsibleContent>
			</Collapsible>

			<div className="flex justify-end gap-2">
				<Button
					variant="outline"
					onClick={handleDownloadXlsx}
					disabled={exporting !== null || loading}
					className="gap-2"
				>
					{exporting === 'xlsx' ? (
						<Loader2 className="h-4 w-4 animate-spin" />
					) : (
						<Download className="h-4 w-4" />
					)}
					Descargar Excel
				</Button>
				<Button
					variant="outline"
					onClick={handleDownloadPdf}
					disabled={exporting !== null || loading}
					className="gap-2"
				>
					{exporting === 'pdf' ? (
						<Loader2 className="h-4 w-4 animate-spin" />
					) : (
						<Download className="h-4 w-4" />
					)}
					Descargar PDF
				</Button>
			</div>

			<AttendanceReportTable rows={filteredRows} loading={loading} />
		</div>
	);
}
