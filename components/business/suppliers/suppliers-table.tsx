'use client';

import { EditOnly } from '@/components/permissions/edit-scope';

import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Edit, Ban, RotateCcw, Trash2 } from 'lucide-react';
import { AddressLink } from '@/components/ui/address-link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Supplier } from '@/lib/suppliers/suppliers';
import { getSupplierLocations } from '@/lib/suppliers/locations';
import { getSupplierDisplayName, getSupplierSecondaryName } from '@/lib/suppliers/display-name';
import { TwoLineName } from '@/components/ui/two-line-name';
import { isValidEmail, formatCuit, getWhatsappUrl } from '@/lib/suppliers/validation';
import { SUPPLIER_LABELS } from '@/constants/suppliers/suppliers';
import type { SupplierAccountSummary } from '@/lib/suppliers/account-summary';
import { SupplierBalanceBadge } from '@/components/business/suppliers/supplier-balance-badge';

interface SuppliersTableProps {
	suppliers: Supplier[];
	busy: boolean;
	onEdit: (supplier: Supplier) => void;
	onToggleActive: (supplier: Supplier) => void;
	onDelete: (supplier: Supplier) => void;
	onSupplierClick: (supplier: Supplier) => void;
	balances: Map<number, SupplierAccountSummary> | null;
	balancesLoading: boolean;
	balancesError: boolean;
}

// If a cell value is null or empty, we display a dash '-'
const dash = <span className="text-muted-foreground">-</span>;

// Cells render a link inside a clickable row/card; stop the click from also opening the dialog.
function WhatsappCell({ value }: { value: string | null }) {
	if (!value) return dash;
	return (
		<a
			href={getWhatsappUrl(value)}
			target="_blank"
			rel="noopener noreferrer"
			onClick={(e) => e.stopPropagation()}
			className="text-green-600 hover:underline"
		>
			{value}
		</a>
	);
}

function EmailCell({ value }: { value: string | null }) {
	if (!value) return dash;
	if (!isValidEmail(value)) return <span className="break-all">{value}</span>;
	return (
		<a
			href={`mailto:${value}`}
			onClick={(e) => e.stopPropagation()}
			className="hover:underline break-all"
		>
			{value}
		</a>
	);
}

function LocationCell({ supplier }: { supplier: Supplier }) {
	const locations = getSupplierLocations(supplier);
	if (locations.length === 0) return dash;

	const [first, ...rest] = locations;

	return (
		<div className="flex flex-wrap items-center justify-center gap-1">
			{first.address || first.locality ? (
				<AddressLink
					address={first.address}
					locality={first.locality}
					className="text-sm"
					onClick={(e) => e.stopPropagation()}
				/>
			) : (
				dash
			)}
			{rest.length > 0 && (
				<Popover>
					<PopoverTrigger asChild>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="h-6 px-2 text-xs"
							aria-label={`Ver ${rest.length} ubicaciones más`}
							onClick={(e) => e.stopPropagation()}
						>
							+{rest.length}
						</Button>
					</PopoverTrigger>
					<PopoverContent className="w-72" onClick={(e) => e.stopPropagation()}>
						<p className="mb-2 text-sm font-medium">Otras ubicaciones</p>
						<ul className="space-y-3">
							{rest.map((loc, i) => (
								<li key={i} className="text-sm">
									{loc.name && <div className="font-medium">{loc.name}</div>}
									<AddressLink address={loc.address} locality={loc.locality} />
									{loc.province && (
										<div className="text-xs text-muted-foreground">{loc.province}</div>
									)}
								</li>
							))}
						</ul>
					</PopoverContent>
				</Popover>
			)}
		</div>
	);
}

function terms(days: number | null) {
	if (days == null) return null;
	return days === 0 ? 'Contado' : `${days} días`;
}

