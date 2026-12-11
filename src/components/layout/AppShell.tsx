import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  CloudOff,
  LayoutDashboard,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Wallet,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { db } from '@/lib/db';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: PiggyBank },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  children,
  onQuickAdd,
}: {
  children: React.ReactNode;
  onQuickAdd: () => void;
}) {
  const { user, isOnline, isOfflineMode, syncing, triggerSync, signOut } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme(user?.theme);

  const pendingCount =
    useLiveQuery(
      () => (user ? db.syncQueue.where('userId').equals(user.id).count() : 0),
      [user?.id]
    ) ?? 0;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r bg-card px-4 py-5">
        <div className="flex items-center gap-2.5 px-2 mb-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">FinTrack</p>
            <p className="text-[11px] text-muted-foreground">Personal Finance PWA</p>
          </div>
        </div>

        <Button onClick={onQuickAdd} className="w-full mb-5 justify-center">
          <Plus className="h-4 w-4" />
          Quick Entry
        </Button>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto border-t pt-4 space-y-3">
          <div className="px-2">
            <p className="text-xs font-medium truncate">{user?.fullName}</p>
            <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            onClick={() => void signOut()}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 md:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="font-bold text-sm">FinTrack</span>
          </div>

          <div className="hidden md:block text-sm text-muted-foreground">
            {isOfflineMode ? 'Local Offline Mode (IndexedDB)' : 'Cloud Sync Enabled'}
          </div>

          <div className="flex items-center gap-2">
            {!isOnline ? (
              <Badge variant="warning">
                <CloudOff className="h-3 w-3" />
                Offline
              </Badge>
            ) : pendingCount > 0 ? (
              <Badge variant="warning">
                <RefreshCw className={cn('h-3 w-3', syncing && 'animate-spin')} />
                {pendingCount} Pending
              </Badge>
            ) : (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" />
                Synced
              </Badge>
            )}

            {isOnline && !isOfflineMode ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void triggerSync()}
                disabled={syncing}
                aria-label="Sync now"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
                <span className="hidden sm:inline">Sync</span>
              </Button>
            ) : null}

            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Floating Quick Add */}
      <button
        type="button"
        onClick={onQuickAdd}
        aria-label="Quick add transaction"
        className="md:hidden fixed bottom-20 right-4 z-40 flex h-13 w-13 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg active:scale-95 transition-transform p-3.5"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t bg-card/95 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center py-2 text-[11px] font-medium',
                    isActive ? 'text-primary' : 'text-muted-foreground'
                  )
                }
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
