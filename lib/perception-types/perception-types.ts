import { getSupabaseClient } from '../supabase-client';

export type PerceptionType = {
	id: number;
	created_at: string;
	name: string;
	is_active: boolean;
};

export type PerceptionTypeInput = { name: string };

const TABLE = 'perception_types';

export async function listPerceptionTypes(): Promise<{
	data: PerceptionType[] | null;
	error: any;
}> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase.from(TABLE).select('*').order('name', { ascending: true });
	return { data, error };
}

export async function createPerceptionType(
	input: PerceptionTypeInput
): Promise<{ data: PerceptionType | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.insert({ name: input.name.trim() })
		.select()
		.single();
	return { data, error };
}

export async function updatePerceptionType(
	id: number,
	updates: PerceptionTypeInput
): Promise<{ data: PerceptionType | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.update({ name: updates.name.trim() })
		.eq('id', id)
		.select()
		.single();
	return { data, error };
}

export async function deactivatePerceptionType(
	id: number
): Promise<{ data: PerceptionType | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.update({ is_active: false })
		.eq('id', id)
		.select()
		.single();
	return { data, error };
}

export async function reactivatePerceptionType(
	id: number
): Promise<{ data: PerceptionType | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.update({ is_active: true })
		.eq('id', id)
		.select()
		.single();
	return { data, error };
}
