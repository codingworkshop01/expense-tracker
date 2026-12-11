import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { CategoryBreakdownChart, IncomeExpenseChart } from '@/components/charts/FinanceCharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/db';
import { downloadCsvReport, downloadPdfReport } from '@/lib/export';
import { aggregateByCategory, aggregateByPeriod, computeSummary } from '@/lib/finance';
import { currentMonthISO, formatCurrency } from '@/lib/utils';
import type { ReportPeriod } from '@/types/finance';

export function ReportsPage() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const currency = user?.currency ?? 'BDT';
  const [period, setPeriod] = useState<ReportPeriod>('monthly');

  const transactions =
    useLiveQuery(() => db.transactions.where('userId').equals(userId).toArray(), [userId]) ??
    [];
  const categories =
    useLiveQuery(() => db.categories.where('userId').equals(userId).toArray(), [userId]) ?? [];
  const paymentMethods =
    useLiveQuery(() => db.paymentMethods.where('userId').equals(userId).toArray(), [userId]) ??
    [];

  const activeTransactions = useMemo(
    () => transactions.filter((t) => !t.deletedAt),
    [transactions]
  );

  const periodData = useMemo(
    () => aggregateByPeriod(activeTransactions, period),
    [activeTransactions, period]
  );

  const expenseCategories = useMemo(
    () => aggregateByCategory(activeTransactions, categories, 'expense'),
    [activeTransactions, categories]
  );

  const incomeCategories = useMemo(
    () => aggregateByCategory(activeTransactions, categories, 'income'),
    [activeTransactions, categories]
  );

  const summary = useMemo(
    () => computeSummary(activeTransactions, currentMonthISO()),
    [activeTransactions]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Financial Reports</h1>
          <p className="text-sm text-muted-foreground">
            Analyze daily, weekly, monthly, and yearly performance or export statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() =>
              downloadCsvReport(
                activeTransactions,
                categories,
                paymentMethods,
                `fintrack-${period}-report.csv`
              )
            }
            disabled={activeTransactions.length === 0}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV
          </Button>
          <Button
            onClick={() =>
              downloadPdfReport(activeTransactions, categories, paymentMethods, {
                currency,
                monthLabel: currentMonthISO(),
                filename: `fintrack-${period}-report.pdf`,
              })
            }
            disabled={activeTransactions.length === 0}
          >
            <FileText className="h-4 w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Period Switcher */}
      <div className="inline-flex rounded-xl border bg-card p-1 gap-1">
        {(['daily', 'weekly', 'monthly', 'yearly'] as ReportPeriod[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
              period === p
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Inflow</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.totalIncome, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Outflow</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold text-rose-600 dark:text-rose-400">
              {formatCurrency(summary.totalExpenses, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Cashflow</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xl font-bold">{formatCurrency(summary.totalBalance, currency)}</p>
          </CardContent>
        </Card>
      </div>

      <IncomeExpenseChart
        data={periodData}
        currency={currency}
        title={`${period.charAt(0).toUpperCase() + period.slice(1)} Income vs Expense`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CategoryBreakdownChart
          data={expenseCategories}
          currency={currency}
          title="Expense Categories (All Time)"
          emptyMessage="No categorized expenses for this period yet."
        />
        <CategoryBreakdownChart
          data={incomeCategories}
          currency={currency}
          title="Income Sources (All Time)"
          description="Breakdown of incoming cashflow"
          emptyMessage="No categorized income for this period yet."
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Period Summary Table ({period})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {periodData.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No data available yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-4">Period</th>
                    <th className="py-2 pr-4 text-right">Income</th>
                    <th className="py-2 pr-4 text-right">Expenses</th>
                    <th className="py-2 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {periodData.map((row) => (
                    <tr key={row.key}>
                      <td className="py-2.5 pr-4 font-medium">{row.label}</td>
                      <td className="py-2.5 pr-4 text-right text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(row.income, currency)}
                      </td>
                      <td className="py-2.5 pr-4 text-right text-rose-600 dark:text-rose-400">
                        {formatCurrency(row.expense, currency)}
                      </td>
                      <td className="py-2.5 text-right font-semibold">
                        {formatCurrency(row.net, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
