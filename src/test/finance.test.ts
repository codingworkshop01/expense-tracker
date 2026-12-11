import { describe, expect, it } from 'vitest';
import {
  aggregateByCategory,
  aggregateByPeriod,
  computeBudgetProgress,
  computeSummary,
  filterAndSortTransactions,
  sumMoney,
} from '@/lib/finance';
import { budgetSchema, transactionSchema } from '@/lib/validations';
import type { Budget, Category, Transaction } from '@/types/finance';

const baseCategories: Category[] = [
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Food',
    type: 'expense',
    color: '#f97316',
    icon: 'utensils',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    syncStatus: 'synced',
  },
  {
    id: 'cat-salary',
    userId: 'u1',
    name: 'Salary',
    type: 'income',
    color: '#10b981',
    icon: 'briefcase',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    syncStatus: 'synced',
  },
];

const sampleTransactions: Transaction[] = [
  {
    id: 't1',
    userId: 'u1',
    clientId: 't1',
    type: 'income',
    amount: 3000,
    title: 'December Salary',
    note: 'Primary paycheck',
    occurredOn: '2026-12-01',
    categoryId: 'cat-salary',
    version: 1,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    syncStatus: 'synced',
  },
  {
    id: 't2',
    userId: 'u1',
    clientId: 't2',
    type: 'expense',
    amount: 120.45,
    title: 'Grocery Run',
    note: 'Weekly food shopping',
    occurredOn: '2026-12-05',
    categoryId: 'cat-food',
    version: 1,
    createdAt: '2026-12-05T12:00:00Z',
    updatedAt: '2026-12-05T12:00:00Z',
    syncStatus: 'pending',
  },
  {
    id: 't3',
    userId: 'u1',
    clientId: 't3',
    type: 'expense',
    amount: 45.55,
    title: 'Coffee & Lunch',
    note: '',
    occurredOn: '2026-11-28',
    categoryId: 'cat-food',
    version: 1,
    createdAt: '2026-11-28T12:00:00Z',
    updatedAt: '2026-11-28T12:00:00Z',
    syncStatus: 'synced',
  },
];

describe('Financial Calculations & Validations', () => {
  it('avoids floating point drift in money sums', () => {
    expect(sumMoney([0.1, 0.2, 19.99, 0.01])).toBe(20.3);
  });

  it('computes summary KPIs accurately for target month', () => {
    const summary = computeSummary(sampleTransactions, '2026-12');
    expect(summary.totalIncome).toBe(3000);
    expect(summary.totalExpenses).toBe(166);
    expect(summary.totalBalance).toBe(2834);
    expect(summary.monthlyIncome).toBe(3000);
    expect(summary.monthlyExpenses).toBe(120.45);
    expect(summary.monthlySavings).toBe(2879.55);
  });

  it('evaluates overall and category budgets with alert statuses', () => {
    const budgets: Budget[] = [
      {
        id: 'b1',
        userId: 'u1',
        clientId: 'b1',
        month: '2026-12',
        categoryId: null,
        amount: 150,
        alertThreshold: 80,
        version: 1,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
        syncStatus: 'synced',
      },
      {
        id: 'b2',
        userId: 'u1',
        clientId: 'b2',
        month: '2026-12',
        categoryId: 'cat-food',
        amount: 100,
        alertThreshold: 80,
        version: 1,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
        syncStatus: 'synced',
      },
    ];

    const progress = computeBudgetProgress(budgets, sampleTransactions, baseCategories, '2026-12');
    expect(progress[0].status).toBe('warning'); // 120.45 / 150 = 80%
    expect(progress[0].remaining).toBe(29.55);
    expect(progress[1].status).toBe('exceeded'); // 120.45 > 100
    expect(progress[1].remaining).toBe(-20.45);
  });

  it('filters and sorts transactions by search, type, date, and amount', () => {
    const foodOnly = filterAndSortTransactions(sampleTransactions, {
      search: 'grocery',
      type: 'expense',
    });
    expect(foodOnly).toHaveLength(1);
    expect(foodOnly[0].id).toBe('t2');

    const sortedAsc = filterAndSortTransactions(sampleTransactions, { sortBy: 'amount_asc' });
    expect(sortedAsc.map((t) => t.id)).toEqual(['t3', 't2', 't1']);
  });

  it('aggregates periods and category breakdowns', () => {
    const monthly = aggregateByPeriod(sampleTransactions, 'monthly');
    expect(monthly.map((m) => m.key)).toEqual(['2026-11', '2026-12']);

    const catBreakdown = aggregateByCategory(sampleTransactions, baseCategories, 'expense');
    expect(catBreakdown[0].name).toBe('Food');
    expect(catBreakdown[0].amount).toBe(166);
  });

  it('validates transaction and budget schemas strictly', () => {
    expect(
      transactionSchema.safeParse({
        type: 'expense',
        amount: -10,
        title: '',
        occurredOn: 'bad-date',
      }).success
    ).toBe(false);

    expect(
      budgetSchema.safeParse({
        month: '2026-12',
        categoryId: null,
        amount: 500,
        alertThreshold: 80,
      }).success
    ).toBe(true);
  });
});
