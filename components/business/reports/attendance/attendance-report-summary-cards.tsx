'use client';

import { Card } from '@/components/ui/card';
import { formatHours } from '@/helpers/attendance/attendance';
import type { AttendanceReportSummary } from '@/helpers/attendance/attendance-report';

interface AttendanceReportSummaryCardsProps {
	summaries: AttendanceReportSummary[];
	loading?: boolean;
}

// Per-employee monthly overview: days worked, total hours and lateness, independent of the
// time-range/status filters below (those only narrow the detail table).
export function AttendanceReportSummaryCards({
	summaries,
	loading,
}: AttendanceReportSummaryCardsProps) {
	if (loading) {
		return (
			<Card className="p-6 text-center text-sm text-muted-foreground">Cargando resultados...</Card>
		);
	}

	if (summaries.length === 0) {
		return (
			<Card className="p-6 text-center text-sm text-muted-foreground">
				No hay fichajes para este período.
			</Card>
		);
	}

	return (
		<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
			{summaries.map((summary) => (
				<Card key={summary.userId} className="p-4 space-y-2">
					<div className="font-medium">{summary.userName}</div>
					<div className="grid grid-cols-2 gap-2 text-sm">
						<div>
							<div className="text-muted-foreground text-xs">Días trabajados</div>
							<div className="font-medium">{summary.daysWorked}</div>
						</div>
						<div>
							<div className="text-muted-foreground text-xs">Horas totales</div>
							<div className="font-medium">{formatHours(summary.totalHours)}</div>
						</div>
						<div>
							<div className="text-muted-foreground text-xs">Llegadas tarde</div>
							<div className="font-medium">{summary.lateCount}</div>
						</div>
						<div>
							<div className="text-muted-foreground text-xs">Minutos tarde (total)</div>
							<div className="font-medium">{summary.lateMinutesTotal}</div>
						</div>
					</div>
				</Card>
			))}
		</div>
	);
}
