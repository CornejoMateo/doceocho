import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useScopedCanEdit } from '@/components/permissions/edit-scope';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { AddressLink } from '@/components/ui/address-link';
import { PostItNote } from '@/components/ui/post-it-note';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { PostItModal } from '@/components/ui/post-it-modal';
import { ChecklistCompletionModal } from '@/components/business/works/checklists/checklist-completion-modal';
import {
	CheckCircle2,
	ClipboardCheck,
	Calendar,
	List,
	Mail,
	Clock,
	MessageCircle,
	StickyNote,
	Map,
	Home,
	Plus,
	ExternalLink,
	Loader2,
	Lightbulb,
} from 'lucide-react';
import { statusConfig } from '@/constants/type-config';
import { WorkWithProgress } from '@/lib/works/works';
import { useState } from 'react';
import { translateError } from '@/lib/error-translator';
import { formatCreatedAt, formatDateOnly } from '@/utils/format-date';
import { WorkStatusChangeModal } from '@/components/business/works/work-status-change-modal';
import { TwoLineName } from '@/components/ui/two-line-name';

interface WorkCardProps {
	work: WorkWithProgress;
	user: any;
	onOpenEmail: (work: WorkWithProgress) => void;
	onOpenWhatsApp: (work: WorkWithProgress) => void;
	onOpenChecklist: (work: WorkWithProgress) => void;
	onUpdateGeneralNote?: (workId: number, note: string) => Promise<void>;
	onAddToCalendar?: (work: WorkWithProgress) => void;
	onOpenClient?: (work: WorkWithProgress) => void;
	onChangeStatus?: (workId: number, newStatus: string, completionDate?: string) => Promise<void>;
	loadingWorkId?: number | null;
}

