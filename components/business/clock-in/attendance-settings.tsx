'use client';

import { useState, useEffect, useCallback } from 'react';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
	getAttendanceSettings,
	updateAttendanceSettings,
} from '@/lib/attendance/attendance-settings';
import {
	getSchedules,
	replaceSchedules,
	type AttendanceDayGroup,
	type AttendanceScheduleInput,
} from '@/lib/attendance/attendance-schedules';
import {
	DEFAULT_RADIUS_METERS,
	DEFAULT_PRICE_HOUR,
	DEFAULT_PRICE_HOUR_OVERTIME,
	TARGET_LOCATION,
} from '@/constants/attendance/attendance';
import { toast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { CoordinatesHelpDialog } from './coordinates-help-dialog';
import { HelpCircleIcon } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { formatCurrencyWithoutSymbol, formatNumber, parseArsToNumber } from '@/utils/formats-money';

interface AttendanceSettingsProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

type ScheduleRow = { check_in_time: string; check_out_time: string };
type Schedules = Record<AttendanceDayGroup, ScheduleRow[]>;

const DAY_GROUPS: { key: AttendanceDayGroup; label: string }[] = [
	{ key: 'weekdays', label: 'Lunes a viernes' },
	{ key: 'saturday', label: 'Sábado' },
	{ key: 'sunday', label: 'Domingo' },
];

const EMPTY_SCHEDULES: Schedules = { weekdays: [], saturday: [], sunday: [] };

// Drops empty rows, checks for half-filled rows and overlaps, and assigns positions. Toasts and returns null on error.
function buildScheduleRows(
	schedules: Schedules,
	toastFn: typeof toast
): AttendanceScheduleInput[] | null {
	const rows: AttendanceScheduleInput[] = [];

	for (const group of DAY_GROUPS) {
		const filled: ScheduleRow[] = [];

		for (const row of schedules[group.key]) {
			const hasCheckIn = row.check_in_time !== '';
			const hasCheckOut = row.check_out_time !== '';

			if (!hasCheckIn && !hasCheckOut) continue;

			if (!hasCheckIn || !hasCheckOut) {
				toastFn({
					title: 'Error',
					description: `Completá el horario de ingreso y salida en ${group.label}`,
					variant: 'destructive',
				});
				return null;
			}

			if (row.check_out_time <= row.check_in_time) {
				toastFn({
					title: 'Error',
					description: `El horario de salida debe ser posterior al de ingreso en ${group.label}`,
					variant: 'destructive',
				});
				return null;
			}

			filled.push(row);
		}

		filled.sort((a, b) => (a.check_in_time < b.check_in_time ? -1 : 1));

		for (let i = 1; i < filled.length; i++) {
			if (filled[i].check_in_time < filled[i - 1].check_out_time) {
				toastFn({
					title: 'Error',
					description: `Los horarios de ${group.label} se superponen`,
					variant: 'destructive',
				});
				return null;
			}
		}

		filled.forEach((row, index) => {
			rows.push({ day_group: group.key, position: index, ...row });
		});
	}

	return rows;
}

export function AttendanceSettings({ open, onOpenChange }: AttendanceSettingsProps) {
	const [adminSquareMeters, setAdminSquareMeters] = useState<string>(
		DEFAULT_RADIUS_METERS.toString()
	);
	const [priceHour, setPriceHour] = useState<string>(DEFAULT_PRICE_HOUR.toString());
	const [priceHourOvertime, setPriceHourOvertime] = useState<string>(
		DEFAULT_PRICE_HOUR_OVERTIME.toString()
	);
	const [targetLatitude, setTargetLatitude] = useState<string>(TARGET_LOCATION.latitude.toString());
	const [targetLongitude, setTargetLongitude] = useState<string>(
		TARGET_LOCATION.longitude.toString()
	);
	const [adminLoading, setAdminLoading] = useState(false);
	const [loadingSettings, setLoadingSettings] = useState(false);
	const [loadError, setLoadError] = useState(false);
	const [schedulesLoaded, setSchedulesLoaded] = useState(false);
	const [helpDialogOpen, setHelpDialogOpen] = useState(false);
	const [schedules, setSchedules] = useState<Schedules>(EMPTY_SCHEDULES);

	const addShift = (group: AttendanceDayGroup) => {
		setSchedules((prev) => ({
			...prev,
			[group]: [...prev[group], { check_in_time: '', check_out_time: '' }],
		}));
	};

	const removeShift = (group: AttendanceDayGroup, index: number) => {
		setSchedules((prev) => ({
			...prev,
			[group]: prev[group].filter((_, i) => i !== index),
		}));
	};

	const updateShift = (
		group: AttendanceDayGroup,
		index: number,
		field: keyof ScheduleRow,
		value: string
	) => {
		setSchedules((prev) => ({
			...prev,
			[group]: prev[group].map((row, i) => (i === index ? { ...row, [field]: value } : row)),
		}));
	};

	const loadSettings = useCallback(async () => {
		setLoadingSettings(true);
		setSchedulesLoaded(false);
		try {
			const [
				{ data: settings, error: settingsError },
				{ data: scheduleRows, error: schedulesError },
			] = await Promise.all([getAttendanceSettings(), getSchedules()]);

			if (settingsError || schedulesError) {
				setLoadError(true);
				return;
			}
			setLoadError(false);

			if (settings?.square_meters) {
				setAdminSquareMeters(settings.square_meters.toString());
			} else {
				setAdminSquareMeters(DEFAULT_RADIUS_METERS.toString());
			}
			if (settings?.price_hour !== null && settings?.price_hour !== undefined) {
				setPriceHour(formatCurrencyWithoutSymbol(settings.price_hour));
			}
			if (settings?.price_hour_overtime !== null && settings?.price_hour_overtime !== undefined) {
				setPriceHourOvertime(formatCurrencyWithoutSymbol(settings.price_hour_overtime));
			}
			if (settings?.target_latitude !== null && settings?.target_latitude !== undefined) {
				setTargetLatitude(settings.target_latitude.toString());
			} else {
				setTargetLatitude(TARGET_LOCATION.latitude.toString());
			}
			if (settings?.target_longitude !== null && settings?.target_longitude !== undefined) {
				setTargetLongitude(settings.target_longitude.toString());
			} else {
				setTargetLongitude(TARGET_LOCATION.longitude.toString());
			}

			const grouped: Schedules = { weekdays: [], saturday: [], sunday: [] };
			(scheduleRows ?? []).forEach((row) => {
				grouped[row.day_group].push({
					check_in_time: row.check_in_time.slice(0, 5),
					check_out_time: row.check_out_time.slice(0, 5),
				});
			});
			setSchedules(grouped);
			setSchedulesLoaded(true);
		} finally {
			setLoadingSettings(false);
		}
	}, []);

	const handleAdminSave = async () => {
		if (!schedulesLoaded) {
			toast({
				title: 'Error',
				description: 'No se pudo cargar la configuración, no se puede guardar',
				variant: 'destructive',
			});
			return;
		}

		const radiusValue = parseInt(adminSquareMeters, 10);
		const priceHourValue = parseArsToNumber(priceHour);
		const priceHourOvertimeValue = parseArsToNumber(priceHourOvertime);

		if (isNaN(radiusValue) || radiusValue < DEFAULT_RADIUS_METERS) {
			toast({
				title: 'Error',
				description: `El radio debe ser al menos ${DEFAULT_RADIUS_METERS} metros`,
				variant: 'destructive',
			});
			return;
		}

		if (isNaN(priceHourValue) || priceHourValue < 0) {
			toast({
				title: 'Error',
				description: 'El precio por hora debe ser un valor válido',
				variant: 'destructive',
			});
			return;
		}

		if (isNaN(priceHourOvertimeValue) || priceHourOvertimeValue < 0) {
			toast({
				title: 'Error',
				description: 'El precio por hora extra debe ser un valor válido',
				variant: 'destructive',
			});
			return;
		}

		const latitudeValue = parseFloat(targetLatitude);
		const longitudeValue = parseFloat(targetLongitude);

		if (isNaN(latitudeValue) || latitudeValue < -90 || latitudeValue > 90) {
			toast({
				title: 'Error',
				description: 'La latitud debe ser un valor válido entre -90 y 90',
				variant: 'destructive',
			});
			return;
		}

		if (isNaN(longitudeValue) || longitudeValue < -180 || longitudeValue > 180) {
			toast({
				title: 'Error',
				description: 'La longitud debe ser un valor válido entre -180 y 180',
				variant: 'destructive',
			});
			return;
		}

		const scheduleRows = buildScheduleRows(schedules, toast);
		if (scheduleRows === null) return;

		setAdminLoading(true);
		try {
			const { error } = await updateAttendanceSettings({
				square_meters: radiusValue,
				price_hour: priceHourValue,
				price_hour_overtime: priceHourOvertimeValue,
				target_latitude: latitudeValue,
				target_longitude: longitudeValue,
			});

			if (error) {
				toast({
					title: 'Error',
					description: translateError(error) || 'No se pudo guardar la configuración',
					variant: 'destructive',
				});
				return;
			}

			const { error: scheduleError } = await replaceSchedules(scheduleRows);

			if (scheduleError) {
				toast({
					title: 'Error',
					description: translateError(scheduleError) || 'No se pudo guardar el horario laboral',
					variant: 'destructive',
				});
			} else {
				toast({
					title: 'Configuración guardada',
					description: 'La configuración se actualizó correctamente',
				});
				onOpenChange(false);
			}
		} finally {
			setAdminLoading(false);
		}
	};

	useEffect(() => {
		if (open) {
			loadSettings();
		} else {
			setSchedulesLoaded(false);
		}
	}, [open, loadSettings]);

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>Configuración de Asistencia</DialogTitle>
						<DialogDescription>
							Configura los parámetros del sistema de asistencia
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-4 py-4">
						{loadingSettings ? (
							<div className="flex items-center justify-center h-[200px]">
								<Spinner className="h-6 w-6 text-muted-foreground" />
							</div>
						) : loadError ? (
							<div className="rounded-md bg-red-50 p-4 text-sm text-red-800 space-y-3">
								<p>No se pudo cargar la configuración de asistencia</p>
								<Button variant="outline" size="sm" type="button" onClick={loadSettings}>
									Reintentar
								</Button>
							</div>
						) : (
							<>
								<Card>
									<CardHeader>
										<CardTitle className="text-lg">Radio de Ubicación</CardTitle>
										<CardDescription className="text-sm">
											Configura el radio máximo en metros para permitir el fichaje
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-4">
										<div className="space-y-2">
											<Label htmlFor="admin-square-meters" className="text-sm">
												Radio en metros (por seguridad mínimo: {DEFAULT_RADIUS_METERS})
											</Label>
											<Input
												id="admin-square-meters"
												type="number"
												value={adminSquareMeters}
												onChange={(e) => setAdminSquareMeters(e.target.value)}
												min={DEFAULT_RADIUS_METERS}
												placeholder={DEFAULT_RADIUS_METERS.toString()}
												className="text-base"
											/>
										</div>
									</CardContent>
								</Card>
								<Card>
									<CardHeader>
										<CardTitle className="text-lg">Horario laboral</CardTitle>
										<CardDescription className="text-sm">
											Turnos de ingreso y salida por grupo de días
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-6">
										{DAY_GROUPS.map((group) => (
											<div key={group.key} className="space-y-2">
												<Label className="text-sm">{group.label}</Label>
												{schedules[group.key].map((row, index) => (
													<div key={index} className="flex items-center gap-2">
														<Input
															type="time"
															aria-label={`${group.label} ingreso ${index + 1}`}
															value={row.check_in_time}
															onChange={(e) =>
																updateShift(group.key, index, 'check_in_time', e.target.value)
															}
															className="text-base"
														/>
														<Input
															type="time"
															aria-label={`${group.label} salida ${index + 1}`}
															value={row.check_out_time}
															onChange={(e) =>
																updateShift(group.key, index, 'check_out_time', e.target.value)
															}
															className="text-base"
														/>
														<Button
															variant="ghost"
															size="sm"
															type="button"
															onClick={() => removeShift(group.key, index)}
														>
															Quitar
														</Button>
													</div>
												))}
												<Button
													variant="outline"
													size="sm"
													type="button"
													onClick={() => addShift(group.key)}
												>
													Agregar turno
												</Button>
											</div>
										))}
									</CardContent>
								</Card>
								<Card>
									<CardHeader>
										<CardTitle className="text-lg">Precios por Hora</CardTitle>
										<CardDescription className="text-sm">
											Configura los precios por hora para calcular los pagos a fin de mes
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-4">
										<div className="space-y-2">
											<Label htmlFor="price-hour" className="text-sm">
												Precio por hora normal
											</Label>
											<Input
												id="price-hour"
												type="text"
												value={priceHour}
												onChange={(e) => setPriceHour(formatNumber(e.target.value))}
												placeholder={DEFAULT_PRICE_HOUR.toString()}
												className="text-base"
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="price-hour-overtime" className="text-sm">
												Precio por hora extra
											</Label>
											<Input
												id="price-hour-overtime"
												type="text"
												value={priceHourOvertime}
												onChange={(e) => setPriceHourOvertime(formatNumber(e.target.value))}
												placeholder={DEFAULT_PRICE_HOUR_OVERTIME.toString()}
												className="text-base"
											/>
										</div>
									</CardContent>
								</Card>
								<Card>
									<CardHeader>
										<CardTitle className="text-lg flex items-center gap-2">
											Ubicación Objetivo
											<Button
												variant="ghost"
												size="icon"
												onClick={() => setHelpDialogOpen(true)}
												className="h-6 w-6"
											>
												<HelpCircleIcon className="h-4 w-4" />
											</Button>
										</CardTitle>
										<CardDescription className="text-sm">
											Configura las coordenadas GPS de la ubicación para validar el fichaje
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-4">
										<div className="space-y-2">
											<Label htmlFor="target-latitude" className="text-sm">
												Latitud
											</Label>
											<Input
												id="target-latitude"
												type="number"
												step="any"
												value={targetLatitude}
												onChange={(e) => setTargetLatitude(e.target.value)}
												placeholder={TARGET_LOCATION.latitude.toString()}
												className="text-base"
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="target-longitude" className="text-sm">
												Longitud
											</Label>
											<Input
												id="target-longitude"
												type="number"
												step="any"
												value={targetLongitude}
												onChange={(e) => setTargetLongitude(e.target.value)}
												placeholder={TARGET_LOCATION.longitude.toString()}
												className="text-base"
											/>
										</div>
									</CardContent>
								</Card>
							</>
						)}
					</div>
					<DialogFooter>
						<Button
							onClick={handleAdminSave}
							disabled={adminLoading || !schedulesLoaded}
							className="w-full"
						>
							{adminLoading ? 'Guardando...' : 'Guardar'}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<CoordinatesHelpDialog open={helpDialogOpen} onOpenChange={setHelpDialogOpen} />
		</>
	);
}
