import * as React from 'react';
import { getClientDisplayName, getClientSecondaryName } from '@/lib/clients/display-name';
import { getSupplierDisplayName, getSupplierSecondaryName } from '@/lib/suppliers/display-name';
import { getArchitectDisplayName, getArchitectSecondaryName } from '@/lib/architects/display-name';
import type { ClientNameFields } from '@/lib/clients/display-name';
import type { SupplierNameFields } from '@/lib/suppliers/display-name';
import type { ArchitectNameFields } from '@/lib/architects/display-name';

interface TwoLineNameProps extends React.HTMLAttributes<HTMLDivElement> {
	primary: string;
	secondary?: string | null;
}

// Single shared two-line display: primary (bold) + secondary (muted, text-sm) below, or one line when no secondary.
// Spreads ...rest onto the root div so it also works as a Radix `asChild` target (e.g. inside DialogTitle).
export function TwoLineName({ primary, secondary, className, ...rest }: TwoLineNameProps) {
	return (
		<div className={className} {...rest}>
			{/* overflow-hidden + text-overflow:inherit let each line show "..." when the wrapper truncates
			    (white-space is inherited from it too), without forcing nowrap when the wrapper doesn't. */}
			{/* No color here: inherits from the wrapper so callers (e.g. overdue red) still apply. */}
			<div className="font-semibold overflow-hidden [text-overflow:inherit]">{primary}</div>
			{secondary && (
				<div className="text-sm text-muted-foreground overflow-hidden [text-overflow:inherit]">
					{secondary}
				</div>
			)}
		</div>
	);
}

// Convenience wrapper for call sites that still hold the raw client fields.
export function ClientDisplay({ className, ...client }: ClientNameFields & { className?: string }) {
	return (
		<TwoLineName
			primary={getClientDisplayName(client)}
			secondary={getClientSecondaryName(client)}
			className={className}
		/>
	);
}

// Convenience wrapper for call sites that still hold the raw supplier fields.
export function SupplierDisplay({
	className,
	...supplier
}: SupplierNameFields & { className?: string }) {
	return (
		<TwoLineName
			primary={getSupplierDisplayName(supplier)}
			secondary={getSupplierSecondaryName(supplier)}
			className={className}
		/>
	);
}

// Convenience wrapper for call sites that still hold the raw architect fields.
export function ArchitectDisplay({
	className,
	...architect
}: ArchitectNameFields & { className?: string }) {
	return (
		<TwoLineName
			primary={getArchitectDisplayName(architect)}
			secondary={getArchitectSecondaryName(architect)}
			className={className}
		/>
	);
}
