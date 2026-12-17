create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  category text not null,
  description text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  compare_at_price numeric(10, 2) check (compare_at_price is null or compare_at_price >= price),
  images text[] not null default '{}',
  sizes text[] not null default '{}',
  colors text[] not null default '{}',
  stock integer not null default 0 check (stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  image_url text not null,
  link text not null default '/collections',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.banners enable row level security;
alter table public.enquiries enable row level security;

grant select on public.products, public.banners to anon, authenticated;
grant insert, update, delete on public.products, public.banners to authenticated;
grant insert on public.enquiries to anon, authenticated;
grant select, update, delete on public.enquiries to authenticated;

drop policy if exists "Anyone can view active products" on public.products;
create policy "Anyone can view active products" on public.products
  for select using (is_active = true or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products" on public.products
  for all using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Anyone can view active banners" on public.banners;
create policy "Anyone can view active banners" on public.banners
  for select using (is_active = true or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "Admins can manage banners" on public.banners;
create policy "Admins can manage banners" on public.banners
  for all using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Anyone can submit an enquiry" on public.enquiries;
create policy "Anyone can submit an enquiry" on public.enquiries
  for insert with check (true);
drop policy if exists "Admins can manage enquiries" on public.enquiries;
create policy "Admins can manage enquiries" on public.enquiries
  for all using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images" on storage.objects
  for select using (bucket_id = 'product-images');
drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images" on storage.objects
  for insert with check (
    bucket_id = 'product-images' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images" on storage.objects
  for update using (
    bucket_id = 'product-images' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images" on storage.objects
  for delete using (
    bucket_id = 'product-images' and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

-- ---------------------------------------------------------------
-- Phase 1: owner-friendly admin (safe to re-run on an existing store)
-- ---------------------------------------------------------------
alter table public.products add column if not exists is_new boolean not null default false;
alter table public.products add column if not exists is_featured boolean not null default false;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;

drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories" on public.categories
  for select using (true);
drop policy if exists "Admins can manage categories" on public.categories;
create policy "Admins can manage categories" on public.categories
  for all using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

insert into public.categories (name, sort_order) values
  ('Winter Clothing', 1),
  ('Casual Outfits', 2),
  ('Jackets & Outerwear', 3),
  ('Sweaters & Knitwear', 4),
  ('Bags & Accessories', 5)
on conflict (name) do nothing;

-- Make sure every category already used by a product appears in the list.
insert into public.categories (name, sort_order)
select distinct category, 100 from public.products
on conflict (name) do nothing;

-- ---------------------------------------------------------------
-- Phase 2: store settings the owner edits himself (safe to re-run)
-- ---------------------------------------------------------------
create table if not exists public.store_settings (
  id smallint primary key default 1 check (id = 1),
  whatsapp_number text not null default '' check (char_length(whatsapp_number) <= 20),
  phone text not null default '' check (char_length(phone) <= 30),
  address text not null default '' check (char_length(address) <= 200),
  maps_link text not null default '' check (char_length(maps_link) <= 500),
  opening_hours text not null default '' check (char_length(opening_hours) <= 300),
  tiktok_handle text not null default '' check (char_length(tiktok_handle) <= 60),
  hero_title text not null default '' check (char_length(hero_title) <= 80),
  hero_subtitle text not null default '' check (char_length(hero_subtitle) <= 160),
  announcement text not null default '' check (char_length(announcement) <= 160),
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;
grant select on public.store_settings to anon, authenticated;
grant insert, update on public.store_settings to authenticated;

drop policy if exists "Public can read store settings" on public.store_settings;
create policy "Public can read store settings" on public.store_settings
  for select using (true);
drop policy if exists "Admins can manage store settings" on public.store_settings;
create policy "Admins can manage store settings" on public.store_settings
  for all using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

insert into public.store_settings (id) values (1) on conflict (id) do nothing;


-- ---------------------------------------------------------------
-- Phase 4: limit enquiry sizes so the public form cannot be used to flood the database (safe to re-run)
-- ---------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'enquiries_size_check') then
    alter table public.enquiries add constraint enquiries_size_check
      check (char_length(name) between 1 and 100 and char_length(phone) between 5 and 30 and char_length(message) between 1 and 1000) not valid;
  end if;
end $$;
