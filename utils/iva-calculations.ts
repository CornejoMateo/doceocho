import { roundToTwoDecimals } from '@/utils/formats-money';
import { getLocalDate } from '@/utils/format-date';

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
