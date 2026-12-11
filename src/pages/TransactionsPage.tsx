import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit2, Pause, Play, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import { TransactionDialog } from '@/components/transactions/TransactionDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, SelectField } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/db';
import { filterAndSortTransactions } from '@/lib/finance';
import { deleteTransactionOffline, toggleRecurringRuleOffline } from '@/lib/sync';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Transaction, TransactionFilters } from '@/types/finance';

export function TransactionsPage() {
  const { user, triggerSync } = useAuth();
  const userId = user?.id ?? '';
  const currency = user?.currency ?? 'BDT';

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [filters, setFilters] = useState<TransactionFilters>({
    search: '',
    type: 'all',
    categoryId: 'all',
    paymentMethodId: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'date_desc',
  });

  const transactions =
    useLiveQuery(() => db.transactions.where('userId').equals(userId).toArray(), [userId]) ??
    [];
  const categories =
    useLiveQuery(() => db.categories.where('userId').equals(userId).toArray(), [userId]) ?? [];
  const paymentMethods =
    useLiveQuery(() => db.paymentMethods.where('userId').equals(userId).toArray(), [userId]) ??
    [];
  const recurringRules =
    useLiveQuery(
      () =>
        db.recurringRules
          .where('userId')
          .equals(userId)
          .and((r) => !r.deletedAt)
          .toArray(),
      [userId]
    ) ?? [];

  const filtered = useMemo(
    () => filterAndSortTransactions(transactions, filters),
    [transactions, filters]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const pmMap = useMemo(
    () => new Map(paymentMethods.map((p) => [p.id, p])),
    [paymentMethods]
  );

  const handleDelete = async (txId: string) => {
    await deleteTransactionOffline(userId, txId);
    void triggerSync();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>
          <p className="text-sm text-muted-foreground">
            Manage income, expenses, filters, and recurring schedules offline or online.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add Transaction
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              placeholder="Search title or notes..."
              className="pl-9"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            />
          </div>

          <SelectField
            value={filters.type}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                type: e.target.value as TransactionFilters['type'],
              }))
            }
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
          </SelectField>

          <SelectField
            value={filters.categoryId}
            onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))}
          >
            <option value="all">All Categories</option>
            {categories
              .filter((c) => !c.deletedAt)
              .map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
          </SelectField>

          <Input
            type="date"
            aria-label="From date"
            value={filters.dateFrom}
            onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
          />

          <SelectField
            value={filters.sortBy}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                sortBy: e.target.value as TransactionFilters['sortBy'],
              }))
            }
          >
            <option value="date_desc">Newest First</option>
            <option value="date_asc">Oldest First</option>
            <option value="amount_desc">Highest Amount</option>
            <option value="amount_asc">Lowest Amount</option>
          </SelectField>
        </CardContent>
      </Card>

      {/* Transactions List / Table */}
      <Card>
        <CardHeader>
          <CardTitle>Ledger ({filtered.length})</CardTitle>
          <CardDescription>All entries saved locally in IndexedDB</CardDescription>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No transactions match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Title & Note</th>
                    <th className="py-2.5 pr-3 hidden md:table-cell">Category</th>
                    <th className="py-2.5 pr-3 hidden md:table-cell">Method</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3 text-right">Amount</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((tx) => {
                    const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                    const pm = tx.paymentMethodId ? pmMap.get(tx.paymentMethodId) : undefined;
                    return (
                      <tr key={tx.id} className="hover:bg-muted/40">
                        <td className="py-3 pr-3 whitespace-nowrap text-xs text-muted-foreground">
                          {formatDate(tx.occurredOn)}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-medium">{tx.title}</p>
                          {tx.note ? (
                            <p className="text-xs text-muted-foreground line-clamp-1">{tx.note}</p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 hidden md:table-cell">
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat?.color ?? '#64748b' }}
                            />
                            {cat?.name ?? 'Uncategorized'}
                          </span>
                        </td>
                        <td className="py-3 pr-3 hidden md:table-cell text-xs text-muted-foreground">
                          {pm?.name ?? 'Unspecified'}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge
                            variant={
                              tx.syncStatus === 'synced'
                                ? 'success'
                                : tx.syncStatus === 'error'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {tx.syncStatus}
                          </Badge>
                        </td>
                        <td
                          className={`py-3 pr-3 text-right font-semibold whitespace-nowrap ${
                            tx.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatCurrency(tx.amount, currency)}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${tx.title}`}
                            onClick={() => {
                              setEditing(tx);
                              setDialogOpen(true);
                            }}
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${tx.title}`}
                            onClick={() => void handleDelete(tx.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recurring Rules */}
      {recurringRules.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-primary" />
              Recurring Schedules
            </CardTitle>
            <CardDescription>
              Automatically generated when due, even offline
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {recurringRules.map((rule) => (
              <div key={rule.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">
                    {rule.title}{' '}
                    <span className="text-xs text-muted-foreground capitalize">
                      ({rule.frequency})
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Next run: {formatDate(rule.nextRunDate)} •{' '}
                    {formatCurrency(rule.amount, currency)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={rule.isActive ? 'success' : 'neutral'}>
                    {rule.isActive ? 'Active' : 'Paused'}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void toggleRecurringRuleOffline(userId, rule.id, !rule.isActive)
                    }
                  >
                    {rule.isActive ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Resume
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <TransactionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        userId={userId}
        categories={categories}
        paymentMethods={paymentMethods}
        editing={editing}
        onSaved={() => void triggerSync()}
      />
    </div>
  );
}
