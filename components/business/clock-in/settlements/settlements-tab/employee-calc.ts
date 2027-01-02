import { formatCurrencyWithoutSymbol, parseArsToNumber } from '@/utils/formats-money';
import {
	calculateHours,
	calculateHourPairs,
	recalculatePairHours,
	calculateSettlementAmount,
	type HoursEntryWithMeta,
	type HourPair,
	type HoursBreakdown,
	type SettlementRates,
	type SettlementAmountResult,
} from '@/lib/attendance/attendance-hours';
import type { AttendanceSchedule } from '@/lib/attendance/attendance-schedules';
import {
	toArgentinaDateOnly,
	toArgentinaTimeOnly,
	combineArgentinaDateTime,
} from '@/helpers/attendance/schedule-split';
import {
	parseAdjustmentPercent,
	formatAdjustmentPercent,
} from '@/helpers/attendance/adjustment-percent';
import type { MonthlySettlement } from '@/lib/attendance/settlements';
import type { AttendanceRateGroup } from '@/lib/attendance/attendance-rate-groups';
import type { User } from '@/lib/users/users';

export interface PairState extends HoursBreakdown {
	key: string;
	inEntryId: number;
	outEntryId: number | null;
	dateOnly: string;
	outDateOnly: string;
	originalInTime: string;
	originalOutTime: string | null;
	// Full-precision (with seconds) original instants, used to recompute hours without rounding
	// to the minute as long as the corresponding field hasn't been hand-edited.
	originalInEntryTime: string;
	originalOutEntryTime: string | null;
	inTime: string;
	outTime: string;
	inDescription: string | null;
	outDescription: string | null;
}

export interface EmployeeCalc {
	userId: string;
	name: string;
	pairs: PairState[];
	// Raw punches as fetched, used to recompute `calculatedHours` when the holiday list changes.
	originalEntries: HoursEntryWithMeta[];
	calculatedHours: HoursBreakdown;
	toPayNormal: string;
	toPay50: string;
	toPay100: string;
	adjustmentPercent: string;
	description: string;
	hasExistingSettlement: boolean;
	rateGroupId: number | null;
	rateGroupName: string;
	priceHour: string;
	priceHour50: string;
	priceHour100: string;
}

export type EmployeeCalcMap = { [userId: string]: EmployeeCalc };

export const HOURS_DIFF_EPSILON = 0.01;

export function toPairState(pair: HourPair): PairState {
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
		originalInEntryTime: pair.inEntry.entry_time,
		originalOutEntryTime: outDate ? pair.outEntry!.entry_time : null,
		inTime,
		outTime,
		inDescription: pair.inEntry.description ?? null,
		outDescription: pair.outEntry?.description ?? null,
		normal: pair.normal,
		overtime50: pair.overtime50,
		overtime100: pair.overtime100,
	};
}

// Label shown instead of a real exit time when the pair has no matching "out" punch (mirrors the
// on-screen warning next to the time inputs); null when the exit is a real, recorded punch.
export function openPairExitLabel(pair: PairState): string | null {
	if (pair.outEntryId) return null;
	return pair.outTime ? 'Salida sin registrar (estimada)' : 'Fichaje abierto';
}

export function recomputePairState(
	pair: PairState,
	schedules: AttendanceSchedule[],
	holidayDates: Set<string>
): PairState {
	if (!pair.outTime) {
		return { ...pair, normal: 0, overtime50: 0, overtime100: 0 };
	}
	// Unedited fields keep the original (sub-minute) instant instead of rounding through 'HH:mm'.
	const inDate =
		pair.inTime === pair.originalInTime
			? new Date(pair.originalInEntryTime)
			: combineArgentinaDateTime(pair.dateOnly, pair.inTime);
	const outDate =
		pair.outTime === pair.originalOutTime && pair.originalOutEntryTime
			? new Date(pair.originalOutEntryTime)
			: combineArgentinaDateTime(pair.outDateOnly, pair.outTime);
	const breakdown = recalculatePairHours(inDate, outDate, schedules, holidayDates);
	return { ...pair, ...breakdown };
}

export function sumPairs(pairs: PairState[]): HoursBreakdown {
	return pairs.reduce(
		(acc, pair) => ({
			normal: acc.normal + pair.normal,
			overtime50: acc.overtime50 + pair.overtime50,
			overtime100: acc.overtime100 + pair.overtime100,
		}),
		{ normal: 0, overtime50: 0, overtime100: 0 }
	);
}
export function recalculateEmployeeForHolidays(
	employee: EmployeeCalc,
	schedules: AttendanceSchedule[],
	holidayDates: Set<string>
): EmployeeCalc {
	// No punches to recompute from (saved settlement only, or seeded at zero): leave it untouched,
	// otherwise "toPay* = sum of pairs" would wipe its preloaded/manual totals to zero.
	if (employee.pairs.length === 0) return employee;
	const calculatedHours = calculateHours(employee.originalEntries, schedules, holidayDates);
	const pairs = employee.pairs.map((pair) => recomputePairState(pair, schedules, holidayDates));
	const sums = sumPairs(pairs);
	return {
		...employee,
		calculatedHours,
		pairs,
		toPayNormal: formatCurrencyWithoutSymbol(sums.normal),
		toPay50: formatCurrencyWithoutSymbol(sums.overtime50),
		toPay100: formatCurrencyWithoutSymbol(sums.overtime100),
	};
}

