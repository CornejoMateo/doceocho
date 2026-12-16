import { computeVatAnnualSummary, type VatMonthResult } from '@/utils/iva-calculations';

function month(overrides: Partial<VatMonthResult>): VatMonthResult {
	return {
		month: 1,
		openingBalance: 0,
		outputVat: 0,
		purchasesInputVat: 0,
		expensesInputVat: 0,
		adjustment: 0,
		balance: 0,
		dueDate: null,
		amountDue: 0,
		paid: 0,
		outstanding: 0,
		status: null,
		...overrides,
	};
}

describe('computeVatAnnualSummary', () => {
	it("sums each month's own outstanding instead of totalDue - totalPaid", () => {
		const months = [
			month({ month: 1, amountDue: 100, paid: 200, outstanding: 0 }),
			month({ month: 2, amountDue: 100, paid: 0, outstanding: 100 }),
		];
		expect(computeVatAnnualSummary(months).outstandingAmount).toBe(100);
	});

	it('matches due minus paid in the normal (no overpayment) case', () => {
		const months = [month({ month: 1, amountDue: 100, paid: 40, outstanding: 60 })];
		const summary = computeVatAnnualSummary(months);
		expect(summary.outstandingAmount).toBe(summary.totalAmountDue - summary.totalPaid);
	});
});
