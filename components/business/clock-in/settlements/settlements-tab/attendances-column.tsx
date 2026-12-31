import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { formatCurrency, parseArsToNumber } from '@/utils/formats-money';
import { type EmployeeCalc, computeEmployeeAmount } from './employee-calc';
import { PairRows } from './pair-rows';
import { AttendancesExportDialog, type AttendancesExportFormat } from './attendances-export-dialog';

interface AttendancesColumnProps {
	employeesList: EmployeeCalc[];
	selectedUserId: string;
	expandedUserIds: Set<string>;
	allEmployeesExpanded: boolean;
	onToggleExpanded: (userId: string) => void;
	onToggleExpandAll: (allUserIds: string[], expand: boolean) => void;
	holidayDates: Set<string>;
	onPairTimeChange: (
		userId: string,
		pairKey: string,
		field: 'inTime' | 'outTime',
		value: string
	) => void;
	onPairHolidayToggle: (dateOnly: string) => void;
}

export function AttendancesColumn({
	employeesList,
	selectedUserId,
	expandedUserIds,
	allEmployeesExpanded,
	onToggleExpanded,
	onToggleExpandAll,
	holidayDates,
	onPairTimeChange,
	onPairHolidayToggle,
}: AttendancesColumnProps) {
	const [exportFormat, setExportFormat] = useState<AttendancesExportFormat | null>(null);

	return (
		<div className="mt-4 space-y-2 lg:mt-0 lg:max-h-[70vh] lg:overflow-y-auto lg:border-l lg:pl-6">
			<div className="flex items-center justify-between gap-2">
				<Label className="text-xs text-gray-500">Detalle de fichajes</Label>
				<div className="flex items-center gap-1">
					<Button type="button" variant="ghost" size="sm" onClick={() => setExportFormat('pdf')}>
						PDF
					</Button>
					<Button type="button" variant="ghost" size="sm" onClick={() => setExportFormat('xlsx')}>
						Excel
					</Button>
					{selectedUserId === 'all' && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() =>
								onToggleExpandAll(
									employeesList.map((employee) => employee.userId),
									!allEmployeesExpanded
								)
							}
						>
							{allEmployeesExpanded ? 'Contraer todos' : 'Expandir todos'}
						</Button>
					)}
				</div>
			</div>
			<AttendancesExportDialog
				format={exportFormat}
				onOpenChange={setExportFormat}
				employeesList={employeesList}
				selectedUserId={selectedUserId}
				holidayDates={holidayDates}
			/>
			<div className="space-y-2">
				{employeesList.map((employee) => {
					if (selectedUserId !== 'all') {
						return (
							<div key={employee.userId} className="space-y-2 rounded-lg border p-2">
								<PairRows
									employee={employee}
									holidayDates={holidayDates}
									onPairTimeChange={onPairTimeChange}
									onPairHolidayToggle={onPairHolidayToggle}
								/>
							</div>
						);
					}

					const expanded = expandedUserIds.has(employee.userId);
					const totalPayHours =
						parseArsToNumber(employee.toPayNormal) +
						parseArsToNumber(employee.toPay50) +
						parseArsToNumber(employee.toPay100);
					const amountResult = computeEmployeeAmount(employee);

					return (
						<div key={employee.userId} className="rounded-lg border">
							<button
								type="button"
								onClick={() => onToggleExpanded(employee.userId)}
								aria-expanded={expanded}
								aria-label={expanded ? 'Ocultar fichajes' : 'Mostrar fichajes'}
								className="flex w-full items-center gap-2 p-2 text-left hover:bg-muted"
							>
								{expanded ? (
									<ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
								) : (
									<ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
								)}
								<span className="min-w-0 flex-1 truncate text-sm font-medium">{employee.name}</span>
								<span className="shrink-0 text-xs text-gray-500">{totalPayHours.toFixed(2)} h</span>
								<span className="shrink-0 text-xs font-medium">
									Monto: {formatCurrency(amountResult.finalAmount)}
								</span>
							</button>
							{expanded && (
								<div className="space-y-2 border-t p-2">
									<PairRows
										employee={employee}
										holidayDates={holidayDates}
										onPairTimeChange={onPairTimeChange}
										onPairHolidayToggle={onPairHolidayToggle}
									/>
								</div>
							)}
						</div>
					);
				})}
			</div>
		</div>
	);
}
