'use client';

import { useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { exportFilename } from '@/utils/export-filename';
import { downloadXlsx } from '@/utils/xlsx';
import type { ExportTable } from '@/utils/export-columns';

type CashFlowExportButtonProps = {
	buildTable: () => ExportTable;
	filenameBase: string;
	disabled?: boolean;
};

export function CashFlowExportButton({
	buildTable,
	filenameBase,
	disabled,
}: CashFlowExportButtonProps) {
	const [exporting, setExporting] = useState(false);
	const submitting = useRef(false); // synchronous guard: state updates lag behind a double click

	const handleExport = async () => {
		if (submitting.current || disabled) return;
		submitting.current = true;
		setExporting(true);
		try {
			const t = buildTable();
			await downloadXlsx(t.headers, t.rows, exportFilename(filenameBase, 'xlsx'), t.aligns);
			toast({ title: 'Excel generado' });
		} catch (error) {
			console.error('Error exporting cash flow data', filenameBase, error);
			toast({ variant: 'destructive', title: 'No se pudo generar el Excel' });
		} finally {
			submitting.current = false;
			setExporting(false);
		}
	};

	return (
		<Button
			type="button"
			variant="outline"
			className="gap-2"
			disabled={disabled || exporting}
			aria-busy={exporting}
			onClick={handleExport}
		>
			{exporting ? (
				<Loader2 className="h-4 w-4 animate-spin" aria-hidden />
			) : (
				<Download className="h-4 w-4" aria-hidden />
			)}
			<span className="hidden sm:inline">Exportar</span>
			<span className="sr-only sm:hidden">Exportar</span>
		</Button>
	);
}
