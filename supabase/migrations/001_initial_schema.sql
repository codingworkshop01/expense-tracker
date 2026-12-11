-- =============================================================================
-- FinTrack PWA: Initial PostgreSQL Schema, RLS Policies & Triggers
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Utility Trigger: Automatically update `updated_at` and bump `version`
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.handle_version_and_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  new.version = coalesce(old.version, 1) + 1;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Profiles
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  avatar_url text,
  currency text not null default 'USD' check (char_length(currency) between 3 and 5),
  monthly_income_goal numeric(14, 2) not null default 0 check (monthly_income_goal >= 0),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Categories
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  type text not null check (type in ('income', 'expense')),
  color text not null default '#6366f1',
  icon text not null default 'tag',
  is_default boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_categories_unique_active
  on public.categories (user_id, lower(name), type)
  where deleted_at is null;

create index if not exists idx_categories_user_updated
  on public.categories (user_id, updated_at desc);

alter table public.categories enable row level security;

drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own"
  on public.categories for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own"
  on public.categories for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own"
  on public.categories for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own"
  on public.categories for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Payment Methods
-- -----------------------------------------------------------------------------
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  type text not null check (type in ('cash', 'bank', 'card', 'mobile_wallet', 'other')),
  is_default boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_payment_methods_unique_active
  on public.payment_methods (user_id, lower(name))
  where deleted_at is null;

alter table public.payment_methods enable row level security;

drop policy if exists "payment_methods_select_own" on public.payment_methods;
create policy "payment_methods_select_own"
  on public.payment_methods for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "payment_methods_insert_own" on public.payment_methods;
create policy "payment_methods_insert_own"
  on public.payment_methods for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "payment_methods_update_own" on public.payment_methods;
create policy "payment_methods_update_own"
  on public.payment_methods for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "payment_methods_delete_own" on public.payment_methods;
create policy "payment_methods_delete_own"
  on public.payment_methods for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists trg_payment_methods_updated_at on public.payment_methods;
create trigger trg_payment_methods_updated_at
  before update on public.payment_methods
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Recurring Rules
-- -----------------------------------------------------------------------------
create table if not exists public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  title text not null check (char_length(trim(title)) between 1 and 120),
  note text not null default '',
  category_id uuid references public.categories(id) on delete set null,
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date not null,
  next_run_date date not null,
  end_date date,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_recurring_rules_user_next
  on public.recurring_rules (user_id, next_run_date)
  where deleted_at is null and is_active = true;

alter table public.recurring_rules enable row level security;

drop policy if exists "recurring_rules_select_own" on public.recurring_rules;
create policy "recurring_rules_select_own"
  on public.recurring_rules for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "recurring_rules_insert_own" on public.recurring_rules;
create policy "recurring_rules_insert_own"
  on public.recurring_rules for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())
    ))
    and (payment_method_id is null or exists (
      select 1 from public.payment_methods pm where pm.id = payment_method_id and pm.user_id = (select auth.uid())
    ))
  );

drop policy if exists "recurring_rules_update_own" on public.recurring_rules;
create policy "recurring_rules_update_own"
  on public.recurring_rules for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())
    ))
    and (payment_method_id is null or exists (
      select 1 from public.payment_methods pm where pm.id = payment_method_id and pm.user_id = (select auth.uid())
    ))
  );

drop policy if exists "recurring_rules_delete_own" on public.recurring_rules;
create policy "recurring_rules_delete_own"
  on public.recurring_rules for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists trg_recurring_rules_updated_at on public.recurring_rules;
create trigger trg_recurring_rules_updated_at
  before update on public.recurring_rules
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Transactions (Idempotent Offline-First Sync via client_id & version)
-- -----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,
  type text not null check (type in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  title text not null check (char_length(trim(title)) between 1 and 140),
  note text not null default '',
  occurred_on date not null,
  category_id uuid references public.categories(id) on delete set null,
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  recurring_rule_id uuid references public.recurring_rules(id) on delete set null,
  version integer not null default 1 check (version >= 1),
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_transactions_user_client unique (user_id, client_id)
);

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, occurred_on desc)
  where deleted_at is null;

