import { suggestOvertimeRates, calculateSettlementAmount } from '@/lib/attendance/attendance-hours';

describe('suggestOvertimeRates', () => {
	it('suggests 1.5x and 2x the normal rate', () => {
		expect(suggestOvertimeRates(1000)).toEqual({ rate50: 1500, rate100: 2000 });
	});

	it('handles a zero base rate', () => {
		expect(suggestOvertimeRates(0)).toEqual({ rate50: 0, rate100: 0 });
	});

	it('handles decimal base rates', () => {
		const { rate50, rate100 } = suggestOvertimeRates(1234.5);
		expect(rate50).toBeCloseTo(1851.75, 10);
		expect(rate100).toBeCloseTo(2469, 10);
	});
});

describe('calculateSettlementAmount', () => {
	const rates = { normal: 1000, rate50: 1500, rate100: 2000 };

	it('computes the base amount with no adjustment', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 100, overtime50: 10, overtime100: 5 },
			rates,
			adjustmentPercent: 0,
		});
		// 100*1000 + 10*1500 + 5*2000 = 100000 + 15000 + 10000
		expect(result.baseAmount).toBe(125000);
		expect(result.finalAmount).toBe(125000);
	});

	it('applies a positive adjustment percent', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 100, overtime50: 0, overtime100: 0 },
			rates,
			adjustmentPercent: 10,
		});
		expect(result.baseAmount).toBe(100000);
		expect(result.finalAmount).toBeCloseTo(110000, 6);
	});

	it('applies a negative adjustment percent', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 100, overtime50: 0, overtime100: 0 },
			rates,
			adjustmentPercent: -10,
		});
		expect(result.baseAmount).toBe(100000);
		expect(result.finalAmount).toBe(90000);
	});

	it('returns zero finalAmount at exactly -100%', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 100, overtime50: 10, overtime100: 5 },
			rates,
			adjustmentPercent: -100,
		});
		expect(result.finalAmount).toBe(0);
	});

	it('throws for an adjustment percent below -100', () => {
		expect(() =>
			calculateSettlementAmount({
				hours: { normal: 100, overtime50: 0, overtime100: 0 },
				rates,
				adjustmentPercent: -100.01,
			})
		).toThrow();
	});

	it('throws for NaN adjustment percent', () => {
		expect(() =>
			calculateSettlementAmount({
				hours: { normal: 100, overtime50: 0, overtime100: 0 },
				rates,
				adjustmentPercent: NaN,
			})
		).toThrow();
	});

	it('throws for Infinity adjustment percent', () => {
		expect(() =>
			calculateSettlementAmount({
				hours: { normal: 100, overtime50: 0, overtime100: 0 },
				rates,
				adjustmentPercent: Infinity,
			})
		).toThrow();

		expect(() =>
			calculateSettlementAmount({
				hours: { normal: 100, overtime50: 0, overtime100: 0 },
				rates,
				adjustmentPercent: -Infinity,
			})
		).toThrow();
	});

	it('returns zero for zero hours in all tiers', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 0, overtime50: 0, overtime100: 0 },
			rates,
			adjustmentPercent: 25,
		});
		expect(result.baseAmount).toBe(0);
		expect(result.finalAmount).toBe(0);
	});

	it('computes correctly with only one hour tier populated', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 0, overtime50: 8, overtime100: 0 },
			rates,
			adjustmentPercent: 0,
		});
		expect(result.baseAmount).toBe(8 * rates.rate50);
	});

	it('handles decimal rates and hours with rounding-sensitive amounts', () => {
		const result = calculateSettlementAmount({
			hours: { normal: 7.25, overtime50: 2.5, overtime100: 0.75 },
			rates: { normal: 1234.56, rate50: 1851.84, rate100: 2469.12 },
			adjustmentPercent: 5.5,
		});
		const expectedBase = 7.25 * 1234.56 + 2.5 * 1851.84 + 0.75 * 2469.12;
		expect(result.baseAmount).toBeCloseTo(expectedBase, 6);
		expect(result.finalAmount).toBeCloseTo(expectedBase * 1.055, 6);
	});
});
