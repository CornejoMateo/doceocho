'use client';

import { useEffect, useState } from 'react';
import {
	CollectionPaymentEntry,
	useCollectionPaymentTab,
} from '@/hooks/collection-payment/use-collection-payment-tab';
import { CollectionPaymentFilters } from '@/components/business/cash-flow/collections-payments/collection-payment-filters';
import { CollectionPaymentSummary } from '@/components/business/cash-flow/collections-payments/collection-payment-summary';
import { CollectionPaymentMonthlyGrid } from '@/components/business/cash-flow/collections-payments/collection-payment-monthly-grid';
import { CollectionPaymentByMethod } from '@/components/business/cash-flow/collections-payments/collection-payment-by-method';
import { CollectionPaymentList } from '@/components/business/cash-flow/collections-payments/collection-payment-list';
import { CollectionPaymentFormDialog } from '@/components/business/cash-flow/collections-payments/collection-payment-form-dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { formatCurrency } from '@/utils/formats-money';
import { formatDateOnly } from '@/utils/format-date';
import {
	EntityAttachmentsDialog,
	type EntityAttachmentsSummaryRow,
} from '@/components/business/shared/attachments/entity-attachments-dialog';

type CollectionPaymentTabProps = {
	state: ReturnType<typeof useCollectionPaymentTab>;
	entityLabel: string;
	partyLabel: string;
	addLabel: string;
	emptyLabel: string;
	monthlyGridTitle: string;
	categoriesConfig: React.ReactNode;
	attachmentsKind?: 'payment';
	exportFilenameBase?: string;
	onDownloadDocument?: (entry: CollectionPaymentEntry) => void;
	downloadLabel?: string;
	canDownloadDocument?: (entry: CollectionPaymentEntry) => boolean;
};