export function SuppliersTable({
	suppliers,
	busy,
	onEdit,
	onToggleActive,
	onDelete,
	onSupplierClick,
	balances,
	balancesLoading,
	balancesError,
}: SuppliersTableProps) {
	// Ignore keydowns bubbling up from inner buttons/links; only the row/card itself activates.
	const handleRowKeyDown = (e: React.KeyboardEvent, s: Supplier) => {
		if (e.target !== e.currentTarget) return;
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			onSupplierClick(s);
		}
	};

	const actions = (s: Supplier, withLabel: boolean) => {
		const variant = withLabel ? 'outline' : 'ghost';
		const size = withLabel ? 'default' : 'sm';
		const cls = withLabel ? 'flex-1 gap-2' : '';
		const displayName = getSupplierDisplayName(s);
		return (
			<div className="justify-center items-center flex gap-1">
				<EditOnly edit="cash-flow">
					<Button
						variant={variant}
						size={size}
						className={cls}
						aria-label={`Editar ${displayName}`}
						title={`Editar ${displayName}`}
						onClick={(e) => {
							e.stopPropagation();
							onEdit(s);
						}}
						disabled={busy}
					>
						<Edit className="h-4 w-4" />
						{withLabel && 'Editar'}
					</Button>
				</EditOnly>
				<EditOnly edit="cash-flow">
					<Button
						variant={variant}
						size={size}
						className={cls}
						aria-label={`${s.is_active ? 'Desactivar' : 'Activar'} ${displayName}`}
						title={`${s.is_active ? 'Desactivar' : 'Activar'} ${displayName}`}
						onClick={(e) => {
							e.stopPropagation();
							onToggleActive(s);
						}}
						disabled={busy}
					>
						{s.is_active ? <Ban className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
						{withLabel && (s.is_active ? 'Desactivar' : 'Activar')}
					</Button>
				</EditOnly>
				<EditOnly edit="cash-flow">
					<Button
						variant={variant}
						size={size}
						className={`text-destructive ${cls}`}
						aria-label={`Eliminar ${displayName}`}
						title={`Eliminar ${displayName}`}
						onClick={(e) => {
							e.stopPropagation();
							onDelete(s);
						}}
						disabled={busy}
					>
						<Trash2 className="h-4 w-4" />
						{withLabel && 'Eliminar'}
					</Button>
				</EditOnly>
			</div>
		);
	};

	const badge = (s: Supplier) => (
		<Badge variant={s.is_active ? 'default' : 'outline'}>
			{s.is_active ? SUPPLIER_LABELS.active : SUPPLIER_LABELS.inactive}
		</Badge>
	);

	const balanceBadge = (s: Supplier) => (
		<SupplierBalanceBadge
			summary={balances?.get(s.id)}
			loading={balancesLoading}
			error={balancesError}
		/>
	);

	return (
		<>
			<div className="hidden md:block" data-testid="suppliers-desktop">
				<Card className="bg-card border-border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="text-center">Proveedor</TableHead>
								<TableHead className="text-center">CUIT</TableHead>
								<TableHead className="text-center">Rubro</TableHead>
								<TableHead className="text-center">Ubicación</TableHead>
								<TableHead className="text-center">WhatsApp</TableHead>
								<TableHead className="text-center">Email</TableHead>
								<TableHead className="text-center">Cond. de pago</TableHead>
								<TableHead className="text-center">Cuenta corriente</TableHead>
								<TableHead className="text-center">Estado</TableHead>
								<TableHead className="text-center">Acciones</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{suppliers.map((s) => (
								<TableRow
									key={s.id}
									role="button"
									tabIndex={0}
									className={`cursor-pointer ${s.is_active ? '' : 'opacity-60'}`}
									onClick={() => onSupplierClick(s)}
									onKeyDown={(e) => handleRowKeyDown(e, s)}
								>
									<TableCell>
										<TwoLineName
											primary={getSupplierDisplayName(s)}
											secondary={getSupplierSecondaryName(s)}
											className="text-center"
										/>
									</TableCell>
									<TableCell className="text-center">
										{s.tax_id ? formatCuit(s.tax_id) : dash}
									</TableCell>
									<TableCell className="text-center">{s.category ?? dash}</TableCell>
									<TableCell className="text-center">
										<LocationCell supplier={s} />
									</TableCell>
									<TableCell className="text-center">
										<WhatsappCell value={s.whatsapp} />
									</TableCell>
									<TableCell className="text-center">
										<EmailCell value={s.email} />
									</TableCell>
									<TableCell className="text-center">
										{terms(s.payment_terms_days) ?? dash}
									</TableCell>
									<TableCell className="text-center">{balanceBadge(s)}</TableCell>
									<TableCell className="text-center">{badge(s)}</TableCell>
									<TableCell className="text-center">
										<div className="flex justify-center gap-1">{actions(s, false)}</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</Card>
			</div>

			<div className="md:hidden space-y-3" data-testid="suppliers-mobile">
				{suppliers.map((s) => (
					<Card
						key={s.id}
						role="button"
						tabIndex={0}
						className={`cursor-pointer bg-card border-border p-4 space-y-3 ${s.is_active ? '' : 'opacity-60 bg-muted'}`}
						onClick={() => onSupplierClick(s)}
						onKeyDown={(e) => handleRowKeyDown(e, s)}
					>
						<div className="flex items-start justify-between gap-2">
							<TwoLineName
								primary={getSupplierDisplayName(s)}
								secondary={getSupplierSecondaryName(s)}
							/>
							{badge(s)}
						</div>
						<dl className="space-y-1 text-sm">
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">CUIT</dt>
								<dd>{s.tax_id ? formatCuit(s.tax_id) : dash}</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">Rubro</dt>
								<dd>{s.category ?? dash}</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">Ubicación</dt>
								<dd className="text-center">
									<LocationCell supplier={s} />
								</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">WhatsApp</dt>
								<dd>
									<WhatsappCell value={s.whatsapp} />
								</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">Email</dt>
								<dd>
									<EmailCell value={s.email} />
								</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">Cond. de pago</dt>
								<dd>{terms(s.payment_terms_days) ?? dash}</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted-foreground">Cuenta corriente</dt>
								<dd>{balanceBadge(s)}</dd>
							</div>
						</dl>
						<div className="flex gap-2 pt-1">{actions(s, true)}</div>
					</Card>
				))}
			</div>
		</>
	);
}
