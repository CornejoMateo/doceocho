// Shared "Condición frente al IVA" options, used by suppliers and company settings.
export const VAT_CONDITIONS = [
	'IVA Responsable Inscripto',
	'Monotributista',
	'IVA Exento',
	'Consumidor Final',
];

// Sentinel for "no seleccionado" in vat_condition Selects (radix Select items can't have value="").
export const NO_VAT_CONDITION = '__none__';
