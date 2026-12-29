'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { getCompanySettings, saveCompanySettings } from '@/lib/company-settings/company-settings';
import { NO_VAT_CONDITION, VAT_CONDITIONS } from '@/constants/shared/vat-conditions';

const MAX_LENGTH = 200;

type FormValues = {
	business_name: string;
	tax_id: string;
	vat_condition: string;
	gross_income_number: string;
	address: string;
	locality: string;
	phone: string;
};

const EMPTY_VALUES: FormValues = {
	business_name: '',
	tax_id: '',
	vat_condition: NO_VAT_CONDITION,
	gross_income_number: '',
	address: '',
	locality: '',
	phone: '',
};

const FIELDS_BEFORE_VAT: { name: keyof FormValues; label: string }[] = [
	{ name: 'business_name', label: 'Razón social' },
	{ name: 'tax_id', label: 'CUIT' },
];

const FIELDS_AFTER_VAT: { name: keyof FormValues; label: string }[] = [
	{ name: 'gross_income_number', label: 'N° de Ingresos Brutos' },
	{ name: 'address', label: 'Domicilio' },
	{ name: 'locality', label: 'Localidad' },
	{ name: 'phone', label: 'Teléfono' },
];

export function CompanySettingsForm({ onSaved }: { onSaved?: () => void }) {
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [values, setValues] = useState<FormValues>(EMPTY_VALUES);

	useEffect(() => {
		let active = true;
		// Load the single company_settings row once, on mount.
		getCompanySettings().then(({ data, error }) => {
			if (!active) return;
			if (error) {
				toast.error('No se pudieron cargar los datos de la empresa.');
			} else if (data) {
				setValues({
					business_name: data.business_name ?? '',
					tax_id: data.tax_id ?? '',
					vat_condition: data.vat_condition ?? NO_VAT_CONDITION,
					gross_income_number: data.gross_income_number ?? '',
					address: data.address ?? '',
					locality: data.locality ?? '',
					phone: data.phone ?? '',
				});
			}
			setLoading(false);
		});
		return () => {
			active = false;
		};
	}, []);

	const setField = (name: keyof FormValues, value: string) => {
		setValues((prev) => ({ ...prev, [name]: value }));
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (saving) return;
		setSaving(true);
		try {
			const { error } = await saveCompanySettings({
				...values,
				vat_condition: values.vat_condition === NO_VAT_CONDITION ? '' : values.vat_condition,
			});
			if (error) {
				toast.error('No se pudieron guardar los datos de la empresa.');
				return;
			}
			toast.success('Datos de la empresa guardados.');
			onSaved?.();
		} finally {
			setSaving(false);
		}
	};

	if (loading) {
		return <p className="text-sm text-muted-foreground">Cargando...</p>;
	}

	return (
		<form onSubmit={handleSubmit} className="space-y-4">
			{FIELDS_BEFORE_VAT.map(({ name, label }) => (
				<div key={name} className="space-y-2">
					<Label htmlFor={`company-${name}`}>{label}</Label>
					<Input
						id={`company-${name}`}
						maxLength={MAX_LENGTH}
						value={values[name]}
						onChange={(e) => setField(name, e.target.value)}
					/>
				</div>
			))}
			<div className="space-y-2">
				<Label htmlFor="company-vat_condition">Condición frente al IVA</Label>
				<Select
					value={values.vat_condition}
					onValueChange={(value) => setField('vat_condition', value)}
				>
					<SelectTrigger id="company-vat_condition" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={NO_VAT_CONDITION}>Sin especificar</SelectItem>
						{/* Keeps a company's existing out-of-list value selectable instead of losing it. */}
						{values.vat_condition !== NO_VAT_CONDITION &&
							!VAT_CONDITIONS.includes(values.vat_condition) && (
								<SelectItem value={values.vat_condition}>{values.vat_condition}</SelectItem>
							)}
						{VAT_CONDITIONS.map((option) => (
							<SelectItem key={option} value={option}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			{FIELDS_AFTER_VAT.map(({ name, label }) => (
				<div key={name} className="space-y-2">
					<Label htmlFor={`company-${name}`}>{label}</Label>
					<Input
						id={`company-${name}`}
						maxLength={MAX_LENGTH}
						value={values[name]}
						onChange={(e) => setField(name, e.target.value)}
					/>
				</div>
			))}
			<Button type="submit" disabled={saving} className="w-full">
				{saving ? 'Guardando...' : 'Guardar'}
			</Button>
		</form>
	);
}
