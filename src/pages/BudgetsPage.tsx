import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldLabel, Input, SelectField } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/db';
import { computeBudgetProgress } from '@/lib/finance';
import { deleteBudgetOffline, saveBudgetOffline } from '@/lib/sync';
import { currentMonthISO, formatCurrency } from '@/lib/utils';
import { budgetSchema, type BudgetInput } from '@/lib/validations';

export function BudgetsPage() {
  const { user, triggerSync } = useAuth();
  const userId = user?.id ?? '';
  const currency = user?.currency ?? 'BDT';
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());

  const budgets =
    useLiveQuery(() => db.budgets.where('userId').equals(userId).toArray(), [userId]) ?? [];
  const transactions =
    useLiveQuery(() => db.transactions.where('userId').equals(userId).toArray(), [userId]) ??
    [];
  const categories =
    useLiveQuery(() => db.categories.where('userId').equals(userId).toArray(), [userId]) ?? [];

  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.deletedAt && c.type === 'expense'),
    [categories]
  );

  const progressList = useMemo(
    () => computeBudgetProgress(budgets, transactions, categories, selectedMonth),
    [budgets, transactions, categories, selectedMonth]
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BudgetInput>({
    resolver: zodResolver(budgetSchema),
    defaultValues: {
      month: selectedMonth,
      categoryId: null,
      amount: undefined,
      alertThreshold: 80,
    },
  });

  const onSubmit = async (values: BudgetInput) => {
    await saveBudgetOffline(userId, {
      month: selectedMonth,
      categoryId: values.categoryId || null,
      amount: values.amount,
      alertThreshold: values.alertThreshold,
    });
    reset({
      month: selectedMonth,
      categoryId: null,
      amount: undefined,
      alertThreshold: 80,
    });
    void triggerSync();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Budget Management</h1>
          <p className="text-sm text-muted-foreground">
            Set overall monthly and category spending limits with real-time alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <FieldLabel htmlFor="budget-month" className="mb-0">
            Month
          </FieldLabel>
          <Input
            id="budget-month"
            type="month"
            className="w-44"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          />
        </div>
      </div>

      {/* Create / Update Budget Form */}
      <Card>
        <CardHeader>
          <CardTitle>Set Monthly or Category Budget</CardTitle>
          <CardDescription>
            Choose &quot;Overall Monthly Budget&quot; or a specific expense category for{' '}
            {selectedMonth}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <FieldLabel htmlFor="b-cat">Scope</FieldLabel>
              <SelectField id="b-cat" {...register('categoryId')}>
                <option value="">Overall Monthly Budget</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div>
              <FieldLabel htmlFor="b-amount">Limit Amount ({currency})</FieldLabel>
              <Input
                id="b-amount"
                type="number"
                step="0.01"
                placeholder="500.00"
                {...register('amount')}
              />
              {errors.amount ? (
                <p className="text-xs text-destructive mt-1">{errors.amount.message}</p>
              ) : null}
            </div>
            <div>
              <FieldLabel htmlFor="b-thresh">Alert Threshold (%)</FieldLabel>
              <Input
                id="b-thresh"
                type="number"
                min={1}
                max={100}
                {...register('alertThreshold')}
              />
            </div>
            <Button type="submit" disabled={isSubmitting}>
              <Plus className="h-4 w-4" />
              Save Budget
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Budget Cards */}
      {progressList.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No budgets configured for {selectedMonth}. Create one above to monitor spending.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {progressList.map((item) => {
            const barWidth = Math.min(item.percentage, 100);
            const barColor =
              item.status === 'exceeded'
                ? 'bg-rose-500'
                : item.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';

            return (
              <Card key={item.budget.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.label}
                    </CardTitle>
                    <CardDescription>
                      Alert at {item.budget.alertThreshold}% • Sync: {item.budget.syncStatus}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.status === 'exceeded' ? (
                      <Badge variant="danger">
                        <AlertTriangle className="h-3 w-3" />
                        Exceeded
                      </Badge>
                    ) : item.status === 'warning' ? (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" />
                        Near Limit
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        On Track
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${item.label} budget`}
                      onClick={() => {
                        void deleteBudgetOffline(userId, item.budget.id).then(() => triggerSync());
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span>
                      Spent: <strong>{formatCurrency(item.spent, currency)}</strong> of{' '}
                      {formatCurrency(item.budget.amount, currency)} ({item.percentage}%)
                    </span>
                    <span
                      className={
                        item.remaining < 0
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : 'font-semibold text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      {item.remaining < 0
                        ? `Over by ${formatCurrency(Math.abs(item.remaining), currency)}`
                        : `${formatCurrency(item.remaining, currency)} left`}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
