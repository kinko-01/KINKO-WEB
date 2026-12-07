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
  customer_phone_normalized text not null default '',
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
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  subject text not null default 'General enquiry',
  message text not null,
  status text not null default 'new' check (status in ('new','contacted','closed')),
  created_at timestamptz not null default now()
);

alter table public.service_requests add column if not exists customer_id uuid references auth.users(id) on delete set null;
alter table public.enquiries add column if not exists customer_id uuid references auth.users(id) on delete set null;

create index if not exists service_requests_reference_idx on public.service_requests(reference_code);
-- For databases created from an earlier version of this file:
alter table public.service_requests add column if not exists customer_phone_normalized text not null default '';
update public.service_requests
set customer_phone_normalized = case
  when regexp_replace(customer_phone, '\D', '', 'g') like '234%' and length(regexp_replace(customer_phone, '\D', '', 'g')) >= 13
    then '0' || substr(regexp_replace(customer_phone, '\D', '', 'g'), 4)
  else regexp_replace(customer_phone, '\D', '', 'g') end
where customer_phone_normalized = '';
create index if not exists service_requests_phone_idx on public.service_requests(customer_phone_normalized);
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

-- Customers can read their own profile. Profile updates are NOT allowed from the client,
-- because a user could otherwise change their own role to 'admin'. Writes go through the server API.
drop policy if exists "profile owner read" on public.profiles;
create policy "profile owner read" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "profile owner update" on public.profiles;
revoke update on public.profiles from anon, authenticated;

-- Public storefront may read active products only. Server API handles all writes.
drop policy if exists "public read active products" on public.products;
create policy "public read active products" on public.products for select to anon, authenticated using (is_active = true);

-- No direct public reads of requests/orders/enquiries. Server endpoints validate identity/admin access.
-- Service-role server key bypasses RLS and must never be exposed in browser code.

-- ============================================================
-- Marketplace upgrade (safe to re-run)
-- ============================================================
alter table public.products add column if not exists brand text not null default '';
alter table public.products add column if not exists condition text not null default 'New';
alter table public.products add column if not exists images jsonb not null default '[]'::jsonb;

create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  quote text not null,
  service text not null default '',
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.testimonials enable row level security;
drop policy if exists "public read published testimonials" on public.testimonials;
create policy "public read published testimonials" on public.testimonials for select to anon, authenticated using (is_published = true);

-- Public bucket for product photos. Uploads happen through short-lived signed URLs issued by the admin API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

create index if not exists products_created_idx on public.products(created_at desc);
