import { getSupabaseClient } from '../supabase-client';
import { AttendanceEntryWithDate } from './attendance-entries';
import { calculateHours } from './attendance-hours';
import { DaySchedule } from '@/helpers/attendance/schedule-split';

export interface Attendance {
	id: number;
	date: string;
	user_id: string;
}

export interface UserAttendanceSummary {
	user_id: string;
	user_name: string;
	total_hours: number;
	entries: AttendanceEntryWithDate[];
}

/**
 * Get attendance history for a user with entries
 */
export async function getUserAttendanceHistory(
	userId: string
): Promise<{ data: AttendanceEntryWithDate[] | null; error: any }> {
	const supabase = getSupabaseClient();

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
		.order('entry_time', { ascending: false });

	if (error) return { data: null, error };

	const entriesWithDate = data?.map((entry: any) => ({
		...entry,
		attendance_date: entry.attendance.date,
		user_id: entry.attendance.user_id,
	})) as AttendanceEntryWithDate[];

	return { data: entriesWithDate || null, error: null };
}

/**
 * Calculate hours worked from entries. `schedules` defaults to none, which keeps every
 * regular_in/regular_out pair as regular (legacy behavior) for callers that only need
 * the total — the regular/overtime split doesn't change the sum.
 */
export function calculateHoursWorked(
	entries: AttendanceEntryWithDate[],
	schedules: DaySchedule[] = []
): number {
	let totalHours = 0;
	const pairedEntries: { [key: string]: AttendanceEntryWithDate[] } = {};

	// Group entries by date and user
	entries.forEach((entry) => {
		const key = `${entry.attendance_date}_${entry.user_id}`;
		if (!pairedEntries[key]) {
			pairedEntries[key] = [];
		}
		pairedEntries[key].push(entry);
	});

	// Calculate hours for each pair
	Object.values(pairedEntries).forEach((dayEntries) => {
		const { regular, overtime } = calculateHours(dayEntries, schedules);
		totalHours += regular + overtime;
	});

	return totalHours;
}

/**
 * Check if an entry has a matching pair (in/out)
 */
export function hasMatchingPair(
	entry: AttendanceEntryWithDate,
	allEntries: AttendanceEntryWithDate[]
): boolean {
	const userEntries = allEntries.filter(
		(e) => e.user_id === entry.user_id && e.attendance_date === entry.attendance_date
	);

	const sortedEntries = userEntries.sort(
		(a, b) => new Date(a.entry_time).getTime() - new Date(b.entry_time).getTime()
	);

	const pendingRegularIn: AttendanceEntryWithDate[] = [];
	const pendingOvertimeIn: AttendanceEntryWithDate[] = [];

	for (const e of sortedEntries) {
		if (e.id === entry.id) {
			// Check if current entry has a matching pair
			if (entry.type === 'regular_in') {
				const hasMatchingOut = sortedEntries.some(
					(laterEntry) =>
						laterEntry.id !== entry.id &&
						laterEntry.type === 'regular_out' &&
						new Date(laterEntry.entry_time) > new Date(entry.entry_time)
				);
				return hasMatchingOut;
			} else if (entry.type === 'regular_out') {
				const hasMatchingIn = pendingRegularIn.length > 0;
				return hasMatchingIn;
			} else if (entry.type === 'overtime_in') {
				const hasMatchingOut = sortedEntries.some(
					(laterEntry) =>
						laterEntry.id !== entry.id &&
						laterEntry.type === 'overtime_out' &&
						new Date(laterEntry.entry_time) > new Date(entry.entry_time)
				);
				return hasMatchingOut;
			} else if (entry.type === 'overtime_out') {
				const hasMatchingIn = pendingOvertimeIn.length > 0;
				return hasMatchingIn;
			}
		}

		// Track pending entries
		if (e.type === 'regular_in') {
			pendingRegularIn.push(e);
		} else if (e.type === 'regular_out' && pendingRegularIn.length > 0) {
			pendingRegularIn.shift();
		} else if (e.type === 'overtime_in') {
			pendingOvertimeIn.push(e);
		} else if (e.type === 'overtime_out' && pendingOvertimeIn.length > 0) {
			pendingOvertimeIn.shift();
		}
	}

	return false;
}

/**
 * Get attendance summary grouped by user
 */
export function getUserAttendanceSummaries(
	entries: AttendanceEntryWithDate[]
): UserAttendanceSummary[] {
	const userMap: { [key: string]: UserAttendanceSummary } = {};

	entries.forEach((entry) => {
		if (!userMap[entry.user_id]) {
			userMap[entry.user_id] = {
				user_id: entry.user_id,
				user_name: entry.user_name || 'Desconocido',
				total_hours: 0,
				entries: [],
			};
		}
		userMap[entry.user_id].entries.push(entry);
	});

	// Calculate hours for each user
	Object.values(userMap).forEach((summary) => {
		summary.total_hours = calculateHoursWorked(summary.entries);
	});

	return Object.values(userMap);
}
