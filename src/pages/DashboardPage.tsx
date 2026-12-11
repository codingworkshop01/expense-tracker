import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CategoryBreakdownChart, IncomeExpenseChart } from '@/components/charts/FinanceCharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/db';
import {
  aggregateByCategory,
  aggregateByPeriod,
  computeBudgetProgress,
  computeSummary,
  filterAndSortTransactions,
} from '@/lib/finance';
import { currentMonthISO, formatCurrency, formatDate } from '@/lib/utils';

export function DashboardPage({ onQuickAdd }: { onQuickAdd: () => void }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const currency = user?.currency ?? 'BDT';
  const currentMonth = currentMonthISO();

  const transactions =
    useLiveQuery(
      () => db.transactions.where('userId').equals(userId).toArray(),
      [userId]
    ) ?? [];
  const categories =
    useLiveQuery(
      () => db.categories.where('userId').equals(userId).toArray(),
      [userId]
    ) ?? [];
  const budgets =
    useLiveQuery(
      () => db.budgets.where('userId').equals(userId).toArray(),
      [userId]
    ) ?? [];

  const summary = useMemo(
    () => computeSummary(transactions, currentMonth),
    [transactions, currentMonth]
  );

  const monthlySeries = useMemo(
    () => aggregateByPeriod(transactions, 'monthly').slice(-6),
    [transactions]
  );

  const categoryBreakdown = useMemo(
    () => aggregateByCategory(transactions, categories, 'expense', currentMonth),
    [transactions, categories, currentMonth]
  );

  const budgetAlerts = useMemo(
    () =>
      computeBudgetProgress(budgets, transactions, categories, currentMonth).filter(
        (b) => b.status !== 'ok'
      ),
    [budgets, transactions, categories, currentMonth]
  );

  const recentTransactions = useMemo(
    () => filterAndSortTransactions(transactions, { sortBy: 'date_desc' }).slice(0, 6),
    [transactions]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Financial Overview</h1>
          <p className="text-sm text-muted-foreground">
            Track your net balance, cashflow, and spending health for {currentMonth}.
          </p>
        </div>
        <Button onClick={onQuickAdd}>
          <Plus className="h-4 w-4" />
          Add Transaction
        </Button>
      </div>

      {/* Budget Alert Banner */}
      {budgetAlerts.length > 0 ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                {budgetAlerts.length} budget alert{budgetAlerts.length > 1 ? 's' : ''} this month
              </p>
              <p className="text-xs text-amber-700/90 dark:text-amber-300/80">
                {budgetAlerts
                  .map((a) => `${a.label} (${a.percentage}% used)`)
                  .join(' • ')}
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/budgets">Review Budgets</Link>
          </Button>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Balance</CardDescription>
            <Wallet className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(summary.totalBalance, currency)}</p>
            <p className="text-xs text-muted-foreground mt-1">All-time net cashflow</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Income</CardDescription>
            <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.totalIncome, currency)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              This month: {formatCurrency(summary.monthlyIncome, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Expenses</CardDescription>
            <ArrowUpRight className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              {formatCurrency(summary.totalExpenses, currency)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              This month: {formatCurrency(summary.monthlyExpenses, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Monthly Savings</CardDescription>
            <PiggyBank className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(summary.monthlySavings, currency)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Savings rate: {summary.savingsRate}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <IncomeExpenseChart data={monthlySeries} currency={currency} />
        <CategoryBreakdownChart
          data={categoryBreakdown}
          currency={currency}
          description={`Expenses by category in ${currentMonth}`}
        />
      </div>

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Transactions</CardTitle>
            <CardDescription>Your latest recorded activity</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/transactions">View All</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recentTransactions.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-muted-foreground">
                No transactions yet. Add your first income or expense—even offline!
              </p>
              <Button size="sm" onClick={onQuickAdd}>
                <Plus className="h-4 w-4" />
                Create First Transaction
              </Button>
            </div>
          ) : (
            <div className="divide-y">
              {recentTransactions.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: cat?.color ?? '#64748b' }}
                      />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{tx.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {cat?.name ?? 'Uncategorized'} • {formatDate(tx.occurredOn)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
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
                      <span
                        className={`font-semibold ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
