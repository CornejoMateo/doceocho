import { ALL_VIEW_KEYS } from '@/helpers/permissions/views';

export function withEditViews(views: string[], edits: string[]): string[] {
	const result = [...views];
	const add = (key: string) => {
		if (!result.includes(key)) result.push(key);
	};

	for (const key of edits) {
		if (!ALL_VIEW_KEYS.includes(key)) continue;

		const moduleKey = key.split('.')[0];
		if (moduleKey !== key) add(moduleKey);
		add(key);
	}

	return result;
}
