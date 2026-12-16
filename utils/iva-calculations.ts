import { roundToTwoDecimals } from '@/utils/formats-money';
import { getLocalDate } from '@/utils/format-date';
import { IvaMonthlyRow, IvaSummaryRow } from '@/lib/iva/iva-monthly';

export type VatStatus = 'paid' | 'partial' | 'pending' | 'overdue';

export type VatMonthInput = {
	month: number;
	outputVat: number;
	purchasesInputVat: number;
	expensesInputVat: number;
	adjustment: number;
	openingBalanceJan: number;
	dueDate: string | null;
	paid: number;
};

export type VatMonthResult = {
	month: number;
	openingBalance: number;
	outputVat: number;
	purchasesInputVat: number;
	expensesInputVat: number;
	adjustment: number;
	balance: number; // positive = in your favor, negative = payable
	dueDate: string | null;
	amountDue: number;
	paid: number;
	outstanding: number;
	status: VatStatus | null; // null when the amount due is 0 (nothing to show)
};

// A positive balance (in your favor) carries into next month's opening balance; a negative balance
// (payable) does not — once it's due, next month always starts from 0.
export function computeVatMonthlyTable(
	months: VatMonthInput[],
	today: string = getLocalDate()
): VatMonthResult[] {
	const sorted = [...months].sort((a, b) => a.month - b.month);
	let carry = 0;
	return sorted.map((m) => {
		const openingBalance = m.month === 1 ? m.openingBalanceJan : carry;
		const balance = roundToTwoDecimals(
			openingBalance + m.purchasesInputVat + m.expensesInputVat - m.outputVat + m.adjustment
		);
		const amountDue = Math.max(0, roundToTwoDecimals(-balance));
		const outstanding = roundToTwoDecimals(Math.max(0, amountDue - m.paid));
		carry = balance > 0 ? balance : 0;
		return {
			month: m.month,
			openingBalance,
			outputVat: m.outputVat,
			purchasesInputVat: m.purchasesInputVat,
			expensesInputVat: m.expensesInputVat,
			adjustment: m.adjustment,
			balance,
			dueDate: m.dueDate,
			amountDue,
			paid: m.paid,
			outstanding,
			status: computeStatus(amountDue, m.paid, m.dueDate, today),
		};
	});
}

// Shared row-mapping for building a year's 12-month input array from its raw summary/monthly rows.
export function buildMonthInputs(
	summaryRows: IvaSummaryRow[],
	monthlyRows: IvaMonthlyRow[],
	openingBalanceJan: number
): VatMonthInput[] {
	return Array.from({ length: 12 }, (_, i) => {
		const month = i + 1;
		const summary = summaryRows.find((s) => s.month === month);
		const row = monthlyRows.find((r) => r.month === month);
		return {
			month,
			outputVat: summary?.outputVat ?? 0,
			purchasesInputVat: summary?.purchasesInputVat ?? 0,
			expensesInputVat: summary?.expensesInputVat ?? 0,
			adjustment: row?.correctionAmount ?? 0,
			openingBalanceJan: month === 1 ? openingBalanceJan : 0,
			dueDate: row?.dueDate ?? null,
			paid: row?.paidAmount ?? 0,
		};
	});
}

export type VatYearData = {
	summaryRows: IvaSummaryRow[];
	monthlyRows: IvaMonthlyRow[];
};

// Walks a chain of preceding years (oldest to newest) to find the opening balance a year with no
// saved January inherits. Each year's own January: its saved value (0 included) wins, else the
// carry from the prior year's December (only a positive balance carries). Returns the resulting
// carry out of the last year in the chain (or 0 for an empty chain).
export function computeInheritedOpening(prevYears: VatYearData[]): number {
	let carry = 0;
	for (const { summaryRows, monthlyRows } of prevYears) {
		const savedJanOpening = monthlyRows.find((r) => r.month === 1)?.openingBalance ?? null;
		const openingBalanceJan = savedJanOpening ?? carry;
		const months = computeVatMonthlyTable(
			buildMonthInputs(summaryRows, monthlyRows, openingBalanceJan)
		);
		const decemberBalance = months.find((m) => m.month === 12)?.balance ?? 0;
		carry = decemberBalance > 0 ? decemberBalance : 0;
	}
	return carry;
}

function computeStatus(
	amountDue: number,
	paid: number,
	dueDate: string | null,
	today: string
): VatStatus | null {
	if (amountDue <= 0) return null;
	if (roundToTwoDecimals(amountDue - paid) <= 0) return 'paid';
	if (paid > 0) return 'partial';
	if (dueDate && dueDate < today) return 'overdue';
	return 'pending';
}

export type VatAnnualSummary = {
	totalOutputVat: number;
	totalInputVat: number;
	yearBalance: number;
	totalAmountDue: number;
	totalPaid: number;
	outstandingAmount: number;
	monthsPayable: number;
	monthsInCredit: number;
};

export function computeVatAnnualSummary(months: VatMonthResult[]): VatAnnualSummary {
	const totalOutputVat = roundToTwoDecimals(sum(months, (m) => m.outputVat));
	const totalInputVat = roundToTwoDecimals(
		sum(months, (m) => m.purchasesInputVat + m.expensesInputVat)
	);
	const totalAmountDue = roundToTwoDecimals(sum(months, (m) => m.amountDue));
	const totalPaid = roundToTwoDecimals(sum(months, (m) => m.paid));
	return {
		totalOutputVat,
		totalInputVat,
		// Year balance = total input VAT - total output VAT; excludes opening balance/adjustments.
		yearBalance: roundToTwoDecimals(totalInputVat - totalOutputVat),
		totalAmountDue,
		totalPaid,
		// Sum of each month's own outstanding, not due-minus-paid overall: a month's overpayment can't offset another month's debt.
		outstandingAmount: roundToTwoDecimals(sum(months, (m) => m.outstanding)),
		monthsPayable: months.filter((m) => m.balance < 0).length,
		monthsInCredit: months.filter((m) => m.balance > 0).length,
	};
}

function sum(months: VatMonthResult[], pick: (m: VatMonthResult) => number): number {
	return months.reduce((acc, m) => acc + pick(m), 0);
}
