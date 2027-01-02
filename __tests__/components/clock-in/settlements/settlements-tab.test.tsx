import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LiquidarTab } from '@/components/business/clock-in/settlements/settlements-tab';
import { listRateGroups } from '@/lib/attendance/attendance-rate-groups';
import { getAttendanceEntriesForMonth } from '@/lib/attendance/attendance-entries';
import { getSchedules } from '@/lib/attendance/attendance-schedules';
import {
	upsertMonthlySettlement,
	getMonthlySettlementsByMonth,
} from '@/lib/attendance/settlements';
import { listHolidays } from '@/lib/calendar/holidays';
import { toast } from '@/components/ui/use-toast';
import { User } from '@/lib/users/users';
import { formatNumber } from '@/utils/formats-money';

jest.mock('@/components/ui/select', () => ({
	Select: ({ children, onValueChange, disabled }: any) => (
		<select
			data-testid="select-native"
			disabled={disabled}
			onChange={(e) => onValueChange?.(e.target.value)}
		>
			{children}
		</select>
	),
	SelectTrigger: ({ children }: any) => <>{children}</>,
	SelectValue: ({ placeholder }: any) => <span>{placeholder}</span>,
	SelectContent: ({ children }: any) => <>{children}</>,
	SelectItem: ({ children, value }: any) => <option value={value}>{children}</option>,
}));

jest.mock('@/components/ui/button', () => ({
	Button: ({ children, onClick, disabled, ...props }: any) => (
		<button onClick={onClick} disabled={disabled} {...props}>
			{children}
		</button>
	),
}));

jest.mock('@/components/ui/input', () => ({
	Input: ({ value, onChange, id, ...props }: any) => (
		<input value={value ?? ''} onChange={onChange} id={id} {...props} />
	),
}));

jest.mock('@/components/ui/label', () => ({
	Label: ({ children, htmlFor }: any) => <label htmlFor={htmlFor}>{children}</label>,
}));

jest.mock('@/components/ui/use-toast', () => ({
	toast: jest.fn(),
}));

jest.mock('@/utils/formats-money', () => ({
	formatCurrency: (v: number) => `$${v}`,
	formatCurrencyWithoutSymbol: (v: number) => `${v}`,
	formatNumber: jest.fn((v: string) => v),
	parseArsToNumber: (v: string) => Number(v) || 0,
}));

jest.mock('@/lib/attendance/attendance-rate-groups', () => ({
	listRateGroups: jest.fn(),
}));

jest.mock('@/lib/attendance/attendance-entries', () => ({
	getAttendanceEntriesForMonth: jest.fn(),
}));

jest.mock('@/lib/attendance/attendance-schedules', () => ({
	getSchedules: jest.fn(),
}));

jest.mock('@/lib/attendance/settlements', () => ({
	upsertMonthlySettlement: jest.fn(),
	getMonthlySettlementsByMonth: jest.fn(),
}));

jest.mock('@/lib/calendar/holidays', () => ({
	listHolidays: jest.fn(),
}));

jest.mock('@/lib/error-translator', () => ({
	translateError: (e: any) => e?.message || 'Error',
}));

const mockUsers: User[] = [
	{
		id: 1,
		uid_user: 'u1',
		name: 'Juan',
		last_name: 'Pérez',
		username: 'jperez',
		role: 'Taller',
	},
	{
		id: 2,
		uid_user: 'u2',
		name: 'María',
		last_name: 'García',
		username: 'mgarcia',
		role: 'Taller',
	},
	{ id: 3, uid_user: 'u3', name: 'Admin', last_name: 'User', username: 'admin', role: 'Admin' },
	{ id: 4, uid_user: 'u4', name: 'Kiosko', last_name: 'QR', username: 'qr', role: 'QR' },
];

let nextEntryId = 1;

function makeAttendanceEntry(
	userId: string,
	type: string,
	time: string,
	userInfo: { name: string; last_name: string; username: string } = {
		name: 'Juan',
		last_name: 'Pérez',
		username: 'jperez',
	}
) {
	return {
		id: nextEntryId++,
		attendance: { user_id: userId, users: userInfo },
		type,
		entry_time: time,
		description: null,
	};
}

// 2026-08-01 is a Saturday, 2026-08-02 a Sunday, 2026-08-03 a Monday (fixed offsets throughout).
const SAT = '2026-08-01';
const SUN = '2026-08-02';
const MON = '2026-08-03';

function iso(date: string, hhmm: string): string {
	return `${date}T${hhmm}:00-03:00`;
}

// Normal 07:00-16:00, al 50% 16:00-22:00; everything else that day is al 100%.
const WEEKDAY_SCHEDULE = [
	{
		day_group: 'weekdays',
		shift_type: 'normal',
		position: 1,
		check_in_time: '07:00',
		check_out_time: '16:00',
	},
	{
		day_group: 'weekdays',
		shift_type: 'overtime_50',
		position: 1,
		check_in_time: '16:00',
		check_out_time: '22:00',
	},
];

const DEFAULT_GROUPS = [
	{ id: 1, name: 'General', price_hour: 1000, price_hour_50: 1500, price_hour_100: 2000 },
];

const TWO_GROUPS = [
	...DEFAULT_GROUPS,
	{ id: 2, name: 'VIP', price_hour: 2000, price_hour_50: 3000, price_hour_100: 4000 },
];

function setupDefaultMocks() {
	(listRateGroups as jest.Mock).mockResolvedValue({ data: DEFAULT_GROUPS, error: null });
	(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({ data: [], error: null });
	(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });
	(upsertMonthlySettlement as jest.Mock).mockResolvedValue({ data: null, error: null });
	(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({ data: [], error: null });
	(listHolidays as jest.Mock).mockResolvedValue({ data: [], error: null });
}

// The select's <option> text and the employee card's heading can both read e.g. "Juan Pérez";
// scope to the heading (a <div>) so waiting for the employee card to render is unambiguous.
function getEmployeeHeading(name: string): HTMLElement | undefined {
	return screen.getAllByText(name).find((el) => el.tagName === 'DIV');
}

async function calculate() {
	fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));
	await waitFor(() => {
		expect(screen.queryByRole('button', { name: /calcular horas/i })).not.toBeInTheDocument();
	});
}

// Pins year/month to August 2026 (matches the MON/SAT/SUN fixtures) regardless of the real "today",
// so holiday month-filtering/min-max assertions don't depend on when the suite happens to run.
function setYearMonth(year: string, month: string) {
	const selects = screen.getAllByTestId('select-native');
	fireEvent.change(selects[1], { target: { value: year } });
	fireEvent.change(selects[2], { target: { value: month } });
}

function setEmployee(userId: string) {
	const selects = screen.getAllByTestId('select-native');
	fireEvent.change(selects[0], { target: { value: userId } });
}

// The top "Tipo" selector; always the 4th select-native (after Empleado, Año, Mes).
function setTipo(groupId: string) {
	const selects = screen.getAllByTestId('select-native');
	fireEvent.change(selects[3], { target: { value: groupId } });
}

// Controllable promise: lets a test resolve an in-flight fetch at a chosen moment, to reproduce races.
function makeDeferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

