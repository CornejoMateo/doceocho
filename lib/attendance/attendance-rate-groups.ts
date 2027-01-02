import { getSupabaseClient } from '../supabase-client';

export interface AttendanceRateGroup {
	id: number;
	created_at: string;
	name: string;
	price_hour: number;
	price_hour_50: number;
	price_hour_100: number;
}

export type AttendanceRateGroupInput = Pick<
	AttendanceRateGroup,
	'name' | 'price_hour' | 'price_hour_50' | 'price_hour_100'
>;

const TABLE = 'attendance_rate_groups';

export async function listRateGroups(): Promise<{
	data: AttendanceRateGroup[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select('*').order('id', { ascending: true });
	return { data, error };
}

export async function createRateGroup(
	input: AttendanceRateGroupInput
): Promise<{ data: AttendanceRateGroup | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).insert(input).select().single();
	return { data, error };
}

export async function updateRateGroup(
	id: number,
	updates: Partial<AttendanceRateGroupInput>
): Promise<{ data: AttendanceRateGroup | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).update(updates).eq('id', id).select().single();
	return { data, error };
}

export async function deleteRateGroup(id: number): Promise<{ error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).delete().eq('id', id).select('id');
	if (error) return { error };
	if (!data || data.length === 0) {
		return { error: { message: 'No se pudo eliminar el grupo (no existe o no tenés permisos)' } };
	}
	return { error: null };
}
