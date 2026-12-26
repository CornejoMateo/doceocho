'use client';

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Client } from '@/lib/clients/clients';
import { MapPin, X, Plus, IdCard } from 'lucide-react';
import { EmailLink } from '@/components/ui/email-link';
import { WhatsAppLink } from '@/components/ui/whatsapp-link';
import { AddressLink } from '@/components/ui/address-link';
import { useState, useEffect } from 'react';
import { WorkForm } from '@/components/business/works/work-form';
import { Work } from '@/lib/works/works';
import { WorksList } from '@/components/business/works/works-list';
import { getClientById, updateClient } from '@/lib/clients/clients';
import { ClientBalances } from '@/components/business/balances/client-balances';
import { BalanceForm } from '@/components/business/balances/balance-form';
import { BalanceDetailsModal } from '@/components/business/balances/balance-details-modal';
import { createBalance, BalanceWithBudget } from '@/lib/balances/balances';
import { toast } from '@/components/ui/use-toast';
import { ClientBudgetsTab } from '@/components/business/budgets/client-budgets-tab';
import { ClientImagesGallery } from '@/components/business/clients/files-client/files-client';
import { useAuth } from '@/components/provider/auth-provider';
import { useAutoSave } from '@/hooks/clients/use-auto-save';
import { translateError } from '@/lib/error-translator';
import { useClientWorks } from '@/hooks/clients/use-client-works';
import { useClientBudgets } from '@/hooks/clients/use-client-budgets';
import { useClientBalances } from '@/hooks/clients/use-client-balances';
import { useCanView } from '@/hooks/permissions/use-can-view';
import { useCanEdit } from '@/hooks/permissions/use-can-edit';
import { EditScope } from '@/components/permissions/edit-scope';
import { TwoLineName } from '@/components/ui/two-line-name';
import { getClientDisplayName, getClientSecondaryName } from '@/lib/clients/display-name';
import { getArchitectDisplayName } from '@/lib/architects/display-name';

type ClientTab = 'info' | 'works' | 'budgets' | 'balances' | 'images';

const CLIENT_TABS: { value: ClientTab; label: string }[] = [
	{ value: 'info', label: 'Información' },
	{ value: 'works', label: 'Obras' },
	{ value: 'budgets', label: 'Presupuestos' },
	{ value: 'balances', label: 'Cuentas corrientes' },
	{ value: 'images', label: 'Archivos' },
];

interface ClientDetailsDialogProps {
	client: Client | null;
	isOpen: boolean;
	onClose: () => void;
	onEdit?: () => void;
	onClientUpdated?: () => void;
	initialTab?: ClientTab;
	onClientDataLoaded?: () => void;
}