describe('LiquidarTab', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		setupDefaultMocks();
	});

	describe('rendering', () => {
		it('renders the form fields', async () => {
			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);

			expect(screen.getByText('Empleado')).toBeInTheDocument();
			expect(screen.getByText('Año')).toBeInTheDocument();
			expect(screen.getByText('Mes')).toBeInTheDocument();
			expect(screen.getByText('Tipo')).toBeInTheDocument();
			expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
		});

		it('shows the calculate button initially', () => {
			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
		});

		it('includes admin users but filters out QR users from the employee select', () => {
			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);

			const select = screen.getAllByTestId('select-native')[0];
			const options = Array.from(select.querySelectorAll('option')).map((o) => o.textContent);

			expect(options).toContain('Juan Pérez');
			expect(options).toContain('María García');
			expect(options).toContain('Admin User');
			expect(options).not.toContain('Kiosko QR');
		});

		it('clears calculated hours when employee selection changes', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			const selects = screen.getAllByTestId('select-native');
			fireEvent.change(selects[0], { target: { value: 'u1' } });

			await waitFor(() => {
				expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
			});
		});

		it('shows the rates update hint text after calculating', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			expect(
				screen.getByText('Los montos se actualizan al modificar las tasas')
			).toBeInTheDocument();
		});

		it('shows empty message when no hours to calculate', async () => {
			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			expect(
				screen.getByText('No hay horas para calcular en el período seleccionado')
			).toBeInTheDocument();
			expect(screen.getByRole('button', { name: /liquidar/i })).toBeInTheDocument();
		});
	});

	describe('hours calculation against configured schedules', () => {
		it('splits a single punch across normal/al 50%/al 100% when it crosses all three shifts', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			expect(
				screen.getByText('Calculadas: 9.00h normales · 6.00h al 50% · 1.00h al 100%')
			).toBeInTheDocument();
		});

		it('treats a Sunday with no configured tramos entirely as al 100%', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(SUN, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(SUN, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			expect(
				screen.getByText('Calculadas: 0.00h normales · 0.00h al 50% · 8.00h al 100%')
			).toBeInTheDocument();
		});

		it('treats everything as normal when no shifts are configured at all (legacy behavior)', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			expect(
				screen.getByText('Calculadas: 8.00h normales · 0.00h al 50% · 0.00h al 100%')
			).toBeInTheDocument();
		});
	});

	describe('editable hours to liquidate per employee', () => {
		async function renderWithCrossingShiftFixture() {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			const utils = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			return utils;
		}

		it('prefills the three fields to liquidate with the calculated hours', async () => {
			const { container } = await renderWithCrossingShiftFixture();

			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('9');
			expect(container.querySelector('#to-pay-50-u1')).toHaveValue('6');
			expect(container.querySelector('#to-pay-100-u1')).toHaveValue('1');
		});

		it('shows the amber warning when the normal hours to liquidate differ from the calculated ones', async () => {
			const { container } = await renderWithCrossingShiftFixture();

			fireEvent.change(container.querySelector('#to-pay-normal-u1')!, { target: { value: '9.5' } });
			expect(
				screen.getByText(/Las horas a liquidar difieren de las calculadas/)
			).toBeInTheDocument();
		});

		it('shows the amber warning when the al 50% hours to liquidate differ from the calculated ones', async () => {
			const { container } = await renderWithCrossingShiftFixture();

			fireEvent.change(container.querySelector('#to-pay-50-u1')!, { target: { value: '6.5' } });
			expect(
				screen.getByText(/Las horas a liquidar difieren de las calculadas/)
			).toBeInTheDocument();
		});

		it('shows the amber warning when the al 100% hours to liquidate differ from the calculated ones', async () => {
			const { container } = await renderWithCrossingShiftFixture();

			fireEvent.change(container.querySelector('#to-pay-100-u1')!, { target: { value: '1.5' } });
			expect(
				screen.getByText(/Las horas a liquidar difieren de las calculadas/)
			).toBeInTheDocument();
		});

		it('hides the amber warning once the edited value matches the calculated one again', async () => {
			const { container } = await renderWithCrossingShiftFixture();

			fireEvent.change(container.querySelector('#to-pay-normal-u1')!, { target: { value: '9.5' } });
			expect(
				screen.getByText(/Las horas a liquidar difieren de las calculadas/)
			).toBeInTheDocument();

			fireEvent.change(container.querySelector('#to-pay-normal-u1')!, { target: { value: '9' } });
			expect(
				screen.queryByText(/Las horas a liquidar difieren de las calculadas/)
			).not.toBeInTheDocument();
		});

		it('reverts all three fields to the calculated hours on "Restablecer"', async () => {
			const { container } = await renderWithCrossingShiftFixture();

			fireEvent.change(container.querySelector('#to-pay-normal-u1')!, { target: { value: '1' } });
			fireEvent.change(container.querySelector('#to-pay-50-u1')!, { target: { value: '1' } });
			fireEvent.change(container.querySelector('#to-pay-100-u1')!, { target: { value: '1' } });

			fireEvent.click(screen.getByRole('button', { name: /restablecer/i }));

			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('9');
			expect(container.querySelector('#to-pay-50-u1')).toHaveValue('6');
			expect(container.querySelector('#to-pay-100-u1')).toHaveValue('1');
		});
	});

	describe('rates', () => {
		it('preselects the only configured rate group for every employee by default', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(container.querySelector('#u1-hourly-rate')).toHaveValue('1000');
			expect(container.querySelector('#u1-rate-50')).toHaveValue('1500');
			expect(container.querySelector('#u1-rate-100')).toHaveValue('2000');
		});

		it("allows editing an employee's own rate fields on screen, updating its amount", async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(screen.getByText('$8000')).toBeInTheDocument());

			fireEvent.change(container.querySelector('#u1-hourly-rate')!, { target: { value: '2000' } });

			expect(container.querySelector('#u1-hourly-rate')).toHaveValue('2000');
			await waitFor(() => expect(screen.getByText('$16000')).toBeInTheDocument());
		});

		it('applying "Tipo" before calculating uses that group for every employee with "Todos"', async () => {
			(listRateGroups as jest.Mock).mockResolvedValue({ data: TWO_GROUPS, error: null });
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(screen.getByText('VIP')).toBeInTheDocument());

			setTipo('2');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			// 8h normal at VIP's 2000/h.
			expect(screen.getByText('$16000')).toBeInTheDocument();
		});

		it('applying "Tipo" before calculating also applies with a single employee selected, not only "Todos"', async () => {
			(listRateGroups as jest.Mock).mockResolvedValue({ data: TWO_GROUPS, error: null });
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(screen.getByText('VIP')).toBeInTheDocument());

			setEmployee('u1');
			setTipo('2');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(screen.getByText('$16000')).toBeInTheDocument();
		});

		it('hides the top "Tipo" selector after calculating', async () => {
			(listRateGroups as jest.Mock).mockResolvedValue({ data: TWO_GROUPS, error: null });
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(screen.getByText('VIP')).toBeInTheDocument());
			const selectsBefore = screen.getAllByTestId('select-native').length;
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			// Only the per-card selector remains
			expect(screen.getAllByTestId('select-native')).toHaveLength(selectsBefore);
		});
	});

	describe('adjustment percent', () => {
		async function renderSimpleEmployee() {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const utils = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(listRateGroups).toHaveBeenCalled());
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			return utils;
		}

		it('shows no base amount line when the adjustment is empty (0%)', async () => {
			await renderSimpleEmployee();

			expect(screen.getByText('$8000')).toBeInTheDocument();
			expect(screen.queryByText(/^Base:/)).not.toBeInTheDocument();
		});

		it('applies a positive adjustment to the final amount and shows the base amount', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '10' } });

			expect(screen.getByText('$8800')).toBeInTheDocument();
			expect(screen.getByText('Base: $8000 (+10%)')).toBeInTheDocument();
		});

		it('applies a negative adjustment to the final amount and shows the base amount', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '-10' } });

			expect(screen.getByText('$7200')).toBeInTheDocument();
			expect(screen.getByText('Base: $8000 (-10%)')).toBeInTheDocument();
		});

		it('zeroes out the final amount at exactly -100%', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '-100' } });

			expect(screen.getByText('$0')).toBeInTheDocument();
			expect(screen.getByText('Base: $8000 (-100%)')).toBeInTheDocument();
		});

		it('blocks liquidation with a toast naming the employee when the adjustment is below -100', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, {
				target: { value: '-100,01' },
			});
			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: expect.stringContaining('Juan Pérez'),
					})
				);
			});
			expect(upsertMonthlySettlement).not.toHaveBeenCalled();
		});

		it('blocks liquidation with a toast when the adjustment text is not a valid number', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '1' } });
			// sanitizeAdjustmentInput would normally strip letters; force an invalid value directly
			// on the underlying state via a value a user could realistically leave mid-edit ("-").
			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '-' } });
			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: expect.stringContaining('Juan Pérez'),
					})
				);
			});
			expect(upsertMonthlySettlement).not.toHaveBeenCalled();
		});
	});

	describe('liquidation payload', () => {
		it('sends the exact payload with all hour types, rates, calculated snapshot, adjustment and trimmed description', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			const onLiquidated = jest.fn();
			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={onLiquidated} />);
			await waitFor(() => expect(listRateGroups).toHaveBeenCalled());
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '10' } });
			fireEvent.change(container.querySelector(`#description-u1`)!, {
				target: { value: '  nota  ' },
			});

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));

			expect(upsertMonthlySettlement).toHaveBeenCalledWith([
				{
					user_id: 'u1',
					year: new Date().getFullYear(),
					month: new Date().getMonth(),
					amount: 22000,
					number_hours: 9,
					number_hours_50: 6,
					number_hours_100: 1,
					price_hour: 1000,
					price_hour_50: 1500,
					price_hour_100: 2000,
					rate_group_id: 1,
					rate_group_name: 'General',
					holidays: [],
					description: 'nota',
					calculated_number_hours: 9,
					calculated_number_hours_50: 6,
					calculated_number_hours_100: 1,
					adjustment_percent: 10,
				},
			]);
			expect(onLiquidated).toHaveBeenCalled();
			expect(toast).toHaveBeenCalledWith(
				expect.objectContaining({
					title: 'Liquidación',
					description: 'Liquidación generada correctamente',
				})
			);
		});

		it('sends description as null when left empty', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(listRateGroups).toHaveBeenCalled());
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));
			const [input] = (upsertMonthlySettlement as jest.Mock).mock.calls[0][0];
			expect(input.description).toBeNull();
		});

		it('shows an error toast when upsert fails and does not call onLiquidated', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(upsertMonthlySettlement as jest.Mock).mockResolvedValue({
				data: null,
				error: { message: 'Upsert failed' },
			});
			const onLiquidated = jest.fn();

			render(<LiquidarTab users={mockUsers} onLiquidated={onLiquidated} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
			});
			expect(onLiquidated).not.toHaveBeenCalled();
		});
	});

	describe('per-punch editing', () => {
		it('recalculates all three hour types and the totals when a punch time is edited', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '20:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('9');
			expect(container.querySelector('#to-pay-50-u1')).toHaveValue('4');
			expect(container.querySelector('#to-pay-100-u1')).toHaveValue('0');

			fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));

			const timeInputs = container.querySelectorAll('input[placeholder="--:--"]');
			fireEvent.change(timeInputs[1], { target: { value: '23:00' } });

			expect(screen.getByText('9.00h normales · 6.00h al 50% · 1.00h al 100%')).toBeInTheDocument();
			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('9');
			expect(container.querySelector('#to-pay-50-u1')).toHaveValue('6');
			expect(container.querySelector('#to-pay-100-u1')).toHaveValue('1');
		});

		it('shows an open punch with zero hours and no matching exit', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00'))],
				error: null,
			});

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));

			expect(screen.getByText('Fichaje abierto')).toBeInTheDocument();
			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('0');
		});

		it("keeps a punch's seconds-level precision across a holiday-triggered recompute", async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', `${MON}T09:00:59-03:00`),
					makeAttendanceEntry('u1', 'regular_out', `${MON}T17:00:00-03:00`),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2026', '7');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			const before = (container.querySelector('#to-pay-normal-u1') as HTMLInputElement).value;
			expect(Number(before)).toBeCloseTo(7.9836, 3); // not a round 8, thanks to the 59s/1s edges

			// Toggle an unrelated holiday on/off: forces a recompute pass over every pair.
			fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
				target: { value: '2026-08-10' },
			});
			fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
			fireEvent.click(screen.getByLabelText('Quitar feriado 10/08'));

			expect((container.querySelector('#to-pay-normal-u1') as HTMLInputElement).value).toBe(before);
		});

		it('recalculates from the edited value when only one side of a punch is edited', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', `${MON}T09:00:59-03:00`),
					makeAttendanceEntry('u1', 'regular_out', `${MON}T17:00:00-03:00`),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
			const timeInputs = container.querySelectorAll('input[placeholder="--:--"]');
			fireEvent.change(timeInputs[1], { target: { value: '18:00' } });

			// outTime is now the edited '18:00' (no seconds); inTime keeps its original 09:00:59.
			const expectedHours =
				(new Date(`${MON}T18:00:00-03:00`).getTime() -
					new Date(`${MON}T09:00:59-03:00`).getTime()) /
				3_600_000;
			expect((container.querySelector('#to-pay-normal-u1') as HTMLInputElement).value).toBe(
				String(expectedHours)
			);
		});

		it('restores the exact original hours (with seconds) on "Restablecer"', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', `${MON}T09:00:59-03:00`),
					makeAttendanceEntry('u1', 'regular_out', `${MON}T17:00:00-03:00`),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			const original = (container.querySelector('#to-pay-normal-u1') as HTMLInputElement).value;

			fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
			const timeInputs = container.querySelectorAll('input[placeholder="--:--"]');
			fireEvent.change(timeInputs[1], { target: { value: '18:00' } });
			expect((container.querySelector('#to-pay-normal-u1') as HTMLInputElement).value).not.toBe(
				original
			);

			fireEvent.click(screen.getByText('Restablecer'));

			expect((container.querySelector('#to-pay-normal-u1') as HTMLInputElement).value).toBe(
				original
			);
		});
	});

	describe('expand/collapse fichajes blocks (right column)', () => {
		async function renderTwoEmployees() {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
					makeAttendanceEntry('u2', 'regular_in', iso(MON, '09:00'), {
						name: 'María',
						last_name: 'García',
						username: 'mgarcia',
					}),
					makeAttendanceEntry('u2', 'regular_out', iso(MON, '17:00'), {
						name: 'María',
						last_name: 'García',
						username: 'mgarcia',
					}),
				],
				error: null,
			});

			const utils = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			await waitFor(() => expect(getEmployeeHeading('María García')).toBeInTheDocument());
			return utils;
		}

		it('starts every employee block collapsed with no pair rows rendered', async () => {
			const { container } = await renderTwoEmployees();

			expect(screen.getAllByRole('button', { name: 'Mostrar fichajes' })).toHaveLength(2);
			expect(container.querySelectorAll('input[placeholder="--:--"]')).toHaveLength(0);
		});

		it('expands and collapses a single employee block independently via its own toggle', async () => {
			const { container } = await renderTwoEmployees();

			fireEvent.click(screen.getAllByRole('button', { name: 'Mostrar fichajes' })[0]);

			expect(screen.getByRole('button', { name: 'Ocultar fichajes' })).toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Mostrar fichajes' })).toBeInTheDocument();
			expect(container.querySelectorAll('input[placeholder="--:--"]')).toHaveLength(2);

			fireEvent.click(screen.getByRole('button', { name: 'Ocultar fichajes' }));

			expect(screen.getAllByRole('button', { name: 'Mostrar fichajes' })).toHaveLength(2);
			expect(container.querySelectorAll('input[placeholder="--:--"]')).toHaveLength(0);
		});

		it('"Expandir todos" opens every employee block, and "Contraer todos" closes them all', async () => {
			const { container } = await renderTwoEmployees();

			fireEvent.click(screen.getByRole('button', { name: 'Expandir todos' }));

			expect(screen.getAllByRole('button', { name: 'Ocultar fichajes' })).toHaveLength(2);
			expect(container.querySelectorAll('input[placeholder="--:--"]')).toHaveLength(4);

			fireEvent.click(screen.getByRole('button', { name: 'Contraer todos' }));

			expect(screen.getAllByRole('button', { name: 'Mostrar fichajes' })).toHaveLength(2);
			expect(container.querySelectorAll('input[placeholder="--:--"]')).toHaveLength(0);
		});

		it('does not show the "Expandir/Contraer todos" button nor a toggle when a single employee is selected', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setEmployee('u1');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(
				screen.queryByRole('button', { name: /expandir todos|contraer todos/i })
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole('button', { name: /mostrar fichajes|ocultar fichajes/i })
			).not.toBeInTheDocument();
			// Pairs are shown directly, already deployed, with no toggle needed.
			expect(container.querySelectorAll('input[placeholder="--:--"]')).toHaveLength(2);
		});
	});

	describe('existing settlement preload', () => {
		it('preloads the three hour types, description, adjustment and shows the overwrite banner and badge', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });
			(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
				data: [
					{
						id: 1,
						user_id: 'u1',
						year: 2026,
						month: 7,
						number_hours: 5,
						number_hours_50: 2,
						number_hours_100: 1,
						price_hour: 1000,
						price_hour_50: 1500,
						price_hour_100: 2000,
						description: 'Nota existente',
						calculated_number_hours: 9,
						calculated_number_hours_50: 6,
						calculated_number_hours_100: 1,
						adjustment_percent: -5,
						amount: 12345,
						created_at: '2026-08-01T00:00:00Z',
					},
				],
				error: null,
			});

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(screen.getByText('Liquidación existente')).toBeInTheDocument();
			expect(screen.getByText(/Ya existe una liquidación para este período/)).toBeInTheDocument();
			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('5');
			expect(container.querySelector('#to-pay-50-u1')).toHaveValue('2');
			expect(container.querySelector('#to-pay-100-u1')).toHaveValue('1');
			expect(container.querySelector('#description-u1')).toHaveValue('Nota existente');
			expect(container.querySelector('#adjustment-u1')).toHaveValue('-5');
		});

		it('preloads a saved adjustment smaller than the display rounding without truncating it to 0', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
				data: [
					{
						id: 1,
						user_id: 'u1',
						year: 2026,
						month: 7,
						number_hours: 8,
						number_hours_50: 0,
						number_hours_100: 0,
						price_hour: 1000,
						price_hour_50: 1500,
						price_hour_100: 2000,
						description: null,
						calculated_number_hours: 8,
						calculated_number_hours_50: 0,
						calculated_number_hours_100: 0,
						adjustment_percent: 0.004,
						amount: 8000,
						created_at: '2026-08-01T00:00:00Z',
					},
				],
				error: null,
			});

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(container.querySelector('#adjustment-u1')).toHaveValue('0,004');
		});

		it('includes an employee with a saved settlement but no punches, and re-saves it unchanged', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({ data: [], error: null });
			(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
				data: [
					{
						id: 2,
						user_id: 'u2',
						year: 2026,
						month: 7,
						number_hours: 3,
						number_hours_50: 0,
						number_hours_100: 0,
						price_hour: 1000,
						price_hour_50: 1500,
						price_hour_100: 2000,
						description: null,
						calculated_number_hours: 3,
						calculated_number_hours_50: 0,
						calculated_number_hours_100: 0,
						adjustment_percent: 0,
						amount: 3000,
						created_at: '2026-08-01T00:00:00Z',
					},
				],
				error: null,
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('María García')).toBeInTheDocument());

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));
			expect(upsertMonthlySettlement).toHaveBeenCalledWith([
				expect.objectContaining({
					user_id: 'u2',
					number_hours: 3,
					number_hours_50: 0,
					number_hours_100: 0,
					calculated_number_hours: 0,
					calculated_number_hours_50: 0,
					calculated_number_hours_100: 0,
					adjustment_percent: 0,
					description: null,
					amount: 3000,
				}),
			]);
		});
	});

	describe('validation', () => {
		it('blocks calculation when there are no rate groups configured', async () => {
			(listRateGroups as jest.Mock).mockResolvedValue({ data: [], error: null });
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({ data: [], error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(listRateGroups).toHaveBeenCalled());

			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: expect.stringContaining('grupo'),
					})
				);
			});
			expect(upsertMonthlySettlement).not.toHaveBeenCalled();
		});

		it('discards the "-" sign on input, so typing negative hours does not block liquidation', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});

			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			// Use the real formatNumber for this one keystroke, instead of the identity mock
			// used elsewhere, so the test reflects its actual sign-stripping behavior.
			(formatNumber as jest.Mock).mockImplementationOnce(
				jest.requireActual('@/utils/formats-money').formatNumber
			);
			const input = container.querySelector('#to-pay-normal-u1') as HTMLInputElement;
			fireEvent.change(input, { target: { value: '-5' } });

			// formatNumber strips the "-", so the field ends up positive, not negative.
			expect(input.value).toBe('5');

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));
			expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
		});
	});

	describe('fetch errors', () => {
		it('shows an error toast and does not calculate when fetching attendance entries fails', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: null,
				error: { message: 'DB error' },
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
			});
			expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
		});

		it('shows an error toast and does not calculate when fetching schedules fails', async () => {
			(getSchedules as jest.Mock).mockResolvedValue({
				data: null,
				error: { message: 'Schedules error' },
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
			});
			expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
		});

		it('shows an error toast and does not calculate when fetching existing settlements fails', async () => {
			(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
				data: null,
				error: { message: 'Settlements error' },
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
			});
			expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
		});
	});

	describe('seeding zero-hour employees', () => {
		it('seeds all three hour types at zero for every non-QR employee when nothing exists', async () => {
			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));

			const inputs = (upsertMonthlySettlement as jest.Mock).mock.calls[0][0];
			expect(inputs).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						user_id: 'u1',
						number_hours: 0,
						number_hours_50: 0,
						number_hours_100: 0,
						adjustment_percent: 0,
						calculated_number_hours: 0,
						calculated_number_hours_50: 0,
						calculated_number_hours_100: 0,
						description: null,
					}),
					expect.objectContaining({ user_id: 'u2', number_hours: 0 }),
					expect.objectContaining({ user_id: 'u3', number_hours: 0 }),
				])
			);
			expect(inputs.find((i: any) => i.user_id === 'u4')).toBeUndefined();
			inputs.forEach((input: any) => expect(input.holidays).toEqual([]));
		});
	});

	describe('shared holiday list', () => {
		async function renderOnAugust2026() {
			const utils = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2026', '7');
			return utils;
		}

		describe('initial list (API + saved settlements precedence)', () => {
			it('preloads API holidays filtered to the selected month, ignoring other months', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [
						{ date: '2026-08-17', name: 'Feriado de agosto', type: 'inamovible' },
						{ date: '2026-09-01', name: 'Feriado de septiembre', type: 'inamovible' },
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('17/08')).toBeInTheDocument();
				expect(screen.queryByText('01/09')).not.toBeInTheDocument();
			});

			it('shows a discreet warning when the API fails, without blocking manual entry', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({ data: [], error: new Error('down') });

				await renderOnAugust2026();
				await calculate();

				expect(
					screen.getByText(/No se pudieron cargar los feriados automáticos/)
				).toBeInTheDocument();

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-08-20' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				expect(screen.getByText('20/08')).toBeInTheDocument();
			});

			it('does not show the warning when the API succeeds', async () => {
				await renderOnAugust2026();
				await calculate();

				expect(
					screen.queryByText(/No se pudieron cargar los feriados automáticos/)
				).not.toBeInTheDocument();
			});

			it('uses the saved (non-empty) holiday list over the API list when settlements already exist', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [{ date: '2026-08-17', name: 'De la API', type: 'inamovible' }],
					error: null,
				});
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u1',
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-05'],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('05/08')).toBeInTheDocument();
				expect(screen.queryByText('17/08')).not.toBeInTheDocument();
			});

			it('falls back to the API list when every saved settlement has an empty holiday list', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [{ date: '2026-08-17', name: 'De la API', type: 'inamovible' }],
					error: null,
				});
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u1',
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: [],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('17/08')).toBeInTheDocument();
			});

			it('falls back to the API list when the only saved settlement with an empty list belongs to a different employee than the one selected', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [{ date: '2026-08-17', name: 'De la API', type: 'inamovible' }],
					error: null,
				});
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u2',
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: [],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				setEmployee('u1');
				await calculate();

				expect(screen.getByText('17/08')).toBeInTheDocument();
			});

			it('excludes a "puente" API holiday from the automatic list but keeps an "inamovible" one', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [
						{ date: '2026-08-07', name: 'Puente turístico', type: 'puente' },
						{ date: '2026-08-17', name: 'Feriado inamovible', type: 'inamovible' },
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.queryByText('07/08')).not.toBeInTheDocument();
				expect(screen.getByText('17/08')).toBeInTheDocument();
			});

			it('uses only the most recently saved settlement of the month, not a union across rows', async () => {
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u1',
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-05'],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
						},
						{
							id: 2,
							user_id: 'u2',
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-17'],
							amount: 0,
							created_at: '2026-08-02T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('17/08')).toBeInTheDocument();
				expect(screen.queryByText('05/08')).not.toBeInTheDocument();
			});

			it('does not bring back a holiday removed and re-saved, from a settlement row created earlier but re-liquidated later', async () => {
				// B's row (created after A's) was never touched again. A's row is older by created_at
				// but was edited and re-saved afterwards (upsert bumps updated_at, not created_at), so
				// A's current, reduced list must win on reopening - not B's stale created_at-newer row.
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u2', // "B": created after A, but never re-liquidated since
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-05', '2026-08-17'],
							amount: 0,
							created_at: '2026-08-02T00:00:00Z',
							updated_at: '2026-08-02T00:00:00Z',
						},
						{
							id: 2,
							user_id: 'u1', // "A": created before B, but re-liquidated afterwards with 08-17 removed
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-05'],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
							updated_at: '2026-08-10T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('05/08')).toBeInTheDocument();
				expect(screen.queryByText('17/08')).not.toBeInTheDocument();
			});

			it('falls back to created_at, without crashing, when a row has no updated_at (old data predating the column)', async () => {
				// A has no updated_at at all (predates the column) and falls back to its created_at,
				// which is genuinely older than B's updated_at, so B correctly still wins.
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u1', // "A": no updated_at at all
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-17'],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
						},
						{
							id: 2,
							user_id: 'u2', // "B": has a later updated_at
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-05'],
							amount: 0,
							created_at: '2026-08-02T00:00:00Z',
							updated_at: '2026-08-05T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('05/08')).toBeInTheDocument();
				expect(screen.queryByText('17/08')).not.toBeInTheDocument();
			});

			it('falls back to the id tiebreaker, without crashing, when updated_at is an unparseable string', async () => {
				// A's updated_at is garbage (NaN on both sides of the subtraction), so the time
				// comparison can't decide; the id tiebreaker (B > A) must take over instead of
				// throwing or silently picking the wrong row.
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u1', // "A": unparseable updated_at
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-17'],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
							updated_at: 'not-a-date',
						},
						{
							id: 2,
							user_id: 'u2', // "B": higher id, wins the tiebreak
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: ['2026-08-05'],
							amount: 0,
							created_at: '2026-08-02T00:00:00Z',
							updated_at: '2026-08-02T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('05/08')).toBeInTheDocument();
				expect(screen.queryByText('17/08')).not.toBeInTheDocument();
			});

			it('drops saved holiday dates that belong to a different month than the one being calculated', async () => {
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 1,
							user_id: 'u1',
							year: 2026,
							month: 7,
							number_hours: 0,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 0,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							// Mix of an in-month date and dates from other months that should never surface.
							holidays: ['2026-08-05', '2026-09-01', '2026-07-31'],
							amount: 0,
							created_at: '2026-08-01T00:00:00Z',
						},
					],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('05/08')).toBeInTheDocument();
				expect(screen.queryByText('01/09')).not.toBeInTheDocument();
				expect(screen.queryByText('31/07')).not.toBeInTheDocument();
			});
		});

		describe('adding and removing manually', () => {
			it('adds a valid in-month date as a chip', async () => {
				await renderOnAugust2026();
				await calculate();

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-08-20' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				expect(screen.getByText('20/08')).toBeInTheDocument();
			});

			it('ignores a duplicate date instead of adding a second chip', async () => {
				await renderOnAugust2026();
				await calculate();

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-08-20' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				expect(screen.getAllByText('20/08')).toHaveLength(1);
			});

			it('rejects a date outside the selected month even if typed directly into the input', async () => {
				await renderOnAugust2026();
				await calculate();

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-09-01' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				expect(screen.queryByText('01/09')).not.toBeInTheDocument();
			});

			it('does nothing when "Agregar" is clicked with an empty date', async () => {
				await renderOnAugust2026();
				await calculate();

				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				expect(screen.queryByLabelText(/^Quitar feriado/)).not.toBeInTheDocument();
			});

			it('restricts the date input to the selected month via min/max', async () => {
				await renderOnAugust2026();
				await calculate();

				const input = screen.getByLabelText('Nuevo feriado');
				expect(input).toHaveAttribute('min', '2026-08-01');
				expect(input).toHaveAttribute('max', '2026-08-31');
			});

			it('removes an API-sourced holiday via its chip', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [{ date: '2026-08-17', name: 'Feriado', type: 'inamovible' }],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();

				expect(screen.getByText('17/08')).toBeInTheDocument();
				fireEvent.click(screen.getByLabelText('Quitar feriado 17/08'));
				expect(screen.queryByText('17/08')).not.toBeInTheDocument();
			});

			it('removes a manually added holiday via its chip', async () => {
				await renderOnAugust2026();
				await calculate();

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-08-20' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
				expect(screen.getByText('20/08')).toBeInTheDocument();

				fireEvent.click(screen.getByLabelText('Quitar feriado 20/08'));
				expect(screen.queryByText('20/08')).not.toBeInTheDocument();
			});
		});

		describe('per-punch "Feriado" checkbox', () => {
			it('adds the punch date to the shared list, checked, and affects every employee', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
						makeAttendanceEntry('u2', 'regular_in', iso(MON, '09:00'), {
							name: 'María',
							last_name: 'García',
							username: 'mgarcia',
						}),
						makeAttendanceEntry('u2', 'regular_out', iso(MON, '16:00'), {
							name: 'María',
							last_name: 'García',
							username: 'mgarcia',
						}),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				await renderOnAugust2026();
				await calculate();

				expect(
					screen.getAllByText('Calculadas: 7.00h normales · 0.00h al 50% · 0.00h al 100%')
				).toHaveLength(2);

				fireEvent.click(screen.getAllByRole('button', { name: 'Mostrar fichajes' })[0]);
				const checkbox = screen.getByLabelText(`Feriado ${MON}`) as HTMLInputElement;
				expect(checkbox.checked).toBe(false);

				fireEvent.click(checkbox);

				expect(checkbox.checked).toBe(true);
				expect(screen.getByLabelText(`Quitar feriado ${MON.slice(8, 10)}/08`)).toBeInTheDocument();
				// Both employees recalculate: no holiday tramo configured -> entirely al 100%.
				expect(
					screen.getAllByText('Calculadas: 0.00h normales · 0.00h al 50% · 7.00h al 100%')
				).toHaveLength(2);
			});

			it('unchecks and reverts when toggled again', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				await renderOnAugust2026();
				await calculate();
				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));

				const checkbox = screen.getByLabelText(`Feriado ${MON}`) as HTMLInputElement;
				fireEvent.click(checkbox);
				expect(
					screen.getByText('Calculadas: 0.00h normales · 0.00h al 50% · 7.00h al 100%')
				).toBeInTheDocument();

				fireEvent.click(checkbox);
				expect(checkbox.checked).toBe(false);
				expect(
					screen.getByText('Calculadas: 7.00h normales · 0.00h al 50% · 0.00h al 100%')
				).toBeInTheDocument();
			});

			it('respects a holiday tramo configured for that day instead of defaulting to al 100%', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				const SCHEDULE_WITH_HOLIDAY_TRAMO = [
					...WEEKDAY_SCHEDULE,
					{
						day_group: 'holiday',
						shift_type: 'normal',
						position: 1,
						check_in_time: '10:00',
						check_out_time: '14:00',
					},
				];
				(getSchedules as jest.Mock).mockResolvedValue({
					data: SCHEDULE_WITH_HOLIDAY_TRAMO,
					error: null,
				});

				await renderOnAugust2026();
				await calculate();
				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				fireEvent.click(screen.getByLabelText(`Feriado ${MON}`));

				// 09-10 al100, 10-14 normal, 14-16 al100 => normal 4h, al100 3h.
				expect(
					screen.getByText('Calculadas: 4.00h normales · 0.00h al 50% · 3.00h al 100%')
				).toBeInTheDocument();
			});

			it('marking a Sunday as holiday keeps it entirely al 100% when there is no holiday tramo either', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(SUN, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(SUN, '17:00')),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				await renderOnAugust2026();
				await calculate();
				expect(
					screen.getByText('Calculadas: 0.00h normales · 0.00h al 50% · 8.00h al 100%')
				).toBeInTheDocument();

				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				fireEvent.click(screen.getByLabelText(`Feriado ${SUN}`));

				expect(
					screen.getByText('Calculadas: 0.00h normales · 0.00h al 50% · 8.00h al 100%')
				).toBeInTheDocument();
			});

			it('marking only the later date of a midnight-crossing punch changes just that portion', async () => {
				const TUE = '2026-08-04';
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '22:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(TUE, '02:00')),
					],
					error: null,
				});
				const SCHEDULE_WITH_HOLIDAY_TRAMO = [
					...WEEKDAY_SCHEDULE,
					{
						day_group: 'holiday',
						shift_type: 'normal',
						position: 1,
						check_in_time: '00:00',
						check_out_time: '02:00',
					},
				];
				(getSchedules as jest.Mock).mockResolvedValue({
					data: SCHEDULE_WITH_HOLIDAY_TRAMO,
					error: null,
				});

				await renderOnAugust2026();
				await calculate();
				// Before: Mon 22-24 al100 (2h) + Tue 00-02 al100 (2h, weekdays has no tramo there) = 4h al100.
				expect(
					screen.getByText('Calculadas: 0.00h normales · 0.00h al 50% · 4.00h al 100%')
				).toBeInTheDocument();

				// Mark only Tuesday (the later date) as holiday via the manual add control -
				// the per-punch checkbox only exposes the punch's own (Monday) date.
				fireEvent.change(screen.getByLabelText('Nuevo feriado'), { target: { value: TUE } });
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				// Monday's 22-24 portion is untouched (still al100, 2h); Tuesday's 00-02 now matches
				// the holiday tramo (2h normal).
				expect(
					screen.getByText('Calculadas: 2.00h normales · 0.00h al 50% · 2.00h al 100%')
				).toBeInTheDocument();
			});
		});

		describe('preserves manual edits across recalculation', () => {
			it('overwrites a hand-edited toPay total with the fresh sum of pairs', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				const { container } = await renderOnAugust2026();
				await calculate();

				fireEvent.change(container.querySelector('#to-pay-normal-u1')!, {
					target: { value: '999' },
				});
				expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('999');

				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				fireEvent.click(screen.getByLabelText(`Feriado ${MON}`));

				expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('0');
				expect(container.querySelector('#to-pay-100-u1')).toHaveValue('7');
			});

			it('keeps the amber warning accurate when a pair edit still differs from the recalculated total', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				const SCHEDULE_WITH_HOLIDAY_TRAMO = [
					...WEEKDAY_SCHEDULE,
					{
						day_group: 'holiday',
						shift_type: 'normal',
						position: 1,
						check_in_time: '07:00',
						check_out_time: '09:00',
					},
				];
				(getSchedules as jest.Mock).mockResolvedValue({
					data: SCHEDULE_WITH_HOLIDAY_TRAMO,
					error: null,
				});

				const { container } = await renderOnAugust2026();
				await calculate();

				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				const timeInputs = container.querySelectorAll('input[placeholder="--:--"]');
				fireEvent.change(timeInputs[0], { target: { value: '08:00' } });

				fireEvent.click(screen.getByLabelText(`Feriado ${MON}`));

				// Pair (edited 08:00-16:00) overlaps the 07-09 holiday tramo for 1h -> toPayNormal = 1.
				// "Calculadas" comes from the original 09:00-16:00 punch, which doesn't overlap it -> 0.
				expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('1');
				expect(
					screen.getByText('Calculadas: 0.00h normales · 0.00h al 50% · 7.00h al 100%')
				).toBeInTheDocument();
				expect(
					screen.getByText(/Las horas a liquidar difieren de las calculadas/)
				).toBeInTheDocument();
			});

			it('keeps the description and adjustment % untouched across a holiday recalculation', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				const { container } = await renderOnAugust2026();
				await calculate();

				fireEvent.change(container.querySelector('#description-u1')!, {
					target: { value: 'nota importante' },
				});
				fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '15' } });

				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				fireEvent.click(screen.getByLabelText(`Feriado ${MON}`));

				expect(container.querySelector('#description-u1')).toHaveValue('nota importante');
				expect(container.querySelector('#adjustment-u1')).toHaveValue('15');
			});

			it('leaves an employee with a saved settlement but no punches untouched by an unrelated holiday change', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({ data: [], error: null });
				(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
					data: [
						{
							id: 2,
							user_id: 'u2',
							year: 2026,
							month: 7,
							number_hours: 3,
							number_hours_50: 0,
							number_hours_100: 0,
							price_hour: 1000,
							price_hour_50: 1500,
							price_hour_100: 2000,
							description: null,
							calculated_number_hours: 3,
							calculated_number_hours_50: 0,
							calculated_number_hours_100: 0,
							adjustment_percent: 0,
							holidays: [],
							amount: 3000,
							created_at: '2026-08-01T00:00:00Z',
						},
					],
					error: null,
				});

				const { container } = await renderOnAugust2026();
				await calculate();
				await waitFor(() => expect(getEmployeeHeading('María García')).toBeInTheDocument());

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-08-20' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

				expect(container.querySelector('#to-pay-normal-u2')).toHaveValue('3');
			});

			it('updates the header amount for the employee after a holiday toggle', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				await renderOnAugust2026();
				await waitFor(() => expect(listRateGroups).toHaveBeenCalled());
				await calculate();
				await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

				expect(screen.getByText('$7000')).toBeInTheDocument();

				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				fireEvent.click(screen.getByLabelText(`Feriado ${MON}`));

				// 7h now entirely al 100% at rate 2000/h.
				expect(screen.getByText('$14000')).toBeInTheDocument();
			});
		});

		describe('resetting on year/month/employee change', () => {
			it('clears the holiday chips when the month changes', async () => {
				(listHolidays as jest.Mock).mockResolvedValue({
					data: [{ date: '2026-08-17', name: 'Feriado', type: 'inamovible' }],
					error: null,
				});

				await renderOnAugust2026();
				await calculate();
				expect(screen.getByText('17/08')).toBeInTheDocument();

				setYearMonth('2026', '6');

				expect(screen.queryByText('17/08')).not.toBeInTheDocument();
				expect(screen.getByRole('button', { name: /calcular horas/i })).toBeInTheDocument();
			});
		});

		describe('liquidation payload', () => {
			it('includes the normalized holiday list in every employee input', async () => {
				(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
					data: [
						makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
						makeAttendanceEntry('u1', 'regular_out', iso(MON, '16:00')),
					],
					error: null,
				});
				(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

				await renderOnAugust2026();
				await calculate();
				await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

				fireEvent.change(screen.getByLabelText('Nuevo feriado'), {
					target: { value: '2026-08-20' },
				});
				fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
				fireEvent.click(screen.getByRole('button', { name: 'Mostrar fichajes' }));
				fireEvent.click(screen.getByLabelText(`Feriado ${MON}`));

				fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

				await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));
				const inputs = (upsertMonthlySettlement as jest.Mock).mock.calls[0][0];
				expect(inputs).toHaveLength(1);
				expect(inputs[0].holidays).toEqual(['2026-08-03', '2026-08-20']);
			});
		});
	});

	describe('stale response race guard', () => {
		it('discards an in-flight August calculation that resolves after the period changed to September, never showing August data nor letting Liquidar save it', async () => {
			const augustEntries = makeDeferred<{ data: any; error: any }>();
			(getAttendanceEntriesForMonth as jest.Mock).mockImplementation((y: number, m: number) => {
				if (y === 2026 && m === 7) return augustEntries.promise;
				return Promise.resolve({ data: [], error: null });
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2026', '7');

			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));
			await waitFor(() =>
				expect(screen.getByRole('button', { name: /calculando horas/i })).toBeInTheDocument()
			);

			// Change the month to September while the slow August fetch is still in flight.
			setYearMonth('2026', '8');

			// Now let the stale August fetch resolve, with real punches for Juan.
			augustEntries.resolve({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});

			await waitFor(() =>
				expect(screen.queryByRole('button', { name: /calculando horas/i })).not.toBeInTheDocument()
			);

			// August's employee/hours never rendered; the screen is back to the un-calculated state.
			expect(getEmployeeHeading('Juan Pérez')).toBeUndefined();
			expect(
				screen.getByRole('button', { name: /^calcular horas trabajadas$/i })
			).toBeInTheDocument();

			// A real calculation for September (fast, empty) still works after the discarded race.
			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));
			await waitFor(() =>
				expect(
					screen.getByText('No hay horas para calcular en el período seleccionado')
				).toBeInTheDocument()
			);

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));
			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));
			const inputs = (upsertMonthlySettlement as jest.Mock).mock.calls[0][0];
			expect(inputs.length).toBeGreaterThan(0);
			inputs.forEach((input: any) => {
				expect(input.month).toBe(8);
				expect(input.number_hours).toBe(0);
				expect(input.number_hours_50).toBe(0);
				expect(input.number_hours_100).toBe(0);
			});
		});

		it('discards an in-flight 2025 calculation that resolves after the year changed to 2026 for the same month', async () => {
			const entries2025 = makeDeferred<{ data: any; error: any }>();
			(getAttendanceEntriesForMonth as jest.Mock).mockImplementation((y: number) => {
				if (y === 2025) return entries2025.promise;
				return Promise.resolve({ data: [], error: null });
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2025', '7');

			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));
			await waitFor(() =>
				expect(screen.getByRole('button', { name: /calculando horas/i })).toBeInTheDocument()
			);

			setYearMonth('2026', '7');

			entries2025.resolve({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});

			await waitFor(() =>
				expect(screen.queryByRole('button', { name: /calculando horas/i })).not.toBeInTheDocument()
			);

			expect(getEmployeeHeading('Juan Pérez')).toBeUndefined();
			expect(
				screen.getByRole('button', { name: /^calcular horas trabajadas$/i })
			).toBeInTheDocument();
		});

		it('discards an in-flight calculation for "all" employees that resolves after the selection changed to a single employee', async () => {
			const deferreds: ReturnType<typeof makeDeferred<{ data: any; error: any }>>[] = [];
			(getAttendanceEntriesForMonth as jest.Mock).mockImplementation(() => {
				const deferred = makeDeferred<{ data: any; error: any }>();
				deferreds.push(deferred);
				return deferred.promise;
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2026', '7');

			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));
			await waitFor(() => expect(deferreds).toHaveLength(1));

			// Switch from "Todos los empleados" to a single employee while that fetch is still pending.
			setEmployee('u1');

			deferreds[0].resolve({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});

			await waitFor(() =>
				expect(screen.queryByRole('button', { name: /calculando horas/i })).not.toBeInTheDocument()
			);

			expect(getEmployeeHeading('Juan Pérez')).toBeUndefined();
			expect(
				screen.getByRole('button', { name: /^calcular horas trabajadas$/i })
			).toBeInTheDocument();
		});
	});

	describe('selects disabled while busy', () => {
		it('disables the employee/year/month selects while calculating, and re-enables them once it settles', async () => {
			const deferred = makeDeferred<{ data: any; error: any }>();
			(getAttendanceEntriesForMonth as jest.Mock).mockImplementation(() => deferred.promise);

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			const [employeeSelect, yearSelect, monthSelect] = screen.getAllByTestId('select-native');

			expect(employeeSelect).not.toBeDisabled();
			expect(yearSelect).not.toBeDisabled();
			expect(monthSelect).not.toBeDisabled();

			fireEvent.click(screen.getByRole('button', { name: /calcular horas/i }));

			await waitFor(() => expect(employeeSelect).toBeDisabled());
			expect(yearSelect).toBeDisabled();
			expect(monthSelect).toBeDisabled();

			deferred.resolve({ data: [], error: null });

			await waitFor(() => expect(employeeSelect).not.toBeDisabled());
			expect(yearSelect).not.toBeDisabled();
			expect(monthSelect).not.toBeDisabled();
		});

		it('disables the employee/year/month selects while liquidating, and re-enables them once it settles', async () => {
			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await calculate();

			const upsertDeferred = makeDeferred<{ data: any; error: any }>();
			(upsertMonthlySettlement as jest.Mock).mockReturnValue(upsertDeferred.promise);

			const [employeeSelect, yearSelect, monthSelect] = screen.getAllByTestId('select-native');
			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(employeeSelect).toBeDisabled());
			expect(yearSelect).toBeDisabled();
			expect(monthSelect).toBeDisabled();

			upsertDeferred.resolve({ data: null, error: null });

			await waitFor(() => expect(employeeSelect).not.toBeDisabled());
			expect(yearSelect).not.toBeDisabled();
			expect(monthSelect).not.toBeDisabled();
		});
	});

	// `handleLiquidate`'s internal fetch branch (used when `calculatedHours` is null) and its
	// `calculatedFor` mismatch guard are defense-in-depth: the "Liquidar" button only renders while
	// `calculatedHours` is truthy, and the period/employee reset effect clears `calculatedHours` and
	// its `calculatedFor` tracking ref together, synchronously. These tests pin that invariant, which
	// is what makes those two guards unreachable in practice (see race guard tests above for the
	// shared staleness check they both rely on).
	describe('calculatedFor invariant (keeps the defense-in-depth guards unreachable)', () => {
		it('hides "Liquidar" and clears the calculated hours the instant the period changes after a successful calculation', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2026', '7');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			expect(screen.getByRole('button', { name: /^liquidar$/i })).toBeInTheDocument();

			setYearMonth('2026', '8');

			expect(screen.queryByRole('button', { name: /^liquidar$/i })).not.toBeInTheDocument();
			expect(
				screen.getByRole('button', { name: /^calcular horas trabajadas$/i })
			).toBeInTheDocument();
		});

		it('hides "Liquidar" and clears the calculated hours the instant the employee selection changes after a successful calculation', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});

			render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			setYearMonth('2026', '7');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			expect(screen.getByRole('button', { name: /^liquidar$/i })).toBeInTheDocument();

			setEmployee('u1');

			expect(screen.queryByRole('button', { name: /^liquidar$/i })).not.toBeInTheDocument();
		});
	});

	describe('header adjustment percentage formatting (AR locale)', () => {
		async function renderSimpleEmployee() {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '09:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '17:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });

			const utils = render(<LiquidarTab users={mockUsers} onLiquidated={jest.fn()} />);
			await waitFor(() => expect(listRateGroups).toHaveBeenCalled());
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());
			return utils;
		}

		it('shows a positive decimal adjustment with a comma instead of a dot', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '10,5' } });

			expect(screen.getByText('Base: $8000 (+10,5%)')).toBeInTheDocument();
		});

		it('shows a negative decimal adjustment with a comma instead of a dot', async () => {
			const { container } = await renderSimpleEmployee();

			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '-12,25' } });

			expect(screen.getByText('Base: $8000 (-12,25%)')).toBeInTheDocument();
		});
	});

	describe('full happy-path regression (race guard must not affect normal usage)', () => {
		it('calculates, prefills from an existing settlement, adds a holiday and an adjustment, and liquidates in one normal flow', async () => {
			(getAttendanceEntriesForMonth as jest.Mock).mockResolvedValue({
				data: [
					makeAttendanceEntry('u1', 'regular_in', iso(MON, '07:00')),
					makeAttendanceEntry('u1', 'regular_out', iso(MON, '23:00')),
				],
				error: null,
			});
			(getSchedules as jest.Mock).mockResolvedValue({ data: WEEKDAY_SCHEDULE, error: null });
			(getMonthlySettlementsByMonth as jest.Mock).mockResolvedValue({
				data: [
					{
						id: 1,
						user_id: 'u1',
						year: 2026,
						month: 7,
						number_hours: 9,
						number_hours_50: 6,
						number_hours_100: 1,
						price_hour: 1000,
						price_hour_50: 1500,
						price_hour_100: 2000,
						description: 'Nota previa',
						calculated_number_hours: 9,
						calculated_number_hours_50: 6,
						calculated_number_hours_100: 1,
						adjustment_percent: 0,
						holidays: [],
						amount: 16000,
						created_at: '2026-08-01T00:00:00Z',
					},
				],
				error: null,
			});

			const onLiquidated = jest.fn();
			const { container } = render(<LiquidarTab users={mockUsers} onLiquidated={onLiquidated} />);
			setYearMonth('2026', '7');
			await calculate();
			await waitFor(() => expect(getEmployeeHeading('Juan Pérez')).toBeInTheDocument());

			expect(container.querySelector('#to-pay-normal-u1')).toHaveValue('9');

			fireEvent.change(screen.getByLabelText('Nuevo feriado'), { target: { value: '2026-08-20' } });
			fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
			fireEvent.change(container.querySelector('#adjustment-u1')!, { target: { value: '5' } });

			fireEvent.click(screen.getByRole('button', { name: /^liquidar$/i }));

			await waitFor(() => expect(upsertMonthlySettlement).toHaveBeenCalledTimes(1));
			const inputs = (upsertMonthlySettlement as jest.Mock).mock.calls[0][0];
			expect(inputs).toHaveLength(1);
			expect(inputs[0]).toMatchObject({
				user_id: 'u1',
				year: 2026,
				month: 7,
				adjustment_percent: 5,
				holidays: ['2026-08-20'],
			});
			expect(onLiquidated).toHaveBeenCalled();
		});
	});
});
