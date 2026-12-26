'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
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
	type AttendanceShiftType,
} from '@/lib/attendance/attendance-schedules';
import { suggestOvertimeRates } from '@/lib/attendance/attendance-hours';
import {
	DAY_GROUPS,
	SHIFT_LISTS,
	emptySchedulesState,
	groupScheduleRows,
	validateScheduleForm,
	buildScheduleRows,
	type SchedulesState,
} from '@/helpers/attendance/schedule-form';
import {
	DEFAULT_RADIUS_METERS,
	DEFAULT_PRICE_HOUR,
	DEFAULT_PRICE_HOUR_50,
	DEFAULT_PRICE_HOUR_100,
	TARGET_LOCATION,
} from '@/constants/attendance/attendance';
import { toast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import { CoordinatesHelpDialog } from './coordinates-help-dialog';
import { HelpCircleIcon, ChevronDown, ChevronRight } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { formatCurrencyWithoutSymbol, formatNumber, parseArsToNumber } from '@/utils/formats-money';

interface AttendanceSettingsProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

// Days without configured tramos default entirely to al 100% (domingo/feriado today).
const ALL_100_HELP_DAYS: AttendanceDayGroup[] = ['sunday', 'holiday'];

export function AttendanceSettings({ open, onOpenChange }: AttendanceSettingsProps) {
	const [adminSquareMeters, setAdminSquareMeters] = useState<string>(
		DEFAULT_RADIUS_METERS.toString()
	);
	const [priceHour, setPriceHour] = useState<string>(DEFAULT_PRICE_HOUR.toString());
	const [priceHour50, setPriceHour50] = useState<string>(DEFAULT_PRICE_HOUR_50.toString());
	const [priceHour100, setPriceHour100] = useState<string>(DEFAULT_PRICE_HOUR_100.toString());
	const [targetLatitude, setTargetLatitude] = useState<string>(TARGET_LOCATION.latitude.toString());
	const [targetLongitude, setTargetLongitude] = useState<string>(
		TARGET_LOCATION.longitude.toString()
	);
	const [adminLoading, setAdminLoading] = useState(false);
	const [loadingSettings, setLoadingSettings] = useState(false);
	const [loadError, setLoadError] = useState(false);
	const [schedulesLoaded, setSchedulesLoaded] = useState(false);
	const [helpDialogOpen, setHelpDialogOpen] = useState(false);
	const [schedules, setSchedules] = useState<SchedulesState>(emptySchedulesState());
	const [openDays, setOpenDays] = useState<Record<AttendanceDayGroup, boolean>>({
		weekdays: true,
		saturday: false,
		sunday: false,
		holiday: false,
	});

	const toggleDay = (group: AttendanceDayGroup) => {
		setOpenDays((prev) => ({ ...prev, [group]: !prev[group] }));
	};

	const addShift = (group: AttendanceDayGroup, shiftType: AttendanceShiftType) => {
		setSchedules((prev) => ({
			...prev,
			[group]: {
				...prev[group],
				[shiftType]: [...prev[group][shiftType], { check_in_time: '', check_out_time: '' }],
			},
		}));
	};

	const removeShift = (
		group: AttendanceDayGroup,
		shiftType: AttendanceShiftType,
		index: number
	) => {
		setSchedules((prev) => ({
			...prev,
			[group]: {
				...prev[group],
				[shiftType]: prev[group][shiftType].filter((_, i) => i !== index),
			},
		}));
	};

	const updateShift = (
		group: AttendanceDayGroup,
		shiftType: AttendanceShiftType,
		index: number,
		field: 'check_in_time' | 'check_out_time',
		value: string
	) => {
		setSchedules((prev) => ({
			...prev,
			[group]: {
				...prev[group],
				[shiftType]: prev[group][shiftType].map((row, i) =>
					i === index ? { ...row, [field]: value } : row
				),
			},
		}));
	};

	const handlePriceHourChange = (value: string) => {
		setPriceHour(formatNumber(value));
	};

	const handlePriceHour50Change = (value: string) => {
		setPriceHour50(formatNumber(value));
	};

	const handlePriceHour100Change = (value: string) => {
		setPriceHour100(formatNumber(value));
	};

	// Normal price must be a valid number > 0 to derive al-50/al-100 from it.
	const priceHourNumericValue = parseArsToNumber(priceHour);
	const canSuggestRates = priceHourNumericValue > 0;

	const handleSuggestPriceHour50 = () => {
		if (!canSuggestRates) return;
		const { rate50 } = suggestOvertimeRates(priceHourNumericValue);
		setPriceHour50(formatCurrencyWithoutSymbol(rate50));
	};

	const handleSuggestPriceHour100 = () => {
		if (!canSuggestRates) return;
		const { rate100 } = suggestOvertimeRates(priceHourNumericValue);
		setPriceHour100(formatCurrencyWithoutSymbol(rate100));
	};

	// Guards against a stale load (from a closed/reopened dialog) overwriting a newer load or edits.
	const loadRequestIdRef = useRef(0);

	const loadSettings = useCallback(async () => {
		const requestId = ++loadRequestIdRef.current;
		setLoadingSettings(true);
		setSchedulesLoaded(false);
		try {
			const [
				{ data: settings, error: settingsError },
				{ data: scheduleRows, error: schedulesError },
			] = await Promise.all([getAttendanceSettings(), getSchedules()]);

			if (requestId !== loadRequestIdRef.current) return;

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

			const hasPriceHour = settings?.price_hour !== null && settings?.price_hour !== undefined;
			const priceHourValue = hasPriceHour ? (settings!.price_hour as number) : DEFAULT_PRICE_HOUR;
			setPriceHour(
				hasPriceHour ? formatCurrencyWithoutSymbol(priceHourValue) : DEFAULT_PRICE_HOUR.toString()
			);

			const hasPriceHour50 =
				settings?.price_hour_50 !== null && settings?.price_hour_50 !== undefined;
			const hasPriceHour100 =
				settings?.price_hour_100 !== null && settings?.price_hour_100 !== undefined;
			const suggested = suggestOvertimeRates(priceHourValue);

			setPriceHour50(
				hasPriceHour50
					? formatCurrencyWithoutSymbol(settings!.price_hour_50 as number)
					: formatCurrencyWithoutSymbol(suggested.rate50)
			);

			setPriceHour100(
				hasPriceHour100
					? formatCurrencyWithoutSymbol(settings!.price_hour_100 as number)
					: formatCurrencyWithoutSymbol(suggested.rate100)
			);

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

			setSchedules(groupScheduleRows(scheduleRows ?? []));
			setSchedulesLoaded(true);
		} finally {
			if (requestId === loadRequestIdRef.current) {
				setLoadingSettings(false);
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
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
		const priceHour50Value = parseArsToNumber(priceHour50);
		const priceHour100Value = parseArsToNumber(priceHour100);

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

		if (isNaN(priceHour50Value) || priceHour50Value < 0) {
			toast({
				title: 'Error',
				description: 'El precio por hora al 50% debe ser un valor válido',
				variant: 'destructive',
			});
			return;
		}

		if (isNaN(priceHour100Value) || priceHour100Value < 0) {
			toast({
				title: 'Error',
				description: 'El precio por hora al 100% debe ser un valor válido',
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

		const scheduleError = validateScheduleForm(schedules);
		if (scheduleError) {
			toast({ title: 'Error', description: scheduleError, variant: 'destructive' });
			return;
		}
		const scheduleRows = buildScheduleRows(schedules);

		setAdminLoading(true);
		try {
			const { error } = await updateAttendanceSettings({
				square_meters: radiusValue,
				price_hour: priceHourValue,
				price_hour_50: priceHour50Value,
				price_hour_100: priceHour100Value,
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

			const { error: scheduleSaveError } = await replaceSchedules(scheduleRows);

			if (scheduleSaveError) {
				toast({
					title: 'Error',
					description: translateError(scheduleSaveError) || 'No se pudo guardar el horario laboral',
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
			loadRequestIdRef.current++; // invalidate any load still in flight
			setSchedulesLoaded(false);
		}
	}, [open, loadSettings]);

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent className="sm:max-w-[520px] max-h-[85vh] flex flex-col">
					<DialogHeader>
						<DialogTitle>Configuración de Asistencia</DialogTitle>
						<DialogDescription>
							Configura los parámetros del sistema de asistencia
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-4 py-2 overflow-y-auto flex-1 min-h-0">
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
											Turnos de ingreso y salida por tipo de día
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-2">
										{DAY_GROUPS.map((group) => (
											<div key={group.key} className="rounded-md border">
												<button
													type="button"
													onClick={() => toggleDay(group.key)}
													aria-expanded={openDays[group.key]}
													className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm font-medium"
												>
													<span>{group.label}</span>
													{openDays[group.key] ? (
														<ChevronDown className="h-4 w-4" />
													) : (
														<ChevronRight className="h-4 w-4" />
													)}
												</button>
												{openDays[group.key] && (
													<div className="space-y-3 px-3 pb-3 max-h-64 overflow-y-auto">
														{group.key === 'holiday' && (
															<p className="text-xs text-muted-foreground">
																Se aplica a los días marcados como feriado al liquidar. Los feriados
																nacionales se cargan automáticamente ahí y se pueden editar en ese
																momento.
															</p>
														)}
														{ALL_100_HELP_DAYS.includes(group.key) && (
															<p className="text-xs text-muted-foreground">
																Sin tramos, todo el día cuenta al 100% (salvo que no haya ningún
																horario cargado en ningún día, ahí cuenta como normal)
															</p>
														)}
														{SHIFT_LISTS.map((list) => (
															<div key={list.key} className="space-y-2">
																<Label className="text-sm">{list.label}</Label>
																{schedules[group.key][list.key].map((row, index) => (
																	<div key={index} className="flex items-center gap-2">
																		<Input
																			type="time"
																			aria-label={`${group.label} ${list.label} ingreso ${index + 1}`}
																			value={row.check_in_time}
																			onChange={(e) =>
																				updateShift(
																					group.key,
																					list.key,
																					index,
																					'check_in_time',
																					e.target.value
																				)
																			}
																			className="text-base"
																		/>
																		<Input
																			type="time"
																			aria-label={`${group.label} ${list.label} salida ${index + 1}`}
																			value={row.check_out_time}
																			onChange={(e) =>
																				updateShift(
																					group.key,
																					list.key,
																					index,
																					'check_out_time',
																					e.target.value
																				)
																			}
																			className="text-base"
																		/>
																		<Button
																			variant="ghost"
																			size="sm"
																			type="button"
																			onClick={() => removeShift(group.key, list.key, index)}
																		>
																			Quitar
																		</Button>
																	</div>
																))}
																<Button
																	variant="outline"
																	size="sm"
																	type="button"
																	onClick={() => addShift(group.key, list.key)}
																>
																	Agregar turno
																</Button>
															</div>
														))}
														<p className="text-xs text-muted-foreground">
															Resto del día: al 100% (salvo que no haya ningún horario cargado en
															ningún día, ahí cuenta como normal)
														</p>
													</div>
												)}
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
												Pago por hora
											</Label>
											<Input
												id="price-hour"
												type="text"
												value={priceHour}
												onChange={(e) => handlePriceHourChange(e.target.value)}
												placeholder={DEFAULT_PRICE_HOUR.toString()}
												className="text-base"
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="price-hour-50" className="text-sm">
												Pago por hora al 50%
											</Label>
											<div className="flex items-center gap-2">
												<Input
													id="price-hour-50"
													type="text"
													value={priceHour50}
													onChange={(e) => handlePriceHour50Change(e.target.value)}
													placeholder={DEFAULT_PRICE_HOUR_50.toString()}
													className="text-base"
												/>
												<Button
													variant="outline"
													size="sm"
													type="button"
													onClick={handleSuggestPriceHour50}
													disabled={!canSuggestRates}
													aria-label="Actualizar pago por hora al 50%"
												>
													Actualizar
												</Button>
											</div>
											<p className="text-xs text-muted-foreground">Sugerida: ×1,5</p>
										</div>
										<div className="space-y-2">
											<Label htmlFor="price-hour-100" className="text-sm">
												Pago por hora al 100%
											</Label>
											<div className="flex items-center gap-2">
												<Input
													id="price-hour-100"
													type="text"
													value={priceHour100}
													onChange={(e) => handlePriceHour100Change(e.target.value)}
													placeholder={DEFAULT_PRICE_HOUR_100.toString()}
													className="text-base"
												/>
												<Button
													variant="outline"
													size="sm"
													type="button"
													onClick={handleSuggestPriceHour100}
													disabled={!canSuggestRates}
													aria-label="Actualizar pago por hora al 100%"
												>
													Actualizar
												</Button>
											</div>
											<p className="text-xs text-muted-foreground">Sugerida: ×2</p>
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
