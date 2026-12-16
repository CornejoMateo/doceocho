import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useScopedCanEdit } from '@/components/permissions/edit-scope';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MoreVertical, Pencil, Plus, StickyNote, Trash2, User } from 'lucide-react';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { KanbanEmptyState } from './kanban-empty-state';
import { KanbanCard } from './kanban-card';
import { useCards } from '@/hooks/kanban/use-cards';
import { ListEditModal } from './list-edit-modal';
import { ListDeleteModal } from './list-delete-modal';
import { CardCreationModal } from './card-creation-modal';
import { useDroppable } from '@dnd-kit/core';
import { useSortable, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { listClients } from '@/lib/clients/clients';
import { useAuth } from '@/components/provider/auth-provider';
import { translateError } from '@/lib/error-translator';
import { toast } from '@/components/ui/use-toast';
import type { Client } from '@/lib/clients/clients';
import { getClientDisplayName } from '@/lib/clients/display-name';
import type { List, Card, CardFormData } from './types';
import { ClientSelect } from '@/components/ui/client-select';

function DroppableList({
	listId,
	cardIds,
	children,
	className,
}: {
	listId: number;
	cardIds: string[];
	children: ReactNode;
	className?: string;
}) {
	const { setNodeRef, isOver } = useDroppable({ id: `list-${listId}` });

	return (
		<div ref={setNodeRef} className={`${className} ${isOver ? 'bg-muted/50' : ''}`}>
			<SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
				{children}
			</SortableContext>
		</div>
	);
}

function SortableCard({
	card,
	index,
	listId,
	onClick,
	dueDateToleranceYellow,
	dueDateToleranceRed,
}: {
	card: Card;
	index: number;
	listId: number;
	onClick: () => void;
	dueDateToleranceYellow: number;
	dueDateToleranceRed: number;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: `card-${card.id}`,
		data: { type: 'card', card, index, listId },
	});

	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.4 : 1,
	};

	return (
		<div
			ref={setNodeRef}
			style={style}
			className={`${isDragging ? 'rotate-3 shadow-lg z-50' : ''}`}
			{...attributes}
			{...listeners}
		>
			<KanbanCard
				card={card as any}
				onClick={onClick}
				dueDateToleranceYellow={dueDateToleranceYellow}
				dueDateToleranceRed={dueDateToleranceRed}
			/>
		</div>
	);
}

interface KanbanListProps {
	list: List;
	cards?: Card[];
	onEditList: (name: string) => Promise<{ data: any; error: any }>;
	onDeleteList: () => Promise<void>;
	onCreateCard: (card: CardFormData) => void;
	onCardClick: (cardId: number) => void;
	onCardMove: (cardId: number, newListId: number, newPosition: number) => void;
	dueDateToleranceYellow?: number; // Days before due date to show yellow warning
	dueDateToleranceRed?: number; // Days before due date to show red warning
}

