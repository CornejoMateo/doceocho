import { pruneEditsToViews } from '@/helpers/permissions/prune-edits-to-views';

describe('helpers/permissions/prune-edits-to-views', () => {
	test('keeps an edit whose tab and module views are both present', () => {
		expect(pruneEditsToViews(['clients.budgets'], ['clients', 'clients.budgets'])).toEqual([
			'clients.budgets',
		]);
	});

	test('drops a tab edit when its module view is missing', () => {
		expect(pruneEditsToViews(['clients.budgets'], ['clients.budgets'])).toEqual([]);
	});

	test('drops a tab edit when the tab view itself is missing', () => {
		expect(pruneEditsToViews(['clients.budgets'], ['clients'])).toEqual([]);
	});

	test('keeps a module-level edit when its view is present', () => {
		expect(pruneEditsToViews(['kanban'], ['kanban'])).toEqual(['kanban']);
	});

	test('drops a module-level edit when its view is missing', () => {
		expect(pruneEditsToViews(['kanban'], [])).toEqual([]);
	});

	test('keeps stable order and returns a new array', () => {
		const edits = ['clients.budgets', 'kanban'];
		const result = pruneEditsToViews(edits, ['clients', 'clients.budgets', 'kanban']);

		expect(result).toEqual(['clients.budgets', 'kanban']);
		expect(result).not.toBe(edits);
	});

	test('empty edits is a no-op', () => {
		expect(pruneEditsToViews([], ['clients'])).toEqual([]);
	});
});
