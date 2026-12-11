import {
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  FinTrackDB,
  db as defaultDb,
} from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { generateId } from '@/lib/utils';
import type {
  Budget,
  Category,
  PaymentMethod,
  RecurrenceFrequency,
  RecurringRule,
  SyncConflict,
  SyncEntity,
  SyncQueueItem,
  Transaction,
  UserProfile,
} from '@/types/finance';

export interface RemoteRecord {
  id: string;
  user_id: string;
  client_id?: string;
  version?: number;
  updated_at: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface SyncTransport {
  upsertRecord(
    entity: SyncEntity,
    record: Record<string, unknown>
  ): Promise<{ data: RemoteRecord | null; conflict?: RemoteRecord | null; error?: string }>;
  fetchUserRecords(entity: SyncEntity, userId: string): Promise<{ data: RemoteRecord[]; error?: string }>;
}

export class SupabaseSyncTransport implements SyncTransport {
  async upsertRecord(
    entity: SyncEntity,
    record: Record<string, unknown>
  ): Promise<{ data: RemoteRecord | null; conflict?: RemoteRecord | null; error?: string }> {
    if (!supabase) {
      return { data: null, error: 'Supabase is not configured' };
    }

    // Check version conflict for versioned entities (transactions, budgets)
    if ((entity === 'transactions' || entity === 'budgets') && typeof record.id === 'string') {
      const { data: existing, error: fetchErr } = await supabase
        .from(entity)
        .select('*')
        .eq('id', record.id)
        .maybeSingle();

      if (fetchErr) {
        return { data: null, error: fetchErr.message };
      }

      if (existing) {
        const remoteVer = Number(existing.version ?? 1);
        const localVer = Number(record.version ?? 1);
        const remoteUpdated = String(existing.updated_at ?? '');
        const localUpdated = String(record.updated_at ?? '');

        if (remoteVer >= localVer && remoteUpdated > localUpdated) {
          return {
            data: existing as RemoteRecord,
            conflict: existing as RemoteRecord,
          };
        }
      }
    }

    const onConflict =
      entity === 'transactions' || entity === 'budgets' ? 'user_id,client_id' : 'id';

    const { data, error } = await supabase
      .from(entity)
      .upsert(record, { onConflict })
      .select()
      .single();

    if (error) {
      return { data: null, error: error.message };
    }

    return { data: data as RemoteRecord };
  }

