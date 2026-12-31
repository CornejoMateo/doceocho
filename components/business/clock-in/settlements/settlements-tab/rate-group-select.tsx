import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import type { AttendanceRateGroup } from '@/lib/attendance/attendance-rate-groups';

interface RateGroupSelectProps {
	id: string;
	label: string;
	groups: AttendanceRateGroup[];
	value: string;
	onChange: (groupId: string) => void;
	disabled?: boolean;
}

// Reused for both the top apply-to-all group selector and each employee's own group select.
export function RateGroupSelect({
	id,
	label,
	groups,
	value,
	onChange,
	disabled,
}: RateGroupSelectProps) {
	return (
		<div className="space-y-2">
			<Label htmlFor={id}>{label}</Label>
			<Select value={value} onValueChange={onChange} disabled={disabled || groups.length === 0}>
				<SelectTrigger id={id}>
					<SelectValue placeholder="Seleccioná un grupo" />
				</SelectTrigger>
				<SelectContent>
					{groups.map((group) => (
						<SelectItem key={group.id} value={group.id.toString()}>
							{group.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}
