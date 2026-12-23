import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { AttendanceSettings } from '@/components/business/clock-in/attendance-settings';
import {
	getAttendanceSettings,
	updateAttendanceSettings,
} from '@/lib/attendance/attendance-settings';
import { toast } from '@/components/ui/use-toast';
import { getSchedules, replaceSchedules } from '@/lib/attendance/attendance-schedules';

jest.mock('@/lib/attendance/attendance-settings', () => ({
	getAttendanceSettings: jest.fn(),
	updateAttendanceSettings: jest.fn(),
}));

jest.mock('@/lib/attendance/attendance-schedules', () => ({
	getSchedules: jest.fn().mockResolvedValue({ data: [], error: null }),
	replaceSchedules: jest.fn().mockResolvedValue({ error: null }),
}));

jest.mock('@/components/ui/use-toast', () => ({
	toast: jest.fn(),
}));

jest.mock('@/lib/error-translator', () => ({
	translateError: (e: any) => e?.message || 'Error desconocido',
}));

jest.mock('@/components/ui/spinner', () => ({
	Spinner: (props: any) => <div data-testid="spinner" {...props} />,
}));

jest.mock('@/components/ui/label', () => ({
	Label: ({ children, htmlFor }: any) => <label htmlFor={htmlFor}>{children}</label>,
}));

jest.mock('@/components/ui/dialog', () => ({
	Dialog: ({ open, children }: any) => (open ? <div data-testid="dialog">{children}</div> : null),
	DialogContent: ({ children, className }: any) => (
		<div data-testid="dialog-content" className={className}>
			{children}
		</div>
	),
	DialogHeader: ({ children }: any) => <div>{children}</div>,
	DialogTitle: ({ children }: any) => <h2>{children}</h2>,
	DialogDescription: ({ children }: any) => <p>{children}</p>,
	DialogFooter: ({ children }: any) => <div>{children}</div>,
}));

jest.mock('@/components/ui/card', () => ({
	Card: ({ children, ...props }: any) => (
		<div data-testid="card" {...props}>
			{children}
		</div>
	),
	CardHeader: ({ children }: any) => <div>{children}</div>,
	CardTitle: ({ children }: any) => <h3>{children}</h3>,
	CardDescription: ({ children }: any) => <p>{children}</p>,
	CardContent: ({ children }: any) => <div>{children}</div>,
}));

jest.mock('@/components/business/clock-in/coordinates-help-dialog', () => ({
	CoordinatesHelpDialog: () => <div data-testid="coordinates-help-dialog" />,
}));

jest.mock('lucide-react', () => ({
	HelpCircleIcon: () => <span>?</span>,
	ChevronDown: () => <span>v</span>,
	ChevronRight: () => <span>&gt;</span>,
}));

beforeEach(() => {
	(getAttendanceSettings as jest.Mock).mockReset();
	(updateAttendanceSettings as jest.Mock).mockReset();
	(toast as jest.Mock).mockReset();
	(getSchedules as jest.Mock).mockResolvedValue({ data: [], error: null });
	(replaceSchedules as jest.Mock).mockClear();
	(replaceSchedules as jest.Mock).mockResolvedValue({ error: null });
	mockOnOpenChange.mockClear();
});

const mockOnOpenChange = jest.fn();

async function renderLoaded(settingsData: any = null, scheduleRows: any[] = []) {
	(getAttendanceSettings as jest.Mock).mockResolvedValue({ data: settingsData, error: null });
	(getSchedules as jest.Mock).mockResolvedValue({ data: scheduleRows, error: null });
	render(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);
	await waitFor(() => {
		expect(screen.queryByTestId('spinner')).not.toBeInTheDocument();
	});
}

function expandDay(label: string) {
	fireEvent.click(screen.getByText(label));
}

// Controllable promise: lets a test resolve an in-flight fetch at a chosen moment.
function makeDeferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

