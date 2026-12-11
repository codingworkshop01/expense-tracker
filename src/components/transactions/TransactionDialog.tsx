import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { FieldLabel, Input, SelectField } from '@/components/ui/input';
import { advanceDate } from '@/lib/recurring';
import {
  createRecurringRuleOffline,
  createTransactionOffline,
  updateTransactionOffline,
} from '@/lib/sync';
import { todayISO } from '@/lib/utils';
import { transactionSchema, type TransactionInput } from '@/lib/validations';
import type { Category, PaymentMethod, Transaction } from '@/types/finance';

interface TransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  categories: Category[];
  paymentMethods: PaymentMethod[];
  editing?: Transaction | null;
  onSaved?: () => void;
}

export function TransactionDialog({
  open,
  onOpenChange,
  userId,
  categories,
  paymentMethods,
  editing,
  onSaved,
}: TransactionDialogProps) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TransactionInput>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: 'expense',
      amount: undefined,
      title: '',
      note: '',
      occurredOn: todayISO(),
      categoryId: null,
      paymentMethodId: null,
      isRecurring: false,
      frequency: 'monthly',
      endDate: null,
    },
  });

  const selectedType = watch('type');
  const isRecurring = watch('isRecurring');
  const wasOpenRef = useRef(false);

  const filteredCategories = categories.filter(
    (c) => !c.deletedAt && c.type === selectedType
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      if (editing) {
        reset({
          type: editing.type,
          amount: editing.amount,
          title: editing.title,
          note: editing.note,
          occurredOn: editing.occurredOn,
          categoryId: editing.categoryId ?? null,
          paymentMethodId: editing.paymentMethodId ?? null,
          isRecurring: false,
          frequency: 'monthly',
          endDate: null,
        });
      } else {
        const defaultExpCat = categories.find((c) => !c.deletedAt && c.type === 'expense');
        const defaultPm = paymentMethods.find((p) => !p.deletedAt);
        reset({
          type: 'expense',
          amount: undefined,
          title: '',
          note: '',
          occurredOn: todayISO(),
          categoryId: defaultExpCat?.id ?? null,
          paymentMethodId: defaultPm?.id ?? null,
          isRecurring: false,
          frequency: 'monthly',
          endDate: null,
        });
      }
    }
    wasOpenRef.current = open;
  }, [open, editing, reset, categories, paymentMethods]);

  const handleTypeSwitch = (nextType: 'income' | 'expense') => {
    setValue('type', nextType);
    const firstMatch = categories.find((c) => !c.deletedAt && c.type === nextType);
    setValue('categoryId', firstMatch?.id ?? null);
  };

  const onSubmit = async (values: TransactionInput) => {
    if (editing) {
      await updateTransactionOffline(userId, editing.id, {
        type: values.type,
        amount: values.amount,
        title: values.title,
        note: values.note ?? '',
        occurredOn: values.occurredOn,
        categoryId: values.categoryId || null,
        paymentMethodId: values.paymentMethodId || null,
      });
    } else {
      let recurringRuleId: string | null = null;
      if (values.isRecurring && values.frequency) {
        const nextRun = advanceDate(values.occurredOn, values.frequency);
        const rule = await createRecurringRuleOffline(userId, {
          type: values.type,
          amount: values.amount,
          title: values.title,
          note: values.note ?? '',
          categoryId: values.categoryId || null,
          paymentMethodId: values.paymentMethodId || null,
          frequency: values.frequency,
          startDate: values.occurredOn,
          nextRunDate: nextRun,
          endDate: values.endDate || null,
        });
        recurringRuleId = rule.id;
      }

      await createTransactionOffline(userId, {
        type: values.type,
        amount: values.amount,
        title: values.title,
        note: values.note ?? '',
        occurredOn: values.occurredOn,
        categoryId: values.categoryId || null,
        paymentMethodId: values.paymentMethodId || null,
        recurringRuleId,
      });
    }

    onSaved?.();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={editing ? 'Edit Transaction' : 'New Transaction'}
        description="Saved immediately to IndexedDB and synced automatically when online."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted">
            <button
              type="button"
              onClick={() => handleTypeSwitch('expense')}
              className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                selectedType === 'expense'
                  ? 'bg-card text-rose-600 shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('income')}
              className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                selectedType === 'income'
                  ? 'bg-card text-emerald-600 shadow-sm'
                  : 'text-muted-foreground'
              }`}
            >
              Income
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="tx-amount">Amount</FieldLabel>
              <Input
                id="tx-amount"
                type="number"
                step="0.01"
                placeholder="0.00"
                {...register('amount')}
              />
              {errors.amount ? (
                <p className="text-xs text-destructive mt-1">{errors.amount.message}</p>
              ) : null}
            </div>
            <div>
              <FieldLabel htmlFor="tx-date">Date</FieldLabel>
              <Input id="tx-date" type="date" {...register('occurredOn')} />
              {errors.occurredOn ? (
                <p className="text-xs text-destructive mt-1">{errors.occurredOn.message}</p>
              ) : null}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="tx-title">Title</FieldLabel>
            <Input
              id="tx-title"
              placeholder="e.g., Groceries, Monthly Salary"
              {...register('title')}
            />
            {errors.title ? (
              <p className="text-xs text-destructive mt-1">{errors.title.message}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="tx-category">Category</FieldLabel>
              <SelectField id="tx-category" {...register('categoryId')}>
                <option value="">Uncategorized</option>
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div>
              <FieldLabel htmlFor="tx-pm">Payment Method</FieldLabel>
              <SelectField id="tx-pm" {...register('paymentMethodId')}>
                <option value="">Unspecified</option>
                {paymentMethods
                  .filter((p) => !p.deletedAt)
                  .map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.name}
                    </option>
                  ))}
              </SelectField>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="tx-note">Notes</FieldLabel>
            <Input id="tx-note" placeholder="Optional details..." {...register('note')} />
          </div>

          {!editing ? (
            <div className="rounded-xl border p-3 space-y-3 bg-muted/30">
              <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
                <span>Make this a recurring transaction</span>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  {...register('isRecurring')}
                />
              </label>

              {isRecurring ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <FieldLabel htmlFor="tx-freq">Frequency</FieldLabel>
                    <SelectField id="tx-freq" {...register('frequency')}>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </SelectField>
                  </div>
                  <div>
                    <FieldLabel htmlFor="tx-end">End Date (optional)</FieldLabel>
                    <Input id="tx-end" type="date" {...register('endDate')} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editing ? 'Update Transaction' : 'Save Transaction'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
