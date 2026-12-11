import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { db } from '@/lib/db';
import { materializeDueRecurringTransactions } from '@/lib/recurring';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  runSync,
  saveProfileOffline,
  seedDefaultsForUser,
  type SyncRunResult,
} from '@/lib/sync';
import { generateId } from '@/lib/utils';
import type { UserProfile } from '@/types/finance';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

const LOCAL_SESSION_KEY = 'fintrack-local-user';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isOfflineMode: boolean;
  isOnline: boolean;
  syncing: boolean;
  lastSyncResult: SyncRunResult | null;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  signInWithGoogle: () => Promise<{ error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  updatePassword: (password: string) => Promise<{ error?: string }>;
  continueOfflineLocal: (fullName?: string, email?: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  triggerSync: () => Promise<SyncRunResult | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureLocalProfile(
  id: string,
  email: string,
  fullName: string,
  avatarUrl?: string | null
): Promise<UserProfile> {
  const existing = await db.profiles.get(id);
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const profile: UserProfile = {
    id,
    email,
    fullName: fullName || email.split('@')[0] || 'User',
    avatarUrl: avatarUrl ?? null,
    currency: 'BDT',
    monthlyIncomeGoal: 0,
    theme: 'system',
    createdAt: now,
    updatedAt: now,
    syncStatus: isSupabaseConfigured ? 'pending' : 'synced',
  };
  await db.profiles.put(profile);
  return profile;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<SyncRunResult | null>(null);
  const isOnline = useNetworkStatus();

  const bootstrapUser = useCallback(async (profile: UserProfile, syncCloud: boolean) => {
    const cloudOnline = syncCloud && isSupabaseConfigured && navigator.onLine;
    // Pull first: the server's on_auth_user_created trigger already made the default
    // categories/payment methods, and seeding a second set locally hits its unique index (409).
    // shortcut: a cloud user offline on a fresh device still seeds locally; remap by name if that shows up.
    if (cloudOnline) {
      setSyncing(true);
      try {
        setLastSyncResult(await runSync(profile.id, { isOnline: true }));
      } finally {
        setSyncing(false);
      }
    }
    await seedDefaultsForUser(db, profile.id);
    await materializeDueRecurringTransactions(profile.id);
    setUser(profile);
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        if (isSupabaseConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          const sessionUser = data.session?.user;
          if (sessionUser && active) {
            const profile = await ensureLocalProfile(
              sessionUser.id,
              sessionUser.email ?? '',
              String(
                sessionUser.user_metadata?.full_name ??
                  sessionUser.user_metadata?.name ??
                  ''
              ),
              sessionUser.user_metadata?.avatar_url as string | undefined
            );
            await bootstrapUser(profile, true);
            return;
          }
        }

        const localId = localStorage.getItem(LOCAL_SESSION_KEY);
        if (localId && active) {
          const localProfile = await db.profiles.get(localId);
          if (localProfile) {
            await bootstrapUser(localProfile, false);
            return;
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();

    if (isSupabaseConfigured && supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!active) return;
        const sessionUser = session?.user;
        if (sessionUser) {
          const profile = await ensureLocalProfile(
            sessionUser.id,
            sessionUser.email ?? '',
            String(
              sessionUser.user_metadata?.full_name ?? sessionUser.user_metadata?.name ?? ''
            ),
            sessionUser.user_metadata?.avatar_url as string | undefined
          );
          await bootstrapUser(profile, true);
        } else if (!localStorage.getItem(LOCAL_SESSION_KEY)) {
          setUser(null);
        }
      });

      return () => {
        active = false;
        listener.subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
    };
  }, [bootstrapUser]);

  const triggerSync = useCallback(async (): Promise<SyncRunResult | null> => {
    if (
      !user ||
      !isSupabaseConfigured ||
      !isOnline ||
      localStorage.getItem(LOCAL_SESSION_KEY)
    ) {
      return null;
    }
    setSyncing(true);
    try {
      const res = await runSync(user.id, { isOnline });
      setLastSyncResult(res);
      return res;
    } finally {
      setSyncing(false);
    }
  }, [user, isOnline]);

  // Automatically sync when connectivity returns or tab regains focus
  useEffect(() => {
    if (isOnline && user && isSupabaseConfigured && !localStorage.getItem(LOCAL_SESSION_KEY)) {
      void triggerSync();
    }
  }, [isOnline, user, triggerSync]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          error:
            'Supabase environment keys are not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env, or use Offline Local Mode below.',
        };
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { error: error.message };
      if (data.user) {
        localStorage.removeItem(LOCAL_SESSION_KEY);
        const profile = await ensureLocalProfile(
          data.user.id,
          data.user.email ?? email,
          String(data.user.user_metadata?.full_name ?? '')
        );
        await bootstrapUser(profile, true);
      }
      return {};
    },
    [bootstrapUser]
  );

  const signUpWithEmail = useCallback(
    async (
      fullName: string,
      email: string,
      password: string
    ): Promise<{ error?: string; needsConfirmation?: boolean }> => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          error:
            'Supabase environment keys are not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env, or use Offline Local Mode below.',
        };
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) return { error: error.message };
      if (data.user && !data.session) {
        return { needsConfirmation: true };
      }
      if (data.user && data.session) {
        localStorage.removeItem(LOCAL_SESSION_KEY);
        const profile = await ensureLocalProfile(data.user.id, email, fullName);
        await bootstrapUser(profile, true);
      }
      return {};
    },
    [bootstrapUser]
  );

  const signInWithGoogle = useCallback(async (): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        error:
          'Google OAuth requires Supabase configuration in .env (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY).',
      };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) return { error: error.message };
    return {};
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Password recovery requires Supabase configuration in .env.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { error: error.message };
    return {};
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Supabase is not configured.' };
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: error.message };
    return {};
  }, []);

  const continueOfflineLocal = useCallback(
    async (fullName = 'Local Workspace', email = 'offline@local.device') => {
      let existingId = localStorage.getItem(LOCAL_SESSION_KEY);
      if (!existingId) {
        existingId = generateId();
        localStorage.setItem(LOCAL_SESSION_KEY, existingId);
      }
      const profile = await ensureLocalProfile(existingId, email, fullName);
      await bootstrapUser(profile, false);
    },
    [bootstrapUser]
  );

  const signOut = useCallback(async () => {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user) return;
      const updated = await saveProfileOffline({ ...user, ...patch }, db);
      setUser(updated);
      if (isSupabaseConfigured && isOnline) {
        void triggerSync();
      }
    },
    [user, isOnline, triggerSync]
  );

  const value: AuthContextValue = {
    user,
    loading,
    isOfflineMode: !isSupabaseConfigured || Boolean(localStorage.getItem(LOCAL_SESSION_KEY)),
    isOnline,
    syncing,
    lastSyncResult,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    continueOfflineLocal,
    signOut,
    updateProfile,
    triggerSync,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
