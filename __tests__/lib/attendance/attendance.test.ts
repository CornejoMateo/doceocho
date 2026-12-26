import {
	getUserAttendanceHistory,
	calculateHoursWorked,
	hasMatchingPair,
	getUserAttendanceSummaries,
} from '@/lib/attendance/attendance';
import { AttendanceEntryWithDate } from '@/lib/attendance/attendance-entries';
import { getSupabaseClient } from '@/lib/supabase-client';

jest.mock('@/lib/supabase-client', () => ({
	getSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/attendance/attendance-settings', () => ({
	getAttendanceSettings: jest.fn().mockResolvedValue({
		data: { price_hour: 1000, price_hour_50: 1500, price_hour_100: 2000 },
		error: null,
	}),
}));

function createSupabaseMock() {
	const chain: Record<string, jest.Mock> = {
		select: jest.fn(() => chain),
		order: jest.fn(() => chain),
		eq: jest.fn(() => chain),
	};

	const supabase = {
		from: jest.fn(() => chain),
	};

	return { supabase, chain };
}

function makeEntry(overrides: Partial<AttendanceEntryWithDate> = {}): AttendanceEntryWithDate {
	return {
		id: 1,
		attendance_id: 1,
		type: 'regular_in',
		entry_time: '2026-08-15T10:00:00Z',
		latitude: 0,
		longitude: 0,
		description: null,
		attendance_date: '2026-08-15',
		user_id: 'user-1',
		user_name: 'Juan Pérez',
		...overrides,
	};
}

