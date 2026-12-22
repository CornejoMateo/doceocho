'use client';

import { useState, useEffect } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/use-toast';
import {
	formatCurrency,
	formatCurrencyWithoutSymbol,
	formatNumber,
	parseArsToNumber,
} from '@/utils/formats-money';
import { getAttendanceSettings } from '@/lib/attendance/attendance-settings';
import { getAttendanceEntriesForMonth } from '@/lib/attendance/attendance-entries';
import { getSchedules, type AttendanceSchedule } from '@/lib/attendance/attendance-schedules';
import {
	calculateHours,
	calculateHourPairs,
	recalculatePairHours,
	type HoursEntryWithMeta,
	type HourPair,
} from '@/lib/attendance/attendance-hours';
import {
	toArgentinaDateOnly,
	toArgentinaTimeOnly,
	combineArgentinaDateTime,
} from '@/helpers/attendance/schedule-split';
import {
	upsertMonthlySettlement,
	getMonthlySettlementsByMonth,
	type MonthlySettlementInput,
	type MonthlySettlement,
} from '@/lib/attendance/settlements';
import { translateError } from '@/lib/error-translator';
import { MONTHS } from '@/constants/attendance/settlements';
import { User } from '@/lib/users/users';
import { Spinner } from '@/components/ui/spinner';

interface LiquidarTabProps {
	users: User[];
	onLiquidated: () => void;
}

interface PairState {
	key: string;
	inEntryId: number;
	outEntryId: number | null;
	dateOnly: string;
	outDateOnly: string;
	originalInTime: string;
	originalOutTime: string | null;
	inTime: string;
	outTime: string;
	regular: number;
	overtime: number;
}

interface EmployeeCalc {
	userId: string;
	name: string;
	pairs: PairState[];
	calculatedRegular: number;
	calculatedOvertime: number;
	toPayRegular: string;
	toPayOvertime: string;
	description: string;
	hasExistingSettlement: boolean;
}

type EmployeeCalcMap = { [userId: string]: EmployeeCalc };

const HOURS_DIFF_EPSILON = 0.01;

function toPairState(pair: HourPair): PairState {
	const inDate = new Date(pair.inEntry.entry_time);
	const outDate = pair.outEntry ? new Date(pair.outEntry.entry_time) : null;
	const inTime = toArgentinaTimeOnly(inDate);
	const outTime = outDate ? toArgentinaTimeOnly(outDate) : '';

	return {
		key: `${pair.inEntry.id}`,
		inEntryId: pair.inEntry.id,
		outEntryId: pair.outEntry?.id ?? null,
		dateOnly: toArgentinaDateOnly(inDate),
		outDateOnly: outDate ? toArgentinaDateOnly(outDate) : toArgentinaDateOnly(inDate),
		originalInTime: inTime,
		originalOutTime: outDate ? outTime : null,
		inTime,
		outTime,
		regular: pair.regular,
		overtime: pair.overtime,
	};
}

function recomputePairState(pair: PairState, schedules: AttendanceSchedule[]): PairState {
	if (!pair.outTime) {
		return { ...pair, regular: 0, overtime: 0 };
	}
	const inDate = combineArgentinaDateTime(pair.dateOnly, pair.inTime);
	const outDate = combineArgentinaDateTime(pair.outDateOnly, pair.outTime);
	const { regular, overtime } = recalculatePairHours(inDate, outDate, schedules);
	return { ...pair, regular, overtime };
}

function sumPairs(pairs: PairState[]): { regular: number; overtime: number } {
	return pairs.reduce(
		(acc, pair) => ({
			regular: acc.regular + pair.regular,
			overtime: acc.overtime + pair.overtime,
		}),
		{ regular: 0, overtime: 0 }
	);
}

