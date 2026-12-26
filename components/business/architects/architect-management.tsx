'use client';

import { useScopedCanEdit } from '@/components/permissions/edit-scope';

import { useState, useEffect, useMemo } from 'react';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
	Ruler,
	Plus,
	Search,
	MapPin,
	Phone,
	Mail,
	Eye,
	Edit,
	Trash2,
	AlertTriangle,
	IdCard,
} from 'lucide-react';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Architect, listArchitects, deleteArchitect } from '@/lib/architects/architects';
import { getClientsByArchitectId } from '@/lib/clients/clients';
import { getWorksCountByArchitectId } from '@/lib/works/works';
import { ArchitectsAddDialog } from '@/components/business/architects/architects-add-dialog';
import { ArchitectDetailsDialog } from '@/components/business/architects/architect-details-dialog';
import { useOptimizedRealtime } from '@/hooks/use-optimized-realtime';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { paginateAndFilter } from '@/utils/pagination';
import {
	getArchitectDisplayName,
	getArchitectSecondaryName,
	getArchitectTextFormat,
} from '@/lib/architects/display-name';
import { describeArchitectDeleteImpact } from '@/helpers/architects/architects';

export function ArchitectManagement() {
	const { toast } = useToast();
	const notIsAuthorized = !useScopedCanEdit('architects');

	const {
		data: architects,
		loading,
		error,
		refresh,
	} = useOptimizedRealtime<Architect>(
		'architects',
		async () => {
			const { data } = await listArchitects();
			return data ?? [];
		},
		'architects_cache'
	);

	const [searchTerm, setSearchTerm] = useState('');
	const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
	const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
	const [selectedArchitect, setSelectedArchitect] = useState<Architect | null>(null);
	const [architectToDelete, setArchitectToDelete] = useState<Architect | null>(null);
	// null means "failed to load" once loading is done — kept distinct from a confirmed 0.
	const [deleteClientCount, setDeleteClientCount] = useState<number | null>(null);
	const [deleteWorkCount, setDeleteWorkCount] = useState<number | null>(null);
	const [deleteImpactLoading, setDeleteImpactLoading] = useState(false);
	const [viewingArchitect, setViewingArchitect] = useState<Architect | null>(null);
	const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
	const [currentPage, setCurrentPage] = useState(1);
	const itemsPerPage = 6;

	const handleEditArchitect = (architect: Architect) => {
		setSelectedArchitect(architect);
		setIsEditDialogOpen(true);
	};

	const handleViewArchitect = (architect: Architect) => {
		setViewingArchitect(architect);
		setIsViewDialogOpen(true);
	};

	const handleDeleteClick = async (architect: Architect) => {
		setArchitectToDelete(architect);
		setDeleteClientCount(null);
		setDeleteWorkCount(null);
		setDeleteImpactLoading(true);
		const [clientsResult, worksResult] = await Promise.all([
			getClientsByArchitectId(architect.id),
			getWorksCountByArchitectId(architect.id),
		]);
		setDeleteClientCount(clientsResult.error ? null : (clientsResult.data?.length ?? 0));
		setDeleteWorkCount(worksResult.error ? null : (worksResult.data ?? 0));
		setDeleteImpactLoading(false);
	};

	const confirmDelete = async () => {
		if (!architectToDelete) return;

		try {
			const { error } = await deleteArchitect(architectToDelete.id);
			if (error) {
				toast({
					title: 'Error al eliminar',
					description: translateError(error),
					variant: 'destructive',
				});
				return;
			}
			toast({
				title: 'Arquitecto eliminado',
				description: `${getArchitectTextFormat(architectToDelete)} ha sido eliminado correctamente.`,
			});
			setArchitectToDelete(null);
			await refresh();
		} catch (err) {
			toast({
				title: 'Error al eliminar',
				description: translateError(err),
				variant: 'destructive',
			});
		}
	};

	const {
		paginatedData: currentItems,
		totalPages,
		totalItems,
	} = useMemo(
		() =>
			paginateAndFilter(
				architects,
				searchTerm,
				currentPage,
				itemsPerPage,
				(architect, search) =>
					architect.name?.toLowerCase().includes(search) ||
					architect.last_name?.toLowerCase().includes(search) ||
					architect.locality?.toLowerCase().includes(search) ||
					architect.business_name?.toLowerCase().includes(search) ||
					false
			),
		[architects, searchTerm, currentPage, itemsPerPage]
	);

	useEffect(() => {
		setCurrentPage(1);
	}, [searchTerm]);

	const deleteImpact = deleteImpactLoading
		? null
		: describeArchitectDeleteImpact(deleteClientCount, deleteWorkCount);

	return (
		<div className="space-y-6">
			<Dialog
				open={!!architectToDelete}
				onOpenChange={(open) => !open && setArchitectToDelete(null)}
			>
				<DialogContent className="sm:max-w-[425px]">
					<DialogHeader>
						<DialogTitle className="text-destructive flex items-center gap-2">
							<AlertTriangle className="h-5 w-5" />
							Eliminar arquitecto
						</DialogTitle>
						<DialogDescription>
							¿Estás seguro de que deseas eliminar a{' '}
							{architectToDelete ? getArchitectTextFormat(architectToDelete) : ''}?
						</DialogDescription>
						{deleteImpactLoading && (
							<p className="text-sm text-muted-foreground">Calculando impacto...</p>
						)}
						{deleteImpact && <p className="text-sm font-medium text-destructive">{deleteImpact}</p>}
						<p className="text-sm text-muted-foreground">Esta acción no se puede deshacer.</p>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setArchitectToDelete(null)}>
							Cancelar
						</Button>
						<Button variant="destructive" onClick={confirmDelete}>
							<Trash2 className="mr-2 h-4 w-4" />
							Eliminar
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<h2 className="text-2xl font-bold text-foreground text-balance">
						Gestión de Arquitectos
					</h2>
					<p className="text-muted-foreground mt-1">Administración de arquitectos</p>
				</div>
				{!notIsAuthorized && (
					<Button onClick={() => setIsAddDialogOpen(true)} className="gap-2">
						<Plus className="h-4 w-4" />
						Nuevo arquitecto
					</Button>
				)}
				<ArchitectsAddDialog
					open={isAddDialogOpen}
					onOpenChange={setIsAddDialogOpen}
					onArchitectSaved={refresh}
				/>
				{selectedArchitect && (
					<ArchitectsAddDialog
						open={isEditDialogOpen}
						onOpenChange={setIsEditDialogOpen}
						architectToEdit={selectedArchitect}
						onArchitectSaved={refresh}
					/>
				)}
			</div>

			<div className="grid gap-4 md:grid-cols-4">
				<Card className="p-6 bg-card border-border">
					<div className="flex items-center justify-between">
						<div>
							<p className="text-sm font-medium text-muted-foreground">Total arquitectos</p>
							<p className="text-2xl font-bold text-foreground mt-2">{architects.length}</p>
						</div>
						<div className="rounded-lg bg-secondary p-3 text-chart-1">
							<Ruler className="h-6 w-6" />
						</div>
					</div>
				</Card>
			</div>

			<Card className="p-4 bg-card border-border">
				<div className="relative">
					<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						placeholder="Buscar por nombre o localidad..."
						value={searchTerm}
						onChange={(e) => setSearchTerm(e.target.value)}
						className="pl-9 bg-background"
					/>
				</div>
			</Card>

			<div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
				{currentItems.length === 0 && !loading && !error && (
					<p className="text-center text-muted-foreground py-8 col-span-3">
						{searchTerm
							? `No se encontraron arquitectos con el término de búsqueda "${searchTerm}"`
							: 'No hay arquitectos registrados.'}
					</p>
				)}
				{loading && (
					<p className="text-center text-muted-foreground py-8 col-span-3">
						Cargando arquitectos...
					</p>
				)}
				{error && (
					<p className="text-center text-destructive py-8 col-span-3">
						Error al cargar arquitectos: {translateError(error)}
					</p>
				)}
				{!loading &&
					!error &&
					currentItems.map((architect) => (
						<Card
							key={architect.id}
							className="p-6 bg-card border-border hover:border-primary/50 transition-colors"
						>
							<div className="space-y-4">
								<div className="flex items-center justify-between w-full">
									<div className="flex items-center gap-3 min-w-0">
										<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10">
											<Ruler className="h-5 w-5 text-primary" />
										</div>
										<div className="min-w-0">
											<h3 className="font-semibold text-foreground truncate">
												{getArchitectDisplayName(architect)}
											</h3>
											{getArchitectSecondaryName(architect) && (
												<p className="text-xs text-muted-foreground truncate">
													{getArchitectSecondaryName(architect)}
												</p>
											)}
										</div>
									</div>
									{!notIsAuthorized && (
										<button
											onClick={() => handleDeleteClick(architect)}
											className="text-muted-foreground hover:text-destructive transition-colors shrink-0"
											title="Eliminar arquitecto"
										>
											<Trash2 className="h-4 w-4" />
										</button>
									)}
								</div>

								<div className="space-y-2 text-sm pt-2">
									{architect.email && (
										<div className="flex items-center gap-2 text-muted-foreground">
											<Mail className="h-4 w-4" />
											<span className="truncate">{architect.email}</span>
										</div>
									)}
									{architect.phone && (
										<div className="flex items-center gap-2 text-muted-foreground">
											<Phone className="h-4 w-4" />
											<span>{architect.phone}</span>
										</div>
									)}
									{architect.locality && (
										<div className="flex items-center gap-2 text-muted-foreground">
											<MapPin className="h-4 w-4" />
											<span>{architect.locality}</span>
										</div>
									)}
									{architect.identity_number && (
										<div className="flex items-center gap-2 text-muted-foreground">
											<IdCard className="h-4 w-4" />
											<span>{architect.identity_number}</span>
										</div>
									)}
								</div>

								<div className="flex gap-2 pt-2">
									<Button
										variant="outline"
										size="sm"
										className="flex-1 gap-2 bg-transparent"
										onClick={() => handleViewArchitect(architect)}
									>
										<Eye className="h-4 w-4" />
										Ver
									</Button>
									{!notIsAuthorized && (
										<Button
											variant="outline"
											size="sm"
											className="flex-1 gap-2 bg-transparent"
											onClick={() => handleEditArchitect(architect)}
										>
											<Edit className="h-4 w-4" />
											Editar
										</Button>
									)}
								</div>
							</div>
						</Card>
					))}
			</div>

			<PaginationControls
				currentPage={currentPage}
				totalPages={totalPages}
				totalItems={totalItems}
				itemsPerPage={itemsPerPage}
				onPageChange={setCurrentPage}
				itemLabel="arquitectos"
			/>

			<ArchitectDetailsDialog
				architect={viewingArchitect}
				isOpen={isViewDialogOpen}
				onClose={() => setIsViewDialogOpen(false)}
			/>
		</div>
	);
}
