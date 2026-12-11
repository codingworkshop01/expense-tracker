import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldLabel, Input, SelectField } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { db } from '@/lib/db';
import {
  createCategoryOffline,
  createPaymentMethodOffline,
  deleteCategoryOffline,
} from '@/lib/sync';
import {
  categorySchema,
  paymentMethodSchema,
  profileSchema,
  type CategoryInput,
  type PaymentMethodInput,
  type ProfileInput,
} from '@/lib/validations';

export function SettingsPage() {
  const { user, updateProfile, triggerSync, syncing, isOnline, isOfflineMode } = useAuth();
  const { setTheme } = useTheme(user?.theme);
  const userId = user?.id ?? '';
  const [profileSaved, setProfileSaved] = useState(false);

  const categories =
    useLiveQuery(
      () =>
        db.categories
          .where('userId')
          .equals(userId)
          .and((c) => !c.deletedAt)
          .toArray(),
      [userId]
    ) ?? [];

  const paymentMethods =
    useLiveQuery(
      () =>
        db.paymentMethods
          .where('userId')
          .equals(userId)
          .and((p) => !p.deletedAt)
          .toArray(),
      [userId]
    ) ?? [];

  const queueItems =
    useLiveQuery(() => db.syncQueue.where('userId').equals(userId).toArray(), [userId]) ?? [];

  const conflicts =
    useLiveQuery(() => db.syncConflicts.where('userId').equals(userId).toArray(), [userId]) ??
    [];

  const profileForm = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
      currency: user?.currency ?? 'BDT',
      monthlyIncomeGoal: user?.monthlyIncomeGoal ?? 0,
      theme: user?.theme ?? 'system',
    },
  });

  const categoryForm = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', type: 'expense', color: '#6366f1', icon: 'tag' },
  });

  const pmForm = useForm<PaymentMethodInput>({
    resolver: zodResolver(paymentMethodSchema),
    defaultValues: { name: '', type: 'card' },
  });

  const onSaveProfile = async (values: ProfileInput) => {
    setTheme(values.theme);
    await updateProfile(values);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const onAddCategory = async (values: CategoryInput) => {
    await createCategoryOffline(userId, values);
    categoryForm.reset({ name: '', type: values.type, color: '#6366f1', icon: 'tag' });
    void triggerSync();
  };

  const onAddPaymentMethod = async (values: PaymentMethodInput) => {
    await createPaymentMethodOffline(userId, values);
    pmForm.reset({ name: '', type: 'card' });
    void triggerSync();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings & Customization</h1>
        <p className="text-sm text-muted-foreground">
          Manage your profile, currency, custom categories, payment methods, and offline sync.
        </p>
      </div>

      {/* Profile & Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Profile & Preferences</CardTitle>
          <CardDescription>Customize display currency and theme mode</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={profileForm.handleSubmit(onSaveProfile)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <FieldLabel htmlFor="p-name">Full Name</FieldLabel>
              <Input id="p-name" {...profileForm.register('fullName')} />
            </div>
            <div>
              <FieldLabel htmlFor="p-currency">Currency</FieldLabel>
              <SelectField id="p-currency" {...profileForm.register('currency')}>
                <option value="USD">USD ($)</option>
                <option value="BDT">BDT (৳)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="INR">INR (₹)</option>
              </SelectField>
            </div>
            <div>
              <FieldLabel htmlFor="p-theme">Theme</FieldLabel>
              <SelectField id="p-theme" {...profileForm.register('theme')}>
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </SelectField>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" className="w-full">
                {profileSaved ? 'Saved!' : 'Save Profile'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Custom Categories */}
      <Card>
        <CardHeader>
          <CardTitle>Custom Categories</CardTitle>
          <CardDescription>Add or remove personalized income & expense categories</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={categoryForm.handleSubmit(onAddCategory)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <FieldLabel htmlFor="cat-name">Category Name</FieldLabel>
              <Input
                id="cat-name"
                placeholder="e.g., Subscriptions"
                {...categoryForm.register('name')}
              />
            </div>
            <div>
              <FieldLabel htmlFor="cat-type">Type</FieldLabel>
              <SelectField id="cat-type" {...categoryForm.register('type')}>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </SelectField>
            </div>
            <div>
              <FieldLabel htmlFor="cat-color">Color</FieldLabel>
              <Input
                id="cat-color"
                type="color"
                className="h-10 p-1"
                {...categoryForm.register('color')}
              />
            </div>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              Add Category
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span>{cat.name}</span>
                <span className="text-muted-foreground capitalize">({cat.type})</span>
                {!cat.isDefault ? (
                  <button
                    type="button"
                    aria-label={`Remove ${cat.name}`}
                    onClick={() => void deleteCategoryOffline(userId, cat.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Payment Methods */}
      <Card>
        <CardHeader>
          <CardTitle>Payment Methods</CardTitle>
          <CardDescription>Track cash, cards, banks, and mobile wallets</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={pmForm.handleSubmit(onAddPaymentMethod)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <FieldLabel htmlFor="pm-name">Method Name</FieldLabel>
              <Input id="pm-name" placeholder="e.g., bKash, Visa" {...pmForm.register('name')} />
            </div>
            <div>
              <FieldLabel htmlFor="pm-type">Account Type</FieldLabel>
              <SelectField id="pm-type" {...pmForm.register('type')}>
                <option value="cash">Cash</option>
                <option value="bank">Bank Account</option>
                <option value="card">Card</option>
                <option value="mobile_wallet">Mobile Wallet</option>
                <option value="other">Other</option>
              </SelectField>
            </div>
            <Button type="submit">
              <Plus className="h-4 w-4" />
              Add Payment Method
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {paymentMethods.map((pm) => (
              <Badge key={pm.id} variant="neutral" className="px-3 py-1">
                {pm.name} • {pm.type.replace('_', ' ')}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sync Queue & Diagnostics */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Offline Sync Status</CardTitle>
            <CardDescription>
              {isOfflineMode
                ? 'Running in Offline Local Mode (IndexedDB)'
                : isOnline
                  ? 'Connected to Supabase cloud sync'
                  : 'Device offline — changes queued safely in IndexedDB'}
            </CardDescription>
          </div>
          {!isOfflineMode && isOnline ? (
            <Button variant="outline" size="sm" onClick={() => void triggerSync()} disabled={syncing}>
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              Sync Queue ({queueItems.length})
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <p className="text-muted-foreground">
            Pending items in outbox queue: <strong>{queueItems.length}</strong> | Resolved
            conflicts: <strong>{conflicts.length}</strong>
          </p>
          {queueItems.some((q) => q.lastError) ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">
              {queueItems
                .filter((q) => q.lastError)
                .map((q) => (
                  <p key={q.id}>
                    {q.entity} ({q.entityId}): {q.lastError} (retries: {q.retryCount})
                  </p>
                ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
