-- KINKO MULTIBIZ database foundation for Supabase (PostgreSQL)
-- Run this whole file once in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Accessories',
  description text not null default '',
  price_ngn numeric(12,2),
  image_url text not null default '',
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  service_type text not null,
  service_area text not null,
  details text not null default '',
  status text not null default 'received' check (status in ('received','reviewing','in_progress','ready','completed','cancelled')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  items jsonb not null default '[]'::jsonb,
  total_ngn numeric(12,2) not null default 0,
  service_area text not null default '',
  status text not null default 'pending' check (status in ('pending','confirmed','processing','ready','completed','cancelled')),
  customer_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  customer_phone text not null,
  subject text not null default 'General enquiry',
  message text not null,
  status text not null default 'new' check (status in ('new','contacted','closed')),
  created_at timestamptz not null default now()
);

create index if not exists service_requests_reference_idx on public.service_requests(reference_code);
create index if not exists service_requests_phone_idx on public.service_requests(customer_phone);
create index if not exists products_active_idx on public.products(is_active, category);
create index if not exists orders_created_idx on public.orders(created_at desc);

-- Create profile row automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'phone',''))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.service_requests enable row level security;
alter table public.orders enable row level security;
alter table public.enquiries enable row level security;

-- Customers can read/update their own profile. Admin reads/writes are performed by server API.
drop policy if exists "profile owner read" on public.profiles;
create policy "profile owner read" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "profile owner update" on public.profiles;
create policy "profile owner update" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Public storefront may read active products only. Server API handles all writes.
drop policy if exists "public read active products" on public.products;
create policy "public read active products" on public.products for select to anon, authenticated using (is_active = true);

-- No direct public reads of requests/orders/enquiries. Server endpoints validate identity/admin access.
-- Service-role server key bypasses RLS and must never be exposed in browser code.