// This employee's own (possibly hand-edited) rates, parsed from its price fields.
export function employeeRates(employee: EmployeeCalc): SettlementRates {
	return {
		normal: parseArsToNumber(employee.priceHour),
		rate50: parseArsToNumber(employee.priceHour50),
		rate100: parseArsToNumber(employee.priceHour100),
	};
}

// Resolves the amount to display for an employee from its current (possibly edited) hours,
// its own rates, and its adjustment % input. An unparseable adjustment previews as 0% -
// liquidation itself is blocked separately via parseAdjustmentPercent in handleLiquidate.
export function computeEmployeeAmount(
	employee: EmployeeCalc
): SettlementAmountResult & { adjustmentPercent: number } {
	const parsedAdjustment = parseAdjustmentPercent(employee.adjustmentPercent);
	const adjustmentPercent = parsedAdjustment ?? 0;
	const hours: HoursBreakdown = {
		normal: parseArsToNumber(employee.toPayNormal),
		overtime50: parseArsToNumber(employee.toPay50),
		overtime100: parseArsToNumber(employee.toPay100),
	};
	try {
		const result = calculateSettlementAmount({
			hours,
			rates: employeeRates(employee),
			adjustmentPercent,
		});
		return { ...result, adjustmentPercent };
	} catch {
		return { baseAmount: 0, finalAmount: 0, adjustmentPercent };
	}
}

export function isEmployeeAdjusted(employee: EmployeeCalc): boolean {
	const toPayNormal = parseArsToNumber(employee.toPayNormal);
	const toPay50 = parseArsToNumber(employee.toPay50);
	const toPay100 = parseArsToNumber(employee.toPay100);
	return (
		Math.abs(toPayNormal - employee.calculatedHours.normal) > HOURS_DIFF_EPSILON ||
		Math.abs(toPay50 - employee.calculatedHours.overtime50) > HOURS_DIFF_EPSILON ||
		Math.abs(toPay100 - employee.calculatedHours.overtime100) > HOURS_DIFF_EPSILON
	);
}

// Preselects the saved settlement's group if it still exists, otherwise the first group
// (lowest id, since listRateGroups orders ascending by id); null when there are no groups at all.
export function resolveRateGroupForEmployee(
	existing: MonthlySettlement | undefined,
	groups: AttendanceRateGroup[]
): AttendanceRateGroup | null {
	if (groups.length === 0) return null;
	const savedGroupId = existing?.rate_group_id ?? null;
	const matched = savedGroupId != null ? groups.find((g) => g.id === savedGroupId) : undefined;
	return matched ?? groups[0];
}

function employeeRateFields(group: AttendanceRateGroup | null) {
	return {
		rateGroupId: group?.id ?? null,
		rateGroupName: group?.name ?? '',
		priceHour: formatCurrencyWithoutSymbol(group?.price_hour ?? 0),
		priceHour50: formatCurrencyWithoutSymbol(group?.price_hour_50 ?? 0),
		priceHour100: formatCurrencyWithoutSymbol(group?.price_hour_100 ?? 0),
	};
}

// A group and/or price explicitly chosen in the top "apply to all" controls before calculating;
// when present it wins over each employee's saved/default group for every record built below.
export interface TopRateOverride {
	rateGroupId: number | null;
	rateGroupName: string;
	priceHour: string;
	priceHour50: string;
	priceHour100: string;
}

export function buildEmployeeCalcs(
	entries: any[],
	schedules: AttendanceSchedule[],
	holidayDates: Set<string>,
	existingByUser: Record<string, MonthlySettlement>,
	users: User[],
	selectedUserId: string,
	groups: AttendanceRateGroup[],
	topOverride: TopRateOverride | null = null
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
		const calculatedHours = calculateHours(userEntries, schedules, holidayDates);
		const pairs = calculateHourPairs(userEntries, schedules, holidayDates).map(toPairState);
		const existing = existingByUser[userId];
		result[userId] = {
			userId,
			name,
			pairs,
			originalEntries: userEntries,
			calculatedHours,
			toPayNormal: formatCurrencyWithoutSymbol(
				existing ? existing.number_hours : calculatedHours.normal
			),
			toPay50: formatCurrencyWithoutSymbol(
				existing ? existing.number_hours_50 : calculatedHours.overtime50
			),
			toPay100: formatCurrencyWithoutSymbol(
				existing ? existing.number_hours_100 : calculatedHours.overtime100
			),
			adjustmentPercent: formatAdjustmentPercent(existing?.adjustment_percent),
			description: existing?.description ?? '',
			hasExistingSettlement: !!existing,
			...(topOverride ?? employeeRateFields(resolveRateGroupForEmployee(existing, groups))),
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
			originalEntries: [],
			calculatedHours: { normal: 0, overtime50: 0, overtime100: 0 },
			toPayNormal: formatCurrencyWithoutSymbol(existing.number_hours),
			toPay50: formatCurrencyWithoutSymbol(existing.number_hours_50),
			toPay100: formatCurrencyWithoutSymbol(existing.number_hours_100),
			adjustmentPercent: formatAdjustmentPercent(existing.adjustment_percent),
			description: existing.description ?? '',
			hasExistingSettlement: true,
			...(topOverride ?? employeeRateFields(resolveRateGroupForEmployee(existing, groups))),
		};
	}

	return result;
}
