export type SupplierNameFields = {
	name: string;
	business_name?: string | null;
};

// Suppliers are identified by business_name (razón social) when set, falling back to name.
// New suppliers always have a business_name; the final fallback only covers legacy rows that lack one.
export function getSupplierDisplayName(supplier: SupplierNameFields): string {
	return supplier.business_name?.trim() || supplier.name?.trim() || 'Proveedor sin nombre';
}

// Secondary line: the supplier's own name, shown only when business_name is the primary line.
export function getSupplierSecondaryName(supplier: SupplierNameFields): string | null {
	if (!supplier.business_name?.trim()) return null;
	const trimmedName = supplier.name?.trim();
	return trimmedName || null;
}

// Single-line format for text-only surfaces (PDF, Excel, plain lists): "Razón social (Nombre)".
export function getSupplierTextFormat(supplier: SupplierNameFields): string {
	const primary = getSupplierDisplayName(supplier);
	const secondary = getSupplierSecondaryName(supplier);
	return secondary ? `${primary} (${secondary})` : primary;
}
