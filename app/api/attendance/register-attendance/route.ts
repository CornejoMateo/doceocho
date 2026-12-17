import { NextRequest, NextResponse } from 'next/server';
import {
	getAttendanceByDate,
	createAttendance,
	createAttendanceEntry,
	getLastAttendanceEntry,
	getAttendanceSettingsForClock,
} from '@/lib/attendance/attendance-server';
import { getCurrentUser } from '@/lib/auth';
import { getLocalDate } from '@/utils/format-date';
import { isWithinRadius } from '@/helpers/attendance/distance';
import { verifyQRToken } from '@/lib/qr/qr-token';
import { getServerSupabaseClient } from '@/lib/get-server-supabase-client';
import { sendAttendanceCreatedNotification } from '@/lib/push/send-attendance-notification';
import { getUserByUid } from '@/lib/users/users';
import { TARGET_LOCATION, DEFAULT_RADIUS_METERS } from '@/constants/attendance/attendance';

export async function POST(req: NextRequest) {
	try {
		const user = await getCurrentUser();
		const { token, latitude, longitude } = await req.json();
		const userId = user?.id;

		if (!userId) {
			return NextResponse.json(
				{
					success: false,
					message: 'Usuario inválido',
				},
				{
					status: 400,
				}
			);
		}

		if (!token || typeof token !== 'string') {
			return NextResponse.json(
				{
					success: false,
					message: 'Token inválido',
				},
				{
					status: 400,
				}
			);
		}

		try {
			await verifyQRToken(token);
		} catch (qrError) {
			console.error(qrError);

			return NextResponse.json(
				{
					success: false,
					message: 'QR inválido o expirado',
				},
				{
					status: 401,
				}
			);
		}

		if (typeof latitude !== 'number' || typeof longitude !== 'number') {
			return NextResponse.json(
				{
					success: false,
					message: 'Ubicación inválida',
				},
				{
					status: 400,
				}
			);
		}

		const { data: settings, error: settingsError } = await getAttendanceSettingsForClock();

		if (settingsError) {
			throw settingsError;
		}

		const targetLatitude = settings?.target_latitude ?? TARGET_LOCATION.latitude;
		const targetLongitude = settings?.target_longitude ?? TARGET_LOCATION.longitude;
		const radiusMeters = settings?.square_meters ?? DEFAULT_RADIUS_METERS;

		if (!isWithinRadius(latitude, longitude, targetLatitude, targetLongitude, radiusMeters)) {
			return NextResponse.json(
				{
					success: false,
					message: 'Ubicación fuera del rango permitido',
				},
				{
					status: 400,
				}
			);
		}

		const today = getLocalDate();

		let attendance;

		const { data: existingAttendance, error: getError } = await getAttendanceByDate(today, userId);

		if (getError) {
			throw getError;
		}

		if (!existingAttendance) {
			const { data: newAttendance, error: createError } = await createAttendance(today, userId);

			if (createError) {
				throw createError;
			}

			attendance = newAttendance;
		} else {
			attendance = existingAttendance;
		}

		if (!attendance) {
			throw new Error('No se pudo crear la asistencia');
		}

		const { data: lastEntry, error: lastEntryError } = await getLastAttendanceEntry(attendance.id);

		if (lastEntryError) {
			throw lastEntryError;
		}

		const isClockOut = lastEntry?.type === 'regular_in' || lastEntry?.type === 'overtime_in';
		const now = new Date();

		if (isClockOut) {
			const inTime = new Date(lastEntry!.entry_time);

			if (now.getTime() <= inTime.getTime()) {
				return NextResponse.json(
					{
						success: false,
						message: 'La salida debe ser posterior a la entrada registrada',
					},
					{
						status: 400,
					}
				);
			}
		}

		const entryType = isClockOut ? 'regular_out' : 'regular_in';

		const { error: entryError } = await createAttendanceEntry({
			attendance_id: attendance.id,
			type: entryType,
			entry_time: now.toISOString(),
			latitude,
			longitude,
			description: null,
		});

		if (entryError) {
			throw entryError;
		}

		try {
			const supabase = await getServerSupabaseClient();
			const { after } = await import('next/server');
			after(async () => {
				try {
					const { data: userProfile } = await getUserByUid(user.id, supabase);
					await sendAttendanceCreatedNotification(
						supabase,
						userProfile?.username ?? 'Usuario',
						entryType
					);
				} catch (error: any) {
					console.error('Failed to send client notification:', error.message);
				}
			});
		} catch (e) {
			// Notification failure must never fail the attendance registration
			console.error('Failed to schedule attendance notification:', e);
		}

		return NextResponse.json({
			success: true,
			entryType,
		});
	} catch (error) {
		console.error(error);

		return NextResponse.json(
			{
				success: false,
				message: 'No se pudo registrar el fichaje',
			},
			{
				status: 500,
			}
		);
	}
}
