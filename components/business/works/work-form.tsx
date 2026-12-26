'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Work } from '@/lib/works/works';
import { useEffect, useState } from 'react';
import { statusOptions } from '@/constants/type-config';
import { ArchitectPicker } from '@/components/business/architects/architect-picker';

interface WorkFormProps {
	clientId: number;
	// Prefills the architect from the client's own "Es cliente de" link; still editable by the user.
	defaultArchitectId?: number | null;
	onSubmit: (work: Omit<Work, 'id' | 'created_at' | 'client_id'>) => Promise<void>;
	onCancel: () => void;
	// Optional so existing callers that don't track a saving state are unaffected.
	saving?: boolean;
}

export function WorkForm({
	defaultArchitectId = null,
	onSubmit,
	onCancel,
	saving = false,
}: WorkFormProps) {
	const [formData, setFormData] = useState<Omit<Work, 'id' | 'created_at' | 'client_id'>>({
		locality: '',
		address: '',
		status: 'pending',
		furniture: '',
		zone: '',
		hood: '',
		name: '',
		general_note: '',
		architect_id: defaultArchitectId,
	});
	// Once the user touches the architect selector, stop overwriting it with the client's default.
	const [architectTouched, setArchitectTouched] = useState(false);

	useEffect(() => {
		if (!architectTouched) {
			setFormData((prev) => ({ ...prev, architect_id: defaultArchitectId }));
		}
	}, [defaultArchitectId, architectTouched]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		e.stopPropagation();
		await onSubmit(formData);
	};

	const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		const { name, value } = e.target;
		setFormData((prev) => ({
			...prev,
			[name]: value,
		}));
	};

	return (
		<form onSubmit={handleSubmit} className="space-y-4">
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				<div className="space-y-2 col-span-2 md:col-span-2">
					<Label htmlFor="name">Nombre de la obra</Label>
					<Input id="name" name="name" value={formData.name || ''} onChange={handleChange} />
				</div>

				<div className="space-y-2">
					<Label htmlFor="locality">Localidad</Label>
					<Input
						id="locality"
						name="locality"
						value={formData.locality || ''}
						onChange={handleChange}
						placeholder="Ej: Córdoba Capital"
						required
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="zone">Zona</Label>
					<Input
						id="zone"
						name="zone"
						value={formData.zone || ''}
						onChange={handleChange}
						placeholder="Ej: Zona Norte"
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="hood">Barrio</Label>
					<Input
						id="hood"
						name="hood"
						value={formData.hood || ''}
						onChange={handleChange}
						placeholder="Ej: Centro"
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="address">Dirección</Label>
					<Input
						id="address"
						name="address"
						value={formData.address || ''}
						onChange={handleChange}
						placeholder="Ej: Av. Colón 1234"
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="furniture">Mobiliario</Label>
					<Input
						id="furniture"
						name="furniture"
						value={formData.furniture || ''}
						onChange={handleChange}
						placeholder="Descripción del mobiliario"
					/>
				</div>

				<div className="space-y-2">
					<Label htmlFor="architect_id">Arquitecto</Label>
					<ArchitectPicker
						id="architect_id"
						value={formData.architect_id ? String(formData.architect_id) : ''}
						onValueChange={(value) => {
							setArchitectTouched(true);
							setFormData((prev) => ({ ...prev, architect_id: value ? Number(value) : null }));
						}}
					/>
				</div>
			</div>

			<div className="space-y-2">
				<Label htmlFor="status">Estado</Label>
				<Select
					name="status"
					value={formData.status || 'pending'}
					onValueChange={(value) =>
						setFormData((prev) => ({
							...prev,
							status: value as 'pending' | 'in_progress' | 'completed' | 'paused',
						}))
					}
					required
				>
					<SelectTrigger className="w-full">
						<SelectValue placeholder="Seleccionar estado" />
					</SelectTrigger>
					<SelectContent>
						{statusOptions.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			<div className="space-y-2">
				<Label htmlFor="general_note">Detalles de la obra</Label>
				<Textarea
					id="general_note"
					name="general_note"
					value={formData.general_note || ''}
					onChange={handleChange}
					placeholder="Describe los detalles importantes de la obra (materiales, medidas, especificaciones, etc.)"
					rows={4}
					className="resize-none"
				/>
			</div>

			<div className="flex justify-end space-x-2 pt-4">
				<Button type="button" variant="outline" onClick={onCancel}>
					Cancelar
				</Button>
				<Button type="submit" disabled={saving}>
					{saving ? 'Guardando...' : 'Guardar Obra'}
				</Button>
			</div>
		</form>
	);
}
