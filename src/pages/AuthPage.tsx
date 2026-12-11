import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, ShieldCheck, User, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldLabel, Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  loginSchema,
  resetPasswordRequestSchema,
  signupSchema,
  type LoginInput,
  type SignupInput,
} from '@/lib/validations';

type AuthMode = 'login' | 'signup' | 'forgot';

export function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );
  const {
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    continueOfflineLocal,
  } = useAuth();

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const signupForm = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
  });

  const resetForm = useForm<{ email: string }>({
    resolver: zodResolver(resetPasswordRequestSchema),
  });

  const handleLogin = async (values: LoginInput) => {
    setFeedback(null);
    const res = await signInWithEmail(values.email, values.password);
    if (res.error) setFeedback({ type: 'error', text: res.error });
  };

  const handleSignup = async (values: SignupInput) => {
    setFeedback(null);
    const res = await signUpWithEmail(values.fullName, values.email, values.password);
    if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    } else if (res.needsConfirmation) {
      setFeedback({
        type: 'success',
        text: 'Account created! Please check your email to verify your address before signing in.',
      });
    }
  };

  const handleReset = async (values: { email: string }) => {
    setFeedback(null);
    const res = await sendPasswordReset(values.email);
    if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    } else {
      setFeedback({
        type: 'success',
        text: 'Password reset link sent! Check your inbox.',
      });
    }
  };

  const handleGoogle = async () => {
    setFeedback(null);
    const res = await signInWithGoogle();
    if (res.error) setFeedback({ type: 'error', text: res.error });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
            <Wallet className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">FinTrack PWA</h1>
          <p className="text-sm text-muted-foreground">
            Offline-first expense tracking, budgets & analytics
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {mode === 'login'
                ? 'Sign in to your account'
                : mode === 'signup'
                  ? 'Create a new account'
                  : 'Reset your password'}
            </CardTitle>
            <CardDescription>
              {isSupabaseConfigured
                ? 'Synced securely with Supabase PostgreSQL & Row Level Security'
                : 'Supabase keys not detected in .env — cloud auth ready once configured'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {feedback ? (
              <div
                className={`rounded-lg px-3 py-2.5 text-xs font-medium ${
                  feedback.type === 'error'
                    ? 'bg-destructive/10 text-destructive border border-destructive/20'
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                }`}
              >
                {feedback.text}
              </div>
            ) : null}

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-3">
                <div>
                  <FieldLabel htmlFor="login-email">Email</FieldLabel>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                    <Input
                      id="login-email"
                      type="email"
                      className="pl-9"
                      placeholder="you@example.com"
                      {...loginForm.register('email')}
                    />
                  </div>
                  {loginForm.formState.errors.email ? (
                    <p className="text-xs text-destructive mt-1">
                      {loginForm.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <FieldLabel htmlFor="login-password" className="mb-0">
                      Password
                    </FieldLabel>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setMode('forgot');
                      }}
                      className="text-xs text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                    <Input
                      id="login-password"
                      type="password"
                      className="pl-9"
                      placeholder="••••••••"
                      {...loginForm.register('password')}
                    />
                  </div>
                  {loginForm.formState.errors.password ? (
                    <p className="text-xs text-destructive mt-1">
                      {loginForm.formState.errors.password.message}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={loginForm.formState.isSubmitting}
                >
                  {loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign In'}
                </Button>
              </form>
            ) : mode === 'signup' ? (
              <form onSubmit={signupForm.handleSubmit(handleSignup)} className="space-y-3">
                <div>
                  <FieldLabel htmlFor="signup-name">Full Name</FieldLabel>
                  <div className="relative">
                    <User className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                    <Input
                      id="signup-name"
                      className="pl-9"
                      placeholder="Alex Rahman"
                      {...signupForm.register('fullName')}
                    />
                  </div>
                  {signupForm.formState.errors.fullName ? (
                    <p className="text-xs text-destructive mt-1">
                      {signupForm.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>
                <div>
                  <FieldLabel htmlFor="signup-email">Email</FieldLabel>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="you@example.com"
                    {...signupForm.register('email')}
                  />
                  {signupForm.formState.errors.email ? (
                    <p className="text-xs text-destructive mt-1">
                      {signupForm.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="signup-pw">Password</FieldLabel>
                    <Input
                      id="signup-pw"
                      type="password"
                      placeholder="Min 8 chars"
                      {...signupForm.register('password')}
                    />
                    {signupForm.formState.errors.password ? (
                      <p className="text-xs text-destructive mt-1">
                        {signupForm.formState.errors.password.message}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <FieldLabel htmlFor="signup-cpw">Confirm Password</FieldLabel>
                    <Input
                      id="signup-cpw"
                      type="password"
                      placeholder="Repeat"
                      {...signupForm.register('confirmPassword')}
                    />
                    {signupForm.formState.errors.confirmPassword ? (
                      <p className="text-xs text-destructive mt-1">
                        {signupForm.formState.errors.confirmPassword.message}
                      </p>
                    ) : null}
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={signupForm.formState.isSubmitting}
                >
                  {signupForm.formState.isSubmitting ? 'Creating account...' : 'Create Account'}
                </Button>
              </form>
            ) : (
              <form onSubmit={resetForm.handleSubmit(handleReset)} className="space-y-3">
                <div>
                  <FieldLabel htmlFor="reset-email">Account Email</FieldLabel>
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="you@example.com"
                    {...resetForm.register('email')}
                  />
                  {resetForm.formState.errors.email ? (
                    <p className="text-xs text-destructive mt-1">
                      {resetForm.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={resetForm.formState.isSubmitting}
                >
                  Send Password Reset Link
                </Button>
              </form>
            )}

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase">
                <span className="bg-card px-2 text-muted-foreground">Or</span>
              </div>
            </div>

            <div className="space-y-2">
              <Button type="button" variant="outline" className="w-full" onClick={handleGoogle}>
                Continue with Google OAuth
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => void continueOfflineLocal()}
              >
                <ShieldCheck className="h-4 w-4" />
                Use Offline Local Workspace (IndexedDB)
              </Button>
            </div>

            <div className="text-center text-xs text-muted-foreground pt-1">
              {mode === 'login' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setMode('signup');
                    }}
                    className="text-primary font-medium hover:underline"
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setMode('login');
                    }}
                    className="text-primary font-medium hover:underline"
                  >
                    Back to sign in
                  </button>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
