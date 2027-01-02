import { getSupabaseClient } from '../supabase-client';
import { getLocalDate } from '@/utils/format-date';
import { fetchAllPages } from '@/lib/suppliers/pagination';

export interface AttendanceEntry {
	attendance_id: number;
	type: string;
	entry_time: string;
	latitude: number;
	longitude: number;
	description: string | null;
}

export interface AttendanceStatus {
	regularOpen: boolean;
}

export interface AttendanceEntryWithDate extends AttendanceEntry {
	id: number;
	attendance_date: string;
	user_id: string;
	user_name?: string;
}

export async function updateAttendanceEntry(
	id: number,
	updates: Partial<AttendanceEntry>
): Promise<{ data: AttendanceEntry | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_entries')
		.update(updates)
		.eq('id', id)
		.select()
		.single();

	return { data, error };
}

export async function deleteAttendanceEntry(
	id: number
): Promise<{ data: AttendanceEntry | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_entries')
		.delete()
		.eq('id', id)
		.select()
		.single();

	return { data, error };
}

export async function createAdminAttendanceEntry(
	userId: string,
	type: 'regular_in' | 'regular_out',
	entryTime: string,
	description: string | null
): Promise<{ data: AttendanceEntryWithDate | null; error: any }> {
	const supabase = getSupabaseClient();
	const date = getLocalDate(entryTime);

	const { data: attendance, error: attendanceError } = await supabase
		.from('attendance')
		.select('id')
		.eq('date', date)
		.eq('user_id', userId)
		.maybeSingle();

	if (attendanceError) return { data: null, error: attendanceError };

	let attendanceId: number;
	if (!attendance) {
		// Create attendance record if it doesn't exist
		const { data: newAttendance, error: createError } = await supabase
			.from('attendance')
			.insert({ date, user_id: userId })
			.select()
			.single();

		if (createError) return { data: null, error: createError };
		attendanceId = newAttendance.id;
	} else {
		attendanceId = attendance.id;
	}

	// Create the entry
	const entry = {
		attendance_id: attendanceId,
		type,
		entry_time: entryTime,
		latitude: 0,
		longitude: 0,
		description: description || null,
	};

	const { data, error } = await supabase
		.from('attendance_entries')
		.insert(entry)
		.select(
			`
			*,
			attendance (
				date,
				user_id
			)
		`
		)
		.single();

	if (error) return { data: null, error };

	const entryWithDate = {
		...data,
		attendance_date: data.attendance.date,
		user_id: data.attendance.user_id,
	} as AttendanceEntryWithDate;

	return { data: entryWithDate, error: null };
}

/**
 * Get attendance entries filtered by period
 */
export function getEntriesByPeriod(
	entries: AttendanceEntryWithDate[],
	period: 'day' | 'month',
	date?: string
): AttendanceEntryWithDate[] {
	if (!date) {
		date = getLocalDate();
	}

	const targetDate = new Date(date);
	const targetDateStr = targetDate.toISOString().split('T')[0];

	if (period === 'day') {
		return entries.filter((entry) => entry.attendance_date === targetDateStr);
	}

	if (period === 'month') {
		const startOfMonth = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1);
		const endOfMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0);

		return entries.filter((entry) => {
			const entryDate = new Date(entry.attendance_date);
			return entryDate >= startOfMonth && entryDate <= endOfMonth;
		});
	}

	return entries;
}

export async function getAttendanceStatus(
	userId: string
): Promise<{ data: AttendanceStatus | null; error: any }> {
	const supabase = getSupabaseClient();

	const today = getLocalDate();

	const { data, error } = await supabase
		.from('attendance_entries')
		.select(
			`
			type,
			entry_time,
			description,
			attendance!inner (
				date,
				user_id
			)
		`
		)
		.eq('attendance.date', today)
		.eq('attendance.user_id', userId)
		.order('entry_time', { ascending: false });

	if (error) {
		return { data: null, error };
	}

	const lastRegular = data.find((e) => e.type === 'regular_in' || e.type === 'regular_out');

	return {
		data: {
			regularOpen: lastRegular?.type === 'regular_in',
		},
		error: null,
	};
}

