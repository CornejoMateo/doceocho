'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { ARGENTINE_PROVINCES } from '@/constants/locations/argentine-provinces';
import {
	SUPPLIER_ADDRESS_MAX_LENGTH,
	SUPPLIER_LOCALITY_MAX_LENGTH,
	SUPPLIER_NAME_MAX_LENGTH,
} from '@/constants/suppliers/suppliers';

// Sentinel for "no province chosen", same convention as NO_PAYMENT_METHOD/NO_BANK_ACCOUNT
// (hooks/suppliers/use-purchase-payment-forms.ts): a real, always-rendered SelectItem so the
// field stays clearable instead of relying on Radix's empty-string placeholder.
export const NO_PROVINCE = '__none__';

export type SupplierLocationDraft = {
	name: string;
	address: string;
	locality: string;
	province: string;
};

export const emptySupplierLocationDraft = (): SupplierLocationDraft => ({
	name: '',
	address: '',
	locality: '',
	province: '',
});

interface SupplierLocationsFieldProps {
	locations: SupplierLocationDraft[];
	onChange: (locations: SupplierLocationDraft[]) => void;
}

export function SupplierLocationsField({ locations, onChange }: SupplierLocationsFieldProps) {
	const addLocation = () => onChange([...locations, emptySupplierLocationDraft()]);
	const removeLocation = (index: number) => onChange(locations.filter((_, i) => i !== index));
	const updateLocation = (index: number, patch: Partial<SupplierLocationDraft>) =>
		onChange(locations.map((loc, i) => (i === index ? { ...loc, ...patch } : loc)));

	return (
		<fieldset className="space-y-4 rounded-md border border-border p-4">
			<legend className="px-1 text-sm font-medium">Ubicaciones</legend>

			{locations.length === 0 && (
				<p className="text-xs text-muted-foreground">
					Este proveedor todavía no tiene ubicaciones.
				</p>
			)}

			<div className="space-y-4">
				{locations.map((loc, index) => (
					<div key={index} className="space-y-2 rounded-md border border-border/60 p-3">
						<div className="flex items-center justify-between gap-2">
							<span className="text-xs font-medium text-muted-foreground">
								Ubicación {index + 1}
							</span>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={`Quitar ubicación ${index + 1}`}
								onClick={() => removeLocation(index)}
							>
								<Trash2 className="h-4 w-4" />
							</Button>
						</div>

						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-1 sm:col-span-2">
								<Label htmlFor={`supplier-location-name-${index}`}>Nombre (opcional)</Label>
								<Input
									id={`supplier-location-name-${index}`}
									value={loc.name}
									onChange={(e) => updateLocation(index, { name: e.target.value })}
									maxLength={SUPPLIER_NAME_MAX_LENGTH}
									placeholder="Ej: Depósito, Sucursal centro"
								/>
							</div>
							<div className="space-y-1 sm:col-span-2">
								<Label htmlFor={`supplier-location-address-${index}`}>Dirección</Label>
								<Input
									id={`supplier-location-address-${index}`}
									value={loc.address}
									onChange={(e) => updateLocation(index, { address: e.target.value })}
									maxLength={SUPPLIER_ADDRESS_MAX_LENGTH}
								/>
							</div>
							<div className="space-y-1">
								<Label htmlFor={`supplier-location-locality-${index}`}>Localidad</Label>
								<Input
									id={`supplier-location-locality-${index}`}
									value={loc.locality}
									onChange={(e) => updateLocation(index, { locality: e.target.value })}
									maxLength={SUPPLIER_LOCALITY_MAX_LENGTH}
								/>
							</div>
							<div className="space-y-1">
								<Label htmlFor={`supplier-location-province-${index}`}>Provincia</Label>
								<Select
									value={loc.province || NO_PROVINCE}
									onValueChange={(v) =>
										updateLocation(index, { province: v === NO_PROVINCE ? '' : v })
									}
								>
									<SelectTrigger id={`supplier-location-province-${index}`}>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value={NO_PROVINCE}>Sin provincia</SelectItem>
										{ARGENTINE_PROVINCES.map((province) => (
											<SelectItem key={province} value={province}>
												{province}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</div>
					</div>
				))}
			</div>

			<Button type="button" variant="outline" size="sm" onClick={addLocation} className="gap-2">
				<Plus className="h-4 w-4" />
				Agregar ubicación
			</Button>
		</fieldset>
	);
}
