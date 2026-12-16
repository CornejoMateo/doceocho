import {
	buildMonthInputs,
	computeInheritedOpening,
	computeVatAnnualSummary,
	computeVatMonthlyTable,
	type VatMonthResult,
	type VatYearData,
} from '@/utils/iva-calculations';
import type { IvaMonthlyRow, IvaSummaryRow } from '@/lib/iva/iva-monthly';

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

function summaryRow(overrides: Partial<IvaSummaryRow>): IvaSummaryRow {
	return { month: 1, outputVat: 0, purchasesInputVat: 0, expensesInputVat: 0, ...overrides };
}

function monthlyRow(overrides: Partial<IvaMonthlyRow>): IvaMonthlyRow {
	return {
		id: 1,
		year: 2024,
		month: 1,
		openingBalance: null,
		correctionAmount: 0,
		dueDate: null,
		paidAmount: 0,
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

describe('computeInheritedOpening', () => {
	it('carries a December credit through a year with no activity or openings', () => {
		const chain: VatYearData[] = [
			{ summaryRows: [summaryRow({ month: 12, purchasesInputVat: 100 })], monthlyRows: [] },
			{ summaryRows: [], monthlyRows: [] },
		];
		expect(computeInheritedOpening(chain)).toBe(100);
	});

	it('a saved January opening of 0 breaks the carry', () => {
		const chain: VatYearData[] = [
			{ summaryRows: [summaryRow({ month: 12, purchasesInputVat: 100 })], monthlyRows: [] },
			{ summaryRows: [], monthlyRows: [monthlyRow({ month: 1, openingBalance: 0 })] },
		];
		expect(computeInheritedOpening(chain)).toBe(0);
	});

	it('a saved January opening is honored over the prior carry', () => {
		const chain: VatYearData[] = [
			{ summaryRows: [summaryRow({ month: 12, purchasesInputVat: 50 })], monthlyRows: [] },
			{ summaryRows: [], monthlyRows: [monthlyRow({ month: 1, openingBalance: 100 })] },
		];
		expect(computeInheritedOpening(chain)).toBe(100);
	});

	it('a negative December balance does not carry', () => {
		const chain: VatYearData[] = [
			{ summaryRows: [summaryRow({ month: 12, outputVat: 100 })], monthlyRows: [] },
		];
		expect(computeInheritedOpening(chain)).toBe(0);
	});

	it('an empty chain returns 0', () => {
		expect(computeInheritedOpening([])).toBe(0);
	});

	it('carries a 2024 December credit through an empty 2025 into a 2026 credit balance, not a debt', () => {
		const chain: VatYearData[] = [
			{ summaryRows: [summaryRow({ month: 12, purchasesInputVat: 100 })], monthlyRows: [] },
			{ summaryRows: [], monthlyRows: [] },
		];
		const inheritedOpening = computeInheritedOpening(chain);
		expect(inheritedOpening).toBe(100);

		const months = computeVatMonthlyTable(
			buildMonthInputs([summaryRow({ month: 1, outputVat: 50 })], [], inheritedOpening)
		);
		expect(months[0].balance).toBe(50);
	});
});
