'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
	EntityCombobox,
	type EntityComboboxOption,
} from '@/components/business/cash-flow/shared/entity-combobox';
import { Architect, listArchitects } from '@/lib/architects/architects';
import {
	getArchitectDisplayName,
	getArchitectSecondaryName,
	getArchitectSearchKeywords,
} from '@/lib/architects/display-name';
import { ArchitectsAddDialog } from '@/components/business/architects/architects-add-dialog';

interface ArchitectPickerProps {
	value: string; // architect id as string, '' = sin arquitecto
	onValueChange: (value: string) => void;
	disabled?: boolean;
	placeholder?: string;
	id?: string;
}

// Shared searchable architect selector + "+ Nuevo arquitecto" (full form), reused by the
// client form ("Es cliente de"), the work form, and the work card's inline edit.
export function ArchitectPicker({
	value,
	onValueChange,
	disabled = false,
	placeholder = 'Sin arquitecto',
	id,
}: ArchitectPickerProps) {
	const [architects, setArchitects] = useState<Architect[]>([]);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState(false);
	const [isAddOpen, setIsAddOpen] = useState(false);
	const requestIdRef = useRef(0);

	const fetchArchitects = () => {
		const requestId = ++requestIdRef.current;
		setLoading(true);
		setLoadError(false);
		listArchitects()
			.then(({ data, error }) => {
				if (requestId !== requestIdRef.current) return;
				if (error || !data) {
					setLoadError(true);
					setArchitects([]);
					return;
				}
				setArchitects(data);
			})
			.catch(() => {
				if (requestId !== requestIdRef.current) return;
				setLoadError(true);
				setArchitects([]);
			})
			.finally(() => {
				if (requestId === requestIdRef.current) setLoading(false);
			});
	};

	useEffect(() => {
		fetchArchitects();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const options: EntityComboboxOption[] = architects.map((architect) => ({
		id: architect.id,
		label: getArchitectDisplayName(architect),
		sublabel: getArchitectSecondaryName(architect) ?? undefined,
		keywords: getArchitectSearchKeywords(architect),
	}));

	return (
		<div className="flex gap-2">
			<div className="flex-1 min-w-0">
				<EntityCombobox
					id={id}
					value={value}
					onValueChange={onValueChange}
					options={options}
					placeholder={loading ? 'Cargando arquitectos...' : placeholder}
					searchPlaceholder="Buscar arquitecto..."
					emptyLabel={loading ? 'Cargando arquitectos...' : 'No se encontraron arquitectos'}
					disabled={disabled || loading || loadError}
				/>
			</div>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() => setIsAddOpen(true)}
				disabled={disabled}
				className="shrink-0"
			>
				<Plus className="h-4 w-4 mr-1" />
				Nuevo
			</Button>
			<ArchitectsAddDialog
				open={isAddOpen}
				onOpenChange={setIsAddOpen}
				onArchitectSaved={(architect) => {
					setArchitects((prev) => [architect, ...prev]);
					onValueChange(String(architect.id));
				}}
			/>
		</div>
	);
}
