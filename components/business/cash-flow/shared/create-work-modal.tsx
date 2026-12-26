'use client';

import { useEffect, useRef, useState } from 'react';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { WorkForm } from '@/components/business/works/work-form';
import { EntityCombobox } from '@/components/business/cash-flow/shared/entity-combobox';
import { Work } from '@/lib/works/works';
import { Client, listClients, getClientById } from '@/lib/clients/clients';
import {
	getClientDisplayName,
	getClientSecondaryName,
	getClientSearchKeywords,
} from '@/lib/clients/display-name';
import { createWorkAction } from '@/actions/works/create-work';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';

type CreateWorkModalProps = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	clientId: number | null;
	onCreated: (work: Work) => void;
};

// Matches use-toast's own default; the loading toast dismisses itself this long after settling.
const RESULT_TOAST_DISMISS_DELAY = 5000;

export function CreateWorkModal({ open, onOpenChange, clientId, onCreated }: CreateWorkModalProps) {
	const { toast } = useToast();
	const needsClientPicker = clientId == null;
	const [clients, setClients] = useState<Client[]>([]);
	const [clientsLoading, setClientsLoading] = useState(false);
	const [clientsLoadError, setClientsLoadError] = useState(false);
	const [pickedClientId, setPickedClientId] = useState('');
	const [clientError, setClientError] = useState(false);
	const [saving, setSaving] = useState(false);
	const [fixedClientArchitectId, setFixedClientArchitectId] = useState<number | null>(null);
	const submittingRef = useRef(false);
	const clientsRequestIdRef = useRef(0);

	const fetchClients = () => {
		const requestId = ++clientsRequestIdRef.current;
		setClientsLoading(true);
		setClientsLoadError(false);
		listClients()
			.then(({ data, error }) => {
				if (requestId !== clientsRequestIdRef.current) return;
				if (error || !data) {
					setClientsLoadError(true);
					setClients([]);
					return;
				}
				setClients(data);
			})
			.catch(() => {
				if (requestId !== clientsRequestIdRef.current) return;
				setClientsLoadError(true);
				setClients([]);
			})
			.finally(() => {
				if (requestId === clientsRequestIdRef.current) setClientsLoading(false);
			});
	};

	useEffect(() => {
		if (!open || !needsClientPicker) return;
		fetchClients();
	}, [open, needsClientPicker]);

	// When the client is already fixed (not picked in this modal), fetch it just for its architect.
	useEffect(() => {
		if (!open || needsClientPicker || clientId == null) {
			setFixedClientArchitectId(null);
			return;
		}
		let cancelled = false;
		getClientById(clientId).then(({ data }) => {
			if (!cancelled) setFixedClientArchitectId(data?.architect_id ?? null);
		});
		return () => {
			cancelled = true;
		};
	}, [open, needsClientPicker, clientId]);

	useEffect(() => {
		if (!open) {
			setPickedClientId('');
			setClientError(false);
			setClientsLoadError(false);
		}
	}, [open]);

	const clientOptions = clients.map((client) => ({
		id: client.id,
		label: getClientDisplayName(client),
		sublabel: getClientSecondaryName(client) ?? undefined,
		keywords: getClientSearchKeywords(client),
	}));

	const pickedClientArchitectId = needsClientPicker
		? (clients.find((c) => String(c.id) === pickedClientId)?.architect_id ?? null)
		: null;
	const defaultArchitectId = needsClientPicker ? pickedClientArchitectId : fixedClientArchitectId;

	const handleSave = async (workData: Omit<Work, 'id' | 'created_at' | 'client_id'>) => {
		if (submittingRef.current) return;
		const resolvedClientId = clientId ?? (pickedClientId ? Number(pickedClientId) : null);
		if (!resolvedClientId) {
			setClientError(true);
			toast({ title: 'Elegí un cliente', variant: 'destructive' });
			return;
		}
		submittingRef.current = true;
		setSaving(true);
		// Infinity: skips use-toast's own auto-dismiss timer, so it can't race ahead of the update below.
		const loadingToast = toast({ title: 'Creando obra...', duration: Infinity });
		try {
			const { success, data, error } = await createWorkAction({
				...workData,
				client_id: resolvedClientId,
			});
			if (!success || !data) throw new Error(error || 'No se pudo crear la obra.');
			loadingToast.update({ id: loadingToast.id, open: true, title: 'Obra creada' });
			onCreated(data);
			onOpenChange(false);
		} catch (error) {
			loadingToast.update({
				id: loadingToast.id,
				open: true,
				title: 'Error',
				description: translateError(error) || 'No se pudo crear la obra.',
				variant: 'destructive',
			});
		} finally {
			setSaving(false);
			submittingRef.current = false;
			// Dismiss ourselves instead of relying on a timer scheduled at creation: with duration:
			// Infinity none was ever scheduled, so this is what keeps the result toast from staying forever.
			setTimeout(() => loadingToast.dismiss(), RESULT_TOAST_DISMISS_DELAY);
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next && saving) return;
				onOpenChange(next);
			}}
		>
			<DialogContent className="max-h-[85vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Nueva obra</DialogTitle>
					<DialogDescription>
						Completá los datos para crear una obra sin salir del formulario.
					</DialogDescription>
				</DialogHeader>
				{needsClientPicker && (
					<div className="space-y-2">
						<Label htmlFor="create-work-client">Cliente</Label>
						<EntityCombobox
							id="create-work-client"
							value={pickedClientId}
							onValueChange={(value) => {
								setPickedClientId(value);
								setClientError(false);
							}}
							options={clientOptions}
							placeholder={clientsLoading ? 'Cargando clientes...' : 'Selecciona un/a cliente'}
							searchPlaceholder="Buscar cliente..."
							emptyLabel={clientsLoading ? 'Cargando clientes...' : 'No se encontraron clientes'}
							invalid={clientError}
							disabled={clientsLoading || clientsLoadError}
						/>
						{clientError && <p className="text-destructive text-xs">Elegí un cliente</p>}
						{clientsLoadError && (
							<div className="flex items-center gap-2">
								<p className="text-destructive text-xs">No se pudieron cargar los clientes.</p>
								<Button type="button" variant="outline" size="sm" onClick={fetchClients}>
									Reintentar
								</Button>
							</div>
						)}
					</div>
				)}
				<WorkForm
					clientId={clientId ?? 0}
					defaultArchitectId={defaultArchitectId}
					onSubmit={handleSave}
					onCancel={() => {
						if (!saving) onOpenChange(false);
					}}
					saving={saving}
				/>
			</DialogContent>
		</Dialog>
	);
}