export function ClientDetailsDialog({
	client,
	isOpen,
	onClose,
	onClientUpdated,
	initialTab,
	onClientDataLoaded,
}: ClientDetailsDialogProps) {
	const [isWorkFormOpen, setIsWorkFormOpen] = useState(false);
	const [isBalanceFormOpen, setIsBalanceFormOpen] = useState(false);
	const [selectedBalance, setSelectedBalance] = useState<BalanceWithBudget | null>(null);
	const [isBalanceDetailsOpen, setIsBalanceDetailsOpen] = useState(false);
	const [clientData, setClientData] = useState<Client | null>(null);
	const { user } = useAuth();

	const canView = useCanView();
	const canEdit = useCanEdit();
	const visibleTabs = CLIENT_TABS.filter((tab) => canView(`clients.${tab.value}`));
	const defaultTab =
		initialTab && visibleTabs.some((tab) => tab.value === initialTab)
			? initialTab
			: visibleTabs[0]?.value;

	// Auto-save hook for cover field
	const {
		isSaving,
		hasUnsavedChanges,
		value: cover,
		handleChange,
		handleKeyDown,
		setValue: setCover,
	} = useAutoSave({
		onSave: async (value: string) => {
			if (!client) return { error: 'No client selected' };

			const { data, error } = await updateClient(client.id, { cover: value });

			if (!error && data) {
				setClientData(data);
			}

			return { data, error };
		},
		successMessage: 'Información guardada',
		errorMessage: 'Error al guardar información',
	});

	const {
		works,
		isLoading: isLoadingWorks,
		loadWorks,
		clearWorks,
		create,
		remove,
		update,
	} = useClientWorks(client?.id);

	const { budgets, loadBudgets } = useClientBudgets(client?.id);

	const { balances, isLoading: isLoadingBalances, refresh } = useClientBalances(client?.id);

	const handleOpenWorkBalance = (_workId: number, balanceId: number) => {
		const balance = balances.find((b) => b.id === balanceId);

		if (!balance) {
			toast({
				variant: 'destructive',
				title: 'Sin cuenta corriente',
				description: 'Esta obra no tiene una cuenta corriente asociada.',
			});
			return;
		}

		setSelectedBalance(balance);
		setIsBalanceDetailsOpen(true);
	};

	const handleTabChange = (value: string) => {
		if (value === 'works') {
			loadWorks();
		} else if (value === 'budgets') {
			loadBudgets();
		}
	};

	const handleWorkDelete = async (workId: number) => {
		try {
			await remove(workId);

			toast({
				title: 'Obra eliminada',
				description: 'La obra se ha eliminado exitosamente.',
			});
		} catch (error) {
			const errorMessage = translateError(error);
			toast({
				variant: 'destructive',
				title: 'Error al eliminar la obra',
				description: errorMessage || 'Hubo un problema al eliminar la obra.',
			});
		}
	};

	const handleWorkCreated = async (workData: Omit<Work, 'id' | 'created_at' | 'client_id'>) => {
		try {
			await create(workData);

			toast({
				title: 'Obra creada',
				description: 'La obra se ha creado exitosamente.',
			});

			setIsWorkFormOpen(false);
		} catch (error) {
			const errorMessage = translateError(error);
			toast({
				variant: 'destructive',
				title: 'Error al crear la obra',
				description: errorMessage || 'Hubo un problema al crear la obra.',
			});
		}
	};

	const handleWorkUpdate = async (workId: number, updates: Partial<Work>): Promise<Work> => {
		try {
			const updatedWork = await update(workId, updates);
			toast({
				title: 'Obra actualizada',
				description: 'La obra se actualizó correctamente.',
			});
			return updatedWork as Work;
		} catch (error) {
			const errorMessage = translateError(error);

			toast({
				variant: 'destructive',
				title: 'Error al actualizar la obra',
				description: errorMessage || 'Hubo un problema al actualizar la obra.',
			});
			throw error;
		}
	};

	const handleBalanceCreated = async (balanceData: any) => {
		try {
			await createBalance(balanceData);

			toast({
				title: 'Cuenta corriente creada',
				description: 'La cuenta corriente se ha creado exitosamente.',
			});

			setIsBalanceFormOpen(false);
			await loadBudgets();
			await refresh();
		} catch (error) {
			const errorMessage = translateError(error);
			toast({
				variant: 'destructive',
				title: 'Error al crear la cuenta corriente',
				description: errorMessage || 'Hubo un problema al crear la cuenta corriente.',
			});
		}
	};

	useEffect(() => {
		if (!isOpen || !client?.id) return;

		// The first tab shown loads its data right away, like a tab the user clicked.
		if (defaultTab) handleTabChange(defaultTab);
	}, [isOpen, client?.id, defaultTab]);

	// Update local client data when client prop changes or dialog opens
	useEffect(() => {
		if (client && isOpen) {
			// Load fresh data when dialog opens
			const loadFreshClientData = async () => {
				try {
					const { data: freshClientData, error } = await getClientById(client.id);
					if (error) {
						console.error('Error loading fresh client data:', error);
						// Fallback to prop data if fresh data fails
						setClientData(client);
						setCover(client.cover || '');
					} else if (freshClientData) {
						setClientData(freshClientData);
						setCover(freshClientData.cover || '');
					}
					onClientDataLoaded?.();
				} catch (error) {
					console.error('Error loading fresh client data:', error);
					// Fallback to prop data if fresh data fails
					setClientData(client);
					setCover(client.cover || '');
					onClientDataLoaded?.();
				}
			};
			loadFreshClientData();
		} else if (!client) {
			setClientData(null);
			setCover('');
		}
	}, [client, isOpen]);

	// Reset all states when dialog closes
	useEffect(() => {
		if (!isOpen) {
			resetForm();
		}
	}, [isOpen]);

	const resetForm = () => {
		setClientData(null);
		setCover('');
		setIsWorkFormOpen(false);
		setIsBalanceFormOpen(false);
		setSelectedBalance(null);
		setIsBalanceDetailsOpen(false);
		clearWorks();
	};

	if (!clientData) return null;

	return (
		<Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
			<DialogContent
				className="w-[95vw] max-w-[95vw] sm:max-w-[90vw] md:max-w-[80vw] lg:max-w-[60vw] h-[90dvh] sm:h-[85dvh] flex flex-col p-0 sm:p-1"
				showCloseButton={false}
			>
				<DialogHeader>
					<div className="flex m-3 justify-between items-center">
						<DialogTitle>Detalles del cliente</DialogTitle>
						<Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8">
							<X className="h-4 w-4" />
						</Button>
					</div>
					<DialogDescription className="sr-only">
						Información completa del cliente, obras, presupuestos y cuentas corrientes
					</DialogDescription>
				</DialogHeader>

				<div className="flex-1 overflow-y-auto p-2 sm:p-3 pt-0">
					<div className="mb-2">
						<TwoLineName
							primary={getClientDisplayName(clientData)}
							secondary={getClientSecondaryName(clientData)}
							className="text-lg text-center mb-1"
						/>
						<div className="flex flex-wrap justify-center gap-6">
							<>
								{clientData.email && (
									<div className="flex items-center justify-center">
										<EmailLink email={clientData.email || ''} className="text-sm hover:underline">
											{clientData.email}
										</EmailLink>
									</div>
								)}
								{clientData.phone_number && (
									<div className="flex items-center justify-center">
										<WhatsAppLink
											phone={clientData.phone_number || ''}
											className="text-sm hover:underline"
											message={`Hola ${clientData.name || ''}`}
										>
											{clientData.phone_number}
										</WhatsAppLink>
									</div>
								)}
								{clientData.identity_number && (
									<div className="flex items-center justify-center gap-1 text-sm">
										<IdCard className="h-3 w-3 text-muted-foreground flex-shrink-0" />
										<span className="text-sm">{clientData.identity_number}</span>
									</div>
								)}
								{clientData.locality && (
									<div className="flex items-center justify-center gap-1 text-sm">
										<MapPin className="h-3 w-3 text-muted-foreground flex-shrink-0" />
										<span className="text-sm">{clientData.locality}</span>
									</div>
								)}
							</>
						</div>
					</div>

					<div className="border-t pt-2">
						<Tabs defaultValue={defaultTab} className="w-full " onValueChange={handleTabChange}>
							<TabsList className="flex-wrap h-auto justify-start gap-1 w-full">
								{visibleTabs.map((tab) => (
									<TabsTrigger key={tab.value} value={tab.value}>
										{tab.label}
									</TabsTrigger>
								))}
							</TabsList>

							<div className="mt-2">
								<TabsContent value="info">
									<div className="space-y-4">
										{/* Razón social already shown in the header above; not repeated here. */}
										{clientData.architect_id && clientData.architects && (
											<div className="flex items-center gap-1 text-sm">
												<span className="text-muted-foreground">Es cliente de:</span>
												<span>{getArchitectDisplayName(clientData.architects)}</span>
											</div>
										)}
										{(clientData.fiscal_address || clientData.work_address) && (
											<div className="space-y-1">
												{clientData.fiscal_address && (
													<div className="flex items-center gap-1 text-sm">
														<span className="text-muted-foreground">Dirección (AFIP):</span>
														<AddressLink address={clientData.fiscal_address} />
													</div>
												)}
												{clientData.work_address && (
													<div className="flex items-center gap-1 text-sm">
														<span className="text-muted-foreground">Dirección laboral:</span>
														<AddressLink address={clientData.work_address} />
													</div>
												)}
											</div>
										)}
										{(clientData.payer_name || clientData.payer_phone_number) && (
											<div className="space-y-1">
												<h4 className="font-medium text-xs">Persona que abona</h4>
												{clientData.payer_name && (
													<div className="flex items-center gap-1 text-sm">
														<span className="text-muted-foreground">Nombre:</span>
														<span>{clientData.payer_name}</span>
													</div>
												)}
												{clientData.payer_phone_number && (
													<div className="flex items-center gap-1 text-sm">
														<span className="text-muted-foreground">Teléfono:</span>
														<WhatsAppLink
															phone={clientData.payer_phone_number}
															className="hover:underline"
														>
															{clientData.payer_phone_number}
														</WhatsAppLink>
													</div>
												)}
											</div>
										)}
										<div>
											<div className="flex items-center justify-between mb-2">
												<h4 className="font-medium text-xs">Información adicional</h4>
												<div className="flex items-center gap-2">
													{hasUnsavedChanges && (
														<span className="text-xs text-muted-foreground">
															{isSaving ? 'Guardando...' : 'Sin guardar'}
														</span>
													)}
													{isSaving && (
														<div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
													)}
												</div>
											</div>
											<Textarea
												value={cover}
												onChange={(e) => handleChange(e.target.value)}
												onKeyDown={handleKeyDown}
												placeholder={canEdit('clients.info') ? 'Escribe aquí...' : ''}
												readOnly={!canEdit('clients.info')}
												className="min-h-[200px] bg-background"
											/>
										</div>
									</div>
								</TabsContent>
								<TabsContent value="works" className="space-y-4">
									<EditScope edit="clients.works">
										<div>
											{isLoadingWorks ? (
												<p className="text-sm text-muted-foreground text-center py-4">
													Cargando obras...
												</p>
											) : works.length > 0 ? (
												<WorksList
													works={works}
													balances={balances}
													onDelete={handleWorkDelete}
													onCreateWork={() => setIsWorkFormOpen(true)}
													onUpdate={handleWorkUpdate}
													onOpenBalance={handleOpenWorkBalance}
												/>
											) : (
												<div className="text-center py-8">
													<p className="text-sm text-muted-foreground mb-4">
														No hay obras registradas para este cliente.
													</p>
													{canEdit('clients.works') && (
														<Button onClick={() => setIsWorkFormOpen(true)} size="sm">
															<Plus className="h-4 w-4 mr-1" />
															Crear primera obra
														</Button>
													)}
												</div>
											)}
										</div>
									</EditScope>
								</TabsContent>
								<TabsContent value="budgets">
									<EditScope edit="clients.budgets">
										<ClientBudgetsTab
											clientId={clientData.id}
											works={works}
											loadWorks={loadWorks}
											onBudgetsChange={loadBudgets}
										/>
									</EditScope>
								</TabsContent>
								<TabsContent value="images" className="h-[calc(100%-2.5rem)]">
									<EditScope edit="clients.images">
										<ClientImagesGallery client={clientData} />
									</EditScope>
								</TabsContent>
								<TabsContent value="balances" className="space-y-4">
									<EditScope edit="clients.balances">
										<ClientBalances
											clientId={clientData.id}
											balances={balances}
											isLoading={isLoadingBalances}
											onRefresh={refresh}
											onCreateBalance={async () => {
												await loadBudgets();
												setIsBalanceFormOpen(true);
											}}
										/>
									</EditScope>
								</TabsContent>
							</div>
						</Tabs>
					</div>
				</div>
			</DialogContent>

			<Dialog open={isWorkFormOpen} onOpenChange={setIsWorkFormOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Nueva Obra</DialogTitle>
						<DialogDescription>Completa los campos para crear una nueva obra.</DialogDescription>
					</DialogHeader>
					<WorkForm
						clientId={client?.id || 0}
						defaultArchitectId={clientData.architect_id ?? null}
						onSubmit={handleWorkCreated}
						onCancel={() => setIsWorkFormOpen(false)}
					/>
				</DialogContent>
			</Dialog>

			<Dialog open={isBalanceFormOpen} onOpenChange={setIsBalanceFormOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Nueva cuenta corriente</DialogTitle>
						<DialogDescription>
							Completa los campos para crear una nueva cuenta corriente.
						</DialogDescription>
					</DialogHeader>
					<BalanceForm
						clientId={client?.id || 0}
						budgets={budgets}
						onSubmit={handleBalanceCreated}
						onCancel={() => setIsBalanceFormOpen(false)}
					/>
				</DialogContent>
			</Dialog>

			<BalanceDetailsModal
				key={selectedBalance?.id ?? 0}
				balance={selectedBalance}
				isOpen={isBalanceDetailsOpen}
				onOpenChange={setIsBalanceDetailsOpen}
				onTransactionCreated={refresh}
			/>
		</Dialog>
	);
}
