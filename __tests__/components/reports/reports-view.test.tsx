import { render, screen, fireEvent } from '@testing-library/react';
import { ReportsView } from '@/components/business/reports/reports-view';

jest.mock('@/components/business/reports/budgets/budgets-report', () => ({
	BudgetsReport: () => <div data-testid="budgets-report">Presupuestos report</div>,
}));

jest.mock('@/components/business/reports/attendance/attendance-report-tab', () => ({
	AttendanceReportTab: () => <div data-testid="attendance-report-tab">Fichajes report</div>,
}));

describe('ReportsView', () => {
	it('renders the header and the budgets report by default', () => {
		render(<ReportsView />);
		expect(screen.getByText('Reportes y métricas')).toBeInTheDocument();
		expect(screen.getByTestId('budgets-report')).toBeInTheDocument();
	});

	it('does not render checking accounts content', () => {
		render(<ReportsView />);
		expect(screen.queryByText('Cuentas corrientes')).not.toBeInTheDocument();
		expect(screen.queryByText('A definir')).not.toBeInTheDocument();
		expect(screen.queryByText('TOTAL')).not.toBeInTheDocument();
	});

	it('switches to the Fichajes tab', () => {
		render(<ReportsView />);
		// Radix TabsTrigger switches on mousedown, not click.
		fireEvent.mouseDown(screen.getByRole('tab', { name: 'Fichajes' }));
		expect(screen.getByTestId('attendance-report-tab')).toBeInTheDocument();
	});
});
