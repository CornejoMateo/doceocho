import { getSupabaseClient } from '../supabase-client';

export type AttendanceDayGroup = 'weekdays' | 'saturday' | 'sunday' | 'holiday';
export type AttendanceShiftType = 'normal' | 'overtime_50';

export interface AttendanceSchedule {
	id: number;
	day_group: AttendanceDayGroup;
	shift_type: AttendanceShiftType;
	position: number;
	check_in_time: string;
	check_out_time: string;
}

export interface AttendanceScheduleInput {
	day_group: AttendanceDayGroup;
	shift_type: AttendanceShiftType;
	position: number;
	check_in_time: string;
	check_out_time: string;
}

export async function getSchedules(): Promise<{
	data: AttendanceSchedule[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_schedules')
		.select('*')
		.order('day_group', { ascending: true })
		.order('shift_type', { ascending: true })
		.order('position', { ascending: true });

	return { data, error };
}

// Deletes and re-inserts all rows in one RPC call (replace_attendance_schedules), so the swap is atomic.
export async function replaceSchedules(rows: AttendanceScheduleInput[]): Promise<{ error: any }> {
	const supabase = getSupabaseClient();

	const { error } = await supabase.rpc('replace_attendance_schedules', { rows });

	return { error };
}
