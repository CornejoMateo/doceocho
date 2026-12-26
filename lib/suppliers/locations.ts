import type { Supplier } from './suppliers';

export type DisplayLocation = {
	name: string | null;
	address: string | null;
	locality: string | null;
	province: string | null;
};

type LocationSource = Pick<Supplier, 'locality' | 'address' | 'locations'>;

// Falls back to the legacy single-location columns only when `locations` is null/undefined
// (the supplier_locations join couldn't be loaded, e.g. the migration hasn't run yet).
// A genuinely empty array means the supplier has zero locations right now (possibly because
// the user deleted them all) — that must NOT resurrect the legacy columns.
export function getSupplierLocations(supplier: LocationSource): DisplayLocation[] {
	if (supplier.locations != null) {
		return supplier.locations.map((l) => ({
			name: l.name,
			address: l.address,
			locality: l.locality,
			province: l.province,
		}));
	}
	if (supplier.address || supplier.locality) {
		return [{ name: null, address: supplier.address, locality: supplier.locality, province: null }];
	}
	return [];
}

export function getSupplierLocalities(supplier: LocationSource): string[] {
	return getSupplierLocations(supplier)
		.map((l) => l.locality?.trim())
		.filter((l): l is string => !!l);
}

// Flattened text for free-text search across every location's fields.
export function getSupplierLocationsSearchText(supplier: LocationSource): string {
	return getSupplierLocations(supplier)
		.flatMap((l) => [l.name, l.address, l.locality, l.province])
		.filter(Boolean)
		.join(' ');
}
