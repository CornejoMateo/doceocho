import { getServerSupabaseClient } from '@/lib/get-server-supabase-client';
import { getServiceRoleClient } from '@/lib/get-service-role-client';
import { Attendance } from './attendance';
import { AttendanceEntry } from '@/lib/attendance/attendance-entries';

export async function createAttendanceEntry(
	entry: AttendanceEntry
): Promise<{ data: AttendanceEntry | null; error: any }> {
	const supabase = await getServerSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_entries')
		.insert(entry)
		.select()
		.maybeSingle();

	return { data, error };
}

export async function createAttendance(
	date: string,
	userId: string
): Promise<{ data: Attendance | null; error: any }> {
	const supabase = await getServerSupabaseClient();

	const { data, error } = await supabase
		.from('attendance')
		.insert({
			date,
			user_id: userId,
		})
		.select()
		.single();

	return { data, error };
}

export async function getAttendanceByDate(
	date: string,
	userId: string
): Promise<{ data: Attendance | null; error: any }> {
	const supabase = await getServerSupabaseClient();

	const { data, error } = await supabase
		.from('attendance')
		.select('*')
		.eq('date', date)
		.eq('user_id', userId)
		.maybeSingle();

	return { data, error };
}

export async function getLastAttendanceEntry(
	attendanceId: number
): Promise<{ data: AttendanceEntry | null; error: any }> {
	const supabase = await getServerSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_entries')
		.select('*')
		.eq('attendance_id', attendanceId)
		.order('entry_time', { ascending: false })
		.order('id', { ascending: false })
		.limit(1)
		.maybeSingle();

	return { data, error };
}

export async function getAttendanceSettingsForClock(): Promise<{
	data: {
		square_meters: number | null;
		target_latitude: number | null;
		target_longitude: number | null;
	} | null;
	error: any;
}> {
	const supabase = getServiceRoleClient();

	const { data, error } = await supabase
		.from('attendance_settings')
		.select('square_meters, target_latitude, target_longitude')
		.eq('id', 1)
		.maybeSingle();

	return { data, error };
}
