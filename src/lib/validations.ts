import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(80),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password is too long'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const resetPasswordRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const updatePasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const transactionSchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: z.coerce
    .number({ invalid_type_error: 'Enter a valid amount' })
    .positive('Amount must be greater than 0')
    .max(999999999.99, 'Amount exceeds maximum allowed limit'),
  title: z.string().trim().min(1, 'Title is required').max(140, 'Title is too long'),
  note: z.string().trim().max(500, 'Note must be 500 characters or fewer').optional().default(''),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  categoryId: z.string().nullable().optional(),
  paymentMethodId: z.string().nullable().optional(),
  isRecurring: z.boolean().optional().default(false),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']).optional(),
  endDate: z.string().optional().nullable(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  type: z.enum(['income', 'expense']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a valid hex color'),
  icon: z.string().trim().min(1).max(40).default('tag'),
});

export const paymentMethodSchema = z.object({
  name: z.string().trim().min(1, 'Payment method name is required').max(60),
  type: z.enum(['cash', 'bank', 'card', 'mobile_wallet', 'other']),
});

export const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM'),
  categoryId: z.string().nullable(),
  amount: z.coerce
    .number({ invalid_type_error: 'Enter a valid budget amount' })
    .positive('Budget must be greater than 0')
    .max(999999999.99),
  alertThreshold: z.coerce.number().int().min(1).max(100).default(80),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, 'Name is required').max(80),
  currency: z.string().trim().min(3).max(5).toUpperCase(),
  monthlyIncomeGoal: z.coerce.number().min(0).max(999999999.99),
  theme: z.enum(['light', 'dark', 'system']),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type TransactionInput = z.infer<typeof transactionSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type PaymentMethodInput = z.infer<typeof paymentMethodSchema>;
export type BudgetInput = z.infer<typeof budgetSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