describe('attendance lib', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	describe('getUserAttendanceHistory', () => {
		it('fetches entries with attendance join for a user', async () => {
			const { supabase, chain } = createSupabaseMock();
			const data = [
				{
					id: 1,
					type: 'regular_in',
					entry_time: '2026-08-15T10:00:00Z',
					attendance: { date: '2026-08-15', user_id: 'user-1' },
				},
			];
			chain.order = jest.fn().mockResolvedValue({ data, error: null });
			(getSupabaseClient as jest.Mock).mockReturnValue(supabase);

			const result = await getUserAttendanceHistory('user-1');

			expect(supabase.from).toHaveBeenCalledWith('attendance_entries');
			expect(chain.eq).toHaveBeenCalledWith('attendance.user_id', 'user-1');
			expect(result.data).toHaveLength(1);
			expect(result.data?.[0].attendance_date).toBe('2026-08-15');
			expect(result.data?.[0].user_id).toBe('user-1');
		});

		it('returns the error on failure', async () => {
			const { supabase, chain } = createSupabaseMock();
			const error = { message: 'Failed' };
			chain.order = jest.fn().mockResolvedValue({ data: null, error });
			(getSupabaseClient as jest.Mock).mockReturnValue(supabase);

			const result = await getUserAttendanceHistory('user-1');

			expect(result.data).toBeNull();
			expect(result.error).toEqual(error);
		});
	});

	describe('calculateHoursWorked', () => {
		it('returns 0 for empty entries', () => {
			expect(calculateHoursWorked([])).toBe(0);
		});

		it('calculates hours from a regular in/out pair', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T10:00:00Z' }),
				makeEntry({ id: 2, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
			];

			expect(calculateHoursWorked(entries)).toBe(8);
		});

		it('sums hours from multiple regular pairs on the same day', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T10:00:00Z' }),
				makeEntry({ id: 2, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
				makeEntry({ id: 3, type: 'regular_in', entry_time: '2026-08-15T18:30:00Z' }),
				makeEntry({ id: 4, type: 'regular_out', entry_time: '2026-08-15T20:30:00Z' }),
			];

			expect(calculateHoursWorked(entries)).toBe(10);
		});

		it('handles multiple days', () => {
			const entries = [
				makeEntry({
					id: 1,
					type: 'regular_in',
					entry_time: '2026-08-15T10:00:00Z',
					attendance_date: '2026-08-15',
				}),
				makeEntry({
					id: 2,
					type: 'regular_out',
					entry_time: '2026-08-15T18:00:00Z',
					attendance_date: '2026-08-15',
				}),
				makeEntry({
					id: 3,
					type: 'regular_in',
					entry_time: '2026-08-16T09:00:00Z',
					attendance_date: '2026-08-16',
				}),
				makeEntry({
					id: 4,
					type: 'regular_out',
					entry_time: '2026-08-16T17:00:00Z',
					attendance_date: '2026-08-16',
				}),
			];

			expect(calculateHoursWorked(entries)).toBe(16);
		});

		it('ignores unmatched outs', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
			];

			expect(calculateHoursWorked(entries)).toBe(0);
		});

		it('handles unpaired in (no out) without counting', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T10:00:00Z' }),
			];

			expect(calculateHoursWorked(entries)).toBe(0);
		});
	});

	describe('hasMatchingPair', () => {
		it('returns true for a regular_in with a matching regular_out', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T10:00:00Z' }),
				makeEntry({ id: 2, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
			];

			expect(hasMatchingPair(entries[0], entries)).toBe(true);
		});

		it('returns false for a regular_in without a matching out', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T10:00:00Z' }),
			];

			expect(hasMatchingPair(entries[0], entries)).toBe(false);
		});

		it('returns true for a regular_out with a pending regular_in', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T10:00:00Z' }),
				makeEntry({ id: 2, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
			];

			expect(hasMatchingPair(entries[1], entries)).toBe(true);
		});

		it('returns false for a regular_out without a pending regular_in', () => {
			const entries = [
				makeEntry({ id: 1, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
			];

			expect(hasMatchingPair(entries[0], entries)).toBe(false);
		});

		it('pairs an overnight shift across different attendance_date values', () => {
			const entries = [
				makeEntry({
					id: 1,
					type: 'regular_in',
					entry_time: '2026-12-24T05:00:00Z',
					attendance_date: '2026-12-24',
				}),
				makeEntry({
					id: 2,
					type: 'regular_out',
					entry_time: '2026-12-25T00:00:00Z',
					attendance_date: '2026-12-25',
				}),
			];

			expect(hasMatchingPair(entries[0], entries)).toBe(true);
			expect(hasMatchingPair(entries[1], entries)).toBe(true);
		});

		it('returns false for a regular_in with no later regular_out, even across days', () => {
			const entries = [
				makeEntry({
					id: 1,
					type: 'regular_in',
					entry_time: '2026-12-24T05:00:00Z',
					attendance_date: '2026-12-24',
				}),
				makeEntry({
					id: 2,
					type: 'regular_in',
					entry_time: '2026-12-25T06:00:00Z',
					attendance_date: '2026-12-25',
				}),
			];

			expect(hasMatchingPair(entries[1], entries)).toBe(false);
		});

		it('returns false for a regular_out with no pending regular_in, even across days', () => {
			const entries = [
				makeEntry({
					id: 1,
					type: 'regular_out',
					entry_time: '2026-12-24T05:00:00Z',
					attendance_date: '2026-12-24',
				}),
				makeEntry({
					id: 2,
					type: 'regular_out',
					entry_time: '2026-12-25T06:00:00Z',
					attendance_date: '2026-12-25',
				}),
			];

			expect(hasMatchingPair(entries[0], entries)).toBe(false);
			expect(hasMatchingPair(entries[1], entries)).toBe(false);
		});

		it('ignores entries from other users', () => {
			const entries = [
				makeEntry({
					id: 1,
					user_id: 'user-1',
					type: 'regular_in',
					entry_time: '2026-08-15T10:00:00Z',
				}),
				makeEntry({
					id: 2,
					user_id: 'user-2',
					type: 'regular_out',
					entry_time: '2026-08-15T18:00:00Z',
				}),
			];

			expect(hasMatchingPair(entries[0], entries)).toBe(false);
			expect(hasMatchingPair(entries[1], entries)).toBe(false);
		});

		it('agrees with pairEntries FIFO pairing on a mixed in/in/out/out sequence', () => {
			// in1, in2, out1, out2 -> FIFO pairs (in1,out1) and (in2,out2)
			const entries = [
				makeEntry({ id: 1, type: 'regular_in', entry_time: '2026-08-15T08:00:00Z' }),
				makeEntry({ id: 2, type: 'regular_in', entry_time: '2026-08-15T09:00:00Z' }),
				makeEntry({ id: 3, type: 'regular_out', entry_time: '2026-08-15T12:00:00Z' }),
				makeEntry({ id: 4, type: 'regular_out', entry_time: '2026-08-15T18:00:00Z' }),
			];

			entries.forEach((e) => expect(hasMatchingPair(e, entries)).toBe(true));
		});
	});

	describe('getUserAttendanceSummaries', () => {
		it('returns empty array for empty entries', () => {
			expect(getUserAttendanceSummaries([])).toEqual([]);
		});

		it('groups entries by user and calculates total hours', () => {
			const entries = [
				makeEntry({
					id: 1,
					user_id: 'u1',
					user_name: 'Juan',
					type: 'regular_in',
					entry_time: '2026-08-15T10:00:00Z',
				}),
				makeEntry({
					id: 2,
					user_id: 'u1',
					user_name: 'Juan',
					type: 'regular_out',
					entry_time: '2026-08-15T18:00:00Z',
				}),
			];

			const result = getUserAttendanceSummaries(entries);

			expect(result).toHaveLength(1);
			expect(result[0].user_id).toBe('u1');
			expect(result[0].user_name).toBe('Juan');
			expect(result[0].total_hours).toBe(8);
			expect(result[0].entries).toHaveLength(2);
		});

		it('groups multiple users separately', () => {
			const entries = [
				makeEntry({
					id: 1,
					user_id: 'u1',
					user_name: 'Juan',
					type: 'regular_in',
					entry_time: '2026-08-15T10:00:00Z',
				}),
				makeEntry({
					id: 2,
					user_id: 'u1',
					user_name: 'Juan',
					type: 'regular_out',
					entry_time: '2026-08-15T18:00:00Z',
				}),
				makeEntry({
					id: 3,
					user_id: 'u2',
					user_name: 'Ana',
					type: 'regular_in',
					entry_time: '2026-08-15T09:00:00Z',
				}),
				makeEntry({
					id: 4,
					user_id: 'u2',
					user_name: 'Ana',
					type: 'regular_out',
					entry_time: '2026-08-15T17:00:00Z',
				}),
			];

			const result = getUserAttendanceSummaries(entries);

			expect(result).toHaveLength(2);
			expect(result.find((s) => s.user_id === 'u1')?.total_hours).toBe(8);
			expect(result.find((s) => s.user_id === 'u2')?.total_hours).toBe(8);
		});

		it('uses Desconocido when user_name is missing', () => {
			const entries = [
				makeEntry({
					id: 1,
					user_id: 'u1',
					user_name: undefined,
					type: 'regular_in',
					entry_time: '2026-08-15T10:00:00Z',
				}),
			];

			const result = getUserAttendanceSummaries(entries);

			expect(result[0].user_name).toBe('Desconocido');
		});
	});
});
