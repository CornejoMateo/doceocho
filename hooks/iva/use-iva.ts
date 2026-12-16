'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import {
	IvaMonthlyPatch,
	IvaMonthlyRow,
	IvaSummaryRow,
	getIvaSummaryYearly,
	listIvaMonthlyRows,
	upsertIvaMonthlyRow,
} from '@/lib/iva/iva-monthly';
import {
	buildMonthInputs,
	computeInheritedOpening,
	computeVatAnnualSummary,
	computeVatMonthlyTable,
	VatYearData,
} from '@/utils/iva-calculations';
import { FUTURE_YEARS_AHEAD, PAST_YEARS_BACK } from '@/constants/cashflow/fixed-expenses';
import { getLocalDate } from '@/utils/format-date';

export function useIva() {
	const { toast } = useToast();

	const currentYear = Number(getLocalDate().slice(0, 4));
	const yearOptions = useMemo(
		() =>
			Array.from(
				{ length: FUTURE_YEARS_AHEAD + PAST_YEARS_BACK + 1 },
				(_, i) => currentYear + FUTURE_YEARS_AHEAD - i
			),
		[currentYear]
	);
	const [year, setYear] = useState(currentYear);
	const [loading, setLoading] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [summaryRows, setSummaryRows] = useState<IvaSummaryRow[]>([]);
	const [monthlyRows, setMonthlyRows] = useState<IvaMonthlyRow[]>([]);
	// Carry derived from the full chain of preceding years; only used when January has no saved opening.
	const [inheritedOpening, setInheritedOpening] = useState(0);
	const [savingKeys, setSavingKeys] = useState<Set<string>>(new Set());
	const isSaving = (key: string) => savingKeys.has(key);
	// Guards against a slower, now-stale request overwriting a newer one's state.
	const requestIdRef = useRef(0);
	const yearRef = useRef(currentYear);
	useEffect(() => {
		yearRef.current = year;
	}, [year]);

	const fetchData = async (targetYear: number, options: { silent?: boolean } = {}) => {
		const requestId = ++requestIdRef.current;
		if (options.silent) {
			setRefreshing(true);
			setLoading(false); // this request now takes over; never leave a superseded full-load spinner stuck
		} else {
			setLoading(true);
			setRefreshing(false); // this request now takes over; drop any stale background-refresh spinner
		}
		setError(null);
		try {
			// Round 1: the viewed year only.
			const [summaryResult, rowsResult] = await Promise.all([
				getIvaSummaryYearly(targetYear),
				listIvaMonthlyRows(targetYear),
			]);
			if (requestId !== requestIdRef.current) return; // a newer request superseded this one
			if (summaryResult.error) throw summaryResult.error;
			if (rowsResult.error) throw rowsResult.error;
			const targetMonthlyRows = rowsResult.data ?? [];

			// null/absent row for month 1 = never manually saved; any saved number (incl. 0) always wins.
			const savedJanOpening = targetMonthlyRows.find((r) => r.month === 1)?.openingBalance ?? null;
			let carry = 0;
			if (savedJanOpening === null) {
				// Round 2: every preceding year back to the oldest one the year selector offers, in parallel.
				const oldestYear = currentYear - PAST_YEARS_BACK;
				const lookbackYears: number[] = [];
				for (let y = oldestYear; y <= targetYear - 1; y++) lookbackYears.push(y);
				const yearResults = await Promise.all(
					lookbackYears.map((y) => Promise.all([getIvaSummaryYearly(y), listIvaMonthlyRows(y)]))
				);
				if (requestId !== requestIdRef.current) return;
				const chain: VatYearData[] = yearResults.map(([summaryRes, rowsRes]) => {
					if (summaryRes.error) throw summaryRes.error;
					if (rowsRes.error) throw rowsRes.error;
					return { summaryRows: summaryRes.data ?? [], monthlyRows: rowsRes.data ?? [] };
				});
				carry = computeInheritedOpening(chain);
			}
			setSummaryRows(summaryResult.data ?? []);
			setMonthlyRows(targetMonthlyRows);
			setInheritedOpening(carry);
		} catch (err) {
			if (requestId !== requestIdRef.current) return;
			const message = translateError(err) || 'No se pudo cargar la liquidación de IVA.';
			setError(message);
			toast({ title: 'Error', description: message, variant: 'destructive' });
		} finally {
			if (requestId === requestIdRef.current) {
				if (options.silent) setRefreshing(false);
				else setLoading(false);
			}
		}
	};

	useEffect(() => {
		void fetchData(year);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [year]);

	// null/absent row for month 1 = never manually saved; any saved number (incl. 0) always wins.
	const savedJanOpening = monthlyRows.find((r) => r.month === 1)?.openingBalance ?? null;
	const openingBalanceInherited = savedJanOpening === null;
	const resolvedJanOpening = openingBalanceInherited ? inheritedOpening : savedJanOpening;

	const months = useMemo(
		() => computeVatMonthlyTable(buildMonthInputs(summaryRows, monthlyRows, resolvedJanOpening)),
		[summaryRows, monthlyRows, resolvedJanOpening]
	);

	const annualSummary = useMemo(() => computeVatAnnualSummary(months), [months]);

	const saveField = async (
		month: number,
		field: keyof IvaMonthlyPatch,
		patch: IvaMonthlyPatch
	): Promise<boolean> => {
		const key = `${month}-${field}`;
		const savedYear = year;
		setSavingKeys((prev) => new Set(prev).add(key));
		try {
			const { error: saveError } = await upsertIvaMonthlyRow(savedYear, month, patch);
			if (saveError) throw saveError;
			toast({ title: 'Guardado' });
			if (yearRef.current === savedYear) await fetchData(savedYear, { silent: true });
			return true;
		} catch (err) {
			toast({
				title: 'Error',
				description: translateError(err) || 'No se pudo guardar el cambio.',
				variant: 'destructive',
			});
			return false;
		} finally {
			setSavingKeys((prev) => {
				const next = new Set(prev);
				next.delete(key);
				return next;
			});
		}
	};

	return {
		year,
		setYear,
		yearOptions,
		loading,
		refreshing,
		error,
		months,
		annualSummary,
		openingBalanceInherited,
		saveField,
		isSaving,
		retry: () => fetchData(year),
	};
}
