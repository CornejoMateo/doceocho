import { useState, useEffect } from 'react';
import { getChecklistsByWorkId, Checklist } from '@/lib/checklists/checklists';
import { getWorkById } from '@/lib/works/works';
import { getClientById } from '@/lib/clients/clients';
import { getClientTextFormat } from '@/lib/clients/display-name';

export function useWorkChecklistData(workId: number) {
	const [clientData, setClientData] = useState<{
		id: number;
		name: string;
		phone_number: string;
	} | null>(null);
	const [workData, setWorkData] = useState<{
		id: number;
		locality: string;
		address: string;
		general_note?: string | null;
	} | null>(null);
	const [checklists, setChecklists] = useState<Checklist[]>([]);
	const [loading, setLoading] = useState(false);

	const loadChecklists = async () => {
		setLoading(true);

		try {
			const { data: work } = await getWorkById(workId);

			if (work) {
				setWorkData({
					id: work.id,
					locality: work.locality || '',
					address: work.address || '',
					general_note: work.general_note || null,
				});

				if (work.client_id) {
					const { data: client } = await getClientById(work.client_id);
					if (client) {
						setClientData({
							id: work.client_id,
							name: getClientTextFormat(client),
							phone_number: client.phone_number || '',
						});
					}
				}
			}

			const { data } = await getChecklistsByWorkId(workId);

			if (data) {
				setChecklists(data);
			}
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		loadChecklists();
	}, [workId]);

	return {
		clientData,
		workData,
		checklists,
		loading,
		reload: loadChecklists,
	};
}
