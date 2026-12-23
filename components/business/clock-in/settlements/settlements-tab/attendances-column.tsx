import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { formatCurrency, parseArsToNumber } from '@/utils/formats-money';
import type { SettlementRates } from '@/lib/attendance/attendance-hours';
import { type EmployeeCalc, computeEmployeeAmount } from './employee-calc';
import { PairRows } from './pair-rows';

interface AttendancesColumnProps {
	employeesList: EmployeeCalc[];
	selectedUserId: string;
	expandedUserIds: Set<string>;
	allEmployeesExpanded: boolean;
	onToggleExpanded: (userId: string) => void;
	onToggleExpandAll: (allUserIds: string[], expand: boolean) => void;
	holidayDates: Set<string>;
	rates: SettlementRates;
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
	rates,
	onPairTimeChange,
	onPairHolidayToggle,
}: AttendancesColumnProps) {
	return (
		<div className="mt-4 space-y-2 lg:mt-0 lg:max-h-[70vh] lg:overflow-y-auto lg:border-l lg:pl-6">
			<div className="flex items-center justify-between">
				<Label className="text-xs text-gray-500">Detalle de fichajes</Label>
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
					const amountResult = computeEmployeeAmount(employee, rates);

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
