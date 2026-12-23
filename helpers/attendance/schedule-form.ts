import type {
	AttendanceDayGroup,
	AttendanceSchedule,
	AttendanceScheduleInput,
	AttendanceShiftType,
} from '@/lib/attendance/attendance-schedules';

// Pure, testable logic behind the "Horario laboral" section of the attendance settings form.

export type ScheduleRow = { check_in_time: string; check_out_time: string };
export type DaySchedules = Record<AttendanceShiftType, ScheduleRow[]>;
export type SchedulesState = Record<AttendanceDayGroup, DaySchedules>;

export const DAY_GROUPS: { key: AttendanceDayGroup; label: string }[] = [
	{ key: 'weekdays', label: 'Lunes a viernes' },
	{ key: 'saturday', label: 'Sábado' },
	{ key: 'sunday', label: 'Domingo' },
	{ key: 'holiday', label: 'Feriado' },
];

export const SHIFT_LISTS: { key: AttendanceShiftType; label: string }[] = [
	{ key: 'normal', label: 'Horario normal' },
	{ key: 'overtime_50', label: 'Horas al 50%' },
];

export function emptySchedulesState(): SchedulesState {
	return {
		weekdays: { normal: [], overtime_50: [] },
		saturday: { normal: [], overtime_50: [] },
		sunday: { normal: [], overtime_50: [] },
		holiday: { normal: [], overtime_50: [] },
	};
}

// Groups DB rows into the per-day, per-shift-type form state. Accepts 'HH:MM' or 'HH:MM:SS'.
export function groupScheduleRows(rows: AttendanceSchedule[]): SchedulesState {
	const grouped = emptySchedulesState();
	rows.forEach((row) => {
		grouped[row.day_group][row.shift_type].push({
			check_in_time: row.check_in_time.slice(0, 5),
			check_out_time: row.check_out_time.slice(0, 5),
		});
	});
	return grouped;
}

// Checks half-filled rows, salida<=entrada, and overlaps (within and between the two lists) of one day.
// Returns the first error message found, or null if the day is valid.
function validateDay(groupLabel: string, day: DaySchedules): string | null {
	const filledByList: Record<AttendanceShiftType, ScheduleRow[]> = { normal: [], overtime_50: [] };

	for (const list of SHIFT_LISTS) {
		for (const row of day[list.key]) {
			const hasCheckIn = row.check_in_time !== '';
			const hasCheckOut = row.check_out_time !== '';

			if (!hasCheckIn && !hasCheckOut) continue;

			if (!hasCheckIn || !hasCheckOut) {
				return `Completá el horario de ingreso y salida en ${groupLabel} - ${list.label}`;
			}

			if (row.check_out_time <= row.check_in_time) {
				return `El horario de salida debe ser posterior al de ingreso en ${groupLabel} - ${list.label}`;
			}

			filledByList[list.key].push(row);
		}

		filledByList[list.key].sort((a, b) => (a.check_in_time < b.check_in_time ? -1 : 1));

		for (let i = 1; i < filledByList[list.key].length; i++) {
			if (filledByList[list.key][i].check_in_time < filledByList[list.key][i - 1].check_out_time) {
				return `Los horarios de ${groupLabel} - ${list.label} se superponen`;
			}
		}
	}

	const combined = [...filledByList.normal, ...filledByList.overtime_50].sort((a, b) =>
		a.check_in_time < b.check_in_time ? -1 : 1
	);

	for (let i = 1; i < combined.length; i++) {
		if (combined[i].check_in_time < combined[i - 1].check_out_time) {
			return `Los horarios de ${groupLabel} se superponen entre horario normal y horas al 50%`;
		}
	}

	return null;
}

// Validates every day group. Returns the first error message found, or null if the whole form is valid.
export function validateScheduleForm(schedules: SchedulesState): string | null {
	for (const group of DAY_GROUPS) {
		const error = validateDay(group.label, schedules[group.key]);
		if (error) return error;
	}
	return null;
}

// Builds the rows to send to replaceSchedules: drops empty rows and assigns position (1-based) per (day, shift type).
// Call only after validateScheduleForm returns null.
export function buildScheduleRows(schedules: SchedulesState): AttendanceScheduleInput[] {
	const rows: AttendanceScheduleInput[] = [];

	for (const group of DAY_GROUPS) {
		for (const list of SHIFT_LISTS) {
			const filled = schedules[group.key][list.key].filter(
				(row) => row.check_in_time !== '' && row.check_out_time !== ''
			);
			filled.sort((a, b) => (a.check_in_time < b.check_in_time ? -1 : 1));
			filled.forEach((row, index) => {
				rows.push({ day_group: group.key, shift_type: list.key, position: index + 1, ...row });
			});
		}
	}

	return rows;
}
