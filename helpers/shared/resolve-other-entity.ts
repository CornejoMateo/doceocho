export const OTHER_ENTITY_OPTION = '__other__';

export type OtherEntityLike = { id: number; name: string; is_active?: boolean };

export function isDuplicateNameError(error: any, constraintHint?: string): boolean {
	if (error?.code !== '23505') return false;
	if (!constraintHint) return true;
	// A hint means the caller wants only ITS constraint/index to match, not any 23505 on the table.
	const msg = String(error?.message ?? '');
	const details = String(error?.details ?? '');
	const constraint = String(error?.constraint ?? '');
	return [msg, details, constraint].some((v) => v.includes(constraintHint));
}

function isRlsBlockedUpdate(error: any): boolean {
	return error?.code === 'PGRST116';
}

export function upsertById<T extends { id: number }>(list: T[], updates: T[]): T[] {
	if (updates.length === 0) return list;
	const byId = new Map(list.map((item) => [item.id, item]));
	updates.forEach((u) => byId.set(u.id, u));
	return Array.from(byId.values());
}

export async function resolveOtherEntity<T extends OtherEntityLike>(
	name: string,
	existing: T[],
	createFn: (name: string) => Promise<{ data: T | null; error: any }>,
	listExisting: () => Promise<{ data: T[] | null; error: any }>,
	reactivateFn?: (id: number) => Promise<{ data: T | null; error: any }>,
	duplicateConstraintHint?: string
): Promise<T> {
	const trimmed = name.trim();
	const key = trimmed.toLowerCase();

	const reuse = async (candidate: T): Promise<T> => {
		if (candidate.is_active === false && reactivateFn) {
			const { data, error } = await reactivateFn(candidate.id);
			if (error && !isRlsBlockedUpdate(error)) throw error;
			return data ?? candidate;
		}
		return candidate;
	};

	const match = existing.find((e) => e.name.trim().toLowerCase() === key);
	if (match) return reuse(match);

	const { data, error } = await createFn(trimmed);
	if (data) return data;
	if (!isDuplicateNameError(error, duplicateConstraintHint)) {
		throw error ?? new Error('No se pudo crear el registro.');
	}

	const { data: refreshed, error: refetchError } = await listExisting();
	if (refetchError) throw error;
	const found = (refreshed ?? []).find((e) => e.name.trim().toLowerCase() === key);
	if (!found) throw error;
	return reuse(found);
}
