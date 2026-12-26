import { deleteFolderBudgetWithBudgets } from '../budgets/folder_budgets';
import { getSupabaseClient } from '../supabase-client';
import { ChecklistItem, deleteChecklist } from '@/lib/checklists/checklists';
import type { SupabaseClient } from '@supabase/supabase-js';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { getLocalDate } from '@/utils/format-date';
import { getClientDisplayName, getClientSecondaryName } from '@/lib/clients/display-name';
import { getArchitectDisplayName } from '@/lib/architects/display-name';

export type Work = {
	id: number;
	name: string | null;
	created_at?: string;
	locality?: string | null;
	address?: string | null;
	client_id?: number | null;
	client_name?: string | null;
	client_last_name?: string | null;
	// Display name (business_name primary or Apellido Nombre) and secondary line, set alongside client_name/client_last_name.
	client_display_name?: string | null;
	client_secondary_name?: string | null;
	status?: string | null;
	completion_date?: string | null;
	// Legacy free-text architect name, kept for works never linked to an architect record.
	architect?: string | null;
	architect_id?: number | null;
	// Resolved display name: the linked architect's current business_name, or the legacy text.
	architect_display_name?: string | null;
	general_note?: string | null;
	balance_id?: string | null;
	furniture?: string | null;
	zone?: string | null;
	hood?: string | null;
	clients?: {
		name: string;
		last_name: string;
		business_name?: string | null;
	} | null;
	architects?: {
		name?: string | null;
		last_name?: string | null;
		business_name?: string | null;
	} | null;
};

const WORKS_ARCHITECT_JOIN = 'architects:architect_id(name, last_name, business_name)';

/** The linked architect's current name takes priority; legacy free text is the fallback for old works. */
function resolveArchitectDisplayName(work: {
	architect_id?: number | null;
	architect?: string | null;
	architects?: {
		name?: string | null;
		last_name?: string | null;
		business_name?: string | null;
	} | null;
}): string | null {
	if (work.architect_id && work.architects) {
		return getArchitectDisplayName(work.architects);
	}
	return work.architect?.trim() || null;
}

function withArchitectDisplayName<T extends Work>(work: T): T {
	return { ...work, architect_display_name: resolveArchitectDisplayName(work) };
}

export type WorkWithProgress = Work & {
	tasks: ChecklistItem[];
	progress: number;
	hasNotes: boolean;
	hasBudget: boolean;
};

export type WorkFileItem = {
	id: number;
	uploaded_at?: string;
	path: string | null;
	title: string | null;
	description: string | null;
	type?: string | null;
	size?: number | null;
};

const TABLE = 'works';

export async function listWorks(): Promise<{ data: Work[] | null; error: any }> {
	try {
		const supabase = getSupabaseClient();

		// Hacer un JOIN con la tabla clients para obtener los nombres
		const { data, error } = await supabase
			.from('works')
			.select(
				`
					*,
					clients:client_id (name, last_name, business_name),
					${WORKS_ARCHITECT_JOIN}
				`
			)
			.order('created_at', { ascending: false });

		if (error) {
			console.error('Error en la consulta de obras con JOIN:', {
				message: error.message,
				details: error.details,
			});
			return { data: null, error };
		}

		// mapping date to include client names
		const worksWithClientNames = data.map((work) =>
			withArchitectDisplayName({
				...work,
				client_name: work.clients?.name || null,
				client_last_name: work.clients?.last_name || null,
				client_display_name: work.clients ? getClientDisplayName(work.clients) : null,
				client_secondary_name: work.clients ? getClientSecondaryName(work.clients) : null,
			})
		);

		return { data: worksWithClientNames, error: null };
	} catch (error) {
		console.error('Error inesperado en listWorks:', error);
		return {
			data: null,
			error: error instanceof Error ? error : new Error('Error desconocido'),
		};
	}
}

