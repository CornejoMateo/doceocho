import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { formatNumber } from '@/utils/formats-money';

interface RatesInputsProps {
	hourlyRate: string | null;
	rate50: string | null;
	rate100: string | null;
	loadingRates: boolean;
	onHourlyRateChange: (value: string) => void;
	onRate50Change: (value: string) => void;
	onRate100Change: (value: string) => void;
}

export function RatesInputs({
	hourlyRate,
	rate50,
	rate100,
	loadingRates,
	onHourlyRateChange,
	onRate50Change,
	onRate100Change,
}: RatesInputsProps) {
	return (
		<div className="grid grid-cols-3 gap-3">
			<div className="space-y-2">
				<Label htmlFor="hourly-rate">Pago por hora</Label>
				<div className="relative">
					<Input
						id="hourly-rate"
						type="text"
						value={hourlyRate !== null ? hourlyRate : ''}
						onChange={(e) => onHourlyRateChange(formatNumber(e.target.value))}
						disabled={loadingRates}
						className="pr-10"
					/>
					{loadingRates && (
						<Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
					)}
				</div>
			</div>
			<div className="space-y-2">
				<Label htmlFor="rate-50">Pago por hora al 50%</Label>
				<div className="relative">
					<Input
						id="rate-50"
						type="text"
						value={rate50 !== null ? rate50 : ''}
						onChange={(e) => onRate50Change(formatNumber(e.target.value))}
						disabled={loadingRates}
						className="pr-10"
					/>
					{loadingRates && (
						<Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
					)}
				</div>
			</div>
			<div className="space-y-2">
				<Label htmlFor="rate-100">Pago por hora al 100%</Label>
				<div className="relative">
					<Input
						id="rate-100"
						type="text"
						value={rate100 !== null ? rate100 : ''}
						onChange={(e) => onRate100Change(formatNumber(e.target.value))}
						disabled={loadingRates}
						className="pr-10"
					/>
					{loadingRates && (
						<Spinner className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
					)}
				</div>
			</div>
		</div>
	);
}
