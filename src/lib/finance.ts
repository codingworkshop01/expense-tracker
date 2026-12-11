import type {
  Budget,
  Category,
  ReportPeriod,
  Transaction,
  TransactionFilters,
  TransactionType,
} from '@/types/finance';

/** Convert decimal currency value to integer cents to prevent floating-point drift. */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function roundMoney(amount: number): number {
  return fromCents(toCents(amount));
}

export function sumMoney(amounts: number[]): number {
  const totalCents = amounts.reduce((acc, value) => acc + toCents(value), 0);
  return fromCents(totalCents);
}

export interface FinancialSummary {
  totalBalance: number;
  totalIncome: number;
  totalExpenses: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySavings: number;
  savingsRate: number;
}

export function computeSummary(transactions: Transaction[], targetMonth: string): FinancialSummary {
  const active = transactions.filter((t) => !t.deletedAt);

  let allIncomeCents = 0;
  let allExpenseCents = 0;
  let monthIncomeCents = 0;
  let monthExpenseCents = 0;

  for (const tx of active) {
    const cents = toCents(tx.amount);
    const inTargetMonth = tx.occurredOn.startsWith(targetMonth);

    if (tx.type === 'income') {
      allIncomeCents += cents;
      if (inTargetMonth) monthIncomeCents += cents;
    } else {
      allExpenseCents += cents;
      if (inTargetMonth) monthExpenseCents += cents;
    }
  }

  const totalIncome = fromCents(allIncomeCents);
  const totalExpenses = fromCents(allExpenseCents);
  const totalBalance = fromCents(allIncomeCents - allExpenseCents);
  const monthlyIncome = fromCents(monthIncomeCents);
  const monthlyExpenses = fromCents(monthExpenseCents);
  const monthlySavings = fromCents(monthIncomeCents - monthExpenseCents);
  const savingsRate =
    monthIncomeCents > 0
      ? Math.round(((monthIncomeCents - monthExpenseCents) / monthIncomeCents) * 100)
      : 0;

  return {
    totalBalance,
    totalIncome,
    totalExpenses,
    monthlyIncome,
    monthlyExpenses,
    monthlySavings,
    savingsRate,
  };
}

export interface BudgetProgressItem {
  budget: Budget;
  label: string;
  color: string;
  spent: number;
  remaining: number;
  percentage: number;
  status: 'ok' | 'warning' | 'exceeded';
}

export function computeBudgetProgress(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[],
  month: string
): BudgetProgressItem[] {
  const activeBudgets = budgets.filter((b) => !b.deletedAt && b.month === month);
  const monthExpenses = transactions.filter(
    (t) => !t.deletedAt && t.type === 'expense' && t.occurredOn.startsWith(month)
  );
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  return activeBudgets.map((budget) => {
    const matching = budget.categoryId
      ? monthExpenses.filter((t) => t.categoryId === budget.categoryId)
      : monthExpenses;

    const spentCents = matching.reduce((acc, t) => acc + toCents(t.amount), 0);
    const budgetCents = toCents(budget.amount);
    const remainingCents = budgetCents - spentCents;
    const percentage = budgetCents > 0 ? Math.round((spentCents / budgetCents) * 100) : 0;

    let status: 'ok' | 'warning' | 'exceeded' = 'ok';
    if (spentCents > budgetCents) {
      status = 'exceeded';
    } else if (percentage >= budget.alertThreshold) {
      status = 'warning';
    }

    const category = budget.categoryId ? categoryMap.get(budget.categoryId) : undefined;
    return {
      budget,
      label: budget.categoryId ? (category?.name ?? 'Uncategorized') : 'Overall Monthly Budget',
      color: budget.categoryId ? (category?.color ?? '#6366f1') : '#2563eb',
      spent: fromCents(spentCents),
      remaining: fromCents(remainingCents),
      percentage,
      status,
    };
  });
}

export function filterAndSortTransactions(
  transactions: Transaction[],
  filters: TransactionFilters
): Transaction[] {
  const search = filters.search?.trim().toLowerCase() ?? '';

  const filtered = transactions.filter((t) => {
    if (t.deletedAt) return false;
    if (filters.type && filters.type !== 'all' && t.type !== filters.type) return false;
    if (filters.categoryId && filters.categoryId !== 'all' && t.categoryId !== filters.categoryId) {
      return false;
    }
    if (
      filters.paymentMethodId &&
      filters.paymentMethodId !== 'all' &&
      t.paymentMethodId !== filters.paymentMethodId
    ) {
      return false;
    }
    if (filters.dateFrom && t.occurredOn < filters.dateFrom) return false;
    if (filters.dateTo && t.occurredOn > filters.dateTo) return false;
    if (search) {
      const hay = `${t.title} ${t.note}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const sortBy = filters.sortBy ?? 'date_desc';
  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'date_asc':
        return a.occurredOn.localeCompare(b.occurredOn) || a.createdAt.localeCompare(b.createdAt);
      case 'amount_desc':
        return toCents(b.amount) - toCents(a.amount);
      case 'amount_asc':
        return toCents(a.amount) - toCents(b.amount);
      case 'date_desc':
      default:
        return b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt);
    }
  });
}

export interface PeriodSeriesPoint {
  label: string;
  key: string;
  income: number;
  expense: number;
  net: number;
}

function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function aggregateByPeriod(
  transactions: Transaction[],
  period: ReportPeriod
): PeriodSeriesPoint[] {
  const active = transactions.filter((t) => !t.deletedAt);
  const buckets = new Map<string, { incomeCents: number; expenseCents: number }>();

  for (const tx of active) {
    let key = tx.occurredOn;
    if (period === 'weekly') {
      key = getIsoWeekKey(tx.occurredOn);
    } else if (period === 'monthly') {
      key = tx.occurredOn.slice(0, 7);
    } else if (period === 'yearly') {
      key = tx.occurredOn.slice(0, 4);
    }

    const current = buckets.get(key) ?? { incomeCents: 0, expenseCents: 0 };
    const cents = toCents(tx.amount);
    if (tx.type === 'income') {
      current.incomeCents += cents;
    } else {
      current.expenseCents += cents;
    }
    buckets.set(key, current);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => ({
      key,
      label: key,
      income: fromCents(val.incomeCents),
      expense: fromCents(val.expenseCents),
      net: fromCents(val.incomeCents - val.expenseCents),
    }));
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export function aggregateByCategory(
  transactions: Transaction[],
  categories: Category[],
  type: TransactionType,
  monthFilter?: string
): CategoryBreakdownItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const matching = transactions.filter((t) => {
    if (t.deletedAt || t.type !== type) return false;
    if (monthFilter && !t.occurredOn.startsWith(monthFilter)) return false;
    return true;
  });

  const totals = new Map<string, { cents: number; count: number }>();
  let grandTotalCents = 0;

  for (const tx of matching) {
    const key = tx.categoryId ?? 'uncategorized';
    const current = totals.get(key) ?? { cents: 0, count: 0 };
    const cents = toCents(tx.amount);
    current.cents += cents;
    current.count += 1;
    grandTotalCents += cents;
    totals.set(key, current);
  }

  return Array.from(totals.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Uncategorized',
        color: cat?.color ?? '#64748b',
        amount: fromCents(data.cents),
        percentage: grandTotalCents > 0 ? Math.round((data.cents / grandTotalCents) * 100) : 0,
        count: data.count,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}
