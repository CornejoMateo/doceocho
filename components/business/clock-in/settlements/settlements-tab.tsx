'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { formatCurrencyWithoutSymbol, formatNumber, parseArsToNumber } from '@/utils/formats-money';
import { getAttendanceSettings } from '@/lib/attendance/attendance-settings';
import { getAttendanceEntriesForMonth } from '@/lib/attendance/attendance-entries';
import { getSchedules, type AttendanceSchedule } from '@/lib/attendance/attendance-schedules';
import {
	calculateSettlementAmount,
	suggestOvertimeRates,
	type SettlementRates,
} from '@/lib/attendance/attendance-hours';
import {
	parseAdjustmentPercent,
	sanitizeAdjustmentInput,
} from '@/helpers/attendance/adjustment-percent';
import {
	isDateInMonth,
	filterHolidaysByMonth,
	normalizeHolidayList,
	toggleHoliday,
	getMonthDateRange,
} from '@/helpers/attendance/holidays';
import { listHolidays } from '@/lib/calendar/holidays';
import {
	upsertMonthlySettlement,
	getMonthlySettlementsByMonth,
	type MonthlySettlementInput,
	type MonthlySettlement,
} from '@/lib/attendance/settlements';
import { translateError } from '@/lib/error-translator';
import { User } from '@/lib/users/users';
import {
	type EmployeeCalc,
	type EmployeeCalcMap,
	recomputePairState,
	sumPairs,
	recalculateEmployeeForHolidays,
	buildEmployeeCalcs,
} from './settlements-tab/employee-calc';
import { PeriodFilters } from './settlements-tab/period-filters';
import { RatesInputs } from './settlements-tab/rates-inputs';
import { HolidaysBlock } from './settlements-tab/holidays-block';
import { EmployeeCard } from './settlements-tab/employee-card';
import { AttendancesColumn } from './settlements-tab/attendances-column';

interface LiquidarTabProps {
	users: User[];
	onLiquidated: () => void;
}

