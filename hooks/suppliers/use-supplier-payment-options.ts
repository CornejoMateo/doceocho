import { useEffect, useMemo, useState } from 'react';
import { listBankAccounts, type BankAccount } from '@/lib/cash-flow/cash-flow';
import { listPaymentMethods, type PaymentMethod } from '@/lib/payment-methods/payment-methods';
import { listCategories, type CashFlowCategory } from '@/lib/categories/categories';
import { listWorks, type Work } from '@/lib/works/works';
import { listVoucherTypes, type VoucherType } from '@/lib/voucher-types/voucher-types';
import { listPerceptionTypes, type PerceptionType } from '@/lib/perception-types/perception-types';
import { upsertById } from '@/helpers/shared/resolve-other-entity';

// Loaded once per dialog open; mutations don't need fresh bank accounts/methods/categories/works.
export function useSupplierPaymentOptions(open: boolean) {
	const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
	const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
	const [expenseCategories, setExpenseCategories] = useState<CashFlowCategory[]>([]);
	const [paymentCategories, setPaymentCategories] = useState<CashFlowCategory[]>([]);
	const [works, setWorks] = useState<Work[]>([]);
	// Works created inline (via addWork) during this dialog session, kept separate so a late listWorks response can't drop them.
	const [createdWorks, setCreatedWorks] = useState<Work[]>([]);
	const [voucherTypes, setVoucherTypes] = useState<VoucherType[]>([]);
	const [perceptionTypes, setPerceptionTypes] = useState<PerceptionType[]>([]);

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		(async () => {
			const [
				bankAccountsRes,
				paymentMethodsRes,
				expenseCategoriesRes,
				paymentCategoriesRes,
				worksRes,
				voucherTypesRes,
				perceptionTypesRes,
			] = await Promise.all([
				listBankAccounts(),
				listPaymentMethods(),
				listCategories('expense'),
				listCategories('payment'),
				listWorks(),
				listVoucherTypes(),
				listPerceptionTypes(),
			]);
			if (cancelled) return;
			if (!bankAccountsRes.error) setBankAccounts(bankAccountsRes.data ?? []);
			if (!paymentMethodsRes.error) setPaymentMethods(paymentMethodsRes.data ?? []);
			if (!expenseCategoriesRes.error) setExpenseCategories(expenseCategoriesRes.data ?? []);
			if (!paymentCategoriesRes.error) setPaymentCategories(paymentCategoriesRes.data ?? []);
			if (!worksRes.error) {
				setWorks(worksRes.data ?? []);
				const fetchedIds = new Set((worksRes.data ?? []).map((work) => work.id));
				setCreatedWorks((prev) => prev.filter((work) => !fetchedIds.has(work.id)));
			}
			if (!voucherTypesRes.error) setVoucherTypes(voucherTypesRes.data ?? []);
			if (!perceptionTypesRes.error) setPerceptionTypes(perceptionTypesRes.data ?? []);
		})();
		return () => {
			cancelled = true;
		};
	}, [open]);

	// Lets a submit flow that just created/reactivated an "Otro" entity update its catalog locally,
	// without refetching (upsert so a reactivated-and-reused entity replaces its stale local copy).
	const addPerceptionType = (type: PerceptionType) => {
		setPerceptionTypes((prev) => upsertById(prev, [type]));
	};
	const addExpenseCategory = (category: CashFlowCategory) => {
		setExpenseCategories((prev) => upsertById(prev, [category]));
	};
	const addPaymentCategory = (category: CashFlowCategory) => {
		setPaymentCategories((prev) => upsertById(prev, [category]));
	};
	const addVoucherType = (voucherType: VoucherType) => {
		setVoucherTypes((prev) => upsertById(prev, [voucherType]));
	};

	const addWork = (work: Work) => {
		setCreatedWorks((prev) => upsertById(prev, [work]));
	};

	const bankAccountById = useMemo(
		() => new Map(bankAccounts.map((account) => [account.id, account])),
		[bankAccounts]
	);
	const paymentMethodById = useMemo(
		() => new Map(paymentMethods.map((method) => [method.id, method])),
		[paymentMethods]
	);
	const paymentCategoryById = useMemo(
		() => new Map(paymentCategories.map((category) => [category.id, category])),
		[paymentCategories]
	);
	const activeBankAccounts = useMemo(
		() => bankAccounts.filter((account) => account.is_active),
		[bankAccounts]
	);
	const activePaymentMethods = useMemo(
		() => paymentMethods.filter((method) => method.is_active),
		[paymentMethods]
	);
	// Fetched catalog plus any inline-created work still missing from it; fetched row wins if the id already exists.
	const visibleWorks = useMemo(() => {
		const missing = createdWorks.filter((work) => !works.some((w) => w.id === work.id));
		return [...works, ...missing];
	}, [works, createdWorks]);
	const activeExpenseCategories = useMemo(
		() => expenseCategories.filter((category) => category.is_active),
		[expenseCategories]
	);
	const activePaymentCategories = useMemo(
		() => paymentCategories.filter((category) => category.is_active),
		[paymentCategories]
	);
	const activeVoucherTypes = useMemo(
		() => voucherTypes.filter((voucherType) => voucherType.is_active),
		[voucherTypes]
	);
	const activePerceptionTypes = useMemo(
		() => perceptionTypes.filter((perceptionType) => perceptionType.is_active),
		[perceptionTypes]
	);

	return {
		bankAccountById,
		paymentMethodById,
		paymentCategoryById,
		bankAccounts,
		activeBankAccounts,
		paymentMethods,
		activePaymentMethods,
		expenseCategories,
		activeExpenseCategories,
		paymentCategories,
		activePaymentCategories,
		works: visibleWorks,
		voucherTypes,
		activeVoucherTypes,
		perceptionTypes,
		activePerceptionTypes,
		addPerceptionType,
		addExpenseCategory,
		addPaymentCategory,
		addVoucherType,
		addWork,
	};
}