function buildEmployeeCalcs(
	entries: any[],
	schedules: AttendanceSchedule[],
	existingByUser: Record<string, MonthlySettlement>,
	users: User[],
	selectedUserId: string
): EmployeeCalcMap {
	const byUser: { [userId: string]: { name: string; entries: HoursEntryWithMeta[] } } = {};

	entries.forEach((entry: any) => {
		const userId = entry.attendance.user_id;
		const userName =
			entry.attendance.users?.name && entry.attendance.users?.last_name
				? `${entry.attendance.users.name} ${entry.attendance.users.last_name}`
				: entry.attendance.users?.username || 'Desconocido';

		if (!byUser[userId]) byUser[userId] = { name: userName, entries: [] };
		byUser[userId].entries.push({
			id: entry.id,
			type: entry.type,
			entry_time: entry.entry_time,
			description: entry.description ?? null,
		});
	});

	const result: EmployeeCalcMap = {};
	for (const [userId, { name, entries: userEntries }] of Object.entries(byUser)) {
		const { regular, overtime } = calculateHours(userEntries, schedules);
		const pairs = calculateHourPairs(userEntries, schedules).map(toPairState);
		const existing = existingByUser[userId];
		result[userId] = {
			userId,
			name,
			pairs,
			calculatedRegular: regular,
			calculatedOvertime: overtime,
			toPayRegular: formatCurrencyWithoutSymbol(existing ? existing.number_hours : regular),
			toPayOvertime: formatCurrencyWithoutSymbol(
				existing ? existing.number_overtime_hours : overtime
			),
			description: existing?.description ?? '',
			hasExistingSettlement: !!existing,
		};
	}

	// Include users with a saved settlement but no punches this period, so it isn't lost on re-liquidation.
	for (const [userId, existing] of Object.entries(existingByUser)) {
		if (result[userId]) continue;
		if (selectedUserId !== 'all' && selectedUserId !== userId) continue;
		const user = users.find((u) => u.uid_user === userId);
		if (user?.role === 'QR') continue;
		const name =
			user?.name && user?.last_name
				? `${user.name} ${user.last_name}`
				: user?.username || 'Desconocido';
		result[userId] = {
			userId,
			name,
			pairs: [],
			calculatedRegular: 0,
			calculatedOvertime: 0,
			toPayRegular: formatCurrencyWithoutSymbol(existing.number_hours),
			toPayOvertime: formatCurrencyWithoutSymbol(existing.number_overtime_hours),
			description: existing.description ?? '',
			hasExistingSettlement: true,
		};
	}

	return result;
}

const currentYear = new Date().getFullYear();
const years = Array.from({ length: 5 }, (_, i) => (currentYear - i).toString());