function toDateOnly(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
		date.getDate()
	).padStart(2, '0')}`;
}

// Shared by getAttendanceEntriesForMonth and getAttendanceEntriesForMonthWithNeighborDays.
// Paginated so a busy month's entries (any company with several employees easily passes
// PostgREST's 1000-row default page) are never silently truncated.
function fetchAttendanceEntriesByDateRange(
	startDate: string,
	endDate: string
): Promise<{ data: any[] | null; error: any }> {
	return fetchAllPages((from, to) => {
		const supabase = getSupabaseClient();
		return (
			supabase
				.from('attendance_entries')
				.select(
					`
				*,
				attendance!inner (
					date,
					user_id,
					users!inner (
						name,
						last_name,
						username
					)
				)
			`
				)
				.gte('attendance.date', startDate)
				.lte('attendance.date', endDate)
				.not('attendance.users.role', 'eq', 'QR')
				// Stable order so pages never repeat or skip rows
				.order('id')
				.range(from, to)
		);
	});
}

export async function getAttendanceEntriesForMonth(
	year: number,
	month: number
): Promise<{ data: any[] | null; error: any }> {
	const startOfMonth = `${year}-${String(month + 1).padStart(2, '0')}-01`;
	const endOfMonth = `${year}-${String(month + 1).padStart(2, '0')}-${new Date(year, month + 1, 0).getDate()}`;

	return fetchAttendanceEntriesByDateRange(startOfMonth, endOfMonth);
}

// Same entries as getAttendanceEntriesForMonth, padded one calendar day on each side. A pair
// crossing the month boundary (e.g. clock-in 23:00 on the last day, clock-out 01:00 the next day)
// lives in two different `attendance` rows (grouped by the local date of each punch), so pairing
// client-side needs both neighbor days' punches available - callers must then keep only the
// resulting rows whose own entry date falls in the selected month (see filterAttendanceReportRowsByMonth).
// Only the attendance report uses this; getAttendanceEntriesForMonth itself stays exact for
// settlements and other callers.
export async function getAttendanceEntriesForMonthWithNeighborDays(
	year: number,
	month: number
): Promise<{ data: any[] | null; error: any }> {
	const dayBefore = new Date(year, month, 1);
	dayBefore.setDate(dayBefore.getDate() - 1);
	const dayAfter = new Date(year, month + 1, 0);
	dayAfter.setDate(dayAfter.getDate() + 1);

	return fetchAttendanceEntriesByDateRange(toDateOnly(dayBefore), toDateOnly(dayAfter));
}

export function mapAttendanceEntries(data: any[]): AttendanceEntryWithDate[] {
	return (data || [])
		.map((entry: any) => ({
			...entry,
			attendance_date: entry.attendance?.date,
			user_id: entry.attendance?.user_id,
			user_name:
				`${entry.attendance?.users?.name || ''} ${
					entry.attendance?.users?.last_name || ''
				}`.trim() ||
				entry.attendance?.users?.username ||
				'Desconocido',
		}))
		.sort(
			(a, b) => new Date(b.entry_time).getTime() - new Date(a.entry_time).getTime()
		) as AttendanceEntryWithDate[];
}

export async function getUserAttendanceEntriesForMonth(
	userId: string,
	year: number,
	month: number
): Promise<{ data: AttendanceEntryWithDate[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const startOfMonth = `${year}-${String(month + 1).padStart(2, '0')}-01`;
	const endOfMonth = `${year}-${String(month + 1).padStart(2, '0')}-${new Date(year, month + 1, 0).getDate()}`;

	const { data, error } = await supabase
		.from('attendance_entries')
		.select(
			`
			*,
			attendance!inner (
				date,
				user_id
			)
		`
		)
		.eq('attendance.user_id', userId)
		.gte('attendance.date', startOfMonth)
		.lte('attendance.date', endOfMonth);

	if (error) return { data: null, error };

	return { data: mapAttendanceEntries(data || []) || null, error: null };
}

/**
 * Get attendance entries with user info for a specific date
 */
export async function getAttendanceEntriesForDay(
	date: string = getLocalDate()
): Promise<{ data: AttendanceEntryWithDate[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from('attendance_entries')
		.select(
			`
			*,
			attendance!inner (
				date,
				user_id,
				users (
					name,
					last_name,
					username
				)
			)
		`
		)
		.eq('attendance.date', date)
		.order('entry_time', { ascending: false });

	if (error) return { data: null, error };

	return { data: mapAttendanceEntries(data || []), error: null };
}
