'use client';

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
	IncomeExpenseFormFields,
	type IncomeExpenseFormFieldsProps,
} from '@/components/business/cash-flow/shared/income-expense-form-fields';
import { IncomeExpenseEntry } from '@/hooks/income-expense/use-income-expense-tab';

type IncomeExpenseFormDialogProps = Omit<IncomeExpenseFormFieldsProps, 'editingEntry'> & {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	editingEntry: IncomeExpenseEntry | null;
	entityLabel: string;
	saving: boolean;
	onSubmit: (e: React.FormEvent) => void;
};

// Thin dialog wrapper around the shared fields; keeps Gastos/Ingresos header, form and footer buttons.
export function IncomeExpenseFormDialog({
	open,
	onOpenChange,
	editingEntry,
	entityLabel,
	saving,
	onSubmit,
	...fieldsProps
}: IncomeExpenseFormDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-[560px] max-h-[85vh] min-w-0 overflow-x-hidden overflow-y-auto">
				<DialogHeader>
					<DialogTitle>
						{editingEntry ? `Editar ${entityLabel}` : `Nuevo ${entityLabel}`}
					</DialogTitle>
					<DialogDescription>
						{editingEntry
							? `Modifica los datos del ${entityLabel}`
							: `Registra un nuevo ${entityLabel}`}
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={onSubmit} className="min-w-0 space-y-4">
					<IncomeExpenseFormFields editingEntry={editingEntry} {...fieldsProps} />

					<div className="flex gap-2">
						<Button type="submit" disabled={saving} className="flex-1">
							{saving ? 'Guardando...' : editingEntry ? 'Actualizar' : 'Crear'}
						</Button>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={saving}
						>
							Cancelar
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
