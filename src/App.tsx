import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { PWAPrompts } from '@/components/pwa/PWAPrompts';
import { TransactionDialog } from '@/components/transactions/TransactionDialog';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/db';
import { AuthPage } from '@/pages/AuthPage';
import { BudgetsPage } from '@/pages/BudgetsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { TransactionsPage } from '@/pages/TransactionsPage';

function AuthenticatedRoutes() {
  const { user, loading, triggerSync } = useAuth();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const userId = user?.id ?? '';

  const categories =
    useLiveQuery(
      () => (userId ? db.categories.where('userId').equals(userId).toArray() : []),
      [userId]
    ) ?? [];
  const paymentMethods =
    useLiveQuery(
      () => (userId ? db.paymentMethods.where('userId').equals(userId).toArray() : []),
      [userId]
    ) ?? [];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        Loading FinTrack...
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {!user ? (
          <Route path="*" element={<AuthPage />} />
        ) : (
          <Route
            path="*"
            element={
              <AppShell onQuickAdd={() => setQuickAddOpen(true)}>
                <Routes>
                  <Route
                    path="/"
                    element={<DashboardPage onQuickAdd={() => setQuickAddOpen(true)} />}
                  />
                  <Route path="/transactions" element={<TransactionsPage />} />
                  <Route path="/budgets" element={<BudgetsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>

                <TransactionDialog
                  open={quickAddOpen}
                  onOpenChange={setQuickAddOpen}
                  userId={user.id}
                  categories={categories}
                  paymentMethods={paymentMethods}
                  onSaved={() => void triggerSync()}
                />
              </AppShell>
            }
          />
        )}
      </Routes>
      <PWAPrompts />
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthenticatedRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
