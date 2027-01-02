'use client';

import { Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { MONTHS } from '@/constants/attendance/settlements';
import { cn } from '@/lib/utils';
import type { AttendanceStatusFilter } from '@/helpers/attendance/attendance-report';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => (CURRENT_YEAR - i).toString());

const STATUS_OPTIONS: { value: AttendanceStatusFilter; label: string }[] = [
	{ value: 'all', label: 'Todos' },
	{ value: 'late', label: 'Llegadas tarde' },
	{ value: 'early', label: 'Salidas antes de hora' },
	{ value: 'noExit', label: 'Sin salida' },
];

interface AttendanceReportFiltersProps {
	year: string;
	month: string;
	onYearChange: (value: string) => void;
	onMonthChange: (value: string) => void;
	search: string;
	onSearchChange: (value: string) => void;
	fromTime: string;
	toTime: string;
	onFromTimeChange: (value: string) => void;
	onToTimeChange: (value: string) => void;
	status: AttendanceStatusFilter;
	onStatusChange: (value: AttendanceStatusFilter) => void;
}

// Filters are deliberately ordered top-to-bottom as asked: period first, then search/time, then status.
export function AttendanceReportFilters({
	year,
	month,
	onYearChange,
	onMonthChange,
	search,
	onSearchChange,
	fromTime,
	toTime,
	onFromTimeChange,
	onToTimeChange,
	status,
	onStatusChange,
}: AttendanceReportFiltersProps) {
	return (
		<Card className="p-4 space-y-4">
			<div className="grid grid-cols-2 gap-4 max-w-md">
				<div className="space-y-2">
					<Label htmlFor="report-year">Año</Label>
					<Select value={year} onValueChange={onYearChange}>
						<SelectTrigger id="report-year">
							<SelectValue placeholder="Año" />
						</SelectTrigger>
						<SelectContent>
							{YEARS.map((y) => (
								<SelectItem key={y} value={y}>
									{y}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="space-y-2">
					<Label htmlFor="report-month">Mes</Label>
					<Select value={month} onValueChange={onMonthChange}>
						<SelectTrigger id="report-month">
							<SelectValue placeholder="Mes" />
						</SelectTrigger>
						<SelectContent>
							{MONTHS.map((m) => (
								<SelectItem key={m.value} value={m.value}>
									{m.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>

			<div className="flex flex-col gap-4 md:flex-row md:items-end">
				<div className="flex-1 md:max-w-sm">
					<Label htmlFor="report-search" className="mb-2 block">
						Buscar
					</Label>
					<div className="relative">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<Input
							id="report-search"
							placeholder="Buscar por nombre o descripción..."
							value={search}
							onChange={(e) => onSearchChange(e.target.value)}
							className="pl-9"
						/>
					</div>
				</div>
				<div className="space-y-2">
					<Label>Entrada entre</Label>
					<div className="flex items-center gap-2">
						<Input
							type="time"
							aria-label="Desde"
							value={fromTime}
							onChange={(e) => onFromTimeChange(e.target.value)}
							className="w-[120px]"
						/>
						<span className="text-muted-foreground text-sm">y</span>
						<Input
							type="time"
							aria-label="Hasta"
							value={toTime}
							onChange={(e) => onToTimeChange(e.target.value)}
							className="w-[120px]"
						/>
					</div>
				</div>
			</div>

			<div className="flex flex-wrap gap-2">
				{STATUS_OPTIONS.map((option) => (
					<Button
						key={option.value}
						type="button"
						variant={status === option.value ? 'default' : 'outline'}
						size="sm"
						onClick={() => onStatusChange(option.value)}
						className={cn(
							status === option.value &&
								option.value === 'late' &&
								'bg-orange-500 hover:bg-orange-600',
							status === option.value &&
								option.value === 'early' &&
								'bg-amber-600 hover:bg-amber-700',
							status === option.value && option.value === 'noExit' && 'bg-red-500 hover:bg-red-600'
						)}
					>
						{option.label}
					</Button>
				))}
			</div>
		</Card>
	);
}
