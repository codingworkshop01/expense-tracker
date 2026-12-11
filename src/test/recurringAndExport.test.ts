import { beforeEach, describe, expect, it } from 'vitest';
import { FinTrackDB } from '@/lib/db';
import { generateTransactionsCsv } from '@/lib/export';
import { advanceDate, materializeDueRecurringTransactions } from '@/lib/recurring';
import { createRecurringRuleOffline } from '@/lib/sync';
import type { Category, PaymentMethod, Transaction } from '@/types/finance';

describe('Recurring Scheduler & CSV Export', () => {
  let testDb: FinTrackDB;

  beforeEach(async () => {
    testDb = new FinTrackDB(`test-rec-${Math.random()}`);
    await testDb.open();
  });

  it('advances dates accurately including month-end clamping', () => {
    expect(advanceDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDate('2024-01-31', 'monthly')).toBe('2024-02-29');
    expect(advanceDate('2026-12-01', 'weekly')).toBe('2026-12-08');
    expect(advanceDate('2024-02-29', 'yearly')).toBe('2025-02-28');
  });

  it('materializes due recurring transactions idempotently', async () => {
    const userId = 'u-rec';
    await createRecurringRuleOffline(
      userId,
      {
        type: 'expense',
        amount: 15,
        title: 'Cloud Hosting',
        frequency: 'monthly',
        startDate: '2026-10-01',
        nextRunDate: '2026-10-01',
      },
      testDb
    );

    const firstCount = await materializeDueRecurringTransactions(userId, '2026-12-11', testDb);
    expect(firstCount).toBe(3); // Oct 1, Nov 1, Dec 1

    const secondCount = await materializeDueRecurringTransactions(userId, '2026-12-11', testDb);
    expect(secondCount).toBe(0);
    expect(await testDb.transactions.count()).toBe(3);
  });

  it('exports RFC-4180 CSV with formula injection neutralization', () => {
    const categories: Category[] = [
      {
        id: 'c1',
        userId: 'u1',
        name: 'Food',
        type: 'expense',
        color: '#f97316',
        icon: 'utensils',
        isDefault: true,
        createdAt: '',
        updatedAt: '',
        syncStatus: 'synced',
      },
    ];
    const methods: PaymentMethod[] = [
      {
        id: 'pm1',
        userId: 'u1',
        name: 'Card',
        type: 'card',
        isDefault: true,
        createdAt: '',
        updatedAt: '',
        syncStatus: 'synced',
      },
    ];
    const txs: Transaction[] = [
      {
        id: 'tx1',
        userId: 'u1',
        clientId: 'tx1',
        type: 'expense',
        amount: 42.5,
        title: 'Dinner, Downtown',
        note: '=SUM(A1:A2)',
        occurredOn: '2026-12-10',
        categoryId: 'c1',
        paymentMethodId: 'pm1',
        version: 1,
        createdAt: '',
        updatedAt: '',
        syncStatus: 'synced',
      },
    ];

    const csv = generateTransactionsCsv(txs, categories, methods);
    expect(csv).toContain('"Dinner, Downtown"');
    expect(csv).toContain("'=SUM(A1:A2)");
  });
});
