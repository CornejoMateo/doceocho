'use client';

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Architect } from '@/lib/architects/architects';
import { Client, getClientsByArchitectId } from '@/lib/clients/clients';
import { MapPin, X, IdCard, Users } from 'lucide-react';
import { EmailLink } from '@/components/ui/email-link';
import { WhatsAppLink } from '@/components/ui/whatsapp-link';
import { AddressLink } from '@/components/ui/address-link';
import { useEffect, useState } from 'react';
import { TwoLineName, ClientDisplay } from '@/components/ui/two-line-name';
import { getArchitectDisplayName, getArchitectSecondaryName } from '@/lib/architects/display-name';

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
	const [clients, setClients] = useState<Client[]>([]);
	const [isLoadingClients, setIsLoadingClients] = useState(false);

	useEffect(() => {
		if (!isOpen || !architect?.id) {
			setClients([]);
			return;
		}
		setIsLoadingClients(true);
		getClientsByArchitectId(architect.id)
			.then(({ data }) => setClients(data ?? []))
			.finally(() => setIsLoadingClients(false));
	}, [isOpen, architect?.id]);

	if (!architect) return null;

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
						<h4 className="font-medium text-xs flex items-center gap-1 mb-2">
							<Users className="h-3.5 w-3.5" />
							Clientes ({clients.length})
						</h4>
						{isLoadingClients ? (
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
		</Dialog>
	);
}
