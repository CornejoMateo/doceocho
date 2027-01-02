'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import { formatDateOnly } from '@/utils/format-date';
import {
	describeAttendanceStatus,
	type AttendanceReportRow,
} from '@/helpers/attendance/attendance-report';

interface AttendanceReportTableProps {
	rows: AttendanceReportRow[];
	loading: boolean;
}

function statusBadgeVariant(row: AttendanceReportRow): 'default' | 'destructive' | 'secondary' {
	if (row.flags.lateMinutes !== null || row.flags.earlyMinutes !== null || row.flags.noExit) {
		return 'destructive';
	}
	if (row.flags.inProgress) return 'secondary';
	return 'default';
}

function StatusCell({ row }: { row: AttendanceReportRow }) {
	return <Badge variant={statusBadgeVariant(row)}>{describeAttendanceStatus(row.flags)}</Badge>;
}

export function AttendanceReportTable({ rows, loading }: AttendanceReportTableProps) {
	return (
		<Card className="p-0 bg-card border-border">
			{/* Mobile card view */}
			<div className="p-4 md:hidden space-y-3">
				{loading ? (
					<p className="text-center text-muted-foreground py-6">Cargando resultados...</p>
				) : rows.length === 0 ? (
					<p className="text-center text-muted-foreground py-6">No hay resultados</p>
				) : (
					rows.map((row, i) => (
						<div
							key={`${row.userId}-${row.dateOnly}-${i}`}
							className="rounded-lg border p-3 space-y-1"
						>
							<div className="flex items-center justify-between">
								<span className="font-medium">{row.userName}</span>
								<span className="text-sm text-muted-foreground">
									{formatDateOnly(row.dateOnly)}
								</span>
							</div>
							<div className="text-sm">
								{row.inTime} - {row.outTime ?? '—'}
							</div>
							<StatusCell row={row} />
							{(row.inDescription || row.outDescription) && (
								<div className="text-xs text-muted-foreground space-y-0.5">
									{row.inDescription && <div>Entrada: {row.inDescription}</div>}
									{row.outDescription && <div>Salida: {row.outDescription}</div>}
								</div>
							)}
						</div>
					))
				)}
			</div>

			{/* Desktop table view */}
			<div className="hidden md:block overflow-x-auto">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="text-center whitespace-nowrap">Fecha</TableHead>
							<TableHead className="text-center whitespace-nowrap">Empleado</TableHead>
							<TableHead className="text-center whitespace-nowrap">Entrada</TableHead>
							<TableHead className="text-center whitespace-nowrap">Salida</TableHead>
							<TableHead className="text-center whitespace-nowrap">Estado</TableHead>
							<TableHead className="whitespace-nowrap">Descripción</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{loading ? (
							<TableRow>
								<TableCell colSpan={6} className="text-center text-muted-foreground">
									Cargando resultados...
								</TableCell>
							</TableRow>
						) : rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={6} className="text-center text-muted-foreground">
									No hay resultados
								</TableCell>
							</TableRow>
						) : (
							rows.map((row, i) => (
								<TableRow key={`${row.userId}-${row.dateOnly}-${i}`}>
									<TableCell className="text-center whitespace-nowrap">
										{formatDateOnly(row.dateOnly)}
									</TableCell>
									<TableCell className="text-center whitespace-nowrap font-medium">
										{row.userName}
									</TableCell>
									<TableCell className="text-center whitespace-nowrap">{row.inTime}</TableCell>
									<TableCell className="text-center whitespace-nowrap">
										{row.outTime ?? '—'}
									</TableCell>
									<TableCell className="text-center whitespace-nowrap">
										<StatusCell row={row} />
									</TableCell>
									<TableCell className="text-sm text-muted-foreground">
										{[
											row.inDescription && `Entrada: ${row.inDescription}`,
											row.outDescription && `Salida: ${row.outDescription}`,
										]
											.filter(Boolean)
											.join(' · ') || '—'}
									</TableCell>
								</TableRow>
							))
						)}
					</TableBody>
				</Table>
			</div>
		</Card>
	);
}
