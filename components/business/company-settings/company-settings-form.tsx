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
	email: string;
};

const EMPTY_VALUES: FormValues = {
	business_name: '',
	tax_id: '',
	vat_condition: NO_VAT_CONDITION,
	gross_income_number: '',
	address: '',
	locality: '',
	phone: '',
	email: '',
};

const FIELDS_BEFORE_VAT: { name: keyof FormValues; label: string }[] = [
	{ name: 'business_name', label: 'Razón social' },
	{ name: 'tax_id', label: 'CUIT' },
];

const FIELDS_AFTER_VAT: { name: keyof FormValues; label: string; type?: string }[] = [
	{ name: 'gross_income_number', label: 'N° de Ingresos Brutos' },
	{ name: 'address', label: 'Domicilio' },
	{ name: 'locality', label: 'Localidad' },
	{ name: 'phone', label: 'Teléfono' },
	{ name: 'email', label: 'Email', type: 'email' },
];

export function CompanySettingsForm({ onSaved }: { onSaved?: () => void }) {
	const [loading, setLoading] = useState(true);
	// Separate from the toast: keeps Guardar disabled (and a Reintentar action visible) until a
	// retry succeeds, so a failed load never lets an empty form overwrite existing company data.
	const [loadError, setLoadError] = useState(false);
	const [saving, setSaving] = useState(false);
	const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
	// Bumped by the Reintentar button to re-run the load effect below.
	const [reloadToken, setReloadToken] = useState(0);

	useEffect(() => {
		let active = true;
		setLoading(true);
		// Load the single company_settings row (on mount, and again on each retry).
		getCompanySettings().then(({ data, error }) => {
			if (!active) return;
			if (error) {
				setLoadError(true);
				toast.error('No se pudieron cargar los datos de la empresa.');
			} else {
				setLoadError(false);
				// No row yet is a valid, successful read: keep EMPTY_VALUES and allow creating.
				if (data) {
					setValues({
						business_name: data.business_name ?? '',
						tax_id: data.tax_id ?? '',
						vat_condition: data.vat_condition ?? NO_VAT_CONDITION,
						gross_income_number: data.gross_income_number ?? '',
						address: data.address ?? '',
						locality: data.locality ?? '',
						phone: data.phone ?? '',
						email: data.email ?? '',
					});
				}
			}
			setLoading(false);
		});
		return () => {
			active = false;
		};
	}, [reloadToken]);

	const handleRetryLoad = () => setReloadToken((t) => t + 1);

	const setField = (name: keyof FormValues, value: string) => {
		setValues((prev) => ({ ...prev, [name]: value }));
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (saving || loadError) return;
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
			{loadError && (
				<div className="flex items-center justify-between gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
					<span>No se pudieron cargar los datos de la empresa.</span>
					<Button type="button" variant="outline" size="sm" onClick={handleRetryLoad}>
						Reintentar
					</Button>
				</div>
			)}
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
			{FIELDS_AFTER_VAT.map(({ name, label, type }) => (
				<div key={name} className="space-y-2">
					<Label htmlFor={`company-${name}`}>{label}</Label>
					<Input
						id={`company-${name}`}
						type={type ?? 'text'}
						maxLength={MAX_LENGTH}
						value={values[name]}
						onChange={(e) => setField(name, e.target.value)}
					/>
				</div>
			))}
			<Button type="submit" disabled={saving || loadError} className="w-full">
				{saving ? 'Guardando...' : 'Guardar'}
			</Button>
		</form>
	);
}
