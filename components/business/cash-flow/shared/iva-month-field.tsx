import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

type IvaMonthFieldProps = {
	id: string;
	value: string;
	onChange: (value: string) => void;
	label?: string;
	error?: boolean;
};

export function IvaMonthField({
	id,
	value,
	onChange,
	label = 'Mes de IVA',
	error = false,
}: IvaMonthFieldProps) {
	return (
		<div className="space-y-2">
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				type="month"
				min="2000-01"
				max="2200-12"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				aria-invalid={error}
				required
			/>
			{error && <p className="text-destructive text-xs">Elegí un mes de IVA válido</p>}
		</div>
	);
}
