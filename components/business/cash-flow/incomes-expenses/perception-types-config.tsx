'use client';

import { EditOnly } from '@/components/permissions/edit-scope';

import { useEffect, useMemo, useState } from 'react';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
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
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Percent, Plus, Edit, Ban, RotateCcw } from 'lucide-react';
import {
	PerceptionType,
	createPerceptionType,
	deactivatePerceptionType,
	listPerceptionTypes,
	reactivatePerceptionType,
	updatePerceptionType,
} from '@/lib/perception-types/perception-types';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';

type ViewState = 'list' | 'form';

// Mirrors VoucherTypesConfig's single-dialog list/form pattern for the perception-type catalog.
export function PerceptionTypesConfig() {
	const { toast } = useToast();
	const [open, setOpen] = useState(false);
	const [view, setView] = useState<ViewState>('list');
	const [editingPerceptionType, setEditingPerceptionType] = useState<PerceptionType | null>(null);

	const [perceptionTypes, setPerceptionTypes] = useState<PerceptionType[]>([]);
	const [loadingList, setLoadingList] = useState(false);
	const [showInactive, setShowInactive] = useState(false);
	const [perceptionTypeToDeactivate, setPerceptionTypeToDeactivate] =
		useState<PerceptionType | null>(null);
	const [actionLoading, setActionLoading] = useState(false);

	const [name, setName] = useState('');
	const [saving, setSaving] = useState(false);

	const visiblePerceptionTypes = useMemo(
		() => (showInactive ? perceptionTypes : perceptionTypes.filter((p) => p.is_active)),
		[perceptionTypes, showInactive]
	);

	const fetchPerceptionTypes = async () => {
		setLoadingList(true);
		try {
			const { data, error } = await listPerceptionTypes();
			if (error) throw error;
			setPerceptionTypes(data ?? []);
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudieron cargar los tipos de percepción.',
				variant: 'destructive',
			});
		} finally {
			setLoadingList(false);
		}
	};

	useEffect(() => {
		if (open) void fetchPerceptionTypes();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const handleOpenChange = (nextOpen: boolean) => {
		setOpen(nextOpen);
		if (!nextOpen) {
			setView('list');
			setEditingPerceptionType(null);
		}
	};

	const handleAdd = () => {
		setEditingPerceptionType(null);
		setName('');
		setView('form');
	};

	const handleEdit = (perceptionType: PerceptionType) => {
		setEditingPerceptionType(perceptionType);
		setName(perceptionType.name);
		setView('form');
	};

	const handleCancelForm = () => {
		setView('list');
		setEditingPerceptionType(null);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const trimmedName = name.trim();
		if (!trimmedName) {
			toast({
				title: 'Datos incompletos',
				description: 'Ingresá un nombre para el tipo de percepción.',
				variant: 'destructive',
			});
			return;
		}
		setSaving(true);
		try {
			const { error } = editingPerceptionType
				? await updatePerceptionType(editingPerceptionType.id, { name: trimmedName })
				: await createPerceptionType({ name: trimmedName });
			if (error) throw error;
			toast({
				title: editingPerceptionType
					? 'Tipo de percepción actualizado'
					: 'Tipo de percepción creado',
			});
			setView('list');
			setEditingPerceptionType(null);
			await fetchPerceptionTypes();
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudo guardar el tipo de percepción.',
				variant: 'destructive',
			});
		} finally {
			setSaving(false);
		}
	};

	const confirmDeactivate = async () => {
		if (!perceptionTypeToDeactivate) return;
		setActionLoading(true);
		try {
			const { error } = await deactivatePerceptionType(perceptionTypeToDeactivate.id);
			if (error) throw error;
			toast({ title: 'Tipo de percepción desactivado' });
			await fetchPerceptionTypes();
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudo desactivar el tipo de percepción.',
				variant: 'destructive',
			});
		} finally {
			setActionLoading(false);
			setPerceptionTypeToDeactivate(null);
		}
	};

	const handleReactivate = async (perceptionType: PerceptionType) => {
		setActionLoading(true);
		try {
			const { error } = await reactivatePerceptionType(perceptionType.id);
			if (error) throw error;
			toast({ title: 'Tipo de percepción reactivado' });
			await fetchPerceptionTypes();
		} catch (error) {
			toast({
				title: 'Error',
				description: translateError(error) || 'No se pudo reactivar el tipo de percepción.',
				variant: 'destructive',
			});
		} finally {
			setActionLoading(false);
		}
	};

	return (
		<>
			<EditOnly edit="cash-flow">
				<Button
					variant="outline"
					size="sm"
					className="gap-2"
					onClick={() => handleOpenChange(true)}
				>
					<Percent className="h-4 w-4" />
					Configurar tipos de percepción
				</Button>
			</EditOnly>

			<Dialog open={open} onOpenChange={handleOpenChange}>
				<DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto">
					{view === 'list' ? (
						<>
							<DialogHeader>
								<DialogTitle>Tipos de percepción</DialogTitle>
								<DialogDescription>
									Gestiona los tipos de percepción disponibles para ingresos y gastos.
								</DialogDescription>
							</DialogHeader>

							<div className="space-y-4">
								<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
									<div className="flex items-center gap-2">
										<Switch
											id="show-inactive-perception-types"
											checked={showInactive}
											onCheckedChange={setShowInactive}
										/>
										<Label htmlFor="show-inactive-perception-types">Mostrar inactivos</Label>
									</div>
									<Button onClick={handleAdd} className="gap-2" disabled={actionLoading}>
										<Plus className="h-4 w-4" />
										Nuevo tipo de percepción
									</Button>
								</div>

								{loadingList ? (
									<Card className="bg-card border-border p-8 text-center text-muted-foreground">
										Cargando...
									</Card>
								) : visiblePerceptionTypes.length === 0 ? (
									<Card className="bg-card border-border p-8 text-center text-muted-foreground">
										No hay tipos de percepción registrados
									</Card>
								) : (
									<Card className="bg-card border-border">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="text-center">Nombre</TableHead>
													<TableHead className="text-center">Estado</TableHead>
													<TableHead className="text-center">Acciones</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{visiblePerceptionTypes.map((perceptionType) => (
													<TableRow key={perceptionType.id}>
														<TableCell className="font-medium text-center">
															{perceptionType.name}
														</TableCell>
														<TableCell className="text-center">
															<Badge variant={perceptionType.is_active ? 'default' : 'outline'}>
																{perceptionType.is_active ? 'Activo' : 'Inactivo'}
															</Badge>
														</TableCell>
														<TableCell className="text-center">
															<div className="flex justify-center gap-2">
																<Button
																	variant="ghost"
																	size="sm"
																	aria-label="Editar"
																	title="Editar"
																	onClick={() => handleEdit(perceptionType)}
																	disabled={actionLoading}
																>
																	<Edit className="h-4 w-4" />
																</Button>
																{perceptionType.is_active ? (
																	<Button
																		variant="ghost"
																		size="sm"
																		aria-label="Desactivar"
																		title="Desactivar"
																		className="text-destructive"
																		onClick={() => setPerceptionTypeToDeactivate(perceptionType)}
																		disabled={actionLoading}
																	>
																		<Ban className="h-4 w-4" />
																	</Button>
																) : (
																	<Button
																		variant="ghost"
																		size="sm"
																		aria-label="Reactivar"
																		title="Reactivar"
																		onClick={() => handleReactivate(perceptionType)}
																		disabled={actionLoading}
																	>
																		<RotateCcw className="h-4 w-4" />
																	</Button>
																)}
															</div>
														</TableCell>
													</TableRow>
												))}
											</TableBody>
										</Table>
									</Card>
								)}
							</div>
						</>
					) : (
						<>
							<DialogHeader>
								<DialogTitle>
									{editingPerceptionType ? 'Editar tipo de percepción' : 'Nuevo tipo de percepción'}
								</DialogTitle>
								<DialogDescription>
									{editingPerceptionType
										? 'Modifica el nombre del tipo de percepción'
										: 'Agrega un nuevo tipo de percepción'}
								</DialogDescription>
							</DialogHeader>
							<form onSubmit={handleSubmit} className="space-y-4">
								<div className="space-y-2">
									<Label htmlFor="perception-type-name">Nombre</Label>
									<Input
										id="perception-type-name"
										value={name}
										onChange={(e) => setName(e.target.value)}
										maxLength={120}
										required
										autoFocus
									/>
								</div>
								<div className="flex gap-2">
									<Button type="submit" disabled={saving} className="flex-1">
										{saving ? 'Guardando...' : editingPerceptionType ? 'Actualizar' : 'Crear'}
									</Button>
									<Button type="button" variant="outline" onClick={handleCancelForm}>
										Cancelar
									</Button>
								</div>
							</form>
						</>
					)}

					<AlertDialog
						open={!!perceptionTypeToDeactivate}
						onOpenChange={(nextOpen) => {
							if (!nextOpen && !actionLoading) setPerceptionTypeToDeactivate(null);
						}}
					>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>¿Desactivar tipo de percepción?</AlertDialogTitle>
								<AlertDialogDescription>
									Dejará de estar disponible para nuevos registros. Podrás reactivarlo cuando
									quieras.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel disabled={actionLoading}>Cancelar</AlertDialogCancel>
								<AlertDialogAction
									onClick={(e) => {
										e.preventDefault();
										void confirmDeactivate();
									}}
									disabled={actionLoading}
									className="bg-destructive text-destructive-foreground"
								>
									{actionLoading ? 'Desactivando...' : 'Desactivar'}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</DialogContent>
			</Dialog>
		</>
	);
}
