import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
	DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import React, { useState, useEffect } from 'react';
import { createClient } from '@/lib/clients/clients';
import { createClientFolder } from '@/lib/clients/clients';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { isDuplicateIdentityNumberError } from '@/helpers/clients/clients';
import { CONTACT_METHODS } from '@/constants/budgets/contact-methods';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { createClientAction } from '@/actions/clients/create-client';
import { getClientTextFormat } from '@/lib/clients/display-name';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, Wallet } from 'lucide-react';
import { ArchitectPicker } from '@/components/business/architects/architect-picker';

interface ClientsAddDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onClientAdded?: () => void;
	clientToEdit?: {
		id: number | null;
		name: string | null;
		last_name: string | null;
		email?: string | null;
		phone_number?: string | null;
		locality?: string | null;
		contact_method?: string | null;
		referred_to?: string | null;
		identity_number?: string | null;
		fiscal_address?: string | null;
		work_address?: string | null;
		business_name?: string | null;
		payer_name?: string | null;
		payer_phone_number?: string | null;
		architect_id?: number | null;
	};
	onUpdateClient?: (client: any) => Promise<void>;
}

export function ClientsAddDialog({
	open,
	onOpenChange,
	onClientAdded,
	clientToEdit,
	onUpdateClient,
}: ClientsAddDialogProps) {
	const { toast } = useToast();
	const [isLoading, setIsLoading] = useState(false);
	const [formData, setFormData] = useState({
		name: clientToEdit?.name || '',
		last_name: clientToEdit?.last_name || '',
		email: clientToEdit?.email || '',
		phone_number: clientToEdit?.phone_number || '',
		locality: clientToEdit?.locality || '',
		contact_method: clientToEdit?.contact_method || '',
		referred_to: clientToEdit?.referred_to || '',
		identity_number: clientToEdit?.identity_number || '',
		fiscal_address: clientToEdit?.fiscal_address || '',
		work_address: clientToEdit?.work_address || '',
		business_name: clientToEdit?.business_name || '',
		payer_name: clientToEdit?.payer_name || '',
		payer_phone_number: clientToEdit?.payer_phone_number || '',
		architect_id: clientToEdit?.architect_id ? String(clientToEdit.architect_id) : '',
	});

	// Opens the payer section by default only when the client being edited already has payer data.
	const [isPayerSectionOpen, setIsPayerSectionOpen] = useState(
		!!(clientToEdit?.payer_name || clientToEdit?.payer_phone_number)
	);

	useEffect(() => {
		if (open) {
			setFormData({
				name: clientToEdit?.name || '',
				last_name: clientToEdit?.last_name || '',
				email: clientToEdit?.email || '',
				phone_number: clientToEdit?.phone_number || '',
				locality: clientToEdit?.locality || '',
				contact_method: clientToEdit?.contact_method || '',
				referred_to: clientToEdit?.referred_to || '',
				identity_number: clientToEdit?.identity_number || '',
				fiscal_address: clientToEdit?.fiscal_address || '',
				work_address: clientToEdit?.work_address || '',
				business_name: clientToEdit?.business_name || '',
				payer_name: clientToEdit?.payer_name || '',
				payer_phone_number: clientToEdit?.payer_phone_number || '',
				architect_id: clientToEdit?.architect_id ? String(clientToEdit.architect_id) : '',
			});
			setIsPayerSectionOpen(!!(clientToEdit?.payer_name || clientToEdit?.payer_phone_number));
		}
	}, [open]);

	const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const { id, value } = e.target;
		setFormData((prev) => ({
			...prev,
			[id === 'clientName'
				? 'name'
				: id === 'clientLastName'
					? 'last_name'
					: id === 'phone'
						? 'phone_number'
						: id === 'identityNumber'
							? 'identity_number'
							: id]: value,
		}));
	};

	// Shown in the collapsed header so the payer is visible without opening the section.
	const payerSummary =
		formData.payer_name || formData.payer_phone_number
			? [formData.payer_name, formData.payer_phone_number].filter(Boolean).join(' · ')
			: 'Opcional';

	const handleContactMethodChange = (value: string) => {
		setFormData((prev) => ({
			...prev,
			contact_method: value,
			referred_to: value === 'REFERIDO' ? prev.referred_to : '',
		}));
	};
	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!formData.business_name?.trim()) {
			toast({
				title: 'Datos incompletos',
				description: 'Completá la razón social del cliente.',
				variant: 'destructive',
			});
			return;
		}
		setIsLoading(true);
		try {
			const payload = {
				name: formData.name,
				last_name: formData.last_name,
				email: formData.email || null,
				phone_number: formData.phone_number || null,
				locality: formData.locality || null,
				contact_method: formData.contact_method || null,
				referred_to: formData.contact_method === 'REFERIDO' ? formData.referred_to || null : null,
				identity_number: formData.identity_number || null,
				fiscal_address: formData.fiscal_address || null,
				work_address: formData.work_address || null,
				business_name: formData.business_name || null,
				payer_name: formData.payer_name || null,
				payer_phone_number: formData.payer_phone_number || null,
				architect_id: formData.architect_id ? Number(formData.architect_id) : null,
			};

			if (clientToEdit && onUpdateClient) {
				// Update existing client
				await onUpdateClient({
					...clientToEdit,
					...payload,
				});
				toast({
					title: 'Cliente actualizado',
					description: `${getClientTextFormat(payload)} ha sido actualizado correctamente.`,
				});
				onOpenChange(false);
			} else {
				// Create new client
				const { data: client, error } = await createClientAction(payload);
				if (error) throw error;

				if (client) {
					toast({
						title: 'Cliente creado',
						description: `${getClientTextFormat(payload)} ha sido agregado correctamente.`,
					});
					onClientAdded?.();
					onOpenChange(false);
				}
			}
		} catch (error) {
			toast({
				title: 'Error',
				description: isDuplicateIdentityNumberError(error)
					? 'Ya existe un cliente con ese DNI/CUIT.'
					: translateError(error),
				variant: 'destructive',
			});
		} finally {
			setIsLoading(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="bg-card sm:max-w-2xl w-full overflow-y-auto max-h-[90dvh]">
				<DialogHeader>
					<DialogTitle className="text-foreground">
						{clientToEdit ? 'Editar cliente' : 'Registrar nuevo cliente'}
					</DialogTitle>
					<DialogDescription className="text-muted-foreground">
						{clientToEdit
							? 'Actualice los datos del cliente'
							: 'Complete los datos del cliente para agregarlo al sistema'}
					</DialogDescription>
				</DialogHeader>

				<form onSubmit={handleSubmit} className="grid gap-4 py-4">
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div className="space-y-2">
							<Label htmlFor="clientLastName" className="text-foreground">
								Apellido (opcional)
							</Label>
							<Input
								id="clientLastName"
								value={formData.last_name}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="clientName" className="text-foreground">
								Nombre (opcional)
							</Label>
							<Input
								id="clientName"
								value={formData.name}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 gap-4">
						<div className="space-y-2">
							<Label htmlFor="business_name" className="text-foreground">
								Razón social *
							</Label>
							<Input
								id="business_name"
								value={formData.business_name}
								onChange={handleInputChange}
								className="bg-background"
								required
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 gap-4">
						<div className="space-y-2">
							<Label htmlFor="identityNumber" className="text-foreground">
								DNI/CUIT
							</Label>
							<Input
								id="identityNumber"
								value={formData.identity_number}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div className="grid gap-2">
							<Label htmlFor="email" className="text-foreground">
								Email
							</Label>
							<Input
								id="email"
								type="email"
								value={formData.email}
								onChange={handleInputChange}
								placeholder="cliente@email.com"
								className="bg-background"
							/>
						</div>
						<div className="grid gap-2">
							<Label htmlFor="phone" className="text-foreground">
								Teléfono
							</Label>
							<Input
								id="phone"
								value={formData.phone_number}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div className="grid gap-2">
							<Label htmlFor="locality" className="text-foreground">
								Localidad
							</Label>
							<Input
								id="locality"
								value={formData.locality}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
						<div className="grid gap-2">
							<Label htmlFor="contact_method" className="text-foreground">
								Método de contacto
							</Label>
							<Select value={formData.contact_method} onValueChange={handleContactMethodChange}>
								<SelectTrigger className="bg-background">
									<SelectValue placeholder="Seleccionar método" />
								</SelectTrigger>
								<SelectContent>
									{CONTACT_METHODS.map((method) => (
										<SelectItem key={method.value} value={method.value}>
											{method.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					{formData.contact_method === 'REFERIDO' && (
						<div className="space-y-2">
							<Label htmlFor="referred_to" className="text-foreground">
								Referido por
							</Label>
							<Input
								id="referred_to"
								value={formData.referred_to}
								onChange={handleInputChange}
								className="bg-background"
								placeholder="Nombre de quien lo refirió"
							/>
						</div>
					)}
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div className="space-y-2">
							<Label htmlFor="fiscal_address" className="text-foreground">
								Dirección (AFIP)
							</Label>
							<Input
								id="fiscal_address"
								value={formData.fiscal_address}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="work_address" className="text-foreground">
								Dirección laboral
							</Label>
							<Input
								id="work_address"
								value={formData.work_address}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 gap-4">
						<div className="space-y-2">
							<Label htmlFor="architect_id" className="text-foreground">
								Es cliente de (opcional)
							</Label>
							<ArchitectPicker
								id="architect_id"
								value={formData.architect_id}
								onValueChange={(value) => setFormData((prev) => ({ ...prev, architect_id: value }))}
								placeholder="Sin arquitecto"
							/>
						</div>
					</div>
					<div className="overflow-hidden rounded-lg border border-border bg-muted/10">
						<Collapsible open={isPayerSectionOpen} onOpenChange={setIsPayerSectionOpen}>
							<CollapsibleTrigger asChild>
								<button
									type="button"
									className="group flex w-full items-center gap-3 rounded-t-lg px-4 py-3 text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
								>
									<Wallet className="h-4 w-4 shrink-0 text-muted-foreground" />
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="text-sm font-medium text-foreground">Persona que abona</span>
										<span className="truncate text-xs text-muted-foreground">{payerSummary}</span>
									</span>
									<ChevronDown
										className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isPayerSectionOpen ? 'rotate-180' : ''}`}
									/>
								</button>
							</CollapsibleTrigger>
							<CollapsibleContent>
								<div className="grid grid-cols-1 gap-4 border-t border-border px-4 py-4 sm:grid-cols-2">
									<div className="space-y-2">
										<Label htmlFor="payer_name" className="text-foreground">
											Nombre
										</Label>
										<Input
											id="payer_name"
											value={formData.payer_name}
											onChange={handleInputChange}
											className="bg-background"
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="payer_phone_number" className="text-foreground">
											Teléfono
										</Label>
										<Input
											id="payer_phone_number"
											value={formData.payer_phone_number}
											onChange={handleInputChange}
											className="bg-background"
										/>
									</div>
								</div>
							</CollapsibleContent>
						</Collapsible>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={isLoading}
						>
							Cancelar
						</Button>
						<Button type="submit" disabled={isLoading}>
							{isLoading ? 'Guardando...' : clientToEdit ? 'Actualizar' : 'Crear'}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