create index if not exists idx_transactions_user_updated
  on public.transactions (user_id, updated_at desc);

alter table public.transactions enable row level security;

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own"
  on public.transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own"
  on public.transactions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())
    ))
    and (payment_method_id is null or exists (
      select 1 from public.payment_methods pm where pm.id = payment_method_id and pm.user_id = (select auth.uid())
    ))
  );

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own"
  on public.transactions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())
    ))
    and (payment_method_id is null or exists (
      select 1 from public.payment_methods pm where pm.id = payment_method_id and pm.user_id = (select auth.uid())
    ))
  );

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own"
  on public.transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists trg_transactions_version_updated_at on public.transactions;
create trigger trg_transactions_version_updated_at
  before update on public.transactions
  for each row execute function public.handle_version_and_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Budgets (Monthly overall when category_id IS NULL, or category-specific)
-- -----------------------------------------------------------------------------
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  category_id uuid references public.categories(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  alert_threshold integer not null default 80 check (alert_threshold between 1 and 100),
  version integer not null default 1 check (version >= 1),
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_budgets_user_client unique (user_id, client_id)
);

create unique index if not exists idx_budgets_unique_month_category
  on public.budgets (
    user_id,
    month,
    coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  where deleted_at is null;

alter table public.budgets enable row level security;

drop policy if exists "budgets_select_own" on public.budgets;
create policy "budgets_select_own"
  on public.budgets for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "budgets_insert_own" on public.budgets;
create policy "budgets_insert_own"
  on public.budgets for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())
    ))
  );

drop policy if exists "budgets_update_own" on public.budgets;
create policy "budgets_update_own"
  on public.budgets for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())
    ))
  );

drop policy if exists "budgets_delete_own" on public.budgets;
create policy "budgets_delete_own"
  on public.budgets for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists trg_budgets_version_updated_at on public.budgets;
create trigger trg_budgets_version_updated_at
  before update on public.budgets
  for each row execute function public.handle_version_and_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Onboarding Trigger: Seed Profile, Default Categories & Payment Methods
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.categories (user_id, name, type, color, icon, is_default)
  values
    (new.id, 'Salary', 'income', '#10b981', 'briefcase', true),
    (new.id, 'Freelance', 'income', '#14b8a6', 'laptop', true),
    (new.id, 'Investments', 'income', '#06b6d4', 'trending-up', true),
    (new.id, 'Other Income', 'income', '#3b82f6', 'plus-circle', true),
    (new.id, 'Food & Dining', 'expense', '#f97316', 'utensils', true),
    (new.id, 'Transport', 'expense', '#eab308', 'car', true),
    (new.id, 'Housing & Utilities', 'expense', '#8b5cf6', 'home', true),
    (new.id, 'Shopping', 'expense', '#ec4899', 'shopping-bag', true),
    (new.id, 'Healthcare', 'expense', '#ef4444', 'heart-pulse', true),
    (new.id, 'Entertainment', 'expense', '#6366f1', 'film', true),
    (new.id, 'Education', 'expense', '#0ea5e9', 'book-open', true),
    (new.id, 'Other Expense', 'expense', '#64748b', 'tag', true)
  on conflict do nothing;

  insert into public.payment_methods (user_id, name, type, is_default)
  values
    (new.id, 'Cash', 'cash', true),
    (new.id, 'Bank Account', 'bank', true),
    (new.id, 'Credit Card', 'card', true),
    (new.id, 'Debit Card', 'card', true),
    (new.id, 'Mobile Wallet', 'mobile_wallet', true)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ensure Data API roles can access the tables (protected by RLS above)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.payment_methods to authenticated;
grant select, insert, update, delete on public.recurring_rules to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.budgets to authenticated;
