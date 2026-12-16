import { matchesClientSearch } from '@/lib/clients/display-name';

describe('matchesClientSearch', () => {
	const client = { name: 'Andrés', last_name: 'Gómez', business_name: null };

	it('matches "Nombre Apellido" order', () => {
		expect(matchesClientSearch('Andres Gomez', client)).toBe(true);
	});

	it('matches "Apellido Nombre" order', () => {
		expect(matchesClientSearch('Gomez Andres', client)).toBe(true);
	});

	it('is accent-insensitive', () => {
		expect(matchesClientSearch('andrés gómez', client)).toBe(true);
	});

	it('matches a single partial token', () => {
		expect(matchesClientSearch('gomez', client)).toBe(true);
	});

	it('requires every token to be present', () => {
		expect(matchesClientSearch('andres perez', client)).toBe(false);
	});
});