  async fetchUserRecords(
    entity: SyncEntity,
    userId: string
  ): Promise<{ data: RemoteRecord[]; error?: string }> {
    if (!supabase) {
      return { data: [], error: 'Supabase is not configured' };
    }

    const filterCol = entity === 'profiles' ? 'id' : 'user_id';
    const { data, error } = await supabase.from(entity).select('*').eq(filterCol, userId);

    if (error) {
      return { data: [], error: error.message };
    }
    return { data: (data ?? []) as RemoteRecord[] };
  }
}

export const supabaseTransport = new SupabaseSyncTransport();

async function enqueueSync(
  database: FinTrackDB,
  userId: string,
  entity: SyncEntity,
  entityId: string,
  operation: 'upsert' | 'delete',
  payload: Record<string, unknown>
): Promise<void> {
  const now = new Date().toISOString();
  const existing = await database.syncQueue
    .where('entityId')
    .equals(entityId)
    .and((item) => item.userId === userId && item.entity === entity)
    .first();

  if (existing && existing.id !== undefined) {
    await database.syncQueue.update(existing.id, {
      operation,
      payload,
      lastError: null,
      updatedAt: now,
    });
    return;
  }

  const queueItem: SyncQueueItem = {
    userId,
    entity,
    entityId,
    operation,
    payload,
    retryCount: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  await database.syncQueue.add(queueItem);
}

export async function seedDefaultsForUser(
  database: FinTrackDB,
  userId: string
): Promise<void> {
  const existingCategories = await database.categories.where('userId').equals(userId).count();
  const now = new Date().toISOString();

  if (existingCategories === 0) {
    const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({
      id: generateId(),
      userId,
      name: c.name,
      type: c.type,
      color: c.color,
      icon: c.icon,
      isDefault: true,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'pending',
    }));
    await database.categories.bulkPut(categories);
    for (const cat of categories) {
      await enqueueSync(database, userId, 'categories', cat.id, 'upsert', toRemoteCategory(cat));
    }
  }

  const existingMethods = await database.paymentMethods.where('userId').equals(userId).count();
  if (existingMethods === 0) {
    const methods: PaymentMethod[] = DEFAULT_PAYMENT_METHODS.map((pm) => ({
      id: generateId(),
      userId,
      name: pm.name,
      type: pm.type,
      isDefault: true,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'pending',
    }));
    await database.paymentMethods.bulkPut(methods);
    for (const pm of methods) {
      await enqueueSync(
        database,
        userId,
        'payment_methods',
        pm.id,
        'upsert',
        toRemotePaymentMethod(pm)
      );
    }
  }
}

export function toRemoteTransaction(tx: Transaction): Record<string, unknown> {
  return {
    id: tx.id,
    user_id: tx.userId,
    client_id: tx.clientId,
    type: tx.type,
    amount: tx.amount,
    title: tx.title,
    note: tx.note,
    occurred_on: tx.occurredOn,
    category_id: tx.categoryId ?? null,
    payment_method_id: tx.paymentMethodId ?? null,
    recurring_rule_id: tx.recurringRuleId ?? null,
    version: tx.version,
    deleted_at: tx.deletedAt ?? null,
    created_at: tx.createdAt,
    updated_at: tx.updatedAt,
  };
}

export function fromRemoteTransaction(row: RemoteRecord): Transaction {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    clientId: String(row.client_id ?? row.id),
    type: row.type === 'income' ? 'income' : 'expense',
    amount: Number(row.amount),
    title: String(row.title ?? ''),
    note: String(row.note ?? ''),
    occurredOn: String(row.occurred_on),
    categoryId: (row.category_id as string | null) ?? null,
    paymentMethodId: (row.payment_method_id as string | null) ?? null,
    recurringRuleId: (row.recurring_rule_id as string | null) ?? null,
    version: Number(row.version ?? 1),
    deletedAt: (row.deleted_at as string | null) ?? null,
    createdAt: String(row.created_at ?? row.updated_at),
    updatedAt: String(row.updated_at),
    syncStatus: 'synced',
    lastSyncError: null,
  };
}

export function toRemoteBudget(b: Budget): Record<string, unknown> {
  return {
    id: b.id,
    user_id: b.userId,
    client_id: b.clientId,
    month: b.month,
    category_id: b.categoryId ?? null,
    amount: b.amount,
    alert_threshold: b.alertThreshold,
    version: b.version,
    deleted_at: b.deletedAt ?? null,
    created_at: b.createdAt,
    updated_at: b.updatedAt,
  };
}

export function fromRemoteBudget(row: RemoteRecord): Budget {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    clientId: String(row.client_id ?? row.id),
    month: String(row.month),
    categoryId: (row.category_id as string | null) ?? null,
    amount: Number(row.amount),
    alertThreshold: Number(row.alert_threshold ?? 80),
    version: Number(row.version ?? 1),
    deletedAt: (row.deleted_at as string | null) ?? null,
    createdAt: String(row.created_at ?? row.updated_at),
    updatedAt: String(row.updated_at),
    syncStatus: 'synced',
    lastSyncError: null,
  };
}

export function toRemoteCategory(c: Category): Record<string, unknown> {
  return {
    id: c.id,
    user_id: c.userId,
    name: c.name,
    type: c.type,
    color: c.color,
    icon: c.icon,
    is_default: c.isDefault,
    deleted_at: c.deletedAt ?? null,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  };
}

export function fromRemoteCategory(row: RemoteRecord): Category {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    type: row.type === 'income' ? 'income' : 'expense',
    color: String(row.color ?? '#6366f1'),
    icon: String(row.icon ?? 'tag'),
    isDefault: Boolean(row.is_default),
    deletedAt: (row.deleted_at as string | null) ?? null,
    createdAt: String(row.created_at ?? row.updated_at),
    updatedAt: String(row.updated_at),
    syncStatus: 'synced',
  };
}

export function toRemotePaymentMethod(pm: PaymentMethod): Record<string, unknown> {
  return {
    id: pm.id,
    user_id: pm.userId,
    name: pm.name,
    type: pm.type,
    is_default: pm.isDefault,
    deleted_at: pm.deletedAt ?? null,
    created_at: pm.createdAt,
    updated_at: pm.updatedAt,
  };
}

