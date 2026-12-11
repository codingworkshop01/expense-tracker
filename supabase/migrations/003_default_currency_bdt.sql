-- Set BDT (Bangladeshi Taka) as the default currency for new profiles
alter table public.profiles
  alter column currency set default 'BDT';