export async function getWorkById(id: number): Promise<{ data: Work | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.select(
			`
				*,
				clients:client_id (name, last_name, business_name),
				${WORKS_ARCHITECT_JOIN}
			`
		)
		.eq('id', id)
		.single();

	if (data && data.clients) {
		data.client_name = data.clients.name;
		data.client_last_name = data.clients.last_name;
		data.client_display_name = getClientDisplayName(data.clients);
		data.client_secondary_name = getClientSecondaryName(data.clients);
	}

	return { data: data ? withArchitectDisplayName(data) : data, error };
}

export async function getWorksByIds(ids: number[]): Promise<{ data: Work[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const { data, error } = await supabase
		.from(TABLE)
		.select('id, name, locality, address')
		.in('id', ids);

	return { data, error };
}

export async function createWork(
	work: Omit<Work, 'id' | 'created_at'>,
	supabaseClient?: SupabaseClient
): Promise<{ data: Work | null; error: any }> {
	const supabase = supabaseClient ?? getSupabaseClient();
	const payload = {
		...work,
		...(work.status ? buildWorkStatusChanges(work.status, work.completion_date) : {}),
	};
	const { data, error } = await supabase
		.from(TABLE)
		.insert(payload)
		.select(`*, ${WORKS_ARCHITECT_JOIN}`)
		.single();
	return { data: data ? withArchitectDisplayName(data) : data, error };
}

export async function updateWork(
	id: number,
	changes: Partial<Work>
): Promise<{ data: Work | null; error: any }> {
	const supabase = getSupabaseClient();
	const { data, error } = await supabase
		.from(TABLE)
		.update(changes)
		.eq('id', id)
		.select(`*, ${WORKS_ARCHITECT_JOIN}`)
		.single();
	return { data: data ? withArchitectDisplayName(data) : data, error };
}

export function buildWorkStatusChanges(
	newStatus: string,
	completionDate?: string | null
): Pick<Work, 'status' | 'completion_date'> {
	if (newStatus === 'completed') {
		return { status: newStatus, completion_date: completionDate || getLocalDate() };
	}
	return { status: newStatus, completion_date: null };
}

export async function changeWorkStatus(
	workId: number,
	newStatus: string,
	options: { completionDate?: string | null } = {}
): Promise<{ data: Work | null; error: any }> {
	return updateWork(workId, buildWorkStatusChanges(newStatus, options.completionDate));
}

export async function deleteWork(id: number): Promise<{ data: null; error: any }> {
	const supabase = getSupabaseClient();

	const { data: checklists, error: checklistsError } = await supabase
		.from('checklists')
		.select('id')
		.eq('work_id', id);

	if (checklistsError) {
		return { data: null, error: checklistsError };
	}

	try {
		await Promise.all(
			(checklists ?? []).map(async (checklist) => {
				const { error } = await deleteChecklist(checklist.id);

				if (error) {
					throw error;
				}
			})
		);
	} catch (error) {
		return { data: null, error };
	}

	const { data: folderBudgets, error: folderBudgetsError } = await supabase
		.from('folder_budgets')
		.select('id')
		.eq('work_id', id);

	if (folderBudgetsError) {
		return { data: null, error: folderBudgetsError };
	}

	try {
		await Promise.all(
			(folderBudgets ?? []).map(async (folderBudget) => {
				const { error } = await deleteFolderBudgetWithBudgets(folderBudget.id);

				if (error) {
					throw error;
				}
			})
		);
	} catch (error) {
		return { data: null, error };
	}

	try {
		const { data: files, error: filesError } = await supabase
			.from('files_client')
			.select('id')
			.eq('work_id', id);

		if (filesError) {
			return { data: null, error: filesError };
		}

		await Promise.all(
			(files ?? []).map(async (file) => {
				const { success, error } = await deleteWorkFile(file.id);

				if (!success) {
					throw error;
				}
			})
		);
	} catch (error) {
		return { data: null, error };
	}

	const { error } = await supabase.from(TABLE).delete().eq('id', id);

	return { data: null, error };
}

export async function getWorksByClientId(
	clientId: number
): Promise<{ data: Work[] | null; error: any }> {
	try {
		console.log('Buscando obras para el cliente ID:', clientId);
		const supabase = getSupabaseClient();

		// Realizar la consulta directamente
		const { data, error } = await supabase
			.from('works')
			.select(`*, ${WORKS_ARCHITECT_JOIN}`)
			.eq('client_id', clientId)
			.order('created_at', { ascending: false });

		if (error) {
			console.error('Error en la consulta de obras:', error);
			return { data: null, error };
		}

		return { data: data.map(withArchitectDisplayName), error: null };
	} catch (error) {
		console.error('Error inesperado en getWorksByClientId:', {
			error,
			message: error instanceof Error ? error.message : 'Error desconocido',
		});
		return {
			data: null,
			error: error instanceof Error ? error.message : 'Error desconocido',
		};
	}
}

/** Count of works linked to this architect, used before deleting the architect. */
export async function getWorksCountByArchitectId(
	architectId: number
): Promise<{ data: number | null; error: any }> {
	try {
		const supabase = getSupabaseClient();
		const { count, error } = await supabase
			.from('works')
			.select('*', { count: 'exact', head: true })
			.eq('architect_id', architectId);

		if (error) {
			return { data: null, error };
		}

		return { data: count ?? 0, error: null };
	} catch (error) {
		console.error('Error inesperado en getWorksCountByArchitectId:', {
			error,
			message: error instanceof Error ? error.message : 'Error desconocido',
		});
		return {
			data: null,
			error: error instanceof Error ? error.message : 'Error desconocido',
		};
	}
}

export async function getWorksInProgressCount(): Promise<{ data: number | null; error: any }> {
	try {
		const supabase = getSupabaseClient();
		const { count, error } = await supabase
			.from('works')
			.select('*', { count: 'exact', head: true })
			.eq('status', 'in_progress');

		if (error) {
			return { data: null, error };
		}

		return { data: count ?? 0, error: null };
	} catch (error) {
		console.error('Error inesperado en getWorksInProgressCount:', {
			error,
			message: error instanceof Error ? error.message : 'Error desconocido',
		});
		return {
			data: null,
			error: error instanceof Error ? error.message : 'Error desconocido',
		};
	}
}

export async function updateWorkGeneralNote(
	id: number,
	generalNote: string | null
): Promise<{ data: Work | null; error: any }> {
	try {
		const supabase = getSupabaseClient();
		const { data, error } = await supabase
			.from('works')
			.update({ general_note: generalNote })
			.eq('id', id)
			.select(
				`
        *,
        clients:client_id (name, last_name, business_name),
        ${WORKS_ARCHITECT_JOIN}
      `
			)
			.single();

		if (error) {
			console.error('Error al actualizar nota general:', error);
			return { data: null, error };
		}

		// Map client data
		if (data && data.clients) {
			data.client_name = data.clients.name;
			data.client_last_name = data.clients.last_name;
			data.client_display_name = getClientDisplayName(data.clients);
			data.client_secondary_name = getClientSecondaryName(data.clients);
		}

		return { data: data ? withArchitectDisplayName(data) : data, error: null };
	} catch (error) {
		console.error('Error inesperado en updateWorkGeneralNote:', {
			error,
			message: error instanceof Error ? error.message : 'Error desconocido',
		});
		return {
			data: null,
			error: error instanceof Error ? error.message : 'Error desconocido',
		};
	}
}

export async function getWorksThisWeek(): Promise<{ data: Work[] | null; error: any }> {
	const supabase = getSupabaseClient();

	const nowArgentina = toZonedTime(new Date(), 'America/Argentina/Buenos_Aires');

	const dayOfWeek = nowArgentina.getDay(); // 0=domingo, 1=lunes...

	const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

	const startOfWeekLocal = new Date(nowArgentina);
	startOfWeekLocal.setDate(nowArgentina.getDate() - diffToMonday);
	startOfWeekLocal.setHours(0, 0, 0, 0);

	const startOfWeekUTC = fromZonedTime(startOfWeekLocal, 'America/Argentina/Buenos_Aires');

	const { data, error } = await supabase
		.from(TABLE)
		.select(
			`
			*,
			clients:client_id (name, last_name, business_name),
			${WORKS_ARCHITECT_JOIN}
		`
		)
		.gte('created_at', startOfWeekUTC.toISOString())
		.order('created_at', { ascending: false });

	if (error) {
		return { data: null, error };
	}

	const worksWithClientNames = data.map((work) =>
		withArchitectDisplayName({
			...work,
			client_name: work.clients?.name || null,
			client_last_name: work.clients?.last_name || null,
			client_display_name: work.clients ? getClientDisplayName(work.clients) : null,
			client_secondary_name: work.clients ? getClientSecondaryName(work.clients) : null,
		})
	);

	return { data: worksWithClientNames, error: null };
}

export async function getFileByWorkId(
	workId: number
): Promise<{ data: WorkFileItem[] | null; error: any }> {
	const supabase = getSupabaseClient();

	try {
		if (!workId) {
			return { data: null, error: new Error('Invalid work id') };
		}

		const { data: files, error: listError } = await supabase
			.from('files_client')
			.select('*')
			.eq('work_id', workId)
			.order('id', { ascending: true });

		if (listError) {
			return { data: null, error: listError };
		}

		return { data: files ?? [], error: null };
	} catch (err) {
		console.error('Unexpected error listing work files:', err);
		return { data: null, error: err };
	}
}

export async function uploadWorkFile(
	workId: number,
	file: File,
	title?: string | null,
	description?: string | null
): Promise<{ data: WorkFileItem | null; error: any }> {
	try {
		const supabase = getSupabaseClient();

		const fileExt = file.name.split('.').pop();
		const fileName = `${crypto.randomUUID()}.${fileExt}`;
		const filePath = `${workId}/${fileName}`;

		const { error: uploadError } = await supabase.storage
			.from('works-files')
			.upload(filePath, file, file.type ? undefined : { contentType: 'application/octet-stream' });

		if (uploadError) {
			return { data: null, error: uploadError };
		}

		const { data: fileRecord, error: dbError } = await supabase
			.from('files_client')
			.insert({
				path: filePath,
				work_id: workId,
				title: title || null,
				description: description || null,
				type: file.type || null,
				size: file.size,
			})
			.select()
			.single();

		if (dbError) {
			await supabase.storage.from('works-files').remove([filePath]);
			return { data: null, error: dbError };
		}

		return { data: fileRecord ?? null, error: null };
	} catch (err) {
		console.error('Unexpected error uploading work file:', err);
		return { data: null, error: err };
	}
}

export async function deleteWorkFile(fileId: number): Promise<{ success: boolean; error: any }> {
	try {
		const supabase = getSupabaseClient();

		const { data: fileRecord, error: fetchError } = await supabase
			.from('files_client')
			.select('path')
			.eq('id', fileId)
			.single();

		if (fetchError) {
			return { success: false, error: fetchError };
		}

		if (!fileRecord || !fileRecord.path) {
			return { success: false, error: 'File record not found or missing path' };
		}

		const { data: fileBlob, error: downloadError } = await supabase.storage
			.from('works-files')
			.download(fileRecord.path);

		if (downloadError) {
			return { success: false, error: downloadError };
		}

		const { error: deleteStorageError } = await supabase.storage
			.from('works-files')
			.remove([fileRecord.path]);

		if (deleteStorageError) {
			return { success: false, error: deleteStorageError };
		}

		const { error: deleteDbError } = await supabase.from('files_client').delete().eq('id', fileId);

		if (deleteDbError) {
			const { error: reuploadError } = await supabase.storage
				.from('works-files')
				.upload(fileRecord.path, fileBlob, { upsert: true });

			if (reuploadError) {
				console.error('Failed to restore file to storage after DB delete failure:', reuploadError);
				return {
					success: false,
					error: { deleteDbError, reuploadError },
				};
			}

			return { success: false, error: deleteDbError };
		}

		return { success: true, error: null };
	} catch (err) {
		console.error('Unexpected error deleting work file:', err);
		return { success: false, error: err };
	}
}
