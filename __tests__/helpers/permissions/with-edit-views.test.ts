import { withEditViews } from '@/helpers/permissions/with-edit-views';

describe('helpers/permissions/with-edit-views', () => {
	test('a tab edit adds the tab and its module view', () => {
		expect(withEditViews([], ['clients.budgets'])).toEqual(['clients', 'clients.budgets']);
	});

	test('a module-level edit adds only that key', () => {
		expect(withEditViews([], ['kanban'])).toEqual(['kanban']);
	});

	test('dedupes against views already present, keeping stable order', () => {
		expect(withEditViews(['clients', 'kanban'], ['clients.budgets'])).toEqual([
			'clients',
			'kanban',
			'clients.budgets',
		]);
	});

	test('dedupes repeated edit keys', () => {
		expect(withEditViews([], ['clients.budgets', 'clients.budgets'])).toEqual([
			'clients',
			'clients.budgets',
		]);
	});

	test('ignores edit keys that are not valid view keys', () => {
		expect(withEditViews([], ['nope', 'clients.budgets'])).toEqual(['clients', 'clients.budgets']);
	});

	test('empty edits leaves views untouched', () => {
		expect(withEditViews(['clients'], [])).toEqual(['clients']);
	});
});
