// Suppliers are identified by business_name (razón social) when set, falling back to name.
export function getSupplierDisplayName(supplier: {
	name: string;
	business_name?: string | null;
}): string {
	return supplier.business_name?.trim() || supplier.name;
}
