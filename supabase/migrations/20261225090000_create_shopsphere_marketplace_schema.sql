-- ShopSphere marketplace foundation schema
-- Target: Supabase (PostgreSQL 15+)
--
-- This migration is self-contained and intended for a fresh Supabase database.
-- It does not seed data, create storage buckets, or execute application code.
--
-- Security model:
--   * Roles live on public.profiles.role and default to 'customer'.
--   * Users cannot promote themselves to seller or admin. Admins approve sellers
--     through public.seller_profiles.approval_status.
--   * Security-definer helper functions avoid RLS recursion. Every function sets
--     search_path = '' and schema-qualifies its references.
--   * Sensitive seller columns (GSTIN, PAN, private email/phone/full address,
--     rejection reasons) are never readable by anon/public users. The base
--     seller_profiles and reviews tables are not granted to anon.
--   * Public data is exposed through explicit, security-barriered views:
--       - public.public_seller_storefronts  (safe approved seller fields)
--       - public.public_product_reviews     (published reviews without
--                                            customer_id / order_item_id)
--       - public.public_inventory           (safe product/variant
--                                            availability without internal IDs)
--       - public.seller_order_fulfillment   (seller-scoped fulfillment rows)
--     These views intentionally use security_invoker = false because their base
--     tables are not readable by the caller. Each view applies its own row
--     filter and exposes an explicit minimal column list. Views are SELECT-only.
--   * Payments store Razorpay IDs, amounts, payment-method type and statuses
--     only. Card numbers, CVVs, bank credentials, webhook secrets and API keys
--     are never stored.
--
-- Inventory reservation model:
--   * public.inventory tracks aggregate available_stock / reserved_stock.
--   * public.inventory_reservations is the per-order-item reservation ledger.
--   * Future order creation must run in a single server-side transaction:
--       1. Re-validate cart lines against active products, approved sellers,
--          active variants, current server-side prices and requested quantities.
--       2. Insert orders and order_items server-side with calculated totals.
--       3. Lock and reserve stock with public.reserve_inventory_for_order_item()
--          for each item, in ascending inventory_id order to avoid deadlocks.
--       4. On verified payment, commit reservations with
--          public.commit_inventory_reservation(). On payment failure or order
--          cancellation, release them with
--          public.release_inventory_reservation().
--   * Reservation and release/commit functions are revoked from anon and
--     authenticated and granted only to service_role. They must only be called
--     from trusted server-side code, never from the browser.

