-- KINKO MULTIBIZ Phase 3 commerce features
-- Run in Supabase SQL Editor after the existing database/supabase-schema.sql.
create extension if not exists pgcrypto;

alter table public.orders add column if not exists customer_phone_normalized text not null default '';
update public.orders set customer_phone_normalized = case
  when regexp_replace(customer_phone, '\D', '', 'g') like '234%' and length(regexp_replace(customer_phone, '\D', '', 'g')) >= 13
    then '0' || substr(regexp_replace(customer_phone, '\D', '', 'g'), 4)
  else regexp_replace(customer_phone, '\D', '', 'g') end
where customer_phone_normalized = '';
create index if not exists orders_phone_idx on public.orders(customer_phone_normalized);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_code text not null unique,
  order_code text not null,
  customer_name text not null,
  customer_phone text not null,
  customer_phone_normalized text not null,
  carrier text not null default 'KINKO delivery',
  status text not null default 'processing' check (status in ('processing','dispatched','in_transit','out_for_delivery','delivered','delivery_issue')),
  tracking_url text not null default '',
  delivery_note text not null default '',
  estimated_delivery date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists deliveries_code_phone_idx on public.deliveries(delivery_code, customer_phone_normalized);
alter table public.deliveries enable row level security;

create table if not exists public.warranty_registrations (
  id uuid primary key default gen_random_uuid(),
  warranty_code text not null unique,
  order_code text not null,
  customer_name text not null,
  customer_phone text not null,
  customer_phone_normalized text not null,
  product_name text not null,
  serial_number text not null default '',
  purchase_date date not null,
  warranty_months integer not null check (warranty_months between 1 and 36),
  expires_at date not null,
  created_at timestamptz not null default now(),
  unique(order_code, product_name, serial_number)
);
create index if not exists warranty_code_phone_idx on public.warranty_registrations(warranty_code, customer_phone_normalized);
alter table public.warranty_registrations enable row level security;

create table if not exists public.promo_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  code text not null default '',
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.promo_campaigns enable row level security;
drop policy if exists "public read active campaigns" on public.promo_campaigns;
create policy "public read active campaigns" on public.promo_campaigns for select to anon, authenticated
using (is_active = true and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now()));

-- No public insert/read policies on deliveries or warranty registrations.
-- All writes and private lookups are performed by server endpoints using the secret key.

-- Payment status and admin-reviewed instalment requests only. No BNPL or automatic payment processing.
alter table public.orders add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','part_paid','refunded','failed'));
alter table public.orders add column if not exists payment_provider text not null default '';
alter table public.orders add column if not exists payment_reference text not null default '';
alter table public.orders add column if not exists amount_paid_ngn numeric(12,2) not null default 0 check (amount_paid_ngn >= 0);
alter table public.orders add column if not exists balance_due_ngn numeric(12,2) not null default 0 check (balance_due_ngn >= 0);

create table if not exists public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_id uuid references auth.users(id) on delete set null,
  plan_name text not null,
  total_ngn numeric(12,2) not null check (total_ngn >= 0),
  deposit_ngn numeric(12,2) not null default 0 check (deposit_ngn >= 0),
  installment_count integer not null check (installment_count between 2 and 24),
  interval_days integer not null default 30 check (interval_days between 1 and 365),
  status text not null default 'pending_review' check (status in ('pending_review','approved','active','completed','declined','cancelled')),
  terms_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.installment_plans enable row level security;

-- Helpful index for the administrator review queue.
create index if not exists installment_plans_review_idx on public.installment_plans(status, created_at desc);
