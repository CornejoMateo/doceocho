/**
 * Edit implies view, in reverse: when a view (or its module view) is taken away, the matching
 * edit must go with it. Mirrors the can_edit/edit_allowed check in schema-supabase/users/user-edits.sql.
 */
export function pruneEditsToViews(edits: string[], views: string[]): string[] {
	return edits.filter((key) => {
		const moduleKey = key.split('.')[0];
		return views.includes(key) && views.includes(moduleKey);
	});
}
