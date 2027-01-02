'use client';

import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { exportFilename } from '@/utils/export-filename';
import { downloadXlsx } from '@/utils/xlsx';
import {
	buildSettlementPdfDocument,
	buildSettlementXlsxTable,
} from '@/helpers/attendance/settlement-export';
import { parseAdjustmentPercent } from '@/helpers/attendance/adjustment-percent';
import type { EmployeeCalc } from './employee-calc';

export type AttendancesExportFormat = 'pdf' | 'xlsx';

interface AttendancesExportDialogProps {
	format: AttendancesExportFormat | null;
	onOpenChange: (format: AttendancesExportFormat | null) => void;
	employeesList: EmployeeCalc[];
	selectedUserId: string;
	holidayDates: Set<string>;
}

// Small dialog opened by the "PDF"/"Excel" buttons in the attendances column header: lets the user
// choose whether the export includes rates/amounts before generating the file.
export function AttendancesExportDialog({
	format,
	onOpenChange,
	employeesList,
	selectedUserId,
	holidayDates,
}: AttendancesExportDialogProps) {
	const [exportingKind, setExportingKind] = useState<'with' | 'without' | null>(null);
	const submitting = useRef(false); // synchronous guard: state updates lag behind a double click

	const scopeLabel =
		selectedUserId === 'all' ? 'Todos los empleados' : (employeesList[0]?.name ?? 'Empleado');
	const filenameBase = selectedUserId === 'all' ? 'fichajes-todos' : `fichajes-${scopeLabel}`;

	const submit = async (withAmounts: boolean) => {
		if (submitting.current || !format) return;
		if (withAmounts) {
			const invalidEmployee = employeesList.find(
				(employee) => parseAdjustmentPercent(employee.adjustmentPercent) === null
			);
			if (invalidEmployee) {
				toast({
					variant: 'destructive',
					title: 'Error de validación',
					description: `El ajuste (%) de ${invalidEmployee.name} debe ser un número válido mayor o igual a -100`,
				});
				return;
			}
		}
		submitting.current = true;
		setExportingKind(withAmounts ? 'with' : 'without');
		try {
			if (format === 'xlsx') {
				const t = buildSettlementXlsxTable(employeesList, holidayDates, withAmounts);
				await downloadXlsx(
					t.headers,
					t.rows,
					exportFilename(filenameBase, 'xlsx'),
					t.aligns,
					t.formats
				);
			} else {
				// Lazy: keeps jsPDF out of the initial bundle (and out of jsdom tests).
				const { generatePdf } = await import('@/helpers/pdf/generate-pdf');
				await generatePdf(
					buildSettlementPdfDocument(employeesList, holidayDates, withAmounts, {
						scopeLabel,
						filenameBase,
					})
				);
			}
			toast({ title: format === 'xlsx' ? 'Excel generado' : 'PDF generado' });
			onOpenChange(null);
		} catch (error) {
			console.error('Error exporting fichajes', error);
			toast({ variant: 'destructive', title: 'No se pudieron exportar los fichajes' });
		} finally {
			submitting.current = false;
			setExportingKind(null);
		}
	};

	return (
		<Dialog open={format !== null} onOpenChange={(open) => !open && onOpenChange(null)}>
			<DialogContent className="sm:max-w-sm">
				<DialogHeader>
					<DialogTitle>Descargar fichajes en {format === 'xlsx' ? 'Excel' : 'PDF'}</DialogTitle>
					<DialogDescription>¿Incluir importes?</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						onClick={() => submit(false)}
						disabled={exportingKind !== null}
						aria-busy={exportingKind === 'without'}
					>
						{exportingKind === 'without' && (
							<Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
						)}
						Sin importes
					</Button>
					<Button
						type="button"
						onClick={() => submit(true)}
						disabled={exportingKind !== null}
						aria-busy={exportingKind === 'with'}
					>
						{exportingKind === 'with' && (
							<Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
						)}
						Con importes
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
