-- ShopSphere inventory security hardening (forward-only migration)
-- Assumes 20261225090000_create_shopsphere_marketplace_schema.sql has already
-- created the marketplace schema, inventory_reservations table, existing
-- reservation functions, and their triggers.
--
-- This migration intentionally does not create tables, functions, or triggers.
-- It converges both the originally deployed policy names and any database that
-- already applied the earlier inventory hardening edits.

-- =============================================================================
-- 1. Inventory reservation ledger protection
-- =============================================================================

-- Remove the legacy admin FOR ALL policy (if present) and replace any prior
-- read policy with a single admin SELECT-only policy.
drop policy if exists "Inventory reservations: admins can manage"
  on public.inventory_reservations;
drop policy if exists "Inventory reservations: admins can view"
  on public.inventory_reservations;

create policy "Inventory reservations: admins can view"
  on public.inventory_reservations
  for select
  to authenticated
  using ((select public.is_admin()));

-- Remove direct write privileges from every API role. Existing SECURITY DEFINER
-- reserve/commit/release functions retain owner privileges and continue to be
-- the only supported mutation path. SELECT remains available under RLS.
revoke all on table public.inventory_reservations
  from public, anon, authenticated, service_role;
grant select on table public.inventory_reservations
  to authenticated, service_role;

-- =============================================================================
-- 2. Public inventory protection
-- =============================================================================

-- Remove anonymous access to the base inventory table and its public SELECT
-- policy. Sellers/admins keep the existing management policy; ordinary
-- authenticated customers have no remaining SELECT policy on base inventory.
revoke all on table public.inventory
  from public, anon;

drop policy if exists "Inventory: follows product visibility"
  on public.inventory;

-- Minimal public availability view. Exposes no inventory IDs, reservation
-- information, reserved_stock, or low_stock_threshold.
--
-- Deployed databases may not have public_inventory yet, while databases that
-- already created a compatible view must retain it. Create the view when it is
-- absent; otherwise replace only a compatible existing ordinary view. An
-- incompatible object or column contract causes PostgreSQL to raise an error
-- rather than silently dropping or overwriting it.
do $migration$
begin
  if exists (
    select 1
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'public_inventory'
      and c.relkind = 'v'
  ) then
    execute $view$
      create or replace view public.public_inventory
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
        )
    $view$;
  else
    execute $view$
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
        )
    $view$;
  end if;
end
$migration$;

revoke all on table public.public_inventory
  from public, anon, authenticated, service_role;
grant select on table public.public_inventory
  to anon, authenticated, service_role;
