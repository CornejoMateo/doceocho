'use client';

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
import { useState, useEffect } from 'react';
import { Architect, createArchitect, updateArchitect } from '@/lib/architects/architects';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { isDuplicateArchitectIdentityNumberError } from '@/helpers/architects/architects';
import { getArchitectTextFormat } from '@/lib/architects/display-name';

interface ArchitectsAddDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	architectToEdit?: Architect | null;
	// Called with the created/updated architect, so pickers can select it right away.
	onArchitectSaved?: (architect: Architect) => void;
}

const EMPTY_FORM = {
	name: '',
	last_name: '',
	business_name: '',
	phone: '',
	email: '',
	locality: '',
	identity_number: '',
	address: '',
};

export function ArchitectsAddDialog({
	open,
	onOpenChange,
	architectToEdit,
	onArchitectSaved,
}: ArchitectsAddDialogProps) {
	const { toast } = useToast();
	const [isLoading, setIsLoading] = useState(false);
	const [formData, setFormData] = useState(EMPTY_FORM);

	useEffect(() => {
		if (open) {
			setFormData({
				name: architectToEdit?.name || '',
				last_name: architectToEdit?.last_name || '',
				business_name: architectToEdit?.business_name || '',
				phone: architectToEdit?.phone || '',
				email: architectToEdit?.email || '',
				locality: architectToEdit?.locality || '',
				identity_number: architectToEdit?.identity_number || '',
				address: architectToEdit?.address || '',
			});
		}
	}, [open, architectToEdit]);

	const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const { id, value } = e.target;
		setFormData((prev) => ({ ...prev, [id]: value }));
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		// React bubbles synthetic events along the component tree, not the DOM tree, so this submit
		// would otherwise also fire any parent form's onSubmit (e.g. the client/work form that opened
		// this dialog) even though it's rendered in a separate Portal. Stop it here at the source.
		e.stopPropagation();
		if (!formData.business_name?.trim()) {
			toast({
				title: 'Datos incompletos',
				description: 'Completá la razón social del arquitecto.',
				variant: 'destructive',
			});
			return;
		}
		setIsLoading(true);
		try {
			const payload = {
				name: formData.name || null,
				last_name: formData.last_name || null,
				business_name: formData.business_name,
				phone: formData.phone || null,
				email: formData.email || null,
				locality: formData.locality || null,
				identity_number: formData.identity_number || null,
				address: formData.address || null,
			};

			if (architectToEdit) {
				const { data, error } = await updateArchitect(architectToEdit.id, payload);
				if (error) throw error;
				toast({
					title: 'Arquitecto actualizado',
					description: `${getArchitectTextFormat(payload)} ha sido actualizado correctamente.`,
				});
				if (data) onArchitectSaved?.(data);
				onOpenChange(false);
			} else {
				const { data, error } = await createArchitect(payload);
				if (error) throw error;
				if (data) {
					toast({
						title: 'Arquitecto creado',
						description: `${getArchitectTextFormat(payload)} ha sido agregado correctamente.`,
					});
					onArchitectSaved?.(data);
					onOpenChange(false);
				}
			}
		} catch (error) {
			toast({
				title: 'Error',
				description: isDuplicateArchitectIdentityNumberError(error)
					? 'Ya existe un arquitecto con ese DNI/CUIT.'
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
						{architectToEdit ? 'Editar arquitecto' : 'Registrar nuevo arquitecto'}
					</DialogTitle>
					<DialogDescription className="text-muted-foreground">
						{architectToEdit
							? 'Actualice los datos del arquitecto'
							: 'Complete los datos del arquitecto para agregarlo al sistema'}
					</DialogDescription>
				</DialogHeader>

				<form onSubmit={handleSubmit} className="grid gap-4 py-4">
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div className="space-y-2">
							<Label htmlFor="last_name" className="text-foreground">
								Apellido (opcional)
							</Label>
							<Input
								id="last_name"
								value={formData.last_name}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="name" className="text-foreground">
								Nombre (opcional)
							</Label>
							<Input
								id="name"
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
							<Label htmlFor="identity_number" className="text-foreground">
								DNI/CUIT
							</Label>
							<Input
								id="identity_number"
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
								placeholder="arquitecto@email.com"
								className="bg-background"
							/>
						</div>
						<div className="grid gap-2">
							<Label htmlFor="phone" className="text-foreground">
								Teléfono
							</Label>
							<Input
								id="phone"
								value={formData.phone}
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
							<Label htmlFor="address" className="text-foreground">
								Dirección
							</Label>
							<Input
								id="address"
								value={formData.address}
								onChange={handleInputChange}
								className="bg-background"
							/>
						</div>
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
							{isLoading ? 'Guardando...' : architectToEdit ? 'Actualizar' : 'Crear'}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
