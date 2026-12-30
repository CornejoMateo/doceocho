'use client';

import { useState } from 'react';
import { EditOnly } from '@/components/permissions/edit-scope';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Edit, FileDown, Trash2, Wallet, X } from 'lucide-react';
import { AttachmentsGallery } from '@/components/business/shared/attachments/attachments-gallery';

export type EntityAttachmentsSummaryRow = { label: string; value: React.ReactNode };

export type EntityAttachmentsDeleteConfirm = {
	open: boolean;
	title: string;
	description: React.ReactNode;
	extra?: React.ReactNode;
	confirmText?: string;
	loadingText?: string;
	isLoading: boolean;
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
};

interface EntityAttachmentsDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	kind?: 'expense' | 'payment' | 'income';
	entityId: number | null;
	title: string;
	summary: EntityAttachmentsSummaryRow[];
	onEdit?: () => void;
	onAddPayment?: () => void;
	onDeleteClick?: () => void;
	deleteConfirm?: EntityAttachmentsDeleteConfirm;
	// Available to read-only users too (not gated by EditOnly), rendered on its own row below.
	onDownloadDocument?: () => void | Promise<void>;
	downloadLabel?: string;
}

export function EntityAttachmentsDialog({
	open,
	onOpenChange,
	kind,
	entityId,
	title,
	summary,
	onEdit,
	onAddPayment,
	onDeleteClick,
	deleteConfirm,
	onDownloadDocument,
	downloadLabel = 'Descargar',
}: EntityAttachmentsDialogProps) {
	const hasActions = !!(onEdit || onAddPayment || onDeleteClick);
	const [downloading, setDownloading] = useState(false);

	const handleDownload = async () => {
		if (!onDownloadDocument) return;
		const result = onDownloadDocument();
		if (result instanceof Promise) {
			setDownloading(true);
			try {
				await result;
			} finally {
				setDownloading(false);
			}
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="max-h-[85vh] min-w-0 overflow-y-auto sm:max-w-[500px]"
				showCloseButton={false}
			>
				<DialogHeader>
					<div className="flex items-center justify-between gap-2">
						<DialogTitle className="min-w-0 truncate">{title}</DialogTitle>
						<Button
							variant="ghost"
							size="icon"
							onClick={() => onOpenChange(false)}
							className="h-8 w-8 shrink-0"
							aria-label="Cerrar"
						>
							<X className="h-4 w-4" />
						</Button>
					</div>
					<DialogDescription className="sr-only">Detalle</DialogDescription>
				</DialogHeader>

				<dl className="min-w-0 space-y-1.5 text-sm">
					{summary.map((row, index) => (
						<div key={index} className="flex min-w-0 justify-between gap-3">
							<dt className="shrink-0 text-muted-foreground">{row.label}</dt>
							<dd className="min-w-0 break-words text-right">{row.value}</dd>
						</div>
					))}
				</dl>

				{kind && (
					<div className="min-w-0 space-y-1.5">
						<p className="text-xs font-medium text-muted-foreground">Archivos adjuntos</p>
						{open && entityId != null && (
							<AttachmentsGallery kind={kind} entityId={entityId} readOnly editKey="cash-flow" />
						)}
					</div>
				)}

				{hasActions && (
					<div className="flex flex-wrap gap-2 pt-1">
						{onAddPayment && (
							<EditOnly edit="cash-flow">
								<Button variant="outline" className="flex-1 gap-2" onClick={onAddPayment}>
									<Wallet className="h-4 w-4" />
									Agregar pago
								</Button>
							</EditOnly>
						)}
						{onEdit && (
							<EditOnly edit="cash-flow">
								<Button variant="outline" className="flex-1 gap-2" onClick={onEdit}>
									<Edit className="h-4 w-4" />
									Editar
								</Button>
							</EditOnly>
						)}
						{onDeleteClick && (
							<EditOnly edit="cash-flow">
								<Button
									variant="outline"
									className="flex-1 gap-2 text-destructive"
									onClick={onDeleteClick}
								>
									<Trash2 className="h-4 w-4" />
									Eliminar
								</Button>
							</EditOnly>
						)}
					</div>
				)}

				{onDownloadDocument && (
					<div className="pt-1">
						<Button
							variant="outline"
							className="w-full gap-2"
							onClick={handleDownload}
							disabled={downloading}
						>
							<FileDown className="h-4 w-4" />
							{downloadLabel}
						</Button>
					</div>
				)}

				{deleteConfirm && (
					<ConfirmDialog
						open={deleteConfirm.open}
						onOpenChange={deleteConfirm.onOpenChange}
						title={deleteConfirm.title}
						description={deleteConfirm.description}
						extra={deleteConfirm.extra}
						confirmText={deleteConfirm.confirmText}
						loadingText={deleteConfirm.loadingText}
						isLoading={deleteConfirm.isLoading}
						onConfirm={deleteConfirm.onConfirm}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