describe('AttendanceSettings', () => {
	it('does not render when closed', () => {
		render(<AttendanceSettings open={false} onOpenChange={mockOnOpenChange} />);
		expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
	});

	it('renders when open', () => {
		(getAttendanceSettings as jest.Mock).mockResolvedValue({ data: null, error: null });
		render(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);
		expect(screen.getByTestId('dialog')).toBeInTheDocument();
		expect(screen.getByText('Configuración de Asistencia')).toBeInTheDocument();
	});

	it('shows spinner while loading settings', () => {
		(getAttendanceSettings as jest.Mock).mockReturnValue(new Promise(() => {}));
		render(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);
		expect(screen.getByTestId('spinner')).toBeInTheDocument();
	});

	it('hides spinner and shows form after loading', async () => {
		await renderLoaded();
		expect(screen.getByText('Radio de Ubicación')).toBeInTheDocument();
		expect(screen.getByText('Precios por Hora')).toBeInTheDocument();
		expect(screen.getByText('Ubicación Objetivo')).toBeInTheDocument();
	});

	it('uses default values when the DB has no data', async () => {
		await renderLoaded();
		expect(screen.getByLabelText(/Radio en metros/)).toHaveValue(50);
		expect(screen.getByLabelText('Pago por hora')).toHaveValue('0');
		expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('0.00');
		expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('0.00');
	});

	it('shows "Guardar" button', async () => {
		await renderLoaded();
		expect(screen.getByText('Guardar')).toBeInTheDocument();
	});

	it('shows an error and disables saving when loading schedules fails', async () => {
		(getAttendanceSettings as jest.Mock).mockResolvedValue({ data: null, error: null });
		(getSchedules as jest.Mock).mockResolvedValue({ data: null, error: { message: 'DB error' } });
		render(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);

		await waitFor(() => {
			expect(
				screen.getByText('No se pudo cargar la configuración de asistencia')
			).toBeInTheDocument();
		});
		expect(screen.getByText('Guardar')).toBeDisabled();

		fireEvent.click(screen.getByText('Guardar'));
		expect(replaceSchedules).not.toHaveBeenCalled();
	});

	it('ignores a stale load left in flight after closing and reopening the dialog', async () => {
		const deferredA = makeDeferred<{ data: any; error: null }>();
		(getAttendanceSettings as jest.Mock)
			.mockReturnValueOnce(deferredA.promise)
			.mockResolvedValueOnce({ data: { price_hour: 2000 }, error: null });

		const { rerender } = render(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);

		// Close while load A is still pending, then reopen: triggers load B.
		rerender(<AttendanceSettings open={false} onOpenChange={mockOnOpenChange} />);
		rerender(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);

		await waitFor(() => expect(screen.getByLabelText('Pago por hora')).toHaveValue('2.000'));

		// Edit after B loaded.
		fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '9999' } });

		// Now resolve the stale A: it must not override B's data nor the edit.
		await act(async () => {
			deferredA.resolve({ data: { price_hour: 100 }, error: null });
			await Promise.resolve();
			await Promise.resolve();
		});

		expect(screen.getByLabelText('Pago por hora')).toHaveValue('9.999');
	});

	it('retries loading when clicking "Reintentar"', async () => {
		(getAttendanceSettings as jest.Mock).mockResolvedValue({ data: null, error: null });
		(getSchedules as jest.Mock)
			.mockResolvedValueOnce({ data: null, error: { message: 'DB error' } })
			.mockResolvedValueOnce({ data: [], error: null });
		render(<AttendanceSettings open={true} onOpenChange={mockOnOpenChange} />);

		await waitFor(() => {
			expect(
				screen.getByText('No se pudo cargar la configuración de asistencia')
			).toBeInTheDocument();
		});

		fireEvent.click(screen.getByText('Reintentar'));

		await waitFor(() => {
			expect(screen.getByText('Guardar')).not.toBeDisabled();
		});
	});

	describe('Horario laboral', () => {
		it('renders the four day-group toggles', async () => {
			await renderLoaded();
			expect(screen.getByText('Lunes a viernes')).toBeInTheDocument();
			expect(screen.getByText('Sábado')).toBeInTheDocument();
			expect(screen.getByText('Domingo')).toBeInTheDocument();
			expect(screen.getByText('Feriado')).toBeInTheDocument();
		});

		it('has "Lunes a viernes" expanded by default and the others collapsed', async () => {
			await renderLoaded();
			// Weekdays' own lists/labels are visible without expanding anything else.
			expect(screen.getAllByText('Horario normal')).toHaveLength(1);
			expect(screen.getAllByText('Horas al 50%')).toHaveLength(1);
		});

		it('expands a collapsed day on click, showing its lists alongside weekdays', async () => {
			await renderLoaded();
			expandDay('Sábado');
			expect(screen.getAllByText('Horario normal')).toHaveLength(2);
			expect(screen.getAllByText('Horas al 50%')).toHaveLength(2);
		});

		it('shows the fixed "Resto del día: al 100%" line for the expanded day', async () => {
			await renderLoaded();
			expect(screen.getByText(/^Resto del día: al 100%/)).toBeInTheDocument();
		});

		it('shows the all-100% help text for Domingo and Feriado, not for weekdays/sábado', async () => {
			await renderLoaded();
			expandDay('Sábado');
			expandDay('Domingo');
			expandDay('Feriado');
			expect(screen.getAllByText(/^Sin tramos, todo el día cuenta al 100%/)).toHaveLength(2);
		});

		it('shows the holiday-at-liquidation help text only for Feriado', async () => {
			await renderLoaded();
			expandDay('Sábado');
			expandDay('Feriado');
			expect(
				screen.getByText(/Se aplica a los días marcados como feriado al liquidar/)
			).toBeInTheDocument();
		});

		it('adds a tramo row to "Horario normal" and allows filling it in', async () => {
			await renderLoaded();
			const [addNormal] = screen.getAllByText('Agregar turno');
			fireEvent.click(addNormal);

			const checkIn = screen.getByLabelText('Lunes a viernes Horario normal ingreso 1');
			const checkOut = screen.getByLabelText('Lunes a viernes Horario normal salida 1');
			fireEvent.change(checkIn, { target: { value: '07:00' } });
			fireEvent.change(checkOut, { target: { value: '16:00' } });

			expect(checkIn).toHaveValue('07:00');
			expect(checkOut).toHaveValue('16:00');
		});

		it('adds a tramo row to "Horas al 50%" independently from "Horario normal"', async () => {
			await renderLoaded();
			const addButtons = screen.getAllByText('Agregar turno');
			fireEvent.click(addButtons[1]); // second list under weekdays: Horas al 50%

			expect(screen.getByLabelText('Lunes a viernes Horas al 50% ingreso 1')).toBeInTheDocument();
			expect(
				screen.queryByLabelText('Lunes a viernes Horario normal ingreso 1')
			).not.toBeInTheDocument();
		});

		it('removes a tramo row when clicking "Quitar"', async () => {
			await renderLoaded();
			fireEvent.click(screen.getAllByText('Agregar turno')[0]);
			expect(screen.getByLabelText('Lunes a viernes Horario normal ingreso 1')).toBeInTheDocument();

			fireEvent.click(screen.getByText('Quitar'));
			expect(
				screen.queryByLabelText('Lunes a viernes Horario normal ingreso 1')
			).not.toBeInTheDocument();
		});

		it('loads existing rows (including holiday and al-50) into the correct list', async () => {
			await renderLoaded(null, [
				{
					id: 1,
					day_group: 'weekdays',
					shift_type: 'normal',
					position: 1,
					check_in_time: '07:00:00',
					check_out_time: '16:00:00',
				},
				{
					id: 2,
					day_group: 'weekdays',
					shift_type: 'overtime_50',
					position: 1,
					check_in_time: '16:00:00',
					check_out_time: '22:00:00',
				},
				{
					id: 3,
					day_group: 'holiday',
					shift_type: 'normal',
					position: 1,
					check_in_time: '08:00:00',
					check_out_time: '12:00:00',
				},
			]);

			expect(screen.getByLabelText('Lunes a viernes Horario normal ingreso 1')).toHaveValue(
				'07:00'
			);
			expect(screen.getByLabelText('Lunes a viernes Horario normal salida 1')).toHaveValue('16:00');
			expect(screen.getByLabelText('Lunes a viernes Horas al 50% ingreso 1')).toHaveValue('16:00');
			expect(screen.getByLabelText('Lunes a viernes Horas al 50% salida 1')).toHaveValue('22:00');

			expandDay('Feriado');
			expect(screen.getByLabelText('Feriado Horario normal ingreso 1')).toHaveValue('08:00');
			expect(screen.getByLabelText('Feriado Horario normal salida 1')).toHaveValue('12:00');
		});

		it('validates half-filled rows and blocks saving without calling the APIs', async () => {
			await renderLoaded();
			fireEvent.click(screen.getAllByText('Agregar turno')[0]);
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horario normal ingreso 1'), {
				target: { value: '07:00' },
			});

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description:
							'Completá el horario de ingreso y salida en Lunes a viernes - Horario normal',
					})
				);
			});
			expect(updateAttendanceSettings).not.toHaveBeenCalled();
			expect(replaceSchedules).not.toHaveBeenCalled();
		});

		it('validates overlaps between normal and al-50 and blocks saving', async () => {
			await renderLoaded();
			const addButtons = screen.getAllByText('Agregar turno');
			fireEvent.click(addButtons[0]);
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horario normal ingreso 1'), {
				target: { value: '07:00' },
			});
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horario normal salida 1'), {
				target: { value: '17:00' },
			});

			fireEvent.click(screen.getAllByText('Agregar turno')[1]);
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horas al 50% ingreso 1'), {
				target: { value: '16:00' },
			});
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horas al 50% salida 1'), {
				target: { value: '22:00' },
			});

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description:
							'Los horarios de Lunes a viernes se superponen entre horario normal y horas al 50%',
					})
				);
			});
			expect(updateAttendanceSettings).not.toHaveBeenCalled();
		});

		it('allows saving with zero tramos configured', async () => {
			(updateAttendanceSettings as jest.Mock).mockResolvedValue({ data: {}, error: null });
			await renderLoaded();

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(replaceSchedules).toHaveBeenCalledWith([]);
			});
			expect(mockOnOpenChange).toHaveBeenCalledWith(false);
		});

		it('sends the exact payload (shift_type/position/day_group) to replaceSchedules', async () => {
			(updateAttendanceSettings as jest.Mock).mockResolvedValue({ data: {}, error: null });
			await renderLoaded();

			fireEvent.click(screen.getAllByText('Agregar turno')[0]);
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horario normal ingreso 1'), {
				target: { value: '07:00' },
			});
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horario normal salida 1'), {
				target: { value: '16:00' },
			});

			fireEvent.click(screen.getAllByText('Agregar turno')[1]);
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horas al 50% ingreso 1'), {
				target: { value: '16:00' },
			});
			fireEvent.change(screen.getByLabelText('Lunes a viernes Horas al 50% salida 1'), {
				target: { value: '22:00' },
			});

			expandDay('Feriado');
			fireEvent.click(screen.getAllByText('Agregar turno')[2]);
			fireEvent.change(screen.getByLabelText('Feriado Horario normal ingreso 1'), {
				target: { value: '08:00' },
			});
			fireEvent.change(screen.getByLabelText('Feriado Horario normal salida 1'), {
				target: { value: '20:00' },
			});

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(replaceSchedules).toHaveBeenCalledWith([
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
					{
						day_group: 'holiday',
						shift_type: 'normal',
						position: 1,
						check_in_time: '08:00',
						check_out_time: '20:00',
					},
				]);
			});
		});

		it('shows a toast and keeps the dialog open when replaceSchedules fails', async () => {
			(updateAttendanceSettings as jest.Mock).mockResolvedValue({ data: {}, error: null });
			(replaceSchedules as jest.Mock).mockResolvedValue({
				error: { message: 'No tenés permiso para modificar el horario laboral', code: '42501' },
			});
			await renderLoaded();

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: 'No tenés permiso para modificar el horario laboral',
					})
				);
			});
			expect(mockOnOpenChange).not.toHaveBeenCalledWith(false);
		});
	});

	describe('Precios por Hora', () => {
		it('loads saved price_hour, price_hour_50 and price_hour_100 values without overwriting them', async () => {
			await renderLoaded({
				square_meters: 100,
				price_hour: 1500,
				price_hour_50: 2000,
				price_hour_100: 3500,
				target_latitude: -33.0,
				target_longitude: -64.0,
			});

			expect(screen.getByLabelText('Pago por hora')).toHaveValue('1.500');
			expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('2.000');
			expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('3.500');
			expect(screen.getByLabelText('Latitud')).toHaveValue(-33);
			expect(screen.getByLabelText('Longitud')).toHaveValue(-64);
		});

		it('suggests price_hour_50 and price_hour_100 from price_hour when both are null', async () => {
			await renderLoaded({ price_hour: 1000, price_hour_50: null, price_hour_100: null });

			expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('1.500');
			expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('2.000');
		});

		it('does not modify al-50/al-100 while typing the normal rate', async () => {
			await renderLoaded();
			fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '1000' } });

			expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('0.00');
			expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('0.00');
		});

		it('respects a saved price_hour_50 while still suggesting a null price_hour_100 on load', async () => {
			await renderLoaded({ price_hour: 1000, price_hour_50: 1800, price_hour_100: null });

			expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('1.800');
			expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('2.000');

			// Typing on the normal rate afterwards must not touch either saved or suggested value.
			fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '500' } });
			expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('1.800');
			expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('2.000');
		});

		describe('botón "Actualizar"', () => {
			function suggestButtons() {
				return [
					screen.getByRole('button', { name: 'Actualizar pago por hora al 50%' }),
					screen.getByRole('button', { name: 'Actualizar pago por hora al 100%' }),
				];
			}

			it('calculates price_hour_50 as normal x1,5 when clicked', async () => {
				await renderLoaded();
				fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '5000' } });

				fireEvent.click(suggestButtons()[0]);

				expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('7.500');
			});

			it('calculates price_hour_100 as normal x2 when clicked', async () => {
				await renderLoaded();
				fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '5000' } });

				fireEvent.click(suggestButtons()[1]);

				expect(screen.getByLabelText('Pago por hora al 100%')).toHaveValue('10.000');
			});

			it('is disabled when the normal price is empty', async () => {
				await renderLoaded();
				fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '' } });

				const [suggest50, suggest100] = suggestButtons();
				expect(suggest50).toBeDisabled();
				expect(suggest100).toBeDisabled();
			});

			it('is disabled when the normal price is zero', async () => {
				await renderLoaded();
				fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '0' } });

				const [suggest50, suggest100] = suggestButtons();
				expect(suggest50).toBeDisabled();
				expect(suggest100).toBeDisabled();
			});

			it('leaves the field editable after using the button', async () => {
				await renderLoaded();
				fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '5000' } });
				fireEvent.click(suggestButtons()[0]);

				fireEvent.change(screen.getByLabelText('Pago por hora al 50%'), {
					target: { value: '1234' },
				});

				expect(screen.getByLabelText('Pago por hora al 50%')).toHaveValue('1.234');
			});

			it('sends the values produced by the button to updateAttendanceSettings', async () => {
				(updateAttendanceSettings as jest.Mock).mockResolvedValue({ data: {}, error: null });
				await renderLoaded();

				fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '5000' } });
				const [suggest50, suggest100] = suggestButtons();
				fireEvent.click(suggest50);
				fireEvent.click(suggest100);

				fireEvent.click(screen.getByText('Guardar'));

				await waitFor(() => {
					expect(updateAttendanceSettings).toHaveBeenCalledWith(
						expect.objectContaining({
							price_hour: 5000,
							price_hour_50: 7500,
							price_hour_100: 10000,
						})
					);
				});
			});
		});

		// The text inputs sanitize keystrokes through formatNumber, which strips a leading "-",
		// so a negative value can only reach validation via a value already persisted in the DB.
		it('rejects a negative price_hour and blocks saving', async () => {
			await renderLoaded({ price_hour: -100 });
			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: 'El precio por hora debe ser un valor válido',
					})
				);
			});
			expect(updateAttendanceSettings).not.toHaveBeenCalled();
		});

		it('rejects a negative price_hour_50 and blocks saving', async () => {
			await renderLoaded({ price_hour: 1000, price_hour_50: -50 });
			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: 'El precio por hora al 50% debe ser un valor válido',
					})
				);
			});
			expect(updateAttendanceSettings).not.toHaveBeenCalled();
		});

		it('rejects a negative price_hour_100 and blocks saving', async () => {
			await renderLoaded({ price_hour: 1000, price_hour_50: 1500, price_hour_100: -50 });
			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: 'El precio por hora al 100% debe ser un valor válido',
					})
				);
			});
			expect(updateAttendanceSettings).not.toHaveBeenCalled();
		});

		it('sends price_hour, price_hour_50 and price_hour_100 to updateAttendanceSettings', async () => {
			(updateAttendanceSettings as jest.Mock).mockResolvedValue({ data: {}, error: null });
			await renderLoaded();

			fireEvent.change(screen.getByLabelText('Pago por hora'), { target: { value: '1000' } });
			const suggest50 = screen.getByRole('button', { name: 'Actualizar pago por hora al 50%' });
			const suggest100 = screen.getByRole('button', { name: 'Actualizar pago por hora al 100%' });
			fireEvent.click(suggest50);
			fireEvent.click(suggest100);
			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(updateAttendanceSettings).toHaveBeenCalledWith({
					square_meters: 50,
					price_hour: 1000,
					price_hour_50: 1500,
					price_hour_100: 2000,
					target_latitude: expect.any(Number),
					target_longitude: expect.any(Number),
				});
			});
		});
	});

	describe('guardado general', () => {
		it('shows success toast and closes the dialog when saving successfully', async () => {
			(updateAttendanceSettings as jest.Mock).mockResolvedValue({ data: {}, error: null });
			await renderLoaded();

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({ title: 'Configuración guardada' })
				);
			});
			expect(mockOnOpenChange).toHaveBeenCalledWith(false);
		});

		it('shows error toast and keeps the dialog open when updateAttendanceSettings fails', async () => {
			(updateAttendanceSettings as jest.Mock).mockResolvedValue({
				data: null,
				error: { message: 'DB error' },
			});
			await renderLoaded();

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({ variant: 'destructive', description: 'DB error' })
				);
			});
			expect(mockOnOpenChange).not.toHaveBeenCalledWith(false);
			expect(replaceSchedules).not.toHaveBeenCalled();
		});

		it('shows "Guardando..." while saving', async () => {
			(updateAttendanceSettings as jest.Mock).mockReturnValue(new Promise(() => {}));
			await renderLoaded();

			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(screen.getByText('Guardando...')).toBeInTheDocument();
			});
		});

		it('validates minimum radio and does not call updateAttendanceSettings', async () => {
			await renderLoaded();

			fireEvent.change(screen.getByLabelText(/Radio en metros/), { target: { value: '10' } });
			fireEvent.click(screen.getByText('Guardar'));

			await waitFor(() => {
				expect(toast).toHaveBeenCalledWith(
					expect.objectContaining({
						variant: 'destructive',
						description: expect.stringContaining('al menos'),
					})
				);
			});
			expect(updateAttendanceSettings).not.toHaveBeenCalled();
		});
	});
});