export function LiquidarTab({ users, onLiquidated }: LiquidarTabProps) {
	const [year, setYear] = useState(new Date().getFullYear().toString());
	const [month, setMonth] = useState(new Date().getMonth().toString());
	const [hourlyRate, setHourlyRate] = useState<string | null>(null);
	const [rate50, setRate50] = useState<string | null>(null);
	const [rate100, setRate100] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [loadingRates, setLoadingRates] = useState(true);
	const [selectedUserId, setSelectedUserId] = useState<string>('all');
	const [calculating, setCalculating] = useState(false);
	const [calculatedHours, setCalculatedHours] = useState<EmployeeCalcMap | null>(null);
	const [schedules, setSchedules] = useState<AttendanceSchedule[]>([]);
	// Which employees have their "fichajes" block open in the right column; only used in "Todos" mode.
	const [expandedUserIds, setExpandedUserIds] = useState<Set<string>>(new Set());
	// Shared holiday list for the period: pre-filled from the holidays API, editable by hand, and
	// saved per employee row so it affects every employee at once when it changes.
	const [holidayDates, setHolidayDates] = useState<Set<string>>(new Set());
	const [holidayWarning, setHolidayWarning] = useState<string | null>(null);

	// Race guard: requestId invalidates in-flight fetches; the three refs mirror the latest
	// committed year/month/selectedUserId so a late response can detect the period changed under it.
	const requestIdRef = useRef(0);
	const yearRef = useRef(year);
	const monthRef = useRef(month);
	const selectedUserIdRef = useRef(selectedUserId);
	// Period/employee calculatedHours was computed for, checked again right before liquidating.
	const calculatedForRef = useRef<{ year: string; month: string; selectedUserId: string } | null>(
		null
	);

	useEffect(() => {
		setYear(new Date().getFullYear().toString());
		setMonth(new Date().getMonth().toString());
		setSelectedUserId('all');
		setCalculatedHours(null);
	}, []);

	useEffect(() => {
		requestIdRef.current += 1;
		yearRef.current = year;
		monthRef.current = month;
		selectedUserIdRef.current = selectedUserId;
		calculatedForRef.current = null;
		setCalculatedHours(null);
		setExpandedUserIds(new Set());
		setHolidayDates(new Set());
		setHolidayWarning(null);
	}, [selectedUserId, year, month]);

	useEffect(() => {
		loadSettings();
	}, []);

	const loadSettings = async () => {
		setLoadingRates(true);
		try {
			const { data: settings } = await getAttendanceSettings();
			const hasPriceHour = settings?.price_hour !== null && settings?.price_hour !== undefined;
			const priceHourValue = hasPriceHour ? (settings!.price_hour as number) : 0;
			if (hasPriceHour) setHourlyRate(formatCurrencyWithoutSymbol(priceHourValue));

			const suggested = suggestOvertimeRates(priceHourValue);

			const hasPriceHour50 =
				settings?.price_hour_50 !== null && settings?.price_hour_50 !== undefined;
			setRate50(
				hasPriceHour50
					? formatCurrencyWithoutSymbol(settings!.price_hour_50 as number)
					: formatCurrencyWithoutSymbol(suggested.rate50)
			);

			const hasPriceHour100 =
				settings?.price_hour_100 !== null && settings?.price_hour_100 !== undefined;
			setRate100(
				hasPriceHour100
					? formatCurrencyWithoutSymbol(settings!.price_hour_100 as number)
					: formatCurrencyWithoutSymbol(suggested.rate100)
			);
		} finally {
			setLoadingRates(false);
		}
	};

	const fetchAndComputeHours = async (): Promise<{
		employees: EmployeeCalcMap;
		holidaySet: Set<string>;
		calculatedFor: { year: string; month: string; selectedUserId: string };
	} | null> => {
		const requestId = ++requestIdRef.current;
		const launchYear = year;
		const launchMonth = month;
		const launchUserId = selectedUserId;
		const [yearNum, monthNum] = [Number(launchYear), Number(launchMonth)];
		const [
			{ data: attendanceData, error: attendanceError },
			{ data: schedulesData, error: schedulesError },
			{ data: existingSettlements, error: settlementsError },
			{ data: apiHolidays, error: apiHolidaysError },
		] = await Promise.all([
			getAttendanceEntriesForMonth(yearNum, monthNum),
			getSchedules(),
			getMonthlySettlementsByMonth(yearNum, monthNum),
			listHolidays(yearNum),
		]);

		// A newer request started, or the period/employee changed while this one was in flight:
		// discard silently so a late response never overwrites a different period's state.
		const isStale =
			requestIdRef.current !== requestId ||
			yearRef.current !== launchYear ||
			monthRef.current !== launchMonth ||
			selectedUserIdRef.current !== launchUserId;
		if (isStale) return null;

		if (attendanceError) {
			toast({
				title: 'Error',
				description: translateError(attendanceError) || 'Error al cargar los fichajes',
				variant: 'destructive',
			});
			return null;
		}

		if (schedulesError) {
			toast({
				title: 'Error',
				description: translateError(schedulesError) || 'Error al cargar el horario laboral',
				variant: 'destructive',
			});
			return null;
		}

		if (settlementsError) {
			toast({
				title: 'Error',
				description:
					translateError(settlementsError) || 'Error al cargar las liquidaciones existentes',
				variant: 'destructive',
			});
			return null;
		}

		// A saved non-empty holiday list wins over the API; otherwise (no settlements, or all empty) use the API's.
		const existingList = existingSettlements || [];
		const apiHolidayDates = filterHolidaysByMonth(
			(apiHolidays || [])
				.filter((holiday) => holiday.type !== 'puente')
				.map((holiday) => holiday.date),
			yearNum,
			monthNum
		);
		// Only the month's most recently re-liquidated settlement's list applies (updated_at tracks
		// re-saves since upsert never touches created_at); id breaks ties, including invalid dates.
		const mostRecentSettlement = [...existingList].sort((a, b) => {
			const aTime = new Date(a.updated_at || a.created_at).getTime();
			const bTime = new Date(b.updated_at || b.created_at).getTime();
			const byUpdatedAt = bTime - aTime;
			return Number.isNaN(byUpdatedAt) || byUpdatedAt === 0 ? b.id - a.id : byUpdatedAt;
		})[0];
		const savedHolidays = normalizeHolidayList(
			filterHolidaysByMonth(mostRecentSettlement?.holidays || [], yearNum, monthNum)
		);
		const resolvedHolidays =
			savedHolidays.length > 0 ? savedHolidays : normalizeHolidayList(apiHolidayDates);
		const holidaySet = new Set(resolvedHolidays);

		setHolidayDates(holidaySet);
		setHolidayWarning(
			apiHolidaysError
				? 'No se pudieron cargar los feriados automáticos; podés agregarlos a mano'
				: null
		);

		const filteredAttendanceData =
			launchUserId === 'all'
				? attendanceData
				: attendanceData?.filter((entry: any) => entry.attendance.user_id === launchUserId);

		const existingByUser: Record<string, MonthlySettlement> = {};
		existingList.forEach((settlement) => {
			existingByUser[settlement.user_id] = settlement;
		});

		setSchedules(schedulesData || []);
		const employees = buildEmployeeCalcs(
			filteredAttendanceData || [],
			schedulesData || [],
			holidaySet,
			existingByUser,
			users,
			launchUserId
		);

		return {
			employees,
			holidaySet,
			calculatedFor: { year: launchYear, month: launchMonth, selectedUserId: launchUserId },
		};
	};

	const handleCalculateHours = async () => {
		setCalculating(true);
		try {
			if (!year || !month) {
				toast({
					title: 'Error de validación',
					description: 'Por favor, selecciona un año y un mes válidos',
					variant: 'destructive',
				});
				return;
			}

			const result = await fetchAndComputeHours();
			if (result) {
				calculatedForRef.current = result.calculatedFor;
				setCalculatedHours(result.employees);
			}
		} finally {
			setCalculating(false);
		}
	};

	const toggleExpanded = (userId: string) => {
		setExpandedUserIds((prev) => {
			const next = new Set(prev);
			if (next.has(userId)) next.delete(userId);
			else next.add(userId);
			return next;
		});
	};

	const toggleExpandAll = (allUserIds: string[], expand: boolean) => {
		setExpandedUserIds(expand ? new Set(allUserIds) : new Set());
	};

	const handlePairTimeChange = (
		userId: string,
		pairKey: string,
		field: 'inTime' | 'outTime',
		value: string
	) => {
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			const employee = prev[userId];
			const updatedPairs = employee.pairs.map((pair) =>
				pair.key === pairKey
					? recomputePairState({ ...pair, [field]: value }, schedules, holidayDates)
					: pair
			);
			const sums = sumPairs(updatedPairs);
			return {
				...prev,
				[userId]: {
					...employee,
					pairs: updatedPairs,
					toPayNormal: formatCurrencyWithoutSymbol(sums.normal),
					toPay50: formatCurrencyWithoutSymbol(sums.overtime50),
					toPay100: formatCurrencyWithoutSymbol(sums.overtime100),
				},
			};
		});
	};

	const handleToPayChange = (
		userId: string,
		field: 'toPayNormal' | 'toPay50' | 'toPay100',
		value: string
	) => {
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			return { ...prev, [userId]: { ...prev[userId], [field]: formatNumber(value) } };
		});
	};

	const handleAdjustmentChange = (userId: string, value: string) => {
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			return {
				...prev,
				[userId]: { ...prev[userId], adjustmentPercent: sanitizeAdjustmentInput(value) },
			};
		});
	};

	const handleDescriptionChange = (userId: string, value: string) => {
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			return { ...prev, [userId]: { ...prev[userId], description: value } };
		});
	};

	const handleResetEmployee = (userId: string) => {
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			const employee = prev[userId];
			const resetPairs = employee.pairs.map((pair) =>
				recomputePairState(
					{ ...pair, inTime: pair.originalInTime, outTime: pair.originalOutTime ?? '' },
					schedules,
					holidayDates
				)
			);
			return {
				...prev,
				[userId]: {
					...employee,
					pairs: resetPairs,
					toPayNormal: formatCurrencyWithoutSymbol(employee.calculatedHours.normal),
					toPay50: formatCurrencyWithoutSymbol(employee.calculatedHours.overtime50),
					toPay100: formatCurrencyWithoutSymbol(employee.calculatedHours.overtime100),
				},
			};
		});
	};

	// Shared holiday list change: recalculates every employee's "Calculadas" (from their original
	// punches) and re-splits every pair's (possibly edited) in/out times against the new list.
	const updateHolidays = (nextHolidayDates: Set<string>) => {
		setHolidayDates(nextHolidayDates);
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			const next: EmployeeCalcMap = {};
			for (const [userId, employee] of Object.entries(prev)) {
				next[userId] = recalculateEmployeeForHolidays(employee, schedules, nextHolidayDates);
			}
			return next;
		});
	};

	// Returns whether `date` was consumed (added, or already present) so the caller can clear its
	// input; an invalid date returns false and leaves the input untouched.
	const handleAddHoliday = (date: string): boolean => {
		const yearNum = Number(year);
		const monthNum = Number(month);
		if (!date || !isDateInMonth(date, yearNum, monthNum)) return false;
		if (holidayDates.has(date)) return true;
		const next = new Set(holidayDates);
		next.add(date);
		updateHolidays(next);
		return true;
	};

	const handleRemoveHoliday = (date: string) => {
		if (!holidayDates.has(date)) return;
		const next = new Set(holidayDates);
		next.delete(date);
		updateHolidays(next);
	};

	const handlePairHolidayToggle = (dateOnly: string) => {
		updateHolidays(toggleHoliday(holidayDates, dateOnly));
	};

	const handleLiquidate = async () => {
		setLoading(true);
		try {
			if (hourlyRate === null || parseArsToNumber(hourlyRate) < 0) {
				toast({
					title: 'Error de validación',
					description: 'El pago por hora debe ser un número válido y no negativo',
					variant: 'destructive',
				});
				return;
			}

			if (rate50 === null || parseArsToNumber(rate50) < 0) {
				toast({
					title: 'Error de validación',
					description: 'El pago por hora al 50% debe ser un número válido y no negativo',
					variant: 'destructive',
				});
				return;
			}

			if (rate100 === null || parseArsToNumber(rate100) < 0) {
				toast({
					title: 'Error de validación',
					description: 'El pago por hora al 100% debe ser un número válido y no negativo',
					variant: 'destructive',
				});
				return;
			}

			const [yearNum, monthNum] = [Number(year), Number(month)];

			let employeeMap: EmployeeCalcMap;
			let holidaySetToSave: Set<string>;
			if (calculatedHours) {
				// Defense in depth: calculatedHours is cleared on period/employee change, but double-check
				// it was actually computed for what's currently selected before saving it.
				const calculatedFor = calculatedForRef.current;
				const matchesCurrentSelection =
					calculatedFor !== null &&
					calculatedFor.year === year &&
					calculatedFor.month === month &&
					calculatedFor.selectedUserId === selectedUserId;
				if (!matchesCurrentSelection) {
					toast({
						title: 'Error',
						description:
							'El período o el empleado cambiaron después de calcular las horas; volvé a calcular antes de liquidar.',
						variant: 'destructive',
					});
					return;
				}
				employeeMap = { ...calculatedHours };
				holidaySetToSave = holidayDates;
			} else {
				const fetchResult = await fetchAndComputeHours();
				if (!fetchResult) {
					return;
				}
				employeeMap = { ...fetchResult.employees };
				holidaySetToSave = fetchResult.holidaySet;
			}

			const holidaysToSave = normalizeHolidayList(
				filterHolidaysByMonth(Array.from(holidaySetToSave), yearNum, monthNum)
			);

			if (Object.keys(employeeMap).length === 0) {
				const usersToSeed =
					selectedUserId === 'all'
						? users.filter((user) => user.role !== 'QR')
						: users.filter((user) => user.uid_user === selectedUserId);

				usersToSeed.forEach((user) => {
					employeeMap[user.uid_user] = {
						userId: user.uid_user,
						name:
							user.name && user.last_name
								? `${user.name} ${user.last_name}`
								: user.username || 'Desconocido',
						pairs: [],
						originalEntries: [],
						calculatedHours: { normal: 0, overtime50: 0, overtime100: 0 },
						toPayNormal: formatCurrencyWithoutSymbol(0),
						toPay50: formatCurrencyWithoutSymbol(0),
						toPay100: formatCurrencyWithoutSymbol(0),
						adjustmentPercent: '',
						description: '',
						hasExistingSettlement: false,
					};
				});
			}

			const rates: SettlementRates = {
				normal: parseArsToNumber(hourlyRate),
				rate50: parseArsToNumber(rate50),
				rate100: parseArsToNumber(rate100),
			};

			const inputs: MonthlySettlementInput[] = [];
			for (const employee of Object.values(employeeMap)) {
				const toPayNormal = parseArsToNumber(employee.toPayNormal);
				const toPay50 = parseArsToNumber(employee.toPay50);
				const toPay100 = parseArsToNumber(employee.toPay100);

				if (toPayNormal < 0 || toPay50 < 0 || toPay100 < 0) {
					toast({
						title: 'Error de validación',
						description: `Las horas a liquidar de ${employee.name} deben ser números válidos y no negativos`,
						variant: 'destructive',
					});
					return;
				}

				const adjustmentPercent = parseAdjustmentPercent(employee.adjustmentPercent);
				if (adjustmentPercent === null) {
					toast({
						title: 'Error de validación',
						description: `El ajuste (%) de ${employee.name} debe ser un número válido mayor o igual a -100`,
						variant: 'destructive',
					});
					return;
				}

				let amount: number;
				try {
					const result = calculateSettlementAmount({
						hours: { normal: toPayNormal, overtime50: toPay50, overtime100: toPay100 },
						rates,
						adjustmentPercent,
					});
					amount = result.finalAmount;
				} catch (error) {
					toast({
						title: 'Error de validación',
						description:
							translateError(error) || `No se pudo calcular el monto de ${employee.name}`,
						variant: 'destructive',
					});
					return;
				}

				inputs.push({
					user_id: employee.userId,
					year: yearNum,
					month: monthNum,
					amount,
					number_hours: toPayNormal,
					number_hours_50: toPay50,
					number_hours_100: toPay100,
					price_hour: rates.normal,
					price_hour_50: rates.rate50,
					price_hour_100: rates.rate100,
					holidays: holidaysToSave,
					description: employee.description.trim() || null,
					calculated_number_hours: employee.calculatedHours.normal,
					calculated_number_hours_50: employee.calculatedHours.overtime50,
					calculated_number_hours_100: employee.calculatedHours.overtime100,
					adjustment_percent: adjustmentPercent,
				});
			}

			const { error: upsertError } = await upsertMonthlySettlement(inputs);
			if (upsertError) throw upsertError;

			toast({
				title: 'Liquidación',
				description: 'Liquidación generada correctamente',
			});

			onLiquidated();
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'Error al generar liquidación',
				variant: 'destructive',
			});
		} finally {
			setLoading(false);
		}
	};

	const currentRates: SettlementRates = {
		normal: parseArsToNumber(hourlyRate || '0'),
		rate50: parseArsToNumber(rate50 || '0'),
		rate100: parseArsToNumber(rate100 || '0'),
	};
	const monthRange = getMonthDateRange(Number(year), Number(month));

	const employeesList: EmployeeCalc[] = calculatedHours ? Object.values(calculatedHours) : [];
	const allEmployeesExpanded =
		selectedUserId === 'all' &&
		employeesList.length > 0 &&
		employeesList.every((employee) => expandedUserIds.has(employee.userId));

	return (
		<div className="space-y-4 py-4">
			<div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
				<div className="space-y-4">
					<PeriodFilters
						users={users}
						selectedUserId={selectedUserId}
						year={year}
						month={month}
						disabled={calculating || loading}
						onUserChange={setSelectedUserId}
						onYearChange={setYear}
						onMonthChange={setMonth}
					/>
					<RatesInputs
						hourlyRate={hourlyRate}
						rate50={rate50}
						rate100={rate100}
						loadingRates={loadingRates}
						onHourlyRateChange={setHourlyRate}
						onRate50Change={setRate50}
						onRate100Change={setRate100}
					/>
					{!calculatedHours && (
						<Button
							onClick={handleCalculateHours}
							disabled={calculating || loading}
							variant="outline"
							className="w-full"
						>
							{calculating ? 'Calculando horas...' : 'Calcular horas trabajadas'}
						</Button>
					)}
					{calculatedHours && employeesList.some((employee) => employee.hasExistingSettlement) && (
						<div className="rounded-md bg-blue-50 p-2 text-xs text-blue-800">
							Ya existe una liquidación para este período en al menos un empleado. Las horas, el
							ajuste y la descripción guardadas se precargaron abajo; al liquidar nuevamente se
							sobrescribirán.
						</div>
					)}
					{calculatedHours && (
						<HolidaysBlock
							holidayWarning={holidayWarning}
							holidayDates={holidayDates}
							monthRange={monthRange}
							onAddHoliday={handleAddHoliday}
							onRemoveHoliday={handleRemoveHoliday}
						/>
					)}
					{calculatedHours && employeesList.length > 0 && (
						<div className="space-y-3">
							{employeesList.map((employee) => (
								<EmployeeCard
									key={employee.userId}
									employee={employee}
									rates={currentRates}
									onToPayChange={handleToPayChange}
									onAdjustmentChange={handleAdjustmentChange}
									onDescriptionChange={handleDescriptionChange}
									onReset={handleResetEmployee}
								/>
							))}
						</div>
					)}
				</div>

				{calculatedHours && employeesList.length > 0 && (
					<AttendancesColumn
						employeesList={employeesList}
						selectedUserId={selectedUserId}
						expandedUserIds={expandedUserIds}
						allEmployeesExpanded={allEmployeesExpanded}
						onToggleExpanded={toggleExpanded}
						onToggleExpandAll={toggleExpandAll}
						holidayDates={holidayDates}
						rates={currentRates}
						onPairTimeChange={handlePairTimeChange}
						onPairHolidayToggle={handlePairHolidayToggle}
					/>
				)}
			</div>
			{calculatedHours && employeesList.length > 0 && (
				<p className="text-xs text-gray-400 text-center">
					Los montos se actualizan al modificar las tasas
				</p>
			)}
			{calculatedHours && employeesList.length === 0 && (
				<div className="py-2 text-center text-sm text-gray-500">
					No hay horas para calcular en el período seleccionado
				</div>
			)}
			{calculatedHours && (
				<Button onClick={handleLiquidate} disabled={loading} className="w-full">
					{loading ? 'Liquidando...' : 'Liquidar'}
				</Button>
			)}
		</div>
	);
}
