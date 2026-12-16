import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

type IvaMonthFieldProps = {
	id: string;
	value: string;
	onChange: (value: string) => void;
	label?: string;
};

export function IvaMonthField({ id, value, onChange, label = 'Mes de IVA' }: IvaMonthFieldProps) {
	return (
		<div className="space-y-2">
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				type="month"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				required
			/>
		</div>
	);
}
