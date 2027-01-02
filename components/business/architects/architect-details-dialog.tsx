'use client';

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useScopedCanEdit } from '@/components/permissions/edit-scope';
import { Architect } from '@/lib/architects/architects';
import { Client, getClientsByArchitectId } from '@/lib/clients/clients';
import { MapPin, X, IdCard, Users, Plus } from 'lucide-react';
import { EmailLink } from '@/components/ui/email-link';
import { WhatsAppLink } from '@/components/ui/whatsapp-link';
import { AddressLink } from '@/components/ui/address-link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TwoLineName, ClientDisplay } from '@/components/ui/two-line-name';
import { getArchitectDisplayName, getArchitectSecondaryName } from '@/lib/architects/display-name';
import { ClientsAddDialog } from '@/components/business/clients/clients-add-dialog';

interface ArchitectDetailsDialogProps {
	architect: Architect | null;
	isOpen: boolean;
	onClose: () => void;
}

export function ArchitectDetailsDialog({
	architect,
	isOpen,
	onClose,
}: ArchitectDetailsDialogProps) {
	const notIsAuthorizedForClients = !useScopedCanEdit('clients');
	const [clients, setClients] = useState<Client[]>([]);
	// The architect id the loaded `clients` belong to, so a stale response never renders as the
	// current architect's list and a fresh open never shows a leftover count from the previous one.
	const [loadedArchitectId, setLoadedArchitectId] = useState<number | null>(null);
	const [isLoadingClients, setIsLoadingClients] = useState(true);
	const [clientsError, setClientsError] = useState(false);
	const [isAddClientOpen, setIsAddClientOpen] = useState(false);
	const requestIdRef = useRef(0);

	const fetchClients = useCallback((architectId: number) => {
		const requestId = ++requestIdRef.current;
		setIsLoadingClients(true);
		setClientsError(false);
		getClientsByArchitectId(architectId)
			.then(({ data, error }) => {
				if (requestId !== requestIdRef.current) return;
				if (error) {
					setClientsError(true);
					return;
				}
				setClients(data ?? []);
				setLoadedArchitectId(architectId);
			})
			.catch(() => {
				if (requestId !== requestIdRef.current) return;
				setClientsError(true);
			})
			.finally(() => {
				if (requestId === requestIdRef.current) setIsLoadingClients(false);
			});
	}, []);

	useEffect(() => {
		if (!isOpen || !architect?.id) return;
		fetchClients(architect.id);
	}, [isOpen, architect?.id, fetchClients]);

	if (!architect) return null;

	// Known only once the fetch for this exact architect (not a stale one) has resolved.
	const clientsReady = !isLoadingClients && !clientsError && loadedArchitectId === architect.id;

	return (
		<Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
			<DialogContent
				className="w-[95vw] max-w-[95vw] sm:max-w-[90vw] md:max-w-[70vw] lg:max-w-[50vw] max-h-[90dvh] flex flex-col p-0 sm:p-1"
				showCloseButton={false}
			>
				<DialogHeader>
					<div className="flex m-3 justify-between items-center">
						<DialogTitle>Detalles del arquitecto</DialogTitle>
						<Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8">
							<X className="h-4 w-4" />
						</Button>
					</div>
					<DialogDescription className="sr-only">
						Información completa del arquitecto y sus clientes
					</DialogDescription>
				</DialogHeader>

				<div className="flex-1 overflow-y-auto p-2 sm:p-3 pt-0">
					<div className="mb-2">
						<TwoLineName
							primary={getArchitectDisplayName(architect)}
							secondary={getArchitectSecondaryName(architect)}
							className="text-lg text-center mb-1"
						/>
						<div className="flex flex-wrap justify-center gap-6">
							{architect.email && (
								<div className="flex items-center justify-center">
									<EmailLink email={architect.email} className="text-sm hover:underline">
										{architect.email}
									</EmailLink>
								</div>
							)}
							{architect.phone && (
								<div className="flex items-center justify-center">
									<WhatsAppLink phone={architect.phone} className="text-sm hover:underline">
										{architect.phone}
									</WhatsAppLink>
								</div>
							)}
							{architect.identity_number && (
								<div className="flex items-center justify-center gap-1 text-sm">
									<IdCard className="h-3 w-3 text-muted-foreground flex-shrink-0" />
									<span className="text-sm">{architect.identity_number}</span>
								</div>
							)}
							{architect.locality && (
								<div className="flex items-center justify-center gap-1 text-sm">
									<MapPin className="h-3 w-3 text-muted-foreground flex-shrink-0" />
									<span className="text-sm">{architect.locality}</span>
								</div>
							)}
						</div>
						{architect.address && (
							<div className="flex items-center justify-center gap-1 text-sm mt-1">
								<span className="text-muted-foreground">Dirección:</span>
								<AddressLink address={architect.address} />
							</div>
						)}
					</div>

					<div className="border-t pt-3">
						<div className="flex items-center justify-between mb-2">
							<h4 className="font-medium text-xs flex items-center gap-1">
								<Users className="h-3.5 w-3.5" />
								Clientes{clientsReady ? ` (${clients.length})` : ''}
							</h4>
							{!notIsAuthorizedForClients && (
								<Button
									variant="outline"
									size="sm"
									className="h-7 gap-1 text-xs"
									onClick={() => setIsAddClientOpen(true)}
								>
									<Plus className="h-3 w-3" />
									Cargar nuevo cliente
								</Button>
							)}
						</div>
						{clientsError ? (
							<p className="text-sm text-destructive text-center py-4">
								No se pudieron cargar los clientes. Intentá nuevamente.
							</p>
						) : !clientsReady ? (
							<p className="text-sm text-muted-foreground text-center py-4">Cargando clientes...</p>
						) : clients.length > 0 ? (
							<div className="space-y-2">
								{clients.map((client) => (
									<div key={client.id} className="rounded-md border p-2">
										<ClientDisplay {...client} className="text-sm" />
									</div>
								))}
							</div>
						) : (
							<p className="text-sm text-muted-foreground text-center py-4">
								Este arquitecto no tiene clientes asociados.
							</p>
						)}
					</div>
				</div>
			</DialogContent>

			<ClientsAddDialog
				open={isAddClientOpen}
				onOpenChange={setIsAddClientOpen}
				defaultArchitectId={architect.id}
				onClientAdded={() => fetchClients(architect.id)}
			/>
		</Dialog>
	);
}