export function WorkCard({
	work,
	user,
	onOpenEmail,
	onOpenWhatsApp,
	onOpenChecklist,
	onUpdateGeneralNote,
	onAddToCalendar,
	onOpenClient,
	onChangeStatus,
	loadingWorkId,
}: WorkCardProps) {
	const [isPostItModalOpen, setIsPostItModalOpen] = useState(false);
	const [isUpdatingNote, setIsUpdatingNote] = useState(false);
	const [targetStatus, setTargetStatus] = useState<string | null>(null);

	const statusInfo = statusConfig.find((s) => s.value === work.status);

	const StatusIcon = statusInfo?.icon || Clock;
	const statusLabel = statusInfo?.label || 'Pendiente';
	const statusColor = statusInfo?.color || 'text-gray-400 bg-gray-400/10';

	const isAuthorized = useScopedCanEdit('works');
	const canSendNotifications = isAuthorized;
	const canEditNotes = isAuthorized;

	// Recommendations: Admin only, never for completed or paused works
	let recommendation: { text: string; target: string; action: string } | null = null;
	if (isAuthorized && onChangeStatus) {
		if (work.status !== 'completed' && work.status !== 'paused') {
			// progress is 100 by default when there are no checklist items, so require at least one
			if (work.progress === 100 && (work.tasks?.length ?? 0) > 0) {
				recommendation = {
					text: 'Tu obra está al 100%. ¿Querés marcarla como Finalizada?',
					target: 'completed',
					action: 'Marcar como Finalizada',
				};
			} else if (work.progress > 0 && (work.status === 'pending' || !work.status)) {
				recommendation = {
					text: 'Tu obra ya tiene avance. ¿Querés pasarla a En progreso?',
					target: 'in_progress',
					action: 'Pasar a En progreso',
				};
			}
		}
	}

	const isThisLoading = loadingWorkId === work.id;
	const isAnyLoading = loadingWorkId != null;

	const handleSaveGeneralNote = async (note: string) => {
		if (!onUpdateGeneralNote) return;

		setIsUpdatingNote(true);
		try {
			await onUpdateGeneralNote(work.id, note);
		} catch (error) {
			const errorMessage = translateError(error);
			console.error('Error al guardar la nota general:', errorMessage);
		} finally {
			setIsUpdatingNote(false);
		}
	};

	const cardContent = (
		<Card key={work.id} className="bg-card border-border">
			<div className="p-6">
				<div className="flex flex-col lg:flex-row items-start justify-between gap-4">
					<div className="flex-1 min-w-0 space-y-3">
						<div className="flex items-center gap-3">
							<div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 flex-shrink-0">
								<ClipboardCheck className="h-5 w-5 text-primary" />
							</div>

							<div className="text-muted-foreground">
								{onOpenClient && work.client_id ? (
									<Tooltip>
										<TooltipTrigger asChild>
											<button
												type="button"
												onClick={() => onOpenClient(work)}
												disabled={isAnyLoading}
												aria-label={
													isThisLoading
														? 'Ver obras del cliente (cargando)'
														: 'Ver obras del cliente'
												}
												className="cursor-pointer inline-flex items-center gap-1 text-left underline decoration-dotted decoration-muted-foreground/50 underline-offset-2 hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
											>
												{work.name || work.id}
												{isThisLoading ? (
													<Loader2 className="h-3 w-3 text-muted-foreground flex-shrink-0 animate-spin" />
												) : (
													<ExternalLink className="h-3 w-3 text-muted-foreground flex-shrink-0" />
												)}
											</button>
										</TooltipTrigger>
										<TooltipContent>Ver obras del cliente</TooltipContent>
									</Tooltip>
								) : (
									<span>{work.name || work.id}</span>
								)}
							</div>
						</div>

						<div className="flex-1 min-w-0">
							<TwoLineName
								primary={work.client_display_name || 'Cliente no especificado'}
								secondary={work.client_secondary_name}
								className="text-sm text-foreground mt-1"
							/>
						</div>
						<div className="grid gap-2 md:grid-cols-4 text-sm">
							<div className="flex items-center text-muted-foreground col-span-2 gap-2">
								<AddressLink
									address={work.address || null}
									locality={work.locality}
									className="text-sm"
								/>
							</div>
							{work.zone && (
								<div className="flex items-center gap-2 text-muted-foreground">
									<Map className="h-4 w-4 flex-shrink-0" />
									<span>Zona: {work.zone}</span>
								</div>
							)}
							{work.hood && (
								<div className="flex items-center gap-2 text-muted-foreground">
									<Home className="h-4 w-4 flex-shrink-0" />
									<span>Barrio: {work.hood}</span>
								</div>
							)}
						</div>

						<div className="space-y-2">
							<div className="flex items-center justify-between text-sm">
								<div className="text-sm text-muted-foreground">Progreso: {work.progress}%</div>
							</div>
							<Progress value={work.progress} className="h-2" />
						</div>

						{/* Post-it to show on desktop - only visible on large screens */}
						{work.general_note && (
							<div className="hidden md:block">
								<PostItNote note={work.general_note} />
							</div>
						)}

						<div className="flex items-center gap-3 flex-wrap">
							<Badge variant="outline" className={`gap-1 ${statusColor}`}>
								<StatusIcon className="h-3 w-3" />
								{statusLabel}
							</Badge>
							<div className="flex items-center gap-2 text-sm text-muted-foreground">
								<Calendar className="h-4 w-4 flex-shrink-0" />
								<span>{formatCreatedAt(work.created_at)}</span>
							</div>
							{work.completion_date && (
								<div className="flex items-center gap-2 text-sm text-muted-foreground">
									<CheckCircle2 className="h-4 w-4 flex-shrink-0" />
									<span>Finalizada el {formatDateOnly(work.completion_date)}</span>
								</div>
							)}
						</div>

						{recommendation && (
							<div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm">
								<Lightbulb className="h-4 w-4 flex-shrink-0 text-yellow-500" />
								<span className="flex-1 min-w-0 sm:text-sm text-xs">{recommendation.text}</span>
								<Button
									variant="outline"
									size="sm"
									onClick={() => setTargetStatus(recommendation!.target)}
								>
									{recommendation.action}
								</Button>
							</div>
						)}
					</div>

					<div className="flex flex-col gap-2 w-full lg:w-auto">
						<ChecklistCompletionModal workId={work.id}>
							<Button variant="outline" size="sm">
								<CheckCircle2 className="mr-2 h-4 w-4" />
								Ver checklists
							</Button>
						</ChecklistCompletionModal>

						{isAuthorized && onAddToCalendar && (
							<Button variant="outline" size="sm" onClick={() => onAddToCalendar(work)}>
								<Plus className="mr-2 h-4 w-4" />
								Agendar evento
							</Button>
						)}

						{isAuthorized && (
							<Button
								variant="outline"
								size="sm"
								onClick={() => {
									onOpenChecklist(work);
								}}
							>
								<List className="mr-2 h-4 w-4" />
								Agregar checklists
							</Button>
						)}

						{canEditNotes && (
							<Button
								variant="outline"
								size="sm"
								onClick={() => setIsPostItModalOpen(true)}
								className="border-yellow-300 text-yellow-700 hover:bg-yellow-50"
							>
								<StickyNote className="mr-2 h-4 w-4" />
								{work.general_note ? 'Editar nota' : 'Agregar nota'}
							</Button>
						)}

						{canSendNotifications && (
							<>
								<Button
									variant="outline"
									size="sm"
									onClick={() => onOpenEmail(work)}
									disabled
									title="Enviar notificación por email"
								>
									<Mail className="mr-2 h-4 w-4" />
									Email
								</Button>
								<Button
									variant="outline"
									size="sm"
									onClick={() => onOpenWhatsApp(work)}
									title="Enviar notificación por WhatsApp"
									className="border-green-600 text-green-600 hover:bg-green-50"
								>
									<MessageCircle className="mr-2 h-4 w-4" />
									WhatsApp
								</Button>
							</>
						)}

						{work.hasNotes && (
							<Badge
								variant="secondary"
								className="gap-1 justify-center"
								title="Hay notas/recordatorios cargados"
							>
								<StickyNote className="h-3.5 w-3.5" />
								Notas
							</Badge>
						)}

						{work.general_note && (
							<Badge
								variant="secondary"
								className="gap-1 justify-center bg-yellow-100 text-yellow-800 border-yellow-300"
								title="Hay una nota general para esta obra"
							>
								<StickyNote className="h-3.5 w-3.5" />
								Nota general
							</Badge>
						)}
					</div>
				</div>
			</div>
		</Card>
	);

	// Modal to add/edit general note
	return (
		<>
			{cardContent}
			{onChangeStatus && (
				<WorkStatusChangeModal
					open={targetStatus !== null}
					onOpenChange={(open) => {
						if (!open) setTargetStatus(null);
					}}
					currentStatus={work.status}
					targetStatus={targetStatus}
					onConfirm={(newStatus, completionDate) =>
						onChangeStatus(work.id, newStatus, completionDate)
					}
				/>
			)}
			<PostItModal
				isOpen={isPostItModalOpen}
				onOpenChange={setIsPostItModalOpen}
				initialNote={work.general_note}
				onSave={handleSaveGeneralNote}
				isLoading={isUpdatingNote}
			/>
		</>
	);
}
