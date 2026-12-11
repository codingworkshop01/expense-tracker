-- Fix SECURITY DEFINER trigger function exposure and add covering FK indexes

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create index if not exists idx_budgets_category_id
  on public.budgets (category_id)
  where category_id is not null;

create index if not exists idx_recurring_rules_category_id
  on public.recurring_rules (category_id)
  where category_id is not null;

create index if not exists idx_recurring_rules_payment_method_id
  on public.recurring_rules (payment_method_id)
  where payment_method_id is not null;

create index if not exists idx_transactions_category_id
  on public.transactions (category_id)
  where category_id is not null;

create index if not exists idx_transactions_payment_method_id
  on public.transactions (payment_method_id)
  where payment_method_id is not null;

create index if not exists idx_transactions_recurring_rule_id
  on public.transactions (recurring_rule_id)
  where recurring_rule_id is not null;