// Generic orchestrator shared by Collections and Payments
export function CollectionPaymentTab({
	state,
	entityLabel,
	partyLabel,
	addLabel,
	emptyLabel,
	monthlyGridTitle,
	categoriesConfig,
	attachmentsKind,
	exportFilenameBase = 'export',
	onDownloadDocument,
	downloadLabel,
	canDownloadDocument,
}: CollectionPaymentTabProps) {
	const [entryForDetailsId, setEntryForDetailsId] = useState<number | null>(null);
	const entryForDetails =
		entryForDetailsId != null
			? (state.entries.find((entry) => entry.id === entryForDetailsId) ?? null)
			: null;

	// If a refetch removes the entry (e.g. deleted elsewhere), close the dialog instead of showing
	// an empty one: `open` below already turns false the same render since it depends on entryForDetails.
	useEffect(() => {
		if (entryForDetailsId != null && entryForDetails == null) setEntryForDetailsId(null);
	}, [entryForDetailsId, entryForDetails]);

	const [deleteFromDetail, setDeleteFromDetail] = useState(false);
	useEffect(() => {
		if (!state.entryToDelete) setDeleteFromDetail(false);
	}, [state.entryToDelete]);

	const handleAskDelete = (entry: CollectionPaymentEntry) => {
		setDeleteFromDetail(false);
		state.setEntryToDelete(entry);
	};

	const handleCancelDelete = (open: boolean) => {
		if (!open && !state.deleting) {
			state.setEntryToDelete(null);
			setDeleteFromDetail(false);
		}
	};

	const deleteDescription = state.entryToDelete
		? state.hideParty
			? `Se eliminará el ${entityLabel} por ${formatCurrency(state.entryToDelete.amount)}. Esta acción no se puede deshacer.`
			: `Se eliminará el ${entityLabel} de ${
					state.entryToDelete.party_name
						? state.entryToDelete.party_secondary_name
							? `${state.entryToDelete.party_name} (${state.entryToDelete.party_secondary_name})`
							: state.entryToDelete.party_name
						: `sin ${partyLabel.toLowerCase()} asignado`
				} por ${formatCurrency(state.entryToDelete.amount)}. Esta acción no se puede deshacer.`
		: '';

	const detailsSummary: EntityAttachmentsSummaryRow[] = entryForDetails
		? [
				{ label: 'Fecha', value: formatDateOnly(entryForDetails.date) },
				{ label: 'N° de comprobante', value: entryForDetails.receipt_number || '-' },
				{ label: 'Obra', value: entryForDetails.work_name || '-' },
				{ label: 'Categoría', value: entryForDetails.category_name || '-' },
				{ label: 'Detalle', value: entryForDetails.description || '-' },
				{ label: 'Monto', value: formatCurrency(entryForDetails.amount) },
				{ label: 'Medio de pago', value: entryForDetails.payment_method_name || '-' },
				{ label: 'Cuenta bancaria', value: entryForDetails.bank_account_name || '-' },
				...(entryForDetails.expense_id && entryForDetails.expense_label
					? [{ label: state.expenseLinkLabel, value: entryForDetails.expense_label }]
					: []),
			]
		: [];

	return (
		<div className="space-y-4 min-w-0">
			<div className="flex flex-wrap items-center justify-end gap-3">
				<Select value={String(state.year)} onValueChange={(v) => state.setYear(Number(v))}>
					<SelectTrigger className="w-28" aria-label="Año">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{state.yearOptions.map((option) => (
							<SelectItem key={option} value={String(option)}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{categoriesConfig}
			</div>

			<div className="grid gap-6 lg:grid-cols-3">
				<div className="lg:col-span-2 min-w-0 space-y-4">
					<CollectionPaymentFilters
						addLabel={addLabel}
						onAdd={state.handleAdd}
						partyLabel={partyLabel}
						hideParty={state.hideParty}
						exportRows={state.visibleEntries}
						exportFilenameBase={exportFilenameBase}
						canExport={state.canExport}
						dateFrom={state.dateFrom}
						onDateFromChange={state.setDateFrom}
						dateTo={state.dateTo}
						onDateToChange={state.setDateTo}
						workId={state.filterWorkId}
						onWorkIdChange={state.setFilterWorkId}
						works={state.works}
						partyId={state.filterPartyId}
						onPartyIdChange={state.setFilterPartyId}
						parties={state.parties}
						categoryId={state.filterCategoryId}
						onCategoryIdChange={state.setFilterCategoryId}
						categories={state.categories}
						paymentMethodId={state.filterPaymentMethodId}
						onPaymentMethodIdChange={state.setFilterPaymentMethodId}
						paymentMethods={state.paymentMethods}
						search={state.search}
						onSearchChange={state.setSearch}
						onClear={state.clearFilters}
						activeFilterCount={state.activeFilterCount}
						filterDialogOpen={state.filterDialogOpen}
						onFilterDialogOpenChange={state.setFilterDialogOpen}
					/>

					<CollectionPaymentList
						entries={state.visibleEntries}
						loading={state.loadingList}
						partyLabel={partyLabel}
						hideParty={state.hideParty}
						emptyLabel={emptyLabel}
						onEdit={state.handleEdit}
						onAskDelete={handleAskDelete}
						onRowClick={(entry) => setEntryForDetailsId(entry.id)}
						onDownloadDocument={onDownloadDocument}
						downloadLabel={downloadLabel}
						canDownloadDocument={canDownloadDocument}
						pageResetKey={[
							state.year,
							state.dateFrom,
							state.dateTo,
							state.filterWorkId,
							state.filterPartyId,
							state.filterCategoryId,
							state.filterPaymentMethodId,
							state.search,
						].join('|')}
					/>
				</div>

				<div className="lg:col-span-1 min-w-0 space-y-4">
					<CollectionPaymentSummary
						total={state.summary.total}
						count={state.summary.count}
						average={state.summary.average}
						max={state.summary.max}
					/>
					<CollectionPaymentMonthlyGrid entries={state.visibleEntries} title={monthlyGridTitle} />
					<CollectionPaymentByMethod
						entries={state.visibleEntries}
						paymentMethods={state.paymentMethods}
					/>
				</div>
			</div>

			<CollectionPaymentFormDialog
				open={state.isFormOpen}
				onOpenChange={state.handleFormOpenChange}
				editingEntry={state.editingEntry}
				entityLabel={entityLabel}
				partyLabel={partyLabel}
				categories={state.categories}
				activeCategories={state.activeCategories}
				works={state.works}
				parties={state.parties}
				paymentMethods={state.paymentMethods}
				activePaymentMethods={state.activePaymentMethods}
				bankAccounts={state.bankAccounts}
				activeBankAccounts={state.activeBankAccounts}
				date={state.date}
				setDate={state.setDate}
				receiptNumber={state.receiptNumber}
				setReceiptNumber={state.setReceiptNumber}
				workId={state.workId}
				setWorkId={state.setWorkId}
				partyId={state.partyId}
				setPartyId={state.setPartyId}
				categoryId={state.categoryId}
				setCategoryId={state.setCategoryId}
				categoryOtherName={state.categoryOtherName}
				setCategoryOtherName={state.setCategoryOtherName}
				description={state.description}
				setDescription={state.setDescription}
				amount={state.amount}
				setAmount={state.setAmount}
				paymentMethodId={state.paymentMethodId}
				setPaymentMethodId={state.setPaymentMethodId}
				paymentMethodOptional={state.paymentMethodOptional}
				bankAccountId={state.bankAccountId}
				setBankAccountId={state.setBankAccountId}
				saving={state.saving}
				onSubmit={state.handleSubmit}
				errors={state.errors}
				partyOptional={state.partyOptional}
				hideParty={state.hideParty}
				linkedLabel={state.linkedLabel}
				purchaseId={state.purchaseId}
				setPurchaseId={state.setPurchaseId}
				purchases={state.purchases}
				purchasesLoading={state.purchasesLoading}
				descriptionMaxLength={state.descriptionMaxLength}
				supportsExpenseLink={state.supportsExpenseLink}
				expenseLinkLabel={state.expenseLinkLabel}
				expenseId={state.expenseId}
				setExpenseId={state.setExpenseId}
				expenseOptions={state.expenseOptions}
				expenseOptionsLoading={state.expenseOptionsLoading}
				expenseRemaining={state.expenseRemaining}
				expenseRemainingLoading={state.expenseRemainingLoading}
				expenseRemainingError={state.expenseRemainingError}
				onRetryExpenseRemaining={state.retryExpenseRemaining}
				attachmentsKind={attachmentsKind}
				stagedFiles={state.stagedFiles}
				onStagedFilesChange={state.setStagedFiles}
				onWorkCreated={state.handleWorkCreated}
			/>

			<ConfirmDialog
				open={!!state.entryToDelete && !deleteFromDetail}
				onOpenChange={handleCancelDelete}
				title={`¿Eliminar ${entityLabel}?`}
				description={deleteDescription}
				confirmText="Eliminar"
				loadingText="Eliminando..."
				isLoading={state.deleting}
				onConfirm={state.confirmDelete}
			/>

			<EntityAttachmentsDialog
				open={!!entryForDetails}
				onOpenChange={(open) => {
					if (!open) setEntryForDetailsId(null);
				}}
				kind={attachmentsKind}
				entityId={entryForDetails?.id ?? null}
				title={`Detalle del ${entityLabel}`}
				summary={detailsSummary}
				onEdit={
					entryForDetails
						? () => {
								setEntryForDetailsId(null);
								state.handleEdit(entryForDetails);
							}
						: undefined
				}
				onDeleteClick={
					entryForDetails
						? () => {
								setDeleteFromDetail(true);
								state.setEntryToDelete(entryForDetails);
							}
						: undefined
				}
				onDownloadDocument={
					entryForDetails &&
					onDownloadDocument &&
					(!canDownloadDocument || canDownloadDocument(entryForDetails))
						? () => onDownloadDocument(entryForDetails)
						: undefined
				}
				downloadLabel={downloadLabel}
				deleteConfirm={
					entryForDetails
						? {
								open: !!state.entryToDelete && deleteFromDetail,
								title: `¿Eliminar ${entityLabel}?`,
								description: deleteDescription,
								confirmText: 'Eliminar',
								loadingText: 'Eliminando...',
								isLoading: state.deleting,
								onConfirm: state.confirmDelete,
								onOpenChange: handleCancelDelete,
							}
						: undefined
				}
			/>
		</div>
	);
}
