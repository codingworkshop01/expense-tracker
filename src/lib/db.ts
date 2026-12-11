import Dexie, { type Table } from 'dexie';
import type {
  Budget,
  Category,
  PaymentMethod,
  RecurringRule,
  SyncConflict,
  SyncQueueItem,
  Transaction,
  UserProfile,
} from '@/types/finance';

export class FinTrackDB extends Dexie {
  profiles!: Table<UserProfile, string>;
  categories!: Table<Category, string>;
  paymentMethods!: Table<PaymentMethod, string>;
  recurringRules!: Table<RecurringRule, string>;
  transactions!: Table<Transaction, string>;
  budgets!: Table<Budget, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  syncConflicts!: Table<SyncConflict, string>;

  constructor(name = 'fintrack-pwa-db') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      categories: 'id, userId, type, updatedAt, syncStatus',
      paymentMethods: 'id, userId, updatedAt, syncStatus',
      recurringRules: 'id, userId, nextRunDate, isActive, syncStatus',
      transactions: 'id, userId, clientId, type, occurredOn, categoryId, updatedAt, syncStatus',
      budgets: 'id, userId, clientId, month, categoryId, updatedAt, syncStatus',
      syncQueue: '++id, userId, entity, entityId, createdAt',
      syncConflicts: 'id, userId, entity, resolvedAt',
    });
  }
}

export const db = new FinTrackDB();

export const DEFAULT_CATEGORIES: Array<{
  name: string;
  type: 'income' | 'expense';
  color: string;
  icon: string;
}> = [
  { name: 'Salary', type: 'income', color: '#10b981', icon: 'briefcase' },
  { name: 'Freelance', type: 'income', color: '#14b8a6', icon: 'laptop' },
  { name: 'Investments', type: 'income', color: '#06b6d4', icon: 'trending-up' },
  { name: 'Other Income', type: 'income', color: '#3b82f6', icon: 'plus-circle' },
  { name: 'Food & Dining', type: 'expense', color: '#f97316', icon: 'utensils' },
  { name: 'Transport', type: 'expense', color: '#eab308', icon: 'car' },
  { name: 'Housing & Utilities', type: 'expense', color: '#8b5cf6', icon: 'home' },
  { name: 'Shopping', type: 'expense', color: '#ec4899', icon: 'shopping-bag' },
  { name: 'Healthcare', type: 'expense', color: '#ef4444', icon: 'heart-pulse' },
  { name: 'Entertainment', type: 'expense', color: '#6366f1', icon: 'film' },
  { name: 'Education', type: 'expense', color: '#0ea5e9', icon: 'book-open' },
  { name: 'Other Expense', type: 'expense', color: '#64748b', icon: 'tag' },
];

export const DEFAULT_PAYMENT_METHODS: Array<{
  name: string;
  type: PaymentMethod['type'];
}> = [
  { name: 'Cash', type: 'cash' },
  { name: 'Bank Account', type: 'bank' },
  { name: 'Credit Card', type: 'card' },
  { name: 'Debit Card', type: 'card' },
  { name: 'Mobile Wallet', type: 'mobile_wallet' },
];
