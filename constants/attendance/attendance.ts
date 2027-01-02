export const TARGET_LOCATION = {
	latitude: -33.12014693131956,
	longitude: -64.34463907854392,
};

export const DEFAULT_RADIUS_METERS = 50;

export const DEFAULT_TOLERANCE_MINUTES = 0;

export const DEFAULT_PRICE_HOUR = 0;
export const DEFAULT_PRICE_HOUR_50 = 0;
export const DEFAULT_PRICE_HOUR_100 = 0;

export const ENTRY_TYPES = [
	{ value: 'regular_in', label: 'Entrada' },
	{ value: 'regular_out', label: 'Salida' },
];

// Description set by close_pending_attendance_entries() (schema-supabase/attendance/attendance_entries.sql)
// on the 23:59 auto-generated 'regular_out' for anyone still clocked in.
export const AUTO_CLOSE_OUT_DESCRIPTION = 'Salida automática por cierre de jornada';
