'use client';

import { useEffect, useRef, useState } from 'react';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Plus, Edit, Trash2 } from 'lucide-react';
import {
	type AttendanceRateGroup,
	createRateGroup,
	deleteRateGroup,
	listRateGroups,
	updateRateGroup,
} from '@/lib/attendance/attendance-rate-groups';
import { suggestOvertimeRates } from '@/lib/attendance/attendance-hours';
import {
	formatCurrency,
	formatCurrencyWithoutSymbol,
	parseArsToNumber,
	formatNumber,
} from '@/utils/formats-money';
import { toast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';

type ViewState = 'list' | 'form';

// Group management embedded in the hourly price groups card of AttendanceSettings. Self-contained:
// fetches on mount and manages its own list/form state, independent from the rest of the dialog.
export function RateGroupsManager() {
	const [view, setView] = useState<ViewState>('list');
	const [groups, setGroups] = useState<AttendanceRateGroup[]>([]);
	const [loadingList, setLoadingList] = useState(false);
	const [editingGroup, setEditingGroup] = useState<AttendanceRateGroup | null>(null);
	const [groupToDelete, setGroupToDelete] = useState<AttendanceRateGroup | null>(null);
	const [actionLoading, setActionLoading] = useState(false);

	const [name, setName] = useState('');
	const [priceHour, setPriceHour] = useState('');
	const [priceHour50, setPriceHour50] = useState('');
	const [priceHour100, setPriceHour100] = useState('');
	const [isSubmitting, setIsSubmitting] = useState(false);
	const isSubmittingRef = useRef(false);

	const fetchGroups = async () => {
		setLoadingList(true);
		try {
			const { data, error } = await listRateGroups();
			if (error) throw error;
			setGroups(data ?? []);
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudieron cargar los grupos de precios.',
				variant: 'destructive',
			});
		} finally {
			setLoadingList(false);
		}
	};

	useEffect(() => {
		void fetchGroups();
	}, []);

	const handleAdd = () => {
		setEditingGroup(null);
		setName('');
		setPriceHour('');
		setPriceHour50('');
		setPriceHour100('');
		setView('form');
	};

	const handleEdit = (group: AttendanceRateGroup) => {
		setEditingGroup(group);
		setName(group.name);
		setPriceHour(formatCurrencyWithoutSymbol(group.price_hour));
		setPriceHour50(formatCurrencyWithoutSymbol(group.price_hour_50));
		setPriceHour100(formatCurrencyWithoutSymbol(group.price_hour_100));
		setView('form');
	};

	const handleCancelForm = () => {
		setView('list');
		setEditingGroup(null);
	};

	const priceHourNumericValue = parseArsToNumber(priceHour);
	const canSuggestRates = priceHourNumericValue > 0;

	const handleSuggestPriceHour50 = () => {
		if (!canSuggestRates) return;
		const { rate50 } = suggestOvertimeRates(priceHourNumericValue);
		setPriceHour50(formatCurrencyWithoutSymbol(rate50));
	};

	const handleSuggestPriceHour100 = () => {
		if (!canSuggestRates) return;
		const { rate100 } = suggestOvertimeRates(priceHourNumericValue);
		setPriceHour100(formatCurrencyWithoutSymbol(rate100));
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (isSubmitting || isSubmittingRef.current) return;

		const trimmedName = name.trim();
		if (!trimmedName) {
			toast({
				title: 'Datos incompletos',
				description: 'Completá el nombre del grupo.',
				variant: 'destructive',
			});
			return;
		}

		const priceHourValue = parseArsToNumber(priceHour);
		const priceHour50Value = parseArsToNumber(priceHour50);
		const priceHour100Value = parseArsToNumber(priceHour100);

		const missingPrices = [
			priceHourValue <= 0 && 'precio por hora',
			priceHour50Value <= 0 && 'precio por hora al 50%',
			priceHour100Value <= 0 && 'precio por hora al 100%',
		].filter((label): label is string => !!label);

		if (missingPrices.length > 0) {
			toast({
				title: 'Datos incompletos',
				description:
					missingPrices.length === 3
						? 'Completá los tres precios.'
						: `Completá: ${missingPrices.join(', ')}.`,
				variant: 'destructive',
			});
			return;
		}

		isSubmittingRef.current = true;
		setIsSubmitting(true);
		try {
			const input = {
				name: trimmedName,
				price_hour: priceHourValue,
				price_hour_50: priceHour50Value,
				price_hour_100: priceHour100Value,
			};
			if (editingGroup) {
				const { error } = await updateRateGroup(editingGroup.id, input);
				if (error) throw error;
				toast({ title: 'Grupo actualizado' });
			} else {
				const { error } = await createRateGroup(input);
				if (error) throw error;
				toast({ title: 'Grupo creado' });
			}
			setView('list');
			setEditingGroup(null);
			await fetchGroups();
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudo guardar el grupo.',
				variant: 'destructive',
			});
		} finally {
			isSubmittingRef.current = false;
			setIsSubmitting(false);
		}
	};

	const confirmDelete = async () => {
		if (!groupToDelete) return;
		setActionLoading(true);
		try {
			const { error } = await deleteRateGroup(groupToDelete.id);
			if (error) throw error;
			toast({ title: 'Grupo eliminado' });
			await fetchGroups();
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudo eliminar el grupo.',
				variant: 'destructive',
			});
		} finally {
			setActionLoading(false);
			setGroupToDelete(null);
		}
	};

	if (view === 'form') {
		return (
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="rate-group-name">Nombre</Label>
					<Input
						id="rate-group-name"
						placeholder="Ej: General"
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="rate-group-price-hour">Precio por hora</Label>
					<Input
						id="rate-group-price-hour"
						type="text"
						value={priceHour}
						onChange={(e) => setPriceHour(formatNumber(e.target.value))}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="rate-group-price-hour-50">Precio por hora al 50%</Label>
					<div className="flex items-center gap-2">
						<Input
							id="rate-group-price-hour-50"
							type="text"
							value={priceHour50}
							onChange={(e) => setPriceHour50(formatNumber(e.target.value))}
						/>
						<Button
							variant="outline"
							size="sm"
							type="button"
							onClick={handleSuggestPriceHour50}
							disabled={!canSuggestRates}
							aria-label="Actualizar precio por hora al 50%"
						>
							Actualizar
						</Button>
					</div>
					<p className="text-xs text-muted-foreground">Sugerida: ×1,5</p>
				</div>
				<div className="space-y-2">
					<Label htmlFor="rate-group-price-hour-100">Precio por hora al 100%</Label>
					<div className="flex items-center gap-2">
						<Input
							id="rate-group-price-hour-100"
							type="text"
							value={priceHour100}
							onChange={(e) => setPriceHour100(formatNumber(e.target.value))}
						/>
						<Button
							variant="outline"
							size="sm"
							type="button"
							onClick={handleSuggestPriceHour100}
							disabled={!canSuggestRates}
							aria-label="Actualizar precio por hora al 100%"
						>
							Actualizar
						</Button>
					</div>
					<p className="text-xs text-muted-foreground">Sugerida: ×2</p>
				</div>
				<div className="flex gap-2">
					<Button type="submit" disabled={isSubmitting} className="flex-1">
						{isSubmitting ? 'Guardando...' : editingGroup ? 'Actualizar' : 'Crear'}
					</Button>
					<Button type="button" variant="outline" onClick={handleCancelForm}>
						Cancelar
					</Button>
				</div>
			</form>
		);
	}

	return (
		<div className="space-y-4">
			<div className="flex justify-end">
				<Button type="button" onClick={handleAdd} className="gap-2" disabled={actionLoading}>
					<Plus className="h-4 w-4" />
					Nuevo grupo
				</Button>
			</div>

			{loadingList ? (
				<Card className="bg-card border-border p-8 text-center text-muted-foreground">
					Cargando...
				</Card>
			) : groups.length === 0 ? (
				<Card className="bg-card border-border p-8 text-center text-muted-foreground">
					No hay grupos de precios registrados
				</Card>
			) : (
				<Card className="bg-card border-border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Nombre</TableHead>
								<TableHead className="text-right">Precio x hora</TableHead>
								<TableHead className="text-right">Precio x hora 50%</TableHead>
								<TableHead className="text-right">Precio x hora 100%</TableHead>
								<TableHead className="text-center">Acciones</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{groups.map((group) => (
								<TableRow key={group.id}>
									<TableCell className="font-medium">{group.name}</TableCell>
									<TableCell className="text-right">{formatCurrency(group.price_hour)}</TableCell>
									<TableCell className="text-right">
										{formatCurrency(group.price_hour_50)}
									</TableCell>
									<TableCell className="text-right">
										{formatCurrency(group.price_hour_100)}
									</TableCell>
									<TableCell className="text-center">
										<div className="flex justify-center gap-2">
											<Button
												variant="ghost"
												size="sm"
												type="button"
												aria-label="Editar"
												title="Editar"
												onClick={() => handleEdit(group)}
												disabled={actionLoading}
											>
												<Edit className="h-4 w-4" />
											</Button>
											<Button
												variant="ghost"
												size="sm"
												type="button"
												aria-label="Eliminar"
												title="Eliminar"
												className="text-destructive"
												onClick={() => setGroupToDelete(group)}
												disabled={actionLoading}
											>
												<Trash2 className="h-4 w-4" />
											</Button>
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</Card>
			)}

			<AlertDialog
				open={!!groupToDelete}
				onOpenChange={(nextOpen) => {
					if (!nextOpen && !actionLoading) setGroupToDelete(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>¿Eliminar grupo de precios?</AlertDialogTitle>
						<AlertDialogDescription>
							Las liquidaciones ya generadas con este grupo conservan sus montos; solo dejará de
							estar disponible para elegirlo en nuevas liquidaciones.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={actionLoading}>Cancelar</AlertDialogCancel>
						<AlertDialogAction
							onClick={(e) => {
								e.preventDefault();
								void confirmDelete();
							}}
							disabled={actionLoading}
							className="bg-destructive text-destructive-foreground"
						>
							{actionLoading ? 'Eliminando...' : 'Eliminar'}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
