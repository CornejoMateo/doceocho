// The 23 provinces plus the Ciudad Autónoma de Buenos Aires (CABA), alphabetically ordered.
export const ARGENTINE_PROVINCES = [
	'Buenos Aires',
	'Catamarca',
	'Chaco',
	'Chubut',
	'Ciudad Autónoma de Buenos Aires',
	'Córdoba',
	'Corrientes',
	'Entre Ríos',
	'Formosa',
	'Jujuy',
	'La Pampa',
	'La Rioja',
	'Mendoza',
	'Misiones',
	'Neuquén',
	'Río Negro',
	'Salta',
	'San Juan',
	'San Luis',
	'Santa Cruz',
	'Santa Fe',
	'Santiago del Estero',
	'Tierra del Fuego, Antártida e Islas del Atlántico Sur',
	'Tucumán',
] as const;

export type ArgentineProvince = (typeof ARGENTINE_PROVINCES)[number];
