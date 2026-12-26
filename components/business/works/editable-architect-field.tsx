'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Pencil, Check, X } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { ArchitectPicker } from '@/components/business/architects/architect-picker';

interface EditableArchitectFieldProps {
	architectId: number | null;
	displayName: string | null;
	// Always commits both architect_id and a null legacy `architect` text together, so clearing
	// or reassigning the link never leaves old free text to reappear later. See .kb decision.
	onSave: (architectId: number | null) => Promise<void>;
	showEditButton?: boolean;
	className?: string;
}

// Same inline view/edit toggle as EditableField, but backed by the architect picker instead of free text.
export function EditableArchitectField({
	architectId,
	displayName,
	onSave,
	showEditButton = true,
	className = '',
}: EditableArchitectFieldProps) {
	const [isEditing, setIsEditing] = useState(false);
	const [editedId, setEditedId] = useState<number | null>(architectId);
	const [isSaving, setIsSaving] = useState(false);

	const handleSave = async () => {
		if (editedId !== architectId) {
			setIsSaving(true);
			try {
				await onSave(editedId);
				setIsEditing(false);
			} catch (error) {
				console.error('Error updating architect:', error);
				toast({
					title: 'Error al guardar',
					description: translateError(error),
					variant: 'destructive',
				});
			} finally {
				setIsSaving(false);
			}
		} else {
			setIsEditing(false);
		}
	};

	if (isEditing) {
		return (
			<div className={`flex items-center gap-2 ${className}`}>
				<div className="flex-1 min-w-0">
					<ArchitectPicker
						value={editedId ? String(editedId) : ''}
						onValueChange={(value) => setEditedId(value ? Number(value) : null)}
						disabled={isSaving}
					/>
				</div>
				<Button
					variant="ghost"
					size="sm"
					onClick={handleSave}
					disabled={isSaving}
					className="h-8 w-8 p-0"
				>
					<Check className="h-4 w-4" />
				</Button>
				<Button
					variant="ghost"
					size="sm"
					onClick={() => {
						setEditedId(architectId);
						setIsEditing(false);
					}}
					disabled={isSaving}
					className="h-8 w-8 p-0"
				>
					<X className="h-4 w-4" />
				</Button>
			</div>
		);
	}

	return (
		<div
			className={`group flex items-center gap-2 min-w-0 truncate whitespace-nowrap ${className}`}
		>
			<span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
				{displayName || 'Sin especificar'}
			</span>
			{showEditButton && (
				<Button
					variant="ghost"
					size="sm"
					className="h-4 w-4 p-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-70 transition-opacity"
					onClick={(e) => {
						e.stopPropagation();
						setEditedId(architectId);
						setIsEditing(true);
					}}
				>
					<Pencil className="h-3 w-3" />
				</Button>
			)}
		</div>
	);
}