export function KanbanList({
	list,
	cards: propCards,
	onEditList,
	onDeleteList,
	onCreateCard,
	onCardClick,
	dueDateToleranceYellow = 2,
	dueDateToleranceRed = 0,
}: KanbanListProps) {
	// Only use useCards hook if cards are not provided as props
	const { user } = useAuth();
	const isAuthorized = useScopedCanEdit('kanban');

	const { cards, loading, addCard } = useCards(list.id ? list.id : null);
	const cardsToUse = propCards !== undefined ? propCards : cards;
	const cardIds = cardsToUse.map((c) => `card-${c.id}`);
	const [showCreateModal, setShowCreateModal] = useState(false);
	const [showEditModal, setShowEditModal] = useState(false);
	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [deletingList, setDeletingList] = useState(false);
	const [showCardCreationModal, setShowCardCreationModal] = useState(false);
	const [createMode, setCreateMode] = useState<'normal' | 'client' | null>(null);
	const [clients, setClients] = useState<Client[]>([]);
	const [selectedClient, setSelectedClient] = useState<number | null>(null);
	const [cardTitle, setCardTitle] = useState('');

	const handleOpenCreateModal = async () => {
		setShowCreateModal(true);
		setCreateMode(null);
		setCardTitle('');
		setSelectedClient(null);
		// Load clients
		const { data } = await listClients();
		if (data) {
			setClients(data);
		}
	};

	const handleCreateNormalCard = () => {
		setShowCreateModal(false);
		setShowCardCreationModal(true);
	};

	const handleCreateCardFromModal = async (title: string) => {
		const { data, error } = await addCard({ title });
		if (error) {
			toast({
				variant: 'destructive',
				title: 'Error al crear tarjeta',
				description: translateError(error) || 'Ocurrió un error, intenta de nuevo.',
			});
		} else if (data) {
			toast({ title: 'Tarjeta creada correctamente' });
			onCreateCard({ title });
		}
	};

	const handleCreateFromClient = async () => {
		if (!selectedClient) return;

		const client = clients.find((candidate) => candidate.id === selectedClient);
		if (!client) return;

		// The name seeds the title, but the link is what the system keeps.
		const title = getClientDisplayName(client);
		const newCard: CardFormData = { title, client_id: client.id };

		const { data, error } = await addCard(newCard);

		if (error) {
			toast({
				variant: 'destructive',
				title: 'Error al crear tarjeta',
				description: translateError(error) || 'Ocurrió un error, intenta de nuevo.',
			});
		} else if (data) {
			toast({ title: 'Tarjeta creada correctamente' });
			onCreateCard(newCard);
		}

		setShowCreateModal(false);
	};

	const handleEditList = () => {
		setShowEditModal(true);
	};

	const handleDeleteList = () => {
		setShowDeleteModal(true);
	};

	const handleDeleteListConfirm = async () => {
		setDeletingList(true);
		toast({ title: 'Eliminando lista...' });
		try {
			await onDeleteList();
			toast({ title: 'Lista eliminada correctamente' });
		} catch (error) {
			toast({
				variant: 'destructive',
				title: 'Error al eliminar',
				description: translateError(error) || 'Ocurrió un error, intenta de nuevo.',
			});
		}
		setDeletingList(false);
		setShowDeleteModal(false);
	};

	const handleSaveListName = async (name: string) => {
		const { data, error } = await onEditList(name);
		if (error) {
			toast({
				variant: 'destructive',
				title: 'Error al guardar',
				description: translateError(error) || 'Ocurrió un error, intenta de nuevo.',
			});
		} else if (data) {
			toast({ title: 'Lista actualizada correctamente' });
		}
		setShowEditModal(false);
	};

	return (
		<div className="w-72 flex-shrink-0 flex flex-col bg-background rounded-lg shadow-sm border">
			{/* List Header */}
			<div className="p-3 border-b flex items-center justify-between">
				<h3 className="font-semibold">{list.name}</h3>
				<div className="flex items-center gap-1">
					<span className="text-xs text-muted-foreground">{cardsToUse.length}</span>
					{isAuthorized && (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon"
									className="h-6 w-6"
									aria-label="Opciones de la lista"
								>
									<MoreVertical className="h-4 w-4" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onSelect={handleEditList} className="gap-2">
									<Pencil className="h-4 w-4" />
									Cambiar nombre
								</DropdownMenuItem>
								<DropdownMenuSeparator />
								{/* Behind the menu so it is never one stray click away. */}
								<DropdownMenuItem
									onSelect={handleDeleteList}
									className="gap-2 text-destructive focus:text-destructive"
								>
									<Trash2 className="h-4 w-4" />
									Eliminar lista
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</div>
			</div>

			{/* Cards Container */}
			<DroppableList
				listId={list.id}
				cardIds={cardIds}
				className="flex-1 p-3 space-y-2 min-h-[200px]"
			>
				{loading && propCards === undefined ? (
					<div className="text-center py-4">
						<p className="text-xs text-muted-foreground">Cargando...</p>
					</div>
				) : cardsToUse.length === 0 ? (
					<KanbanEmptyState
						size="sm"
						icon={StickyNote}
						title="No hay tarjetas"
						description="Cada tarjeta es un trabajo. Arrastralas entre listas para mover el avance."
					/>
				) : (
					cardsToUse.map((card, index) => (
						<SortableCard
							key={card.id}
							card={card}
							index={index}
							listId={list.id}
							onClick={() => onCardClick(card.id)}
							dueDateToleranceYellow={dueDateToleranceYellow}
							dueDateToleranceRed={dueDateToleranceRed}
						/>
					))
				)}
			</DroppableList>

			{/* Add Card Button */}
			{isAuthorized && (
				<div className="p-3 border-t">
					<Button variant="ghost" className="w-full justify-start" onClick={handleOpenCreateModal}>
						<Plus className="h-4 w-4 mr-2" />
						Agregar tarjeta
					</Button>
				</div>
			)}

			{/* Create Card Modal */}
			<Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
				<DialogContent aria-describedby={undefined}>
					<DialogHeader>
						<DialogTitle>Crear tarjeta</DialogTitle>
					</DialogHeader>
					{createMode === null ? (
						<div className="space-y-3">
							<Button
								variant="outline"
								className="w-full justify-start gap-2"
								onClick={handleCreateNormalCard}
							>
								<Plus className="h-4 w-4" />
								Tarjeta normal
							</Button>
							<Button
								variant="outline"
								className="w-full justify-start gap-2"
								onClick={() => setCreateMode('client')}
							>
								<User className="h-4 w-4" />
								Desde cliente
							</Button>
						</div>
					) : createMode === 'client' ? (
						<div className="space-y-4">
							<div>
								<label className="text-sm font-medium mb-2 block">Seleccionar cliente</label>
								<ClientSelect
									value={selectedClient}
									onValueChange={(clientId) => setSelectedClient(clientId)}
									placeholder="Buscar cliente..."
								/>
								<p className="mt-2 text-xs text-muted-foreground">
									La tarjeta queda vinculada al cliente, no solo con su nombre.
								</p>
							</div>
							<div className="flex gap-2">
								<Button
									onClick={handleCreateFromClient}
									disabled={!selectedClient}
									className="flex-1"
								>
									Crear
								</Button>
								<Button variant="outline" onClick={() => setCreateMode(null)} className="flex-1">
									Volver
								</Button>
							</div>
						</div>
					) : null}
				</DialogContent>
			</Dialog>

			{/* List Edit Modal */}
			<ListEditModal
				list={list}
				open={showEditModal}
				onOpenChange={setShowEditModal}
				onSave={handleSaveListName}
			/>

			{/* List Delete Modal */}
			<ListDeleteModal
				list={list}
				open={showDeleteModal}
				onOpenChange={setShowDeleteModal}
				onConfirm={handleDeleteListConfirm}
				loading={deletingList}
			/>

			{/* Card Creation Modal */}
			<CardCreationModal
				open={showCardCreationModal}
				onOpenChange={setShowCardCreationModal}
				onCreate={handleCreateCardFromModal}
			/>
		</div>
	);
}
