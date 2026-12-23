import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { MONTHS } from '@/constants/attendance/settlements';
import { User } from '@/lib/users/users';

const currentYear = new Date().getFullYear();
export const years = Array.from({ length: 5 }, (_, i) => (currentYear - i).toString());

interface PeriodFiltersProps {
	users: User[];
	selectedUserId: string;
	year: string;
	month: string;
	disabled: boolean;
	onUserChange: (value: string) => void;
	onYearChange: (value: string) => void;
	onMonthChange: (value: string) => void;
}

export function PeriodFilters({
	users,
	selectedUserId,
	year,
	month,
	disabled,
	onUserChange,
	onYearChange,
	onMonthChange,
}: PeriodFiltersProps) {
	return (
		<>
			<div className="space-y-2">
				<Label htmlFor="user-select">Empleado</Label>
				<Select value={selectedUserId} onValueChange={onUserChange} disabled={disabled}>
					<SelectTrigger id="user-select">
						<SelectValue placeholder="Selecciona empleado" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">Todos los empleados</SelectItem>
						{users
							.filter((user) => user.role !== 'QR')
							.map((user) => (
								<SelectItem key={user.uid_user} value={user.uid_user}>
									{user.name && user.last_name ? `${user.name} ${user.last_name}` : user.username}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
			</div>
			<div className="grid grid-cols-2 gap-4">
				<div className="space-y-2">
					<Label htmlFor="year">Año</Label>
					<Select value={year} onValueChange={onYearChange} disabled={disabled}>
						<SelectTrigger id="year">
							<SelectValue placeholder="Selecciona año" />
						</SelectTrigger>
						<SelectContent>
							{years.map((y) => (
								<SelectItem key={y} value={y}>
									{y}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="space-y-2">
					<Label htmlFor="month">Mes</Label>
					<Select value={month} onValueChange={onMonthChange} disabled={disabled}>
						<SelectTrigger id="month">
							<SelectValue placeholder="Selecciona mes" />
						</SelectTrigger>
						<SelectContent>
							{MONTHS.map((m) => (
								<SelectItem key={m.value} value={m.value}>
									{m.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>
		</>
	);
}
