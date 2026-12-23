import {
	DAY_GROUPS,
	SHIFT_LISTS,
	emptySchedulesState,
	groupScheduleRows,
	validateScheduleForm,
	buildScheduleRows,
	type SchedulesState,
} from '@/helpers/attendance/schedule-form';
import type { AttendanceSchedule } from '@/lib/attendance/attendance-schedules';

function row(check_in_time: string, check_out_time: string) {
	return { check_in_time, check_out_time };
}

function dbRow(
	id: number,
	day_group: AttendanceSchedule['day_group'],
	shift_type: AttendanceSchedule['shift_type'],
	position: number,
	check_in_time: string,
	check_out_time: string
): AttendanceSchedule {
	return { id, day_group, shift_type, position, check_in_time, check_out_time };
}

describe('DAY_GROUPS / SHIFT_LISTS', () => {
	it('includes the four day groups with holiday', () => {
		expect(DAY_GROUPS.map((g) => g.key)).toEqual(['weekdays', 'saturday', 'sunday', 'holiday']);
	});

	it('includes the two shift lists', () => {
		expect(SHIFT_LISTS.map((l) => l.key)).toEqual(['normal', 'overtime_50']);
	});
});

describe('emptySchedulesState', () => {
	it('returns empty normal/overtime_50 lists for every day group', () => {
		const state = emptySchedulesState();
		expect(state).toEqual({
			weekdays: { normal: [], overtime_50: [] },
			saturday: { normal: [], overtime_50: [] },
			sunday: { normal: [], overtime_50: [] },
			holiday: { normal: [], overtime_50: [] },
		});
	});
});

describe('groupScheduleRows', () => {
	it('groups rows into the correct day and shift-type list', () => {
		const rows: AttendanceSchedule[] = [
			dbRow(1, 'weekdays', 'normal', 1, '07:00:00', '16:00:00'),
			dbRow(2, 'weekdays', 'overtime_50', 1, '16:00:00', '22:00:00'),
			dbRow(3, 'holiday', 'normal', 1, '08:00:00', '12:00:00'),
		];
		const grouped = groupScheduleRows(rows);
		expect(grouped.weekdays.normal).toEqual([row('07:00', '16:00')]);
		expect(grouped.weekdays.overtime_50).toEqual([row('16:00', '22:00')]);
		expect(grouped.holiday.normal).toEqual([row('08:00', '12:00')]);
		expect(grouped.saturday.normal).toEqual([]);
		expect(grouped.sunday.overtime_50).toEqual([]);
	});

	it('accepts both HH:MM and HH:MM:SS time formats from the DB', () => {
		const rows: AttendanceSchedule[] = [
			dbRow(1, 'weekdays', 'normal', 1, '07:00', '16:00'),
			dbRow(2, 'saturday', 'normal', 1, '09:00:00', '13:00:00'),
		];
		const grouped = groupScheduleRows(rows);
		expect(grouped.weekdays.normal).toEqual([row('07:00', '16:00')]);
		expect(grouped.saturday.normal).toEqual([row('09:00', '13:00')]);
	});

	it('returns an empty state for an empty rows array', () => {
		expect(groupScheduleRows([])).toEqual(emptySchedulesState());
	});

	it('preserves multiple tramos per day and shift type, unordered', () => {
		const rows: AttendanceSchedule[] = [
			dbRow(1, 'weekdays', 'normal', 2, '13:00', '16:00'),
			dbRow(2, 'weekdays', 'normal', 1, '07:00', '12:00'),
		];
		const grouped = groupScheduleRows(rows);
		expect(grouped.weekdays.normal).toEqual([row('13:00', '16:00'), row('07:00', '12:00')]);
	});
});

