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
	computeVatAnnualSummary,
	computeVatMonthlyTable,
	VatMonthInput,
} from '@/utils/iva-calculations';
import { FUTURE_YEARS_AHEAD, PAST_YEARS_BACK } from '@/constants/cashflow/fixed-expenses';
import { getLocalDate } from '@/utils/format-date';

function buildMonthInputs(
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
	const [prevSummaryRows, setPrevSummaryRows] = useState<IvaSummaryRow[]>([]);
	const [prevMonthlyRows, setPrevMonthlyRows] = useState<IvaMonthlyRow[]>([]);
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
			const [summaryResult, rowsResult, prevSummaryResult, prevRowsResult] = await Promise.all([
				getIvaSummaryYearly(targetYear),
				listIvaMonthlyRows(targetYear),
				getIvaSummaryYearly(targetYear - 1),
				listIvaMonthlyRows(targetYear - 1),
			]);
			if (requestId !== requestIdRef.current) return; // a newer request superseded this one
			if (summaryResult.error) throw summaryResult.error;
			if (rowsResult.error) throw rowsResult.error;
			if (prevSummaryResult.error) throw prevSummaryResult.error;
			if (prevRowsResult.error) throw prevRowsResult.error;
			setSummaryRows(summaryResult.data ?? []);
			setMonthlyRows(rowsResult.data ?? []);
			setPrevSummaryRows(prevSummaryResult.data ?? []);
			setPrevMonthlyRows(prevRowsResult.data ?? []);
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

	// Prior year's own table, using only its own saved January opening (no further lookback).
	const prevMonths = useMemo(
		() =>
			computeVatMonthlyTable(
				buildMonthInputs(
					prevSummaryRows,
					prevMonthlyRows,
					prevMonthlyRows.find((r) => r.month === 1)?.openingBalance ?? 0
				)
			),
		[prevSummaryRows, prevMonthlyRows]
	);
	// Carry rule: only a positive December balance (a favor) inherits into next year's January.
	const prevDecemberBalance = prevMonths.find((m) => m.month === 12)?.balance ?? 0;
	const inheritedJanOpening = prevDecemberBalance > 0 ? prevDecemberBalance : 0;

	// null/absent row for month 1 = never manually saved; any saved number (incl. 0) always wins.
	const savedJanOpening = monthlyRows.find((r) => r.month === 1)?.openingBalance ?? null;
	const openingBalanceInherited = savedJanOpening === null;
	const resolvedJanOpening = openingBalanceInherited ? inheritedJanOpening : savedJanOpening;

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
