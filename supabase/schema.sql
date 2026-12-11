-- Saturn Esports | Supabase PostgreSQL schema
-- Execute no SQL Editor do projeto Supabase (de preferência em projeto de produção novo).
create extension if not exists pgcrypto;

create or replace function public.is_saturn_admin()
returns boolean
language sql stable
security invoker
set search_path = public
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

create table if not exists public.products (
  id text primary key,
  name text not null,
  description text not null default '',
  price numeric(10,2),
  currency text not null default 'BRL',
  sizes text[] not null default '{}',
  stock integer,
  images jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint products_price_nonnegative check (price is null or price >= 0),
  constraint products_stock_nonnegative check (stock is null or stock >= 0)
);

create table if not exists public.maps (
  id text primary key,
  game text not null,
  name text not null,
  description text not null default '',
  category text not null default '',
  features text[] not null default '{}',
  image_url text not null default '',
  video_url text not null default '',
  price numeric(10,2),
  purchase_url text not null default '',
  digital_delivery text not null default '',
  published boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint maps_price_nonnegative check (price is null or price >= 0)
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('Fortnite', 'FiveM')),
  nickname text not null,
  real_name text not null default '',
  role text not null default '',
  bio text not null default '',
  avatar_url text not null default '',
  socials jsonb not null default '{}'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  published boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_content (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id),
  product_name text not null,
  size text not null,
  quantity integer not null check (quantity between 1 and 10),
  unit_price numeric(10,2) not null check (unit_price > 0),
  total numeric(10,2) not null check (total > 0),
  currency text not null default 'BRL',
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled','refunded','in_process')),
  provider text not null default 'mercadopago',
  provider_preference_id text,
  provider_payment_id text,
  customer_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_provider_payment_id_idx on public.orders (provider_payment_id);

alter table public.products enable row level security;
alter table public.maps enable row level security;
alter table public.players enable row level security;
alter table public.site_content enable row level security;
alter table public.orders enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant select on public.products, public.maps, public.players, public.site_content to anon, authenticated;
grant insert, update, delete on public.products, public.maps, public.players, public.site_content to authenticated;
grant select, update on public.orders to authenticated;
grant all on public.products, public.maps, public.players, public.site_content, public.orders to service_role;
grant execute on function public.is_saturn_admin() to anon, authenticated, service_role;

drop policy if exists "Public can read published products" on public.products;
create policy "Public can read published products" on public.products for select to anon, authenticated using (published or public.is_saturn_admin());
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products for all to authenticated using (public.is_saturn_admin()) with check (public.is_saturn_admin());

drop policy if exists "Public can read published maps" on public.maps;
create policy "Public can read published maps" on public.maps for select to anon, authenticated using (published or public.is_saturn_admin());
drop policy if exists "Admins manage maps" on public.maps;
create policy "Admins manage maps" on public.maps for all to authenticated using (public.is_saturn_admin()) with check (public.is_saturn_admin());

drop policy if exists "Public can read published players" on public.players;
create policy "Public can read published players" on public.players for select to anon, authenticated using (published or public.is_saturn_admin());
drop policy if exists "Admins manage players" on public.players;
create policy "Admins manage players" on public.players for all to authenticated using (public.is_saturn_admin()) with check (public.is_saturn_admin());

drop policy if exists "Public can read site content" on public.site_content;
create policy "Public can read site content" on public.site_content for select to anon, authenticated using (true);
drop policy if exists "Admins manage site content" on public.site_content;
create policy "Admins manage site content" on public.site_content for all to authenticated using (public.is_saturn_admin()) with check (public.is_saturn_admin());

drop policy if exists "Admins can view orders" on public.orders;
create policy "Admins can view orders" on public.orders for select to authenticated using (public.is_saturn_admin());
drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders" on public.orders for update to authenticated using (public.is_saturn_admin()) with check (public.is_saturn_admin());

-- Seed inicial somente com dados já fornecidos pelo cliente. Preço fica NULL até ser confirmado.
insert into public.products (id, name, description, price, sizes, stock, images, published)
values ('jersey-oficial', 'Jersey Oficial Saturn', 'Jersey oficial em preto e laranja, com identidade Saturn Esports. Informações finais serão atualizadas pela equipe.', null, array['P','M','G','GG'], null,
  '[{"src":"assets/jersey-frente.png","alt":"Jersey Saturn frente"},{"src":"assets/jersey-costas.png","alt":"Jersey Saturn costas"}]'::jsonb, true)
on conflict (id) do nothing;
insert into public.maps (id, game, name, description, category, published, sort_order)
values ('fortnite', 'Fortnite', 'Próximo projeto Saturn', 'Novos detalhes serão divulgados pela equipe.', 'Experiência criativa', false, 1),
       ('fivem', 'FiveM', 'Universo Saturn', 'Informações e disponibilidade em breve.', 'Projeto em preparação', false, 2)
on conflict (id) do nothing;
insert into public.site_content (key, value)
values ('home', '{"announcement":"O próximo nível começa aqui.","heroTitle":"NASCIDOS PARA COMPETIR. PRONTOS PARA IR ALÉM.","heroSubtitle":"Uma organização profissional de Fortnite e FiveM.","about":"A Saturn Esports é uma organização com atuação em Fortnite e FiveM, movida pela competição, pela criatividade e pela vontade de ir além.","socials":{"discord":"","instagram":"","tiktok":"","youtube":""}}'::jsonb)
on conflict (key) do nothing;

-- Bucket público para imagens oficiais (somente upload autenticado por administrador).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('saturn-assets', 'saturn-assets', true, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public read Saturn assets" on storage.objects;
create policy "Public read Saturn assets" on storage.objects for select to anon, authenticated using (bucket_id = 'saturn-assets');
drop policy if exists "Saturn admins upload assets" on storage.objects;
create policy "Saturn admins upload assets" on storage.objects for insert to authenticated with check (bucket_id = 'saturn-assets' and public.is_saturn_admin());
drop policy if exists "Saturn admins update assets" on storage.objects;
create policy "Saturn admins update assets" on storage.objects for update to authenticated using (bucket_id = 'saturn-assets' and public.is_saturn_admin()) with check (bucket_id = 'saturn-assets' and public.is_saturn_admin());
drop policy if exists "Saturn admins delete assets" on storage.objects;
create policy "Saturn admins delete assets" on storage.objects for delete to authenticated using (bucket_id = 'saturn-assets' and public.is_saturn_admin());
