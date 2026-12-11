import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldLabel, Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { updatePasswordSchema } from '@/lib/validations';

export function ResetPasswordPage() {
  const { updatePassword } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ password: string; confirmPassword: string }>({
    resolver: zodResolver(updatePasswordSchema),
  });

  const onSubmit = async (values: { password: string; confirmPassword: string }) => {
    setStatus(null);
    const res = await updatePassword(values.password);
    if (res.error) {
      setStatus({ type: 'error', text: res.error });
    } else {
      setStatus({ type: 'success', text: 'Password updated! Redirecting...' });
      setTimeout(() => navigate('/'), 1200);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Set New Password</CardTitle>
          <CardDescription>Choose a strong password for your FinTrack account.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {status ? (
              <div
                className={`rounded-lg px-3 py-2 text-xs ${
                  status.type === 'error'
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-emerald-500/10 text-emerald-600'
                }`}
              >
                {status.text}
              </div>
            ) : null}

            <div>
              <FieldLabel htmlFor="new-pw">New Password</FieldLabel>
              <Input id="new-pw" type="password" {...register('password')} />
              {errors.password ? (
                <p className="text-xs text-destructive mt-1">{errors.password.message}</p>
              ) : null}
            </div>

            <div>
              <FieldLabel htmlFor="confirm-new-pw">Confirm New Password</FieldLabel>
              <Input id="confirm-new-pw" type="password" {...register('confirmPassword')} />
              {errors.confirmPassword ? (
                <p className="text-xs text-destructive mt-1">{errors.confirmPassword.message}</p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
