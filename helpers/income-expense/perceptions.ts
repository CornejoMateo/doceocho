import { roundToTwoDecimals, parseArsToNumber } from '@/utils/formats-money';

// Sentinel typeId for the "Otro" row option (manual name, not yet in the catalog).
export const OTHER_PERCEPTION_TYPE = '__other__';

// One tax perception line on an income/expense: a catalog type (id) + a name snapshot + amount (>0, 2 decimals).
// type_id is null for legacy rows saved before the perception-types catalog existed (free-text name only).
export type Perception = { type_id: number | null; name: string | null; amount: number };

// Row shape used by forms while typing. typeId is '' (unselected), a numeric id as string, or OTHER_PERCEPTION_TYPE.
// name only applies when typeId === OTHER_PERCEPTION_TYPE (user-entered custom type name); amount kept as a
// formatted string, like netAmount.
export type PerceptionFormRow = { typeId: string; name: string; amountStr: string };

export type PerceptionTypeLike = { id: number; name: string };

export function sumPerceptions(perceptions: Perception[]): number {
	return roundToTwoDecimals(perceptions.reduce((sum, p) => sum + Number(p.amount || 0), 0));
}

export function sumPerceptionRows(rows: PerceptionFormRow[]): number {
	return roundToTwoDecimals(rows.reduce((sum, r) => sum + parseArsToNumber(r.amountStr), 0));
}

// Trims/rounds for submission; DB trigger is still the authoritative validator.
export function normalizePerceptions(perceptions: Perception[]): Perception[] {
	return perceptions.map((p) => ({
		type_id: p.type_id ?? null,
		name: p.name?.trim() || null,
		amount: roundToTwoDecimals(Number(p.amount) || 0),
	}));
}

export function perceptionsToRows(perceptions: Perception[]): PerceptionFormRow[] {
	// Legacy rows with no type_id start unselected on edit — the user must pick a type (or "Otro").
	return perceptions.map((p) => ({
		typeId: p.type_id ? String(p.type_id) : '',
		name: '',
		amountStr: amountToInputString(p.amount),
	}));
}

function amountToInputString(amount: number): string {
	// Mirrors formatCurrencyWithoutSymbol's 2-decimal shape without the thousands grouping quirks.
	return amount.toFixed(2).replace('.', ',');
}

// Converts form rows to persisted Perceptions; drops rows the user left completely empty.
// Rows must already be resolved (see resolvePerceptionRows) — every non-empty row's typeId should be
// either empty (dropped if amount is also empty) or a real numeric id, never OTHER_PERCEPTION_TYPE.
export function rowsToPerceptions(rows: PerceptionFormRow[]): Perception[] {
	return rows
		.filter((r) => r.typeId.trim() !== '' || r.amountStr.trim() !== '')
		.map((r) => ({
			type_id: r.typeId && r.typeId !== OTHER_PERCEPTION_TYPE ? Number(r.typeId) : null,
			name: r.name.trim() || null,
			amount: roundToTwoDecimals(parseArsToNumber(r.amountStr)),
		}));
}

// True if any non-empty row is missing a type, is missing a name for "Otro", or has an invalid
// (non-positive) amount; used to block submit.
export function hasInvalidPerceptionRow(rows: PerceptionFormRow[]): boolean {
	return rows.some((row) => {
		const hasAmount = row.amountStr.trim() !== '';
		const hasType = row.typeId.trim() !== '';
		if (!hasAmount && !hasType) return false; // fully empty row, dropped silently
		if (!hasType) return true; // amount without a type
		if (row.typeId === OTHER_PERCEPTION_TYPE && row.name.trim() === '') return true; // "Otro" without a name
		const amount = roundToTwoDecimals(parseArsToNumber(row.amountStr));
		return !Number.isFinite(amount) || amount <= 0;
	});
}

// True for a Postgres unique-violation (23505), with a defense-in-depth message/details fallback —
// mirrors isDuplicateTaxIdError in helpers/suppliers/suppliers.ts.
function isDuplicateNameError(error: any): boolean {
	if (error?.code === '23505') return true;
	const msg = String(error?.message ?? '');
	const details = String(error?.details ?? '');
	const constraint = String(error?.constraint ?? '');
	return [msg, details, constraint].some((v) => v.includes('perception_types_name_unique_idx'));
}

export async function resolvePerceptionRows<T extends PerceptionTypeLike>(
	rows: PerceptionFormRow[],
	existingTypes: T[],
	createType: (name: string) => Promise<{ data: T | null; error: any }>,
	listExisting: () => Promise<{ data: T[] | null; error: any }>
): Promise<{ rows: PerceptionFormRow[]; createdTypes: T[] }> {
	const byId = new Map(existingTypes.map((t) => [t.id, t]));
	const byLowerName = new Map(existingTypes.map((t) => [t.name.trim().toLowerCase(), t]));
	const createdTypes: T[] = [];
	const resolvedRows = [...rows];

	for (let i = 0; i < resolvedRows.length; i++) {
		const row = resolvedRows[i];
		if (row.typeId === OTHER_PERCEPTION_TYPE) {
			const trimmedName = row.name.trim();
			if (!trimmedName) continue; // left to hasInvalidPerceptionRow to flag
			const key = trimmedName.toLowerCase();
			let match = byLowerName.get(key);
			if (!match) {
				const { data, error } = await createType(trimmedName);
				if (data) {
					match = data;
				} else if (isDuplicateNameError(error)) {
					const { data: refreshed, error: refetchError } = await listExisting();
					const found = refetchError
						? undefined
						: (refreshed ?? []).find((t) => t.name.trim().toLowerCase() === key);
					if (!found) throw error;
					match = found;
				} else {
					throw error ?? new Error('No se pudo crear el tipo de percepción.');
				}
				byLowerName.set(key, match);
				byId.set(match.id, match);
				createdTypes.push(match);
			}
			resolvedRows[i] = { ...row, typeId: String(match.id), name: match.name };
			continue;
		}
		if (row.typeId === '') continue;
		const existing = byId.get(Number(row.typeId));
		if (existing) resolvedRows[i] = { ...row, name: existing.name };
	}

	return { rows: resolvedRows, createdTypes };
}