export function fromRemotePaymentMethod(row: RemoteRecord): PaymentMethod {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    type: (row.type as PaymentMethod['type']) ?? 'other',
    isDefault: Boolean(row.is_default),
    deletedAt: (row.deleted_at as string | null) ?? null,
    createdAt: String(row.created_at ?? row.updated_at),
    updatedAt: String(row.updated_at),
    syncStatus: 'synced',
  };
}

export function toRemoteRecurringRule(r: RecurringRule): Record<string, unknown> {
  return {
    id: r.id,
    user_id: r.userId,
    type: r.type,
    amount: r.amount,
    title: r.title,
    note: r.note,
    category_id: r.categoryId ?? null,
    payment_method_id: r.paymentMethodId ?? null,
    frequency: r.frequency,
    start_date: r.startDate,
    next_run_date: r.nextRunDate,
    end_date: r.endDate ?? null,
    is_active: r.isActive,
    deleted_at: r.deletedAt ?? null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

export function fromRemoteRecurringRule(row: RemoteRecord): RecurringRule {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type === 'income' ? 'income' : 'expense',
    amount: Number(row.amount),
    title: String(row.title),
    note: String(row.note ?? ''),
    categoryId: (row.category_id as string | null) ?? null,
    paymentMethodId: (row.payment_method_id as string | null) ?? null,
    frequency: row.frequency as RecurrenceFrequency,
    startDate: String(row.start_date),
    nextRunDate: String(row.next_run_date),
    endDate: (row.end_date as string | null) ?? null,
    isActive: Boolean(row.is_active),
    deletedAt: (row.deleted_at as string | null) ?? null,
    createdAt: String(row.created_at ?? row.updated_at),
    updatedAt: String(row.updated_at),
    syncStatus: 'synced',
  };
}

export async function createTransactionOffline(
  userId: string,
  input: {
    type: 'income' | 'expense';
    amount: number;
    title: string;
    note?: string;
    occurredOn: string;
    categoryId?: string | null;
    paymentMethodId?: string | null;
    recurringRuleId?: string | null;
    clientId?: string;
  },
  database: FinTrackDB = defaultDb
): Promise<Transaction> {
  const now = new Date().toISOString();
  const id = generateId();
  const clientId = input.clientId ?? id;

  // Prevent local duplicates by clientId
  const duplicate = await database.transactions
    .where('clientId')
    .equals(clientId)
    .and((t) => t.userId === userId && !t.deletedAt)
    .first();
  if (duplicate) {
    return duplicate;
  }

  const tx: Transaction = {
    id,
    userId,
    clientId,
    type: input.type,
    amount: Math.round(input.amount * 100) / 100,
    title: input.title.trim(),
    note: (input.note ?? '').trim(),
    occurredOn: input.occurredOn,
    categoryId: input.categoryId ?? null,
    paymentMethodId: input.paymentMethodId ?? null,
    recurringRuleId: input.recurringRuleId ?? null,
    version: 1,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    lastSyncError: null,
  };

  await database.transactions.put(tx);
  await enqueueSync(database, userId, 'transactions', tx.id, 'upsert', toRemoteTransaction(tx));
  return tx;
}

export async function updateTransactionOffline(
  userId: string,
  txId: string,
  patch: Partial<
    Pick<
      Transaction,
      'type' | 'amount' | 'title' | 'note' | 'occurredOn' | 'categoryId' | 'paymentMethodId'
    >
  >,
  database: FinTrackDB = defaultDb
): Promise<Transaction | null> {
  const existing = await database.transactions.get(txId);
  if (!existing || existing.userId !== userId) return null;

  const updated: Transaction = {
    ...existing,
    ...patch,
    amount:
      patch.amount !== undefined ? Math.round(patch.amount * 100) / 100 : existing.amount,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    note: patch.note !== undefined ? patch.note.trim() : existing.note,
    version: existing.version + 1,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
    lastSyncError: null,
  };

  await database.transactions.put(updated);
  await enqueueSync(
    database,
    userId,
    'transactions',
    updated.id,
    'upsert',
    toRemoteTransaction(updated)
  );
  return updated;
}

export async function deleteTransactionOffline(
  userId: string,
  txId: string,
  database: FinTrackDB = defaultDb
): Promise<void> {
  const existing = await database.transactions.get(txId);
  if (!existing || existing.userId !== userId) return;

  const now = new Date().toISOString();
  const updated: Transaction = {
    ...existing,
    deletedAt: now,
    updatedAt: now,
    version: existing.version + 1,
    syncStatus: 'pending',
  };

  await database.transactions.put(updated);
  await enqueueSync(
    database,
    userId,
    'transactions',
    updated.id,
    'upsert',
    toRemoteTransaction(updated)
  );
}

export async function saveBudgetOffline(
  userId: string,
  input: {
    id?: string;
    month: string;
    categoryId: string | null;
    amount: number;
    alertThreshold: number;
  },
  database: FinTrackDB = defaultDb
): Promise<Budget> {
  const now = new Date().toISOString();
  const existingByScope = await database.budgets
    .where('userId')
    .equals(userId)
    .and(
      (b) =>
        !b.deletedAt &&
        b.month === input.month &&
        (b.categoryId ?? null) === (input.categoryId ?? null)
    )
    .first();

  const existing = input.id ? await database.budgets.get(input.id) : existingByScope;

  const budget: Budget = existing
    ? {
        ...existing,
        amount: Math.round(input.amount * 100) / 100,
        alertThreshold: input.alertThreshold,
        version: existing.version + 1,
        updatedAt: now,
        syncStatus: 'pending',
        lastSyncError: null,
      }
    : {
        id: generateId(),
        userId,
        clientId: generateId(),
        month: input.month,
        categoryId: input.categoryId,
        amount: Math.round(input.amount * 100) / 100,
        alertThreshold: input.alertThreshold,
        version: 1,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
        syncStatus: 'pending',
        lastSyncError: null,
      };

  await database.budgets.put(budget);
  await enqueueSync(database, userId, 'budgets', budget.id, 'upsert', toRemoteBudget(budget));
  return budget;
}

export async function deleteBudgetOffline(
  userId: string,
  budgetId: string,
  database: FinTrackDB = defaultDb
): Promise<void> {
  const existing = await database.budgets.get(budgetId);
  if (!existing || existing.userId !== userId) return;

  const now = new Date().toISOString();
  const updated: Budget = {
    ...existing,
    deletedAt: now,
    updatedAt: now,
    version: existing.version + 1,
    syncStatus: 'pending',
  };
  await database.budgets.put(updated);
  await enqueueSync(database, userId, 'budgets', updated.id, 'upsert', toRemoteBudget(updated));
}

export async function createCategoryOffline(
  userId: string,
  input: { name: string; type: 'income' | 'expense'; color: string; icon?: string },
  database: FinTrackDB = defaultDb
): Promise<Category> {
  const now = new Date().toISOString();
  const category: Category = {
    id: generateId(),
    userId,
    name: input.name.trim(),
    type: input.type,
    color: input.color,
    icon: input.icon ?? 'tag',
    isDefault: false,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
  };
  await database.categories.put(category);
  await enqueueSync(database, userId, 'categories', category.id, 'upsert', toRemoteCategory(category));
  return category;
}

export async function deleteCategoryOffline(
  userId: string,
  categoryId: string,
  database: FinTrackDB = defaultDb
): Promise<void> {
  const existing = await database.categories.get(categoryId);
  if (!existing || existing.userId !== userId) return;
  const now = new Date().toISOString();
  const updated: Category = {
    ...existing,
    deletedAt: now,
    updatedAt: now,
    syncStatus: 'pending',
  };
  await database.categories.put(updated);
  await enqueueSync(database, userId, 'categories', updated.id, 'upsert', toRemoteCategory(updated));
}

export async function createPaymentMethodOffline(
  userId: string,
  input: { name: string; type: PaymentMethod['type'] },
  database: FinTrackDB = defaultDb
): Promise<PaymentMethod> {
  const now = new Date().toISOString();
  const pm: PaymentMethod = {
    id: generateId(),
    userId,
    name: input.name.trim(),
    type: input.type,
    isDefault: false,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
  };
  await database.paymentMethods.put(pm);
  await enqueueSync(
    database,
    userId,
    'payment_methods',
    pm.id,
    'upsert',
    toRemotePaymentMethod(pm)
  );
  return pm;
}

export async function createRecurringRuleOffline(
  userId: string,
  input: {
    type: 'income' | 'expense';
    amount: number;
    title: string;
    note?: string;
    categoryId?: string | null;
    paymentMethodId?: string | null;
    frequency: RecurrenceFrequency;
    startDate: string;
    nextRunDate: string;
    endDate?: string | null;
  },
  database: FinTrackDB = defaultDb
): Promise<RecurringRule> {
  const now = new Date().toISOString();
  const rule: RecurringRule = {
    id: generateId(),
    userId,
    type: input.type,
    amount: Math.round(input.amount * 100) / 100,
    title: input.title.trim(),
    note: (input.note ?? '').trim(),
    categoryId: input.categoryId ?? null,
    paymentMethodId: input.paymentMethodId ?? null,
    frequency: input.frequency,
    startDate: input.startDate,
    nextRunDate: input.nextRunDate,
    endDate: input.endDate ?? null,
    isActive: true,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
  };
  await database.recurringRules.put(rule);
  await enqueueSync(
    database,
    userId,
    'recurring_rules',
    rule.id,
    'upsert',
    toRemoteRecurringRule(rule)
  );
  return rule;
}

export async function toggleRecurringRuleOffline(
  userId: string,
  ruleId: string,
  isActive: boolean,
  database: FinTrackDB = defaultDb
): Promise<void> {
  const existing = await database.recurringRules.get(ruleId);
  if (!existing || existing.userId !== userId) return;
  const updated: RecurringRule = {
    ...existing,
    isActive,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
  await database.recurringRules.put(updated);
  await enqueueSync(
    database,
    userId,
    'recurring_rules',
    updated.id,
    'upsert',
    toRemoteRecurringRule(updated)
  );
}

export async function saveProfileOffline(
  profile: UserProfile,
  database: FinTrackDB = defaultDb
): Promise<UserProfile> {
  const updated: UserProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
  await database.profiles.put(updated);
  await enqueueSync(database, profile.id, 'profiles', profile.id, 'upsert', {
    id: updated.id,
    email: updated.email,
    full_name: updated.fullName,
    avatar_url: updated.avatarUrl ?? null,
    currency: updated.currency,
    monthly_income_goal: updated.monthlyIncomeGoal,
    theme: updated.theme,
    updated_at: updated.updatedAt,
  });
  return updated;
}

export interface SyncRunResult {
  pushed: number;
  pulled: number;
  failed: number;
  conflicts: number;
  skippedOffline: boolean;
}

const ENTITY_PUSH_ORDER: Record<SyncEntity, number> = {
  profiles: 0,
  categories: 1,
  payment_methods: 2,
  recurring_rules: 3,
  budgets: 4,
  transactions: 5,
};

async function markEntitySyncState(
  database: FinTrackDB,
  entity: SyncEntity,
  entityId: string,
  status: 'synced' | 'error' | 'conflict',
  error?: string | null
): Promise<void> {
  switch (entity) {
    case 'transactions':
      await database.transactions.update(entityId, {
        syncStatus: status,
        lastSyncError: error ?? null,
      });
      break;
    case 'budgets':
      await database.budgets.update(entityId, {
        syncStatus: status,
        lastSyncError: error ?? null,
      });
      break;
    case 'categories':
      await database.categories.update(entityId, { syncStatus: status });
      break;
    case 'payment_methods':
      await database.paymentMethods.update(entityId, { syncStatus: status });
      break;
    case 'recurring_rules':
      await database.recurringRules.update(entityId, { syncStatus: status });
      break;
    case 'profiles':
      await database.profiles.update(entityId, { syncStatus: status });
      break;
  }
}

export async function runSync(
  userId: string,
  options?: {
    database?: FinTrackDB;
    transport?: SyncTransport;
    isOnline?: boolean;
  }
): Promise<SyncRunResult> {
  const database = options?.database ?? defaultDb;
  const transport = options?.transport ?? supabaseTransport;
  const isOnline =
    options?.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);

  if (!isOnline) {
    return { pushed: 0, pulled: 0, failed: 0, conflicts: 0, skippedOffline: true };
  }

  let pushed = 0;
  let pulled = 0;
  let failed = 0;
  let conflicts = 0;

  // 1. Push pending outbox items in dependency order (categories/payment_methods before transactions)
  const queueItems = await database.syncQueue.where('userId').equals(userId).toArray();
  queueItems.sort((a, b) => {
    const orderDiff = ENTITY_PUSH_ORDER[a.entity] - ENTITY_PUSH_ORDER[b.entity];
    return orderDiff !== 0 ? orderDiff : a.createdAt.localeCompare(b.createdAt);
  });

  for (const item of queueItems) {
    const result = await transport.upsertRecord(item.entity, item.payload);

    if (result.error) {
      failed += 1;
      if (item.id !== undefined) {
        await database.syncQueue.update(item.id, {
          retryCount: item.retryCount + 1,
          lastError: result.error,
          updatedAt: new Date().toISOString(),
        });
      }
      await markEntitySyncState(database, item.entity, item.entityId, 'error', result.error);
      continue;
    }

    if (result.conflict) {
      conflicts += 1;
      const conflictRecord: SyncConflict = {
        id: generateId(),
        userId,
        entity: item.entity as 'transactions' | 'budgets',
        entityId: item.entityId,
        localVersion: Number(item.payload.version ?? 1),
        remoteVersion: Number(result.conflict.version ?? 1),
        resolution: 'server_wins',
        summary: `Newer server version (${result.conflict.version}) kept over offline edit.`,
        resolvedAt: new Date().toISOString(),
      };
      await database.syncConflicts.put(conflictRecord);
      if (item.entity === 'transactions') {
        await database.transactions.put(fromRemoteTransaction(result.conflict));
      } else if (item.entity === 'budgets') {
        await database.budgets.put(fromRemoteBudget(result.conflict));
      }
      if (item.id !== undefined) {
        await database.syncQueue.delete(item.id);
      }
      continue;
    }

    // Success: reconcile canonical server data & remove from queue
    pushed += 1;
    if (result.data) {
      if (item.entity === 'transactions') {
        await database.transactions.put(fromRemoteTransaction(result.data));
      } else if (item.entity === 'budgets') {
        await database.budgets.put(fromRemoteBudget(result.data));
      } else if (item.entity === 'categories') {
        await database.categories.put(fromRemoteCategory(result.data));
      } else if (item.entity === 'payment_methods') {
        await database.paymentMethods.put(fromRemotePaymentMethod(result.data));
      } else if (item.entity === 'recurring_rules') {
        await database.recurringRules.put(fromRemoteRecurringRule(result.data));
      }
    } else {
      await markEntitySyncState(database, item.entity, item.entityId, 'synced', null);
    }

    if (item.id !== undefined) {
      await database.syncQueue.delete(item.id);
    }
  }

  // 2. Pull remote updates without overwriting remaining pending local items
  const pendingQueueIds = new Set(
    (await database.syncQueue.where('userId').equals(userId).toArray()).map((q) => q.entityId)
  );

  const categoriesRes = await transport.fetchUserRecords('categories', userId);
  if (!categoriesRes.error) {
    for (const row of categoriesRes.data) {
      if (!pendingQueueIds.has(String(row.id))) {
        await database.categories.put(fromRemoteCategory(row));
        pulled += 1;
      }
    }
  }

  const pmRes = await transport.fetchUserRecords('payment_methods', userId);
  if (!pmRes.error) {
    for (const row of pmRes.data) {
      if (!pendingQueueIds.has(String(row.id))) {
        await database.paymentMethods.put(fromRemotePaymentMethod(row));
        pulled += 1;
      }
    }
  }

  const recurringRes = await transport.fetchUserRecords('recurring_rules', userId);
  if (!recurringRes.error) {
    for (const row of recurringRes.data) {
      if (!pendingQueueIds.has(String(row.id))) {
        await database.recurringRules.put(fromRemoteRecurringRule(row));
        pulled += 1;
      }
    }
  }

  const budgetsRes = await transport.fetchUserRecords('budgets', userId);
  if (!budgetsRes.error) {
    for (const row of budgetsRes.data) {
      if (!pendingQueueIds.has(String(row.id))) {
        await database.budgets.put(fromRemoteBudget(row));
        pulled += 1;
      }
    }
  }

  const txRes = await transport.fetchUserRecords('transactions', userId);
  if (!txRes.error) {
    for (const row of txRes.data) {
      if (!pendingQueueIds.has(String(row.id))) {
        await database.transactions.put(fromRemoteTransaction(row));
        pulled += 1;
      }
    }
  }

  return { pushed, pulled, failed, conflicts, skippedOffline: false };
}