-- =============================================================================
-- 1. TABLES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_url text,
  role text not null default 'customer'
    constraint profiles_role_check check (role in ('customer', 'seller', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);

-- -----------------------------------------------------------------------------
-- seller_profiles (private seller/KYC data; public fields go through a view)
-- -----------------------------------------------------------------------------
create table public.seller_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  business_name text not null
    constraint seller_profiles_business_name_check
      check (char_length(btrim(business_name)) between 2 and 150),
  business_description text,
  business_email text,
  business_phone text,
  gstin text,
  pan_number text,
  address_line1 text,
  address_line2 text,
  city text,
  state text,
  postal_code text,
  country text not null default 'India',
  approval_status text not null default 'pending'
    constraint seller_profiles_approval_status_check
      check (approval_status in ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index seller_profiles_approval_status_idx
  on public.seller_profiles (approval_status);
create unique index seller_profiles_gstin_uidx
  on public.seller_profiles (upper(gstin))
  where gstin is not null;

-- -----------------------------------------------------------------------------
-- categories (hierarchical and intentionally flexible)
-- -----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete set null,
  name text not null
    constraint categories_name_check
      check (char_length(btrim(name)) between 1 and 120),
  slug text not null unique
    constraint categories_slug_check
      check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  image_url text,
  attributes_schema jsonb not null default '{}'::jsonb
    constraint categories_attributes_schema_check
      check (jsonb_typeof(attributes_schema) = 'object'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_not_self_parent check (parent_id is null or parent_id <> id)
);

create index categories_parent_id_idx on public.categories (parent_id);
create index categories_active_sort_idx
  on public.categories (is_active, sort_order, name);

-- -----------------------------------------------------------------------------
-- products
-- -----------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null
    constraint products_name_check
      check (char_length(btrim(name)) between 1 and 200),
  slug text not null
    constraint products_slug_check
      check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  short_description text,
  price numeric(12, 2) not null
    constraint products_price_check check (price >= 0),
  compare_at_price numeric(12, 2)
    constraint products_compare_at_price_non_negative_check
      check (compare_at_price is null or compare_at_price >= 0),
  currency char(3) not null default 'INR'
    constraint products_currency_check check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'draft'
    constraint products_status_check
      check (status in ('draft', 'active', 'inactive', 'suspended')),
  attributes jsonb not null default '{}'::jsonb
    constraint products_attributes_check
      check (jsonb_typeof(attributes) = 'object'),
  tags text[] not null default '{}'::text[],
  search_vector tsvector generated always as (
    to_tsvector(
      'simple'::regconfig,
      coalesce(name, '') || ' ' ||
      coalesce(short_description, '') || ' ' ||
      coalesce(description, '') || ' ' ||
      coalesce(attributes::text, '')
    )
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_seller_slug_key unique (seller_id, slug),
  constraint products_compare_at_price_check
    check (compare_at_price is null or compare_at_price >= price)
);

create index products_seller_id_idx on public.products (seller_id);
create index products_category_id_idx on public.products (category_id);
create index products_slug_idx on public.products (slug);
create index products_status_idx on public.products (status);
create index products_status_category_created_idx
  on public.products (status, category_id, created_at desc);
create index products_seller_status_idx on public.products (seller_id, status);
create index products_active_price_idx on public.products (price)
  where status = 'active';
create index products_created_at_idx on public.products (created_at desc);
create index products_search_vector_idx
  on public.products using gin (search_vector);
create index products_attributes_gin_idx
  on public.products using gin (attributes jsonb_path_ops);
create index products_tags_gin_idx on public.products using gin (tags);

-- -----------------------------------------------------------------------------
-- product_images
-- -----------------------------------------------------------------------------
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url text not null
    constraint product_images_url_check check (char_length(btrim(url)) > 0),
  alt_text text,
  display_order integer not null default 0
    constraint product_images_display_order_check check (display_order >= 0),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index product_images_product_order_idx
  on public.product_images (product_id, display_order);
create unique index product_images_one_primary_per_product_idx
  on public.product_images (product_id)
  where is_primary;

-- -----------------------------------------------------------------------------
-- product_variants (SKU is unique per product, not globally across sellers)
-- -----------------------------------------------------------------------------
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku text not null
    constraint product_variants_sku_check
      check (char_length(btrim(sku)) between 1 and 100),
  name text,
  size text,
  color text,
  price numeric(12, 2)
    constraint product_variants_price_check check (price is null or price >= 0),
  compare_at_price numeric(12, 2)
    constraint product_variants_compare_at_price_non_negative_check
      check (compare_at_price is null or compare_at_price >= 0),
  attributes jsonb not null default '{}'::jsonb
    constraint product_variants_attributes_check
      check (jsonb_typeof(attributes) = 'object'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_variants_product_sku_key unique (product_id, sku),
  constraint product_variants_id_product_id_key unique (id, product_id),
  constraint product_variants_compare_at_price_check
    check (
      compare_at_price is null
      or price is null
      or compare_at_price >= price
    )
);

create index product_variants_product_id_idx
  on public.product_variants (product_id);
create index product_variants_product_active_idx
  on public.product_variants (product_id, is_active);
create index product_variants_sku_idx on public.product_variants (sku);

-- -----------------------------------------------------------------------------
-- inventory (aggregate stock; reservations are in inventory_reservations)
-- -----------------------------------------------------------------------------
create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid,
  available_stock integer not null default 0
    constraint inventory_available_stock_check check (available_stock >= 0),
  reserved_stock integer not null default 0
    constraint inventory_reserved_stock_check check (reserved_stock >= 0),
  low_stock_threshold integer not null default 0
    constraint inventory_low_stock_threshold_check check (low_stock_threshold >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_variant_product_fk
    foreign key (variant_id, product_id)
    references public.product_variants (id, product_id)
    on delete cascade
);

create unique index inventory_product_variant_uidx
  on public.inventory (
    product_id,
    coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index inventory_variant_id_idx on public.inventory (variant_id)
  where variant_id is not null;

-- -----------------------------------------------------------------------------
-- addresses
-- -----------------------------------------------------------------------------
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  label text,
  recipient_name text not null
    constraint addresses_recipient_name_check
      check (char_length(btrim(recipient_name)) between 1 and 120),
  phone text not null
    constraint addresses_phone_check
      check (char_length(btrim(phone)) between 7 and 20),
  line1 text not null
    constraint addresses_line1_check check (char_length(btrim(line1)) > 0),
  line2 text,
  landmark text,
  city text not null
    constraint addresses_city_check check (char_length(btrim(city)) > 0),
  state text not null
    constraint addresses_state_check check (char_length(btrim(state)) > 0),
  postal_code text not null
    constraint addresses_postal_code_check check (postal_code ~ '^[0-9]{6}$'),
  country text not null default 'India',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index addresses_user_id_idx on public.addresses (user_id);
create unique index addresses_one_default_per_user_idx
  on public.addresses (user_id)
  where is_default;

-- -----------------------------------------------------------------------------
-- wishlists and wishlist_items
-- -----------------------------------------------------------------------------
create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default 'My Wishlist'
    constraint wishlists_name_check
      check (char_length(btrim(name)) between 1 and 100),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wishlists_user_name_key unique (user_id, name)
);

create index wishlists_user_id_idx on public.wishlists (user_id);
create unique index wishlists_one_default_per_user_idx
  on public.wishlists (user_id)
  where is_default;

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  wishlist_id uuid not null references public.wishlists (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wishlist_items_variant_product_fk
    foreign key (variant_id, product_id)
    references public.product_variants (id, product_id)
    on delete cascade
);

create unique index wishlist_items_unique_line_idx
  on public.wishlist_items (
    wishlist_id,
    product_id,
    coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index wishlist_items_product_id_idx
  on public.wishlist_items (product_id);

-- -----------------------------------------------------------------------------
-- carts and cart_items
-- -----------------------------------------------------------------------------
create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active'
    constraint carts_status_check
      check (status in ('active', 'converted', 'abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index carts_user_id_idx on public.carts (user_id);
create unique index carts_one_active_per_user_idx
  on public.carts (user_id)
  where status = 'active';

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid,
  quantity integer not null default 1
    constraint cart_items_quantity_check check (quantity > 0 and quantity <= 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cart_items_variant_product_fk
    foreign key (variant_id, product_id)
    references public.product_variants (id, product_id)
    on delete cascade
);

create unique index cart_items_unique_line_idx
  on public.cart_items (
    cart_id,
    product_id,
    coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index cart_items_product_id_idx on public.cart_items (product_id);

-- -----------------------------------------------------------------------------
-- orders and order_items
-- -----------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default (
    'SS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
  ),
  customer_id uuid references public.profiles (id) on delete set null,
  address_id uuid references public.addresses (id) on delete set null,
  status text not null default 'pending'
    constraint orders_status_check
      check (status in (
        'pending', 'confirmed', 'processing', 'shipped',
        'delivered', 'cancelled', 'returned', 'refunded'
      )),
  subtotal numeric(12, 2) not null default 0
    constraint orders_subtotal_check check (subtotal >= 0),
  shipping_total numeric(12, 2) not null default 0
    constraint orders_shipping_total_check check (shipping_total >= 0),
  discount_total numeric(12, 2) not null default 0
    constraint orders_discount_total_check check (discount_total >= 0),
  tax_total numeric(12, 2) not null default 0
    constraint orders_tax_total_check check (tax_total >= 0),
  grand_total numeric(12, 2) not null default 0
    constraint orders_grand_total_check check (grand_total >= 0),
  currency char(3) not null default 'INR'
    constraint orders_currency_check check (currency ~ '^[A-Z]{3}$'),
  shipping_recipient_name text not null,
  shipping_phone text not null,
  shipping_line1 text not null,
  shipping_line2 text,
  shipping_landmark text,
  shipping_city text not null,
  shipping_state text not null,
  shipping_postal_code text not null,
  shipping_country text not null default 'India',
  notes text,
  placed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_customer_id_created_at_idx
  on public.orders (customer_id, created_at desc);
create index orders_status_created_at_idx
  on public.orders (status, created_at desc);
create index orders_created_at_idx on public.orders (created_at desc);
create index orders_address_id_idx on public.orders (address_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  product_id uuid
    constraint order_items_product_id_fk
      references public.products (id) on delete set null,
  variant_id uuid
    constraint order_items_variant_id_fk
      references public.product_variants (id) on delete set null,
  product_name text not null,
  variant_name text,
  sku text,
  unit_price numeric(12, 2) not null
    constraint order_items_unit_price_check check (unit_price >= 0),
  quantity integer not null
    constraint order_items_quantity_check check (quantity > 0 and quantity <= 999),
  total_price numeric(12, 2) generated always as (unit_price * quantity) stored,
  fulfillment_status text not null default 'pending'
    constraint order_items_fulfillment_status_check
      check (fulfillment_status in (
        'pending', 'confirmed', 'packed', 'shipped',
        'delivered', 'cancelled', 'returned'
      )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- variant_id/product_id consistency for order_items is enforced by the
-- guard_order_item_integrity trigger. Separate FKs null only the deleted
-- reference, preserving the rest of the historical snapshot.

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_seller_id_idx on public.order_items (seller_id);
create index order_items_seller_status_idx
  on public.order_items (seller_id, fulfillment_status);
create index order_items_product_id_idx on public.order_items (product_id);
create index order_items_variant_id_idx on public.order_items (variant_id)
  where variant_id is not null;

-- -----------------------------------------------------------------------------
-- inventory_reservations (per-order-item stock reservation ledger)
-- -----------------------------------------------------------------------------
create table public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null
    references public.order_items (id) on delete cascade,
  -- Nullable only after the referenced inventory row/product is removed. Active
  -- reservations block that deletion (see guard_inventory_delete trigger).
  inventory_id uuid
    references public.inventory (id) on delete set null,
  quantity integer not null
    constraint inventory_reservations_quantity_check check (quantity > 0),
  status text not null default 'reserved'
    constraint inventory_reservations_status_check
      check (status in ('reserved', 'committed', 'released')),
  expires_at timestamptz,
  committed_at timestamptz,
  released_at timestamptz,
  release_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only one active (reserved or committed) reservation per order item. A released
-- reservation allows a new attempt if a payment retry needs to reserve again.
create unique index inventory_reservations_active_order_item_uidx
  on public.inventory_reservations (order_item_id)
  where status in ('reserved', 'committed');
create index inventory_reservations_order_item_id_idx
  on public.inventory_reservations (order_item_id);
create index inventory_reservations_inventory_id_idx
  on public.inventory_reservations (inventory_id)
  where inventory_id is not null;
create index inventory_reservations_status_idx
  on public.inventory_reservations (status);

-- -----------------------------------------------------------------------------
-- payments (Razorpay references only; no card data or credentials)
-- -----------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  amount numeric(12, 2) not null
    constraint payments_amount_check check (amount > 0),
  currency char(3) not null default 'INR'
    constraint payments_currency_check check (currency ~ '^[A-Z]{3}$'),
  -- A single Razorpay order can have multiple payment attempts. Payment ID
  -- remains unique for idempotent webhook processing.
  razorpay_order_id text,
  razorpay_payment_id text unique,
  status text not null default 'pending'
    constraint payments_status_check
      check (status in (
        'pending', 'authorized', 'captured', 'failed',
        'cancelled', 'refunded', 'partially_refunded'
      )),
  -- Payment method type only (e.g. upi, netbanking, wallet, card), no card data.
  method text,
  paid_at timestamptz,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_order_id_idx on public.payments (order_id);
create index payments_razorpay_order_id_idx
  on public.payments (razorpay_order_id)
  where razorpay_order_id is not null;
create index payments_order_status_created_idx
  on public.payments (order_id, status, created_at desc);
create index payments_status_idx on public.payments (status);
create index payments_created_at_idx on public.payments (created_at desc);

-- -----------------------------------------------------------------------------
-- refunds
-- -----------------------------------------------------------------------------
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  requested_by uuid references public.profiles (id) on delete set null,
  razorpay_refund_id text unique,
  amount numeric(12, 2) not null
    constraint refunds_amount_check check (amount > 0),
  reason text,
  status text not null default 'pending'
    constraint refunds_status_check
      check (status in (
        'pending', 'approved', 'rejected', 'processing',
        'processed', 'failed', 'cancelled'
      )),
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index refunds_payment_id_idx on public.refunds (payment_id);
create index refunds_order_id_idx on public.refunds (order_id);
create index refunds_status_idx on public.refunds (status);
create index refunds_requested_by_idx on public.refunds (requested_by);

-- -----------------------------------------------------------------------------
-- seller_commissions
-- -----------------------------------------------------------------------------
create table public.seller_commissions (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.seller_profiles (id) on delete restrict,
  order_id uuid not null references public.orders (id) on delete restrict,
  order_item_id uuid references public.order_items (id) on delete set null,
  sale_amount numeric(12, 2) not null
    constraint seller_commissions_sale_amount_check check (sale_amount >= 0),
  commission_rate numeric(5, 2) not null
    constraint seller_commissions_rate_check
      check (commission_rate >= 0 and commission_rate <= 100),
  commission_amount numeric(12, 2) not null
    constraint seller_commissions_amount_check check (commission_amount >= 0),
  currency char(3) not null default 'INR'
    constraint seller_commissions_currency_check check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending'
    constraint seller_commissions_status_check
      check (status in ('pending', 'calculated', 'invoiced', 'paid', 'cancelled')),
  calculated_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_commissions_not_above_sale_check
    check (commission_amount <= sale_amount)
);

create index seller_commissions_seller_id_idx
  on public.seller_commissions (seller_id);
create index seller_commissions_order_id_idx
  on public.seller_commissions (order_id);
create index seller_commissions_order_item_id_idx
  on public.seller_commissions (order_item_id)
  where order_item_id is not null;
create index seller_commissions_status_idx
  on public.seller_commissions (status);

-- -----------------------------------------------------------------------------
-- reviews
-- -----------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete set null,
  rating smallint not null
    constraint reviews_rating_check check (rating between 1 and 5),
  title text
    constraint reviews_title_check
      check (title is null or char_length(title) <= 150),
  body text,
  status text not null default 'published'
    constraint reviews_status_check
      check (status in ('published', 'pending', 'hidden', 'rejected')),
  -- Calculated only by enforce_review_integrity trigger; never client-supplied.
  is_verified_purchase boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reviews_product_customer_key unique (product_id, customer_id)
);

create index reviews_product_id_status_idx
  on public.reviews (product_id, status);
create index reviews_customer_id_idx on public.reviews (customer_id);
create index reviews_product_published_created_idx
  on public.reviews (product_id, created_at desc)
  where status = 'published';

comment on table public.payments is
  'Razorpay payment records. Store only Razorpay IDs, amount, method type and status; never card details, CVVs, secrets or service-role keys.';
comment on table public.inventory_reservations is
  'Stock reservation ledger linked to order_items. Mutations must go through reserve/commit/release functions running as a trusted server-side role.';
comment on column public.reviews.is_verified_purchase is
  'Server-calculated flag set by enforce_review_integrity trigger; never accepted from clients.';

-- =============================================================================
-- 2. FUNCTIONS
-- =============================================================================

-- Shared updated_at trigger.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Security-definer helpers used by RLS policies. All set search_path = '' and
-- return only booleans so policies never recurse into one another.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$$;

create or replace function public.seller_is_approved(p_seller_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.seller_profiles sp
    where sp.id = p_seller_id
      and sp.approval_status = 'approved'
  );
$$;

-- True only when a product belongs to an approved seller, is active, and (if a
-- variant is specified) that variant exists under the product and is active.
-- Stock/price are re-validated transactionally during checkout.
create or replace function public.product_is_publicly_available(
  p_product_id uuid,
  p_variant_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.products p
    join public.seller_profiles sp on sp.id = p.seller_id
    where p.id = p_product_id
      and p.status = 'active'
      and sp.approval_status = 'approved'
      and (
        p_variant_id is null
        or exists (
          select 1
          from public.product_variants pv
          where pv.id = p_variant_id
            and pv.product_id = p.id
            and pv.is_active
        )
      )
  );
$$;

create or replace function public.can_manage_product(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.products p
    join public.seller_profiles sp on sp.id = p.seller_id
    where p.id = p_product_id
      and p.seller_id = (select auth.uid())
      and sp.approval_status = 'approved'
  );
$$;

create or replace function public.owns_cart(p_cart_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.carts c
    where c.id = p_cart_id
      and c.user_id = (select auth.uid())
  );
$$;

create or replace function public.owns_wishlist(p_wishlist_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.wishlists w
    where w.id = p_wishlist_id
      and w.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_order_customer(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.orders o
    where o.id = p_order_id
      and o.customer_id = (select auth.uid())
  );
$$;

-- Automatically create a customer profile when a Supabase Auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url, role)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    ),
    new.raw_user_meta_data ->> 'avatar_url',
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Prevent non-admins from changing profile ids or escalating roles.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Profile id cannot be changed' using errcode = '42501';
  end if;

  if new.role is distinct from old.role
     and current_user not in ('postgres', 'service_role', 'supabase_admin')
     and not public.is_admin()
  then
    raise exception 'Only administrators can change a profile role'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Prevent non-admins from approving/rejecting themselves as sellers.
create or replace function public.guard_seller_profile_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Seller profile id cannot be changed' using errcode = '42501';
  end if;

  if current_user not in ('postgres', 'service_role', 'supabase_admin')
     and not public.is_admin()
  then
    if new.approval_status is distinct from old.approval_status
       or new.approved_at is distinct from old.approved_at
       or new.rejection_reason is distinct from old.rejection_reason
    then
      raise exception 'Only administrators can change seller approval fields'
        using errcode = '42501';
    end if;
  end if;

  if new.approval_status = 'approved' and new.approved_at is null then
    new.approved_at := now();
  elsif new.approval_status <> 'approved' then
    new.approved_at := null;
  end if;

  return new;
end;
$$;

-- Keep profiles.role in sync with admin seller approval decisions.
create or replace function public.sync_seller_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.approval_status = 'approved' then
    update public.profiles
      set role = 'seller'
      where id = new.id
        and role = 'customer';
  else
    update public.profiles
      set role = 'customer'
      where id = new.id
        and role = 'seller';
  end if;

  return new;
end;
$$;

-- Validate order item variant/product consistency and seller ownership.
-- On INSERT the product reference is mandatory and the variant must belong to
-- that product and the seller must own it. On UPDATE only the variant/product
-- pair is checked when both are non-null, so FK ON DELETE SET NULL cascades can
-- clear either reference without tripping the guard.
create or replace function public.guard_order_item_integrity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.product_id is null then
      raise exception 'Order items require a product reference on insert'
        using errcode = '23502';
    end if;

    if new.variant_id is not null and not exists (
      select 1
      from public.product_variants pv
      where pv.id = new.variant_id
        and pv.product_id = new.product_id
    ) then
      raise exception 'Order item variant does not belong to the order item product'
        using errcode = '23514';
    end if;

    if not exists (
      select 1
      from public.products p
      where p.id = new.product_id
        and p.seller_id = new.seller_id
    ) then
      raise exception 'Order item seller does not own the order item product'
        using errcode = '23514';
    end if;

    return new;
  end if;

  if new.product_id is not null and new.variant_id is not null then
    if not exists (
      select 1
      from public.product_variants pv
      where pv.id = new.variant_id
        and pv.product_id = new.product_id
    ) then
      raise exception 'Order item variant does not belong to the order item product'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

-- A variant's parent product must not be changed after creation; otherwise
-- historical order_items/dependent references could become inconsistent.
create or replace function public.guard_variant_product_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.product_id is distinct from old.product_id then
    raise exception 'A product variant cannot be moved to another product'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Sellers may only update fulfillment_status on their own order items.
create or replace function public.guard_order_item_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or public.is_admin()
  then
    return new;
  end if;

  if old.seller_id is distinct from (select auth.uid()) then
    raise exception 'Only the selling seller can update this order item'
      using errcode = '42501';
  end if;

  if new.id is distinct from old.id
     or new.order_id is distinct from old.order_id
     or new.seller_id is distinct from old.seller_id
     or new.product_id is distinct from old.product_id
     or new.variant_id is distinct from old.variant_id
     or new.product_name is distinct from old.product_name
     or new.variant_name is distinct from old.variant_name
     or new.sku is distinct from old.sku
     or new.unit_price is distinct from old.unit_price
     or new.quantity is distinct from old.quantity
     or new.total_price is distinct from old.total_price
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Sellers can only update order item fulfillment status'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Enforce review ownership, purchase verification, immutable links and
-- moderation on both insert and update.
create or replace function public.enforce_review_integrity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_is_privileged boolean;
  v_item record;
begin
  v_is_privileged := current_user in ('postgres', 'service_role', 'supabase_admin')
                     or public.is_admin();

  if tg_op = 'INSERT' then
    new.is_verified_purchase := false;

    if v_is_privileged then
      if new.order_item_id is not null then
        select oi.product_id, oi.fulfillment_status, o.customer_id
          into v_item
          from public.order_items oi
          join public.orders o on o.id = oi.order_id
          where oi.id = new.order_item_id;

        if not found then
          raise exception 'Review order item does not exist'
            using errcode = '23503';
        end if;

        if v_item.product_id is distinct from new.product_id then
          raise exception 'Review order item does not match product'
            using errcode = '23514';
        end if;

        if v_item.customer_id = new.customer_id
           and v_item.fulfillment_status = 'delivered'
        then
          new.is_verified_purchase := true;
        end if;
      end if;

      return new;
    end if;

    -- Non-privileged callers (authenticated customers) must review a delivered
    -- item from their own order. RLS also limits the row to customer_id = uid.
    if new.customer_id is distinct from (select auth.uid()) then
      raise exception 'Reviews can only be created for the authenticated customer'
        using errcode = '42501';
    end if;

    if new.order_item_id is null then
      raise exception 'A purchased order item is required to review a product'
        using errcode = '42501';
    end if;

    select oi.product_id, oi.fulfillment_status, o.customer_id
      into v_item
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = new.order_item_id
        and oi.product_id = new.product_id
        and o.customer_id = new.customer_id;

    if not found then
      raise exception 'You can only review a product from your own order'
        using errcode = '42501';
    end if;

    if v_item.fulfillment_status <> 'delivered' then
      raise exception 'Only delivered order items can be reviewed'
        using errcode = '42501';
    end if;

    new.status := 'pending';
    new.is_verified_purchase := true;
    return new;
  end if;

  -- UPDATE path: identity and purchase link are immutable for every caller.
  if new.id is distinct from old.id
     or new.customer_id is distinct from old.customer_id
     or new.product_id is distinct from old.product_id
     or new.order_item_id is distinct from old.order_item_id
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Review identity and purchase link cannot be changed'
      using errcode = '42501';
  end if;

  if v_is_privileged then
    if new.is_verified_purchase is distinct from old.is_verified_purchase then
      raise exception 'Verified purchase status is calculated by the server'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status
     or new.is_verified_purchase is distinct from old.is_verified_purchase
  then
    raise exception 'Only administrators can change review publication or verification status'
      using errcode = '42501';
  end if;

  -- Content edits by the owner return the review to moderation.
  if new.rating is distinct from old.rating
     or new.title is distinct from old.title
     or new.body is distinct from old.body
  then
    new.status := 'pending';
  end if;

  return new;
end;
$$;

-- Sellers manage available_stock/low_stock_threshold on their own products, but
-- only trusted server-side functions may adjust reserved_stock or inventory
-- identity. New inventory rows must start with reserved_stock = 0.
create or replace function public.guard_inventory_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or public.is_admin()
  then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.reserved_stock <> 0 then
      raise exception 'reserved_stock must be zero when inventory is created'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.product_id is distinct from old.product_id
     or new.variant_id is distinct from old.variant_id
     or new.reserved_stock is distinct from old.reserved_stock
     or new.created_at is distinct from old.created_at
  then
    raise exception 'Only available stock, low-stock threshold and updated_at may be changed by sellers'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Prevent deleting stock rows that still have active reservations.
create or replace function public.guard_inventory_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.inventory_reservations r
    where r.inventory_id = old.id
      and r.status = 'reserved'
  ) then
    raise exception 'Cannot delete inventory while active reservations exist'
      using errcode = '23503';
  end if;

  return old;
end;
$$;

-- Protect the stock ledger from accidental deletion while active or committed.
create or replace function public.guard_inventory_reservation_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.status in ('reserved', 'committed') then
    raise exception 'Cannot delete an active or committed inventory reservation; release it or retain history'
      using errcode = '23503';
  end if;

  return old;
end;
$$;

-- Transactional stock reservation for exactly one order item. Callers must run
-- this inside the same transaction that creates the order/order items, and must
-- reserve multiple items in ascending inventory_id order to avoid deadlocks.
-- Locks the inventory row FOR UPDATE, so concurrent checkouts cannot oversell.
create or replace function public.reserve_inventory_for_order_item(
  p_order_item_id uuid,
  p_inventory_id uuid,
  p_quantity integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_item record;
  v_inventory record;
  v_reservation_id uuid;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Reservation quantity must be positive'
      using errcode = '22003';
  end if;

  select oi.id, oi.order_id, oi.product_id, oi.variant_id, oi.seller_id, oi.quantity
    into v_order_item
    from public.order_items oi
    where oi.id = p_order_item_id
    for update;

  if not found then
    raise exception 'Order item not found' using errcode = 'P0002';
  end if;

  if v_order_item.quantity <> p_quantity then
    raise exception 'Reservation quantity must equal the order item quantity'
      using errcode = '22023';
  end if;

  -- Row lock serializes concurrent reservations for the same stock row.
  select i.id, i.product_id, i.variant_id, i.available_stock, i.reserved_stock
    into v_inventory
    from public.inventory i
    where i.id = p_inventory_id
    for update;

  if not found then
    raise exception 'Inventory row not found' using errcode = 'P0002';
  end if;

  if v_inventory.product_id is distinct from v_order_item.product_id
     or v_inventory.variant_id is distinct from v_order_item.variant_id
  then
    raise exception 'Inventory row does not match order item product/variant'
      using errcode = '23514';
  end if;

  -- Re-validate visibility at reservation time: active product, approved seller
  -- and active variant (when a variant is used).
  if not public.product_is_publicly_available(
    v_order_item.product_id,
    v_order_item.variant_id
  ) then
    raise exception 'Product or variant is not available for purchase'
      using errcode = '23514';
  end if;

  if exists (
    select 1
    from public.inventory_reservations r
    where r.order_item_id = p_order_item_id
      and r.status in ('reserved', 'committed')
  ) then
    raise exception 'Order item already has an active reservation'
      using errcode = '23505';
  end if;

  if v_inventory.available_stock < p_quantity then
    raise exception 'Insufficient available stock' using errcode = '23514';
  end if;

  update public.inventory
     set available_stock = available_stock - p_quantity,
         reserved_stock = reserved_stock + p_quantity
   where id = p_inventory_id;

  insert into public.inventory_reservations (
    order_item_id,
    inventory_id,
    quantity,
    status
  )
  values (
    p_order_item_id,
    p_inventory_id,
    p_quantity,
    'reserved'
  )
  returning id into v_reservation_id;

  return v_reservation_id;
end;
$$;

-- Finalize a reserved stock hold after verified payment. Idempotent for an
-- already committed reservation.
create or replace function public.commit_inventory_reservation(
  p_reservation_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation record;
begin
  select r.id, r.inventory_id, r.quantity, r.status
    into v_reservation
    from public.inventory_reservations r
    where r.id = p_reservation_id
    for update;

  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  if v_reservation.status = 'committed' then
    return;
  end if;

  if v_reservation.status <> 'reserved' then
    raise exception 'Only reserved stock can be committed'
      using errcode = '22023';
  end if;

  if v_reservation.inventory_id is null then
    raise exception 'Reservation inventory row no longer exists'
      using errcode = '23503';
  end if;

  perform 1
    from public.inventory i
    where i.id = v_reservation.inventory_id
    for update;

  if not found then
    raise exception 'Reservation inventory row not found'
      using errcode = '23503';
  end if;

  update public.inventory
     set reserved_stock = reserved_stock - v_reservation.quantity
   where id = v_reservation.inventory_id;

  update public.inventory_reservations
     set status = 'committed',
         committed_at = now()
   where id = p_reservation_id;
end;
$$;

-- Release a reserved hold after payment failure or order cancellation. Returns
-- stock to available_stock and decrements reserved_stock atomically. Idempotent
-- for an already released reservation; committed stock cannot be released.
create or replace function public.release_inventory_reservation(
  p_reservation_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation record;
begin
  select r.id, r.inventory_id, r.quantity, r.status
    into v_reservation
    from public.inventory_reservations r
    where r.id = p_reservation_id
    for update;

  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  if v_reservation.status = 'released' then
    return;
  end if;

  if v_reservation.status <> 'reserved' then
    raise exception 'Only reserved stock can be released'
      using errcode = '22023';
  end if;

  if v_reservation.inventory_id is null then
    raise exception 'Reservation inventory row no longer exists'
      using errcode = '23503';
  end if;

  perform 1
    from public.inventory i
    where i.id = v_reservation.inventory_id
    for update;

  if not found then
    raise exception 'Reservation inventory row not found'
      using errcode = '23503';
  end if;

  update public.inventory
     set available_stock = available_stock + v_reservation.quantity,
         reserved_stock = reserved_stock - v_reservation.quantity
   where id = v_reservation.inventory_id;

  update public.inventory_reservations
     set status = 'released',
         released_at = now(),
         release_reason = left(p_reason, 500)
   where id = p_reservation_id;
end;
$$;

-- =============================================================================
-- 3. TRIGGERS
-- =============================================================================

-- updated_at maintenance for every table that has the column.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles',
    'seller_profiles',
    'categories',
    'products',
    'product_images',
    'product_variants',
    'inventory',
    'addresses',
    'wishlists',
    'wishlist_items',
    'carts',
    'cart_items',
    'orders',
    'order_items',
    'inventory_reservations',
    'payments',
    'refunds',
    'seller_commissions',
    'reviews'
  ]
  loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I',
      table_name
    );
    execute format(
      'create trigger set_updated_at before update on public.%I '
      'for each row execute function public.set_updated_at()',
      table_name
    );
  end loop;
end;
$$;

-- Create profile rows for new Auth users.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role / approval guards.
drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

drop trigger if exists guard_seller_profile_approval on public.seller_profiles;
create trigger guard_seller_profile_approval
  before update on public.seller_profiles
  for each row execute function public.guard_seller_profile_approval();

drop trigger if exists sync_seller_role on public.seller_profiles;
create trigger sync_seller_role
  after insert or update of approval_status on public.seller_profiles
  for each row execute function public.sync_seller_role();

-- Order item relationship and fulfillment guards.
drop trigger if exists guard_order_item_integrity on public.order_items;
create trigger guard_order_item_integrity
  before insert or update on public.order_items
  for each row execute function public.guard_order_item_integrity();

drop trigger if exists guard_order_item_update on public.order_items;
create trigger guard_order_item_update
  before update on public.order_items
  for each row execute function public.guard_order_item_update();

-- Parent product of a variant is immutable.
drop trigger if exists guard_variant_product_change on public.product_variants;
create trigger guard_variant_product_change
  before update of product_id on public.product_variants
  for each row execute function public.guard_variant_product_change();

-- Inventory guards.
drop trigger if exists guard_inventory_update on public.inventory;
create trigger guard_inventory_update
  before insert or update on public.inventory
  for each row execute function public.guard_inventory_update();

drop trigger if exists guard_inventory_delete on public.inventory;
create trigger guard_inventory_delete
  before delete on public.inventory
  for each row execute function public.guard_inventory_delete();

drop trigger if exists guard_inventory_reservation_delete
  on public.inventory_reservations;
create trigger guard_inventory_reservation_delete
  before delete on public.inventory_reservations
  for each row execute function public.guard_inventory_reservation_delete();

-- Review ownership, moderation and verified-purchase calculation.
drop trigger if exists enforce_review_integrity on public.reviews;
create trigger enforce_review_integrity
  before insert or update on public.reviews
  for each row execute function public.enforce_review_integrity();

-- Safe one-time profile backfill for auth.users that existed before this
-- migration. Existing profile rows and roles are never overwritten.
insert into public.profiles (id, full_name, avatar_url, role)
select
  u.id,
  coalesce(
    u.raw_user_meta_data ->> 'full_name',
    u.raw_user_meta_data ->> 'name',
    ''
  ),
  u.raw_user_meta_data ->> 'avatar_url',
  'customer'
from auth.users u
where not exists (
  select 1
  from public.profiles p
  where p.id = u.id
)
on conflict (id) do nothing;

-- =============================================================================
-- 4. ROW LEVEL SECURITY
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.seller_profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.addresses enable row level security;
alter table public.wishlists enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.inventory_reservations enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.seller_commissions enable row level security;
alter table public.reviews enable row level security;

-- -----------------------------------------------------------------------------
-- profiles policies
-- -----------------------------------------------------------------------------
create policy "Profiles: owner or admin can view"
  on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Profiles: users can create own customer profile"
  on public.profiles
  for insert
  to authenticated
  with check (
    (id = (select auth.uid()) and role = 'customer')
    or (select public.is_admin())
  );

create policy "Profiles: owner or admin can update"
  on public.profiles
  for update
  to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Profiles: admins can delete"
  on public.profiles
  for delete
  to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- seller_profiles policies (base table is owner/admin only; public uses view)
-- -----------------------------------------------------------------------------
create policy "Seller profiles: owner or admin can view"
  on public.seller_profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Seller profiles: users can apply as pending"
  on public.seller_profiles
  for insert
  to authenticated
  with check (
    (
      id = (select auth.uid())
      and approval_status = 'pending'
      and approved_at is null
      and rejection_reason is null
    )
    or (select public.is_admin())
  );

create policy "Seller profiles: owner or admin can update"
  on public.seller_profiles
  for update
  to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Seller profiles: admins can delete"
  on public.seller_profiles
  for delete
  to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- categories policies
-- -----------------------------------------------------------------------------
create policy "Categories: active are public, admins see all"
  on public.categories
  for select
  to anon, authenticated
  using (
    is_active
    or (select public.is_admin())
  );

create policy "Categories: admins can manage"
  on public.categories
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- products policies
-- -----------------------------------------------------------------------------
create policy "Products: active approved seller products are public"
  on public.products
  for select
  to anon, authenticated
  using (
    (
      status = 'active'
      and public.seller_is_approved(seller_id)
    )
    or seller_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Products: approved sellers and admins can create"
  on public.products
  for insert
  to authenticated
  with check (
    (
      seller_id = (select auth.uid())
      and public.seller_is_approved(seller_id)
    )
    or (select public.is_admin())
  );

create policy "Products: approved sellers and admins can update"
  on public.products
  for update
  to authenticated
  using (
    (
      seller_id = (select auth.uid())
      and public.seller_is_approved(seller_id)
    )
    or (select public.is_admin())
  )
  with check (
    (
      seller_id = (select auth.uid())
      and public.seller_is_approved(seller_id)
    )
    or (select public.is_admin())
  );

create policy "Products: approved sellers and admins can delete"
  on public.products
  for delete
  to authenticated
  using (
    (
      seller_id = (select auth.uid())
      and public.seller_is_approved(seller_id)
    )
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- product_images policies
-- -----------------------------------------------------------------------------
create policy "Product images: follow product visibility"
  on public.product_images
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = product_images.product_id
    )
  );

create policy "Product images: product managers can manage"
  on public.product_images
  for all
  to authenticated
  using (
    public.can_manage_product(product_id)
    or (select public.is_admin())
  )
  with check (
    public.can_manage_product(product_id)
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- product_variants policies
-- -----------------------------------------------------------------------------
create policy "Product variants: active variants follow product visibility"
  on public.product_variants
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = product_variants.product_id
        and (
          product_variants.is_active
          or p.seller_id = (select auth.uid())
          or (select public.is_admin())
        )
    )
  );

create policy "Product variants: product managers can manage"
  on public.product_variants
  for all
  to authenticated
  using (
    public.can_manage_product(product_id)
    or (select public.is_admin())
  )
  with check (
    public.can_manage_product(product_id)
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- inventory policies
-- -----------------------------------------------------------------------------
-- Public availability is exposed through public.public_inventory only.
-- Base inventory rows (including reserved_stock and low_stock_threshold)
-- remain readable only by product managers and admins via the policy below.
create policy "Inventory: product managers can manage"
  on public.inventory
  for all
  to authenticated
  using (
    public.can_manage_product(product_id)
    or (select public.is_admin())
  )
  with check (
    public.can_manage_product(product_id)
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- addresses policies
-- -----------------------------------------------------------------------------
create policy "Addresses: owner or admin"
  on public.addresses
  for all
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    user_id = (select auth.uid())
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- wishlists / wishlist_items policies
-- -----------------------------------------------------------------------------
create policy "Wishlists: owner or admin"
  on public.wishlists
  for all
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    user_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Wishlist items: owner/admin and public product required"
  on public.wishlist_items
  for all
  to authenticated
  using (
    public.owns_wishlist(wishlist_id)
    or (select public.is_admin())
  )
  with check (
    (
      public.owns_wishlist(wishlist_id)
      and public.product_is_publicly_available(product_id, variant_id)
    )
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- carts / cart_items policies
-- -----------------------------------------------------------------------------
create policy "Carts: owner or admin"
  on public.carts
  for all
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    user_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Cart items: owner/admin and public product required"
  on public.cart_items
  for all
  to authenticated
  using (
    public.owns_cart(cart_id)
    or (select public.is_admin())
  )
  with check (
    (
      public.owns_cart(cart_id)
      and public.product_is_publicly_available(product_id, variant_id)
    )
    or (select public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- orders / order_items / inventory_reservations policies
-- -----------------------------------------------------------------------------
-- Sellers never read the orders base table. They use the seller_order_fulfillment
-- view and their own order_items rows.
create policy "Orders: customer or admin can view"
  on public.orders
  for select
  to authenticated
  using (
    customer_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Orders: admins can write"
  on public.orders
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Order items: customer, seller, or admin can view"
  on public.order_items
  for select
  to authenticated
  using (
    public.is_order_customer(order_id)
    or seller_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Order items: admins can insert"
  on public.order_items
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "Order items: seller or admin can update"
  on public.order_items
  for update
  to authenticated
  using (
    seller_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    seller_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Order items: admins can delete"
  on public.order_items
  for delete
  to authenticated
  using ((select public.is_admin()));

-- Reservation ledger is read-only for admins; mutations occur only through
-- the trusted SECURITY DEFINER reservation functions.
create policy "Inventory reservations: admins can view"
  on public.inventory_reservations
  for select
  to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- payments policies
-- -----------------------------------------------------------------------------
create policy "Payments: order customer or admin can view"
  on public.payments
  for select
  to authenticated
  using (
    public.is_order_customer(order_id)
    or (select public.is_admin())
  );

create policy "Payments: admins can manage"
  on public.payments
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- refunds policies
-- -----------------------------------------------------------------------------
create policy "Refunds: order customer or admin can view"
  on public.refunds
  for select
  to authenticated
  using (
    public.is_order_customer(order_id)
    or (select public.is_admin())
  );

create policy "Refunds: admins can manage"
  on public.refunds
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- seller_commissions policies
-- -----------------------------------------------------------------------------
create policy "Seller commissions: seller or admin can view"
  on public.seller_commissions
  for select
  to authenticated
  using (
    seller_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Seller commissions: admins can manage"
  on public.seller_commissions
  for all
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- reviews policies (base table is owner/admin only; public uses view)
-- -----------------------------------------------------------------------------
create policy "Reviews: owner or admin can view"
  on public.reviews
  for select
  to authenticated
  using (
    customer_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Reviews: customers create own, admins any"
  on public.reviews
  for insert
  to authenticated
  with check (
    (
      customer_id = (select auth.uid())
      and order_item_id is not null
    )
    or (select public.is_admin())
  );

create policy "Reviews: owner or admin can update"
  on public.reviews
  for update
  to authenticated
  using (
    customer_id = (select auth.uid())
    or (select public.is_admin())
  )
  with check (
    customer_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Reviews: owner or admin can delete"
  on public.reviews
  for delete
  to authenticated
  using (
    customer_id = (select auth.uid())
    or (select public.is_admin())
  );

-- =============================================================================
-- 5. SAFE PUBLIC / SELLER VIEWS
-- =============================================================================
-- These views run with the view owner's privileges (security_invoker = false)
-- so callers do not need access to the protected base tables. They are safe
-- only because each defines an explicit row filter and exposes a minimal set of
-- non-sensitive columns. DML is revoked from every API role.

-- Approved seller storefront profile. Never exposes GSTIN, PAN, private email or
-- phone, street address, rejection_reason, approval metadata, or timestamps.
create view public.public_seller_storefronts
with (security_barrier = true, security_invoker = false)
as
select
  sp.id,
  sp.business_name,
  sp.business_description,
  sp.city,
  sp.state,
  sp.country
from public.seller_profiles sp
where sp.approval_status = 'approved';

-- Published reviews for publicly visible products. Excludes customer_id,
-- order_item_id and moderation status.
create view public.public_product_reviews
with (security_barrier = true, security_invoker = false)
as
select
  r.id,
  r.product_id,
  r.rating,
  r.title,
  r.body,
  r.is_verified_purchase,
  r.created_at,
  r.updated_at
from public.reviews r
join public.products p on p.id = r.product_id
join public.seller_profiles sp on sp.id = p.seller_id
where r.status = 'published'
  and p.status = 'active'
  and sp.approval_status = 'approved';

-- Safe public product/variant availability. Exposes no inventory ids,
-- reservation details, reserved_stock, or low_stock_threshold, and excludes
-- inactive variants and non-public products.
create view public.public_inventory
with (security_barrier = true, security_invoker = false)
as
select
  i.product_id,
  i.variant_id,
  (i.available_stock > 0) as in_stock
from public.inventory i
join public.products p on p.id = i.product_id
join public.seller_profiles sp on sp.id = p.seller_id
where p.status = 'active'
  and sp.approval_status = 'approved'
  and (
    i.variant_id is null
    or exists (
      select 1
      from public.product_variants pv
      where pv.id = i.variant_id
        and pv.product_id = i.product_id
        and pv.is_active
    )
  );

-- Seller-scoped fulfillment data. Only the authenticated seller's own order
-- items are returned. Excludes customer_id, address_id, order totals, discounts,
-- notes, other sellers' items and unrelated orders.
create view public.seller_order_fulfillment
with (security_barrier = true, security_invoker = false)
as
select
  oi.id as order_item_id,
  oi.order_id,
  o.order_number,
  oi.seller_id,
  oi.product_id,
  oi.variant_id,
  oi.product_name,
  oi.variant_name,
  oi.sku,
  oi.unit_price,
  oi.quantity,
  oi.total_price,
  oi.fulfillment_status,
  o.placed_at,
  o.shipping_recipient_name,
  o.shipping_phone,
  o.shipping_line1,
  o.shipping_line2,
  o.shipping_landmark,
  o.shipping_city,
  o.shipping_state,
  o.shipping_postal_code,
  o.shipping_country,
  oi.created_at as order_item_created_at,
  oi.updated_at as order_item_updated_at
from public.order_items oi
join public.orders o on o.id = oi.order_id
where oi.seller_id = (select auth.uid());

-- =============================================================================
-- 6. GRANTS
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Anonymous visitors only read public catalog base tables (RLS restricts rows).
-- seller_profiles, reviews, and raw inventory are intentionally NOT granted to
-- anon; public consumers use the dedicated views below.
revoke all on all tables in schema public from anon;
grant select on table
  public.categories,
  public.products,
  public.product_images,
  public.product_variants
to anon;

-- Authenticated users get table privileges, but RLS enforces row access.
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Service role is for trusted server-side jobs/webhooks and bypasses RLS.
grant all on all tables in schema public to service_role;

-- The reservation ledger is read-only through the API. All mutations must go
-- through the SECURITY DEFINER reserve/commit/release functions.
revoke all on table public.inventory_reservations
  from public, anon, authenticated, service_role;
grant select on table public.inventory_reservations
  to authenticated, service_role;

-- Views are strictly read-only and least-privilege.
revoke all on public.public_seller_storefronts
  from public, anon, authenticated, service_role;
revoke all on public.public_product_reviews
  from public, anon, authenticated, service_role;
revoke all on public.public_inventory
  from public, anon, authenticated, service_role;
revoke all on public.seller_order_fulfillment
  from public, anon, authenticated, service_role;

grant select on public.public_seller_storefronts
  to anon, authenticated, service_role;
grant select on public.public_product_reviews
  to anon, authenticated, service_role;
grant select on public.public_inventory
  to anon, authenticated, service_role;
grant select on public.seller_order_fulfillment
  to authenticated, service_role;

-- Read-only RLS helper functions.
revoke all on function public.is_admin() from public;
revoke all on function public.is_admin() from anon, authenticated;
grant execute on function public.is_admin()
  to anon, authenticated, service_role;

revoke all on function public.seller_is_approved(uuid) from public;
revoke all on function public.seller_is_approved(uuid) from anon, authenticated;
grant execute on function public.seller_is_approved(uuid)
  to anon, authenticated, service_role;

revoke all on function public.product_is_publicly_available(uuid, uuid) from public;
revoke all on function public.product_is_publicly_available(uuid, uuid)
  from anon, authenticated;
grant execute on function public.product_is_publicly_available(uuid, uuid)
  to authenticated, service_role;

revoke all on function public.can_manage_product(uuid) from public;
revoke all on function public.can_manage_product(uuid) from anon, authenticated;
grant execute on function public.can_manage_product(uuid)
  to authenticated, service_role;

revoke all on function public.owns_cart(uuid) from public;
revoke all on function public.owns_cart(uuid) from anon, authenticated;
grant execute on function public.owns_cart(uuid)
  to authenticated, service_role;

revoke all on function public.owns_wishlist(uuid) from public;
revoke all on function public.owns_wishlist(uuid) from anon, authenticated;
grant execute on function public.owns_wishlist(uuid)
  to authenticated, service_role;

revoke all on function public.is_order_customer(uuid) from public;
revoke all on function public.is_order_customer(uuid) from anon, authenticated;
grant execute on function public.is_order_customer(uuid)
  to authenticated, service_role;

-- Trigger-only functions are not directly callable through the API.
revoke all on function public.set_updated_at()
  from public, anon, authenticated;
revoke all on function public.handle_new_user()
  from public, anon, authenticated;
revoke all on function public.guard_profile_role()
  from public, anon, authenticated;
revoke all on function public.guard_seller_profile_approval()
  from public, anon, authenticated;
revoke all on function public.sync_seller_role()
  from public, anon, authenticated;
revoke all on function public.guard_order_item_integrity()
  from public, anon, authenticated;
revoke all on function public.guard_order_item_update()
  from public, anon, authenticated;
revoke all on function public.guard_variant_product_change()
  from public, anon, authenticated;
revoke all on function public.enforce_review_integrity()
  from public, anon, authenticated;
revoke all on function public.guard_inventory_update()
  from public, anon, authenticated;
revoke all on function public.guard_inventory_delete()
  from public, anon, authenticated;
revoke all on function public.guard_inventory_reservation_delete()
  from public, anon, authenticated;

-- Stock mutation functions are server-side only (service_role / trusted RPCs).
revoke all on function public.reserve_inventory_for_order_item(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_inventory_for_order_item(uuid, uuid, integer)
  to service_role;

revoke all on function public.commit_inventory_reservation(uuid)
  from public, anon, authenticated;
grant execute on function public.commit_inventory_reservation(uuid)
  to service_role;

revoke all on function public.release_inventory_reservation(uuid, text)
  from public, anon, authenticated;
grant execute on function public.release_inventory_reservation(uuid, text)
  to service_role;