export function LiquidarTab({ users, onLiquidated }: LiquidarTabProps) {
	const [year, setYear] = useState(new Date().getFullYear().toString());
	const [month, setMonth] = useState(new Date().getMonth().toString());
	const [hourlyRate, setHourlyRate] = useState<string | null>(null);
	const [overtimeRate, setOvertimeRate] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [loadingRates, setLoadingRates] = useState(true);
	const [selectedUserId, setSelectedUserId] = useState<string>('all');
	const [calculating, setCalculating] = useState(false);
	const [calculatedHours, setCalculatedHours] = useState<EmployeeCalcMap | null>(null);
	const [schedules, setSchedules] = useState<AttendanceSchedule[]>([]);
	const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

	useEffect(() => {
		setYear(new Date().getFullYear().toString());
		setMonth(new Date().getMonth().toString());
		setSelectedUserId('all');
		setCalculatedHours(null);
	}, []);

	useEffect(() => {
		setCalculatedHours(null);
		setExpandedUserId(null);
	}, [selectedUserId, year, month]);

	useEffect(() => {
		loadSettings();
	}, []);

	const loadSettings = async () => {
		setLoadingRates(true);
		try {
			const { data: settings } = await getAttendanceSettings();
			if (settings) {
				if (settings.price_hour) setHourlyRate(formatCurrencyWithoutSymbol(settings.price_hour));
				if (settings.price_hour_overtime)
					setOvertimeRate(formatCurrencyWithoutSymbol(settings.price_hour_overtime));
			}
		} finally {
			setLoadingRates(false);
		}
	};

	const fetchAndComputeHours = async (): Promise<EmployeeCalcMap | null> => {
		const [yearNum, monthNum] = [Number(year), Number(month)];
		const [
			{ data: attendanceData, error: attendanceError },
			{ data: schedulesData, error: schedulesError },
			{ data: existingSettlements, error: settlementsError },
		] = await Promise.all([
			getAttendanceEntriesForMonth(yearNum, monthNum),
			getSchedules(),
			getMonthlySettlementsByMonth(yearNum, monthNum),
		]);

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

		const filteredAttendanceData =
			selectedUserId === 'all'
				? attendanceData
				: attendanceData?.filter((entry: any) => entry.attendance.user_id === selectedUserId);

		const existingByUser: Record<string, MonthlySettlement> = {};
		(existingSettlements || []).forEach((settlement) => {
			existingByUser[settlement.user_id] = settlement;
		});

		setSchedules(schedulesData || []);
		return buildEmployeeCalcs(
			filteredAttendanceData || [],
			schedulesData || [],
			existingByUser,
			users,
			selectedUserId
		);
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

			const hours = await fetchAndComputeHours();
			if (hours) {
				setCalculatedHours(hours);
			}
		} finally {
			setCalculating(false);
		}
	};

	const toggleExpanded = (userId: string) => {
		setExpandedUserId((prev) => (prev === userId ? null : userId));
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
				pair.key === pairKey ? recomputePairState({ ...pair, [field]: value }, schedules) : pair
			);
			const sums = sumPairs(updatedPairs);
			return {
				...prev,
				[userId]: {
					...employee,
					pairs: updatedPairs,
					toPayRegular: formatCurrencyWithoutSymbol(sums.regular),
					toPayOvertime: formatCurrencyWithoutSymbol(sums.overtime),
				},
			};
		});
	};

	const handleToPayChange = (
		userId: string,
		field: 'toPayRegular' | 'toPayOvertime',
		value: string
	) => {
		setCalculatedHours((prev) => {
			if (!prev) return prev;
			return { ...prev, [userId]: { ...prev[userId], [field]: formatNumber(value) } };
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
					schedules
				)
			);
			return {
				...prev,
				[userId]: {
					...employee,
					pairs: resetPairs,
					toPayRegular: formatCurrencyWithoutSymbol(employee.calculatedRegular),
					toPayOvertime: formatCurrencyWithoutSymbol(employee.calculatedOvertime),
				},
			};
		});
	};

	const isEmployeeAdjusted = (employee: EmployeeCalc): boolean => {
		const toPayRegular = parseArsToNumber(employee.toPayRegular);
		const toPayOvertime = parseArsToNumber(employee.toPayOvertime);
		return (
			Math.abs(toPayRegular - employee.calculatedRegular) > HOURS_DIFF_EPSILON ||
			Math.abs(toPayOvertime - employee.calculatedOvertime) > HOURS_DIFF_EPSILON
		);
	};

	const employeeAmount = (employee: EmployeeCalc): number => {
		const toPayRegular = parseArsToNumber(employee.toPayRegular);
		const toPayOvertime = parseArsToNumber(employee.toPayOvertime);
		return (
			toPayRegular * parseArsToNumber(hourlyRate || '1') +
			toPayOvertime * parseArsToNumber(overtimeRate || '1')
		);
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
				setLoading(false);
				return;
			}

			if (overtimeRate === null || parseArsToNumber(overtimeRate) < 0) {
				toast({
					title: 'Error de validación',
					description: 'El pago por hora extra debe ser un número válido y no negativo',
					variant: 'destructive',
				});
				setLoading(false);
				return;
			}

			const [yearNum, monthNum] = [Number(year), Number(month)];

			const computedHours = calculatedHours ?? (await fetchAndComputeHours());
			if (!computedHours) {
				setLoading(false);
				return;
			}

			const employeeMap: EmployeeCalcMap = { ...computedHours };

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
						calculatedRegular: 0,
						calculatedOvertime: 0,
						toPayRegular: formatCurrencyWithoutSymbol(0),
						toPayOvertime: formatCurrencyWithoutSymbol(0),
						description: '',
						hasExistingSettlement: false,
					};
				});
			}

			const inputs: MonthlySettlementInput[] = [];
			for (const employee of Object.values(employeeMap)) {
				const toPayRegular = parseArsToNumber(employee.toPayRegular);
				const toPayOvertime = parseArsToNumber(employee.toPayOvertime);

				if (toPayRegular < 0) {
					toast({
						title: 'Error de validación',
						description: `Las horas normales a liquidar de ${employee.name} deben ser un número válido y no negativo`,
						variant: 'destructive',
					});
					setLoading(false);
					return;
				}

				if (toPayOvertime < 0) {
					toast({
						title: 'Error de validación',
						description: `Las horas extra a liquidar de ${employee.name} deben ser un número válido y no negativo`,
						variant: 'destructive',
					});
					setLoading(false);
					return;
				}

				const amount =
					toPayRegular * parseArsToNumber(hourlyRate) +
					toPayOvertime * parseArsToNumber(overtimeRate);

				inputs.push({
					user_id: employee.userId,
					year: yearNum,
					month: monthNum,
					amount,
					number_hours: toPayRegular,
					number_overtime_hours: toPayOvertime,
					price_hour: parseArsToNumber(hourlyRate),
					price_overtime_hour: parseArsToNumber(overtimeRate),
					description: employee.description.trim() || null,
					calculated_number_hours: employee.calculatedRegular,
					calculated_number_overtime_hours: employee.calculatedOvertime,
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

	return (
		<div className="space-y-4 py-4">
			<div className="space-y-2">
				<Label htmlFor="user-select">Empleado</Label>
				<Select value={selectedUserId} onValueChange={setSelectedUserId}>
					<SelectTrigger id="user-select">
						<SelectValue placeholder="Selecciona empleado" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">Todos los empleados</SelectItem>
						{users
							.filter((user) => user.role !== 'QR')
							.map((user) => (
								<SelectItem key={user.uid_user} value={user.uid_user}>
									{user.name && user.last_name ? `${user.name} ${user.last_name}` : user.username}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
			</div>
			<div className="grid grid-cols-2 gap-4">
				<div className="space-y-2">
					<Label htmlFor="year">Año</Label>
					<Select value={year} onValueChange={setYear}>
						<SelectTrigger id="year">
							<SelectValue placeholder="Selecciona año" />
						</SelectTrigger>
						<SelectContent>
							{years.map((y) => (
								<SelectItem key={y} value={y}>
									{y}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="space-y-2">
					<Label htmlFor="month">Mes</Label>
					<Select value={month} onValueChange={setMonth}>
						<SelectTrigger id="month">
							<SelectValue placeholder="Selecciona mes" />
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
			<div className="grid grid-cols-2 gap-4">
				<div className="space-y-2">
					<Label htmlFor="hourly-rate">Pago por hora</Label>
					<div className="relative">
						<Input
							id="hourly-rate"
							type="text"
							value={hourlyRate !== null ? hourlyRate : ''}
							onChange={(e) => setHourlyRate(formatNumber(e.target.value))}
							disabled={loadingRates}
							className="pr-10"
						/>
						{loadingRates && (
							<Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
						)}
					</div>
				</div>
				<div className="space-y-2">
					<Label htmlFor="overtime-rate">Pago por hora extra</Label>
					<div className="relative">
						<Input
							id="overtime-rate"
							type="text"
							value={overtimeRate !== null ? overtimeRate : ''}
							onChange={(e) => setOvertimeRate(formatNumber(e.target.value))}
							disabled={loadingRates}
							className="pr-10"
						/>
						{loadingRates && (
							<Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
						)}
					</div>
				</div>
			</div>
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
			{calculatedHours &&
				Object.values(calculatedHours).some((employee) => employee.hasExistingSettlement) && (
					<div className="rounded-md bg-blue-50 p-2 text-xs text-blue-800">
						Ya existe una liquidación para este período en al menos un empleado. Las horas y la
						descripción guardadas se precargaron abajo; al liquidar nuevamente se sobrescribirán.
					</div>
				)}
			{calculatedHours && Object.keys(calculatedHours).length > 0 && (
				<div className="space-y-3 overflow-y-auto max-h-[12rem]">
					{Object.values(calculatedHours).map((employee) => {
						const expanded = expandedUserId === employee.userId;
						const adjusted = isEmployeeAdjusted(employee);

						return (
							<div key={employee.userId} className="rounded-lg border p-3 space-y-3">
								<div className="flex items-start gap-2">
									<button
										type="button"
										onClick={() => toggleExpanded(employee.userId)}
										aria-expanded={expanded}
										aria-label={expanded ? 'Ocultar fichajes' : 'Mostrar fichajes'}
										className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
									>
										{expanded ? (
											<ChevronDown className="h-4 w-4" />
										) : (
											<ChevronRight className="h-4 w-4" />
										)}
									</button>
									<div className="min-w-0 flex-1 space-y-1">
										<div className="flex items-center justify-between gap-2">
											<div className="flex items-center gap-2">
												<div className="font-medium">{employee.name}</div>
												{employee.hasExistingSettlement && (
													<span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
														Liquidación existente
													</span>
												)}
											</div>
											<div className="font-semibold">
												{formatCurrency(employeeAmount(employee))}
											</div>
										</div>
										<div className="text-xs text-gray-500">
											Calculadas: {employee.calculatedRegular.toFixed(2)}h normales ·{' '}
											{employee.calculatedOvertime.toFixed(2)}h extras
										</div>
									</div>
								</div>

								<div className="grid grid-cols-2 gap-3 pl-8">
									<div className="space-y-1">
										<Label htmlFor={`to-pay-regular-${employee.userId}`} className="text-xs">
											Horas normales a liquidar
										</Label>
										<Input
											id={`to-pay-regular-${employee.userId}`}
											type="text"
											inputMode="decimal"
											value={employee.toPayRegular}
											onChange={(e) =>
												handleToPayChange(employee.userId, 'toPayRegular', e.target.value)
											}
										/>
									</div>
									<div className="space-y-1">
										<Label htmlFor={`to-pay-overtime-${employee.userId}`} className="text-xs">
											Horas extra a liquidar
										</Label>
										<Input
											id={`to-pay-overtime-${employee.userId}`}
											type="text"
											inputMode="decimal"
											value={employee.toPayOvertime}
											onChange={(e) =>
												handleToPayChange(employee.userId, 'toPayOvertime', e.target.value)
											}
										/>
									</div>
								</div>

								{adjusted && (
									<div className="ml-8 rounded-md bg-amber-50 p-2 text-xs text-amber-800">
										Las horas a liquidar difieren de las calculadas. Para mantener la consistencia,
										es recomendable corregir también el fichaje correspondiente en el historial de
										fichajes.
									</div>
								)}

								<div className="pl-8">
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() => handleResetEmployee(employee.userId)}
										disabled={!adjusted}
									>
										Restablecer
									</Button>
								</div>

								<div className="space-y-1 pl-8">
									<Label htmlFor={`description-${employee.userId}`} className="text-xs">
										Descripción (opcional)
									</Label>
									<Textarea
										id={`description-${employee.userId}`}
										value={employee.description}
										onChange={(e) => handleDescriptionChange(employee.userId, e.target.value)}
										placeholder="Observaciones de la liquidación"
										rows={2}
									/>
								</div>

								{expanded && (
									<div className="ml-8 space-y-2 border-t pt-2">
										{employee.pairs.length === 0 ? (
											<p className="text-xs text-gray-500">No hay fichajes en el período</p>
										) : (
											employee.pairs.map((pair) => (
												<div key={pair.key} className="flex flex-wrap items-center gap-2 text-xs">
													<span className="text-gray-500">{pair.dateOnly}</span>
													<Input
														type="time"
														value={pair.inTime}
														onChange={(e) =>
															handlePairTimeChange(
																employee.userId,
																pair.key,
																'inTime',
																e.target.value
															)
														}
														className="h-7 w-24 px-1"
													/>
													<span>→</span>
													<Input
														type="time"
														value={pair.outTime}
														onChange={(e) =>
															handlePairTimeChange(
																employee.userId,
																pair.key,
																'outTime',
																e.target.value
															)
														}
														className="h-7 w-24 px-1"
													/>
													{!pair.outEntryId && (
														<span className="text-amber-600">
															{pair.outTime ? 'Salida sin registrar (estimada)' : 'Fichaje abierto'}
														</span>
													)}
													<span className="text-gray-500">
														{pair.regular.toFixed(2)}h normales · {pair.overtime.toFixed(2)}h extras
													</span>
												</div>
											))
										)}
									</div>
								)}
							</div>
						);
					})}
				</div>
			)}
			{calculatedHours && Object.keys(calculatedHours).length > 0 && (
				<p className="text-xs text-gray-400 text-center">
					Los montos se actualizan al modificar las tasas
				</p>
			)}
			{calculatedHours && Object.keys(calculatedHours).length === 0 && (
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
