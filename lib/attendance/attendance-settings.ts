import { getSupabaseClient } from '../supabase-client';

export interface AttendanceSettings {
	id: number;
	square_meters: number | null;
	tolerance_quantity_minutes: number | null;
	price_hour: number | null;
	price_hour_50: number | null;
	price_hour_100: number | null;
	target_latitude: number | null;
	target_longitude: number | null;
}

export async function getAttendanceSettings(): Promise<{
	data: AttendanceSettings | null;
	error: any;
}> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_settings')
		.select('*')
		.eq('id', 1)
		.maybeSingle();

	return { data, error };
}

export interface AttendanceGeofence {
	square_meters: number | null;
	target_latitude: number | null;
	target_longitude: number | null;
}

// Readable by all authenticated users (no price fields), unlike attendance_settings which is Admin-only.
export async function getAttendanceGeofence(): Promise<{
	data: AttendanceGeofence | null;
	error: any;
}> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase.from('attendance_geofence').select('*').maybeSingle();

	return { data, error };
}

export async function updateAttendanceSettings(
	settings: Partial<AttendanceSettings>
): Promise<{ data: AttendanceSettings | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_settings')
		.upsert({ ...settings, id: 1 })
		.select()
		.single();

	return { data, error };
}
