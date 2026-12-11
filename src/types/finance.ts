export type TransactionType = 'income' | 'expense';
export type SyncStatus = 'synced' | 'pending' | 'conflict' | 'error';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type PaymentMethodType = 'cash' | 'bank' | 'card' | 'mobile_wallet' | 'other';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  currency: string;
  monthlyIncomeGoal: number;
  theme: ThemeMode;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  isDefault: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface PaymentMethod {
  id: string;
  userId: string;
  name: string;
  type: PaymentMethodType;
  isDefault: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface RecurringRule {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  title: string;
  note: string;
  categoryId?: string | null;
  paymentMethodId?: string | null;
  frequency: RecurrenceFrequency;
  startDate: string;
  nextRunDate: string;
  endDate?: string | null;
  isActive: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface Transaction {
  id: string;
  userId: string;
  clientId: string;
  type: TransactionType;
  amount: number;
  title: string;
  note: string;
  occurredOn: string; // YYYY-MM-DD
  categoryId?: string | null;
  paymentMethodId?: string | null;
  recurringRuleId?: string | null;
  version: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  lastSyncError?: string | null;
}

export interface Budget {
  id: string;
  userId: string;
  clientId: string;
  month: string; // YYYY-MM
  categoryId: string | null; // null = overall monthly budget
  amount: number;
  alertThreshold: number; // 1..100
  version: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  lastSyncError?: string | null;
}

export type SyncEntity =
  | 'profiles'
  | 'categories'
  | 'payment_methods'
  | 'recurring_rules'
  | 'transactions'
  | 'budgets';

export interface SyncQueueItem {
  id?: number;
  userId: string;
  entity: SyncEntity;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  retryCount: number;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncConflict {
  id: string;
  userId: string;
  entity: 'transactions' | 'budgets';
  entityId: string;
  localVersion: number;
  remoteVersion: number;
  resolution: 'server_wins' | 'client_wins';
  summary: string;
  resolvedAt: string;
}

export interface TransactionFilters {
  search?: string;
  type?: 'all' | TransactionType;
  categoryId?: string;
  paymentMethodId?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
}

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