describe('validateScheduleForm', () => {
	function stateWith(
		overrides: Partial<Record<keyof SchedulesState, Partial<SchedulesState['weekdays']>>>
	): SchedulesState {
		const state = emptySchedulesState();
		for (const [day, lists] of Object.entries(overrides)) {
			Object.assign(state[day as keyof SchedulesState], lists);
		}
		return state;
	}

	it('returns null when every day is empty', () => {
		expect(validateScheduleForm(emptySchedulesState())).toBeNull();
	});

	it('returns null for a single valid tramo in a day', () => {
		const state = stateWith({ weekdays: { normal: [row('07:00', '16:00')] } });
		expect(validateScheduleForm(state)).toBeNull();
	});

	it('flags a half-filled row missing check_out_time', () => {
		const state = stateWith({ weekdays: { normal: [row('07:00', '')] } });
		expect(validateScheduleForm(state)).toBe(
			'Completá el horario de ingreso y salida en Lunes a viernes - Horario normal'
		);
	});

	it('flags a half-filled row missing check_in_time', () => {
		const state = stateWith({ saturday: { overtime_50: [row('', '16:00')] } });
		expect(validateScheduleForm(state)).toBe(
			'Completá el horario de ingreso y salida en Sábado - Horas al 50%'
		);
	});

	it('flags check_out_time <= check_in_time', () => {
		const state = stateWith({ weekdays: { normal: [row('16:00', '07:00')] } });
		expect(validateScheduleForm(state)).toBe(
			'El horario de salida debe ser posterior al de ingreso en Lunes a viernes - Horario normal'
		);
	});

	it('flags check_out_time == check_in_time as invalid', () => {
		const state = stateWith({ weekdays: { normal: [row('07:00', '07:00')] } });
		expect(validateScheduleForm(state)).toBe(
			'El horario de salida debe ser posterior al de ingreso en Lunes a viernes - Horario normal'
		);
	});

	it('flags an overlap within the same list', () => {
		const state = stateWith({
			weekdays: { normal: [row('07:00', '16:00'), row('15:00', '20:00')] },
		});
		expect(validateScheduleForm(state)).toBe(
			'Los horarios de Lunes a viernes - Horario normal se superponen'
		);
	});

	it('flags an overlap between the normal and al-50 lists', () => {
		const state = stateWith({
			weekdays: { normal: [row('07:00', '17:00')], overtime_50: [row('16:00', '22:00')] },
		});
		expect(validateScheduleForm(state)).toBe(
			'Los horarios de Lunes a viernes se superponen entre horario normal y horas al 50%'
		);
	});

	it('allows contiguous tramos within the same list (end == next start)', () => {
		const state = stateWith({
			weekdays: { normal: [row('07:00', '16:00'), row('16:00', '18:00')] },
		});
		expect(validateScheduleForm(state)).toBeNull();
	});

	it('allows contiguous tramos between normal and al-50 (end == next start)', () => {
		const state = stateWith({
			weekdays: { normal: [row('07:00', '16:00')], overtime_50: [row('16:00', '22:00')] },
		});
		expect(validateScheduleForm(state)).toBeNull();
	});

	it('validates holiday tramos the same way as other days', () => {
		const state = stateWith({ holiday: { normal: [row('16:00', '07:00')] } });
		expect(validateScheduleForm(state)).toBe(
			'El horario de salida debe ser posterior al de ingreso en Feriado - Horario normal'
		);
	});

	it('reports the first error found when there are multiple problems', () => {
		const state = stateWith({
			weekdays: { normal: [row('07:00', '')] },
			saturday: { normal: [row('16:00', '07:00')] },
		});
		expect(validateScheduleForm(state)).toBe(
			'Completá el horario de ingreso y salida en Lunes a viernes - Horario normal'
		);
	});

	it('reports the day-group order (weekdays before saturday) when both have errors', () => {
		const state = stateWith({
			saturday: { normal: [row('07:00', '')] },
			sunday: { normal: [row('07:00', '')] },
		});
		expect(validateScheduleForm(state)).toBe(
			'Completá el horario de ingreso y salida en Sábado - Horario normal'
		);
	});
});

describe('buildScheduleRows', () => {
	it('omits empty rows', () => {
		const state = emptySchedulesState();
		state.weekdays.normal.push(row('', ''));
		expect(buildScheduleRows(state)).toEqual([]);
	});

	it('builds rows with shift_type, 1-based position per (day, shift type), and day_group', () => {
		const state = emptySchedulesState();
		state.weekdays.normal.push(row('07:00', '12:00'), row('13:00', '16:00'));
		state.weekdays.overtime_50.push(row('16:00', '22:00'));
		state.holiday.normal.push(row('08:00', '20:00'));

		const result = buildScheduleRows(state);

		expect(result).toEqual([
			{
				day_group: 'weekdays',
				shift_type: 'normal',
				position: 1,
				check_in_time: '07:00',
				check_out_time: '12:00',
			},
			{
				day_group: 'weekdays',
				shift_type: 'normal',
				position: 2,
				check_in_time: '13:00',
				check_out_time: '16:00',
			},
			{
				day_group: 'weekdays',
				shift_type: 'overtime_50',
				position: 1,
				check_in_time: '16:00',
				check_out_time: '22:00',
			},
			{
				day_group: 'holiday',
				shift_type: 'normal',
				position: 1,
				check_in_time: '08:00',
				check_out_time: '20:00',
			},
		]);
	});

	it('sorts rows by check_in_time before assigning position, regardless of input order', () => {
		const state = emptySchedulesState();
		state.weekdays.normal.push(row('13:00', '16:00'), row('07:00', '12:00'));

		const result = buildScheduleRows(state);

		expect(result).toEqual([
			{
				day_group: 'weekdays',
				shift_type: 'normal',
				position: 1,
				check_in_time: '07:00',
				check_out_time: '12:00',
			},
			{
				day_group: 'weekdays',
				shift_type: 'normal',
				position: 2,
				check_in_time: '13:00',
				check_out_time: '16:00',
			},
		]);
	});

	it('returns an empty array when every day is empty', () => {
		expect(buildScheduleRows(emptySchedulesState())).toEqual([]);
	});

	it('omits half-filled rows instead of throwing (validation happens separately)', () => {
		const state = emptySchedulesState();
		state.weekdays.normal.push(row('07:00', ''), row('09:00', '12:00'));

		const result = buildScheduleRows(state);

		expect(result).toEqual([
			{
				day_group: 'weekdays',
				shift_type: 'normal',
				position: 1,
				check_in_time: '09:00',
				check_out_time: '12:00',
			},
		]);
	});

	it('restarts position numbering at 1 independently for each day_group and shift_type', () => {
		const state = emptySchedulesState();
		state.weekdays.normal.push(row('07:00', '16:00'));
		state.saturday.normal.push(row('09:00', '13:00'));
		state.sunday.overtime_50.push(row('10:00', '14:00'));
		state.holiday.overtime_50.push(row('11:00', '15:00'));

		const result = buildScheduleRows(state);

		expect(result).toEqual([
			{
				day_group: 'weekdays',
				shift_type: 'normal',
				position: 1,
				check_in_time: '07:00',
				check_out_time: '16:00',
			},
			{
				day_group: 'saturday',
				shift_type: 'normal',
				position: 1,
				check_in_time: '09:00',
				check_out_time: '13:00',
			},
			{
				day_group: 'sunday',
				shift_type: 'overtime_50',
				position: 1,
				check_in_time: '10:00',
				check_out_time: '14:00',
			},
			{
				day_group: 'holiday',
				shift_type: 'overtime_50',
				position: 1,
				check_in_time: '11:00',
				check_out_time: '15:00',
			},
		]);
	});
});
