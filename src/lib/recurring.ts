import { FinTrackDB, db as defaultDb } from '@/lib/db';
import { createTransactionOffline, toRemoteRecurringRule } from '@/lib/sync';
import { deterministicUuid, todayISO } from '@/lib/utils';
import type { RecurrenceFrequency } from '@/types/finance';

export function advanceDate(dateStr: string, frequency: RecurrenceFrequency): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));

  switch (frequency) {
    case 'daily':
      date.setUTCDate(date.getUTCDate() + 1);
      break;
    case 'weekly':
      date.setUTCDate(date.getUTCDate() + 7);
      break;
    case 'monthly': {
      const targetMonth = date.getUTCMonth() + 1;
      const targetYear = date.getUTCFullYear() + Math.floor(targetMonth / 12);
      const normalizedMonth = targetMonth % 12;
      const lastDayOfTargetMonth = new Date(
        Date.UTC(targetYear, normalizedMonth + 1, 0)
      ).getUTCDate();
      const clampedDay = Math.min(d, lastDayOfTargetMonth);
      return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
    }
    case 'yearly': {
      const targetYear = y + 1;
      const lastDay = new Date(Date.UTC(targetYear, m, 0)).getUTCDate();
      const clampedDay = Math.min(d, lastDay);
      return `${targetYear}-${String(m).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
    }
  }

  return date.toISOString().slice(0, 10);
}

/**
 * Generates due recurring transactions locally (and queues them for sync)
 * using deterministic clientIds so duplicate entries cannot occur.
 */
export async function materializeDueRecurringTransactions(
  userId: string,
  asOfDate: string = todayISO(),
  database: FinTrackDB = defaultDb
): Promise<number> {
  const rules = await database.recurringRules
    .where('userId')
    .equals(userId)
    .and((r) => !r.deletedAt && r.isActive)
    .toArray();

  let generatedCount = 0;

  for (const rule of rules) {
    let cursor = rule.nextRunDate;
    let guard = 0;
    let active = rule.isActive;

    while (cursor <= asOfDate && guard < 36) {
      if (rule.endDate && cursor > rule.endDate) {
        active = false;
        break;
      }

      const deterministicClientId = deterministicUuid(`recurring:${rule.id}:${cursor}`);
      const existing = await database.transactions
        .where('clientId')
        .equals(deterministicClientId)
        .first();

      if (!existing) {
        await createTransactionOffline(
          userId,
          {
            type: rule.type,
            amount: rule.amount,
            title: rule.title,
            note: rule.note ? `${rule.note} (Recurring)` : 'Recurring transaction',
            occurredOn: cursor,
            categoryId: rule.categoryId ?? null,
            paymentMethodId: rule.paymentMethodId ?? null,
            recurringRuleId: rule.id,
            clientId: deterministicClientId,
          },
          database
        );
        generatedCount += 1;
      }

      cursor = advanceDate(cursor, rule.frequency);
      if (rule.endDate && cursor > rule.endDate) {
        active = false;
        break;
      }
      guard += 1;
    }

    if (cursor !== rule.nextRunDate || active !== rule.isActive) {
      const updatedRule = {
        ...rule,
        nextRunDate: cursor,
        isActive: active,
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending' as const,
      };
      await database.recurringRules.put(updatedRule);
      await database.syncQueue.add({
        userId,
        entity: 'recurring_rules',
        entityId: updatedRule.id,
        operation: 'upsert',
        payload: toRemoteRecurringRule(updatedRule),
        retryCount: 0,
        lastError: null,
        createdAt: updatedRule.updatedAt,
        updatedAt: updatedRule.updatedAt,
      });
    }
  }

  return generatedCount;
}
