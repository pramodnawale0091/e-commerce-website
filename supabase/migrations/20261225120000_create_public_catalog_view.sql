-- ShopSphere public catalog read model (forward-only migration)
--
-- Provides one safe row per active product belonging to an approved seller.
-- Public storefront code may read only this view (or the narrower existing
-- public views) for catalog listing queries. It exposes no seller contact or
-- KYC fields, no customer or review-ownership fields, no inventory quantities,
-- no reservation data, and no internal moderation metadata.
--
-- Security model mirrors the existing public views:
--   * security_barrier = true prevents caller predicates from leaking rows
--     before the view's own filters run.
--   * security_invoker = false lets anon/authenticated query the protected
--     base tables indirectly through this explicit, minimal projection.
--   * Seller, inventory and review data are sourced from the existing approved
--     public views rather than the private base tables.
--   * Only SELECT is granted; DML is revoked from every API role.
--
-- Query capabilities:
--   * Active products from approved sellers only.
--   * Substring search over search_text (name, descriptions, brand, seller
--     business name, category info).
--   * Filtering by category_id, category_slug, storefront_category_slug,
--     brand, price, rating, in_stock and is_featured.
--   * Exposes fields needed for sorting and pagination, including id as the
--     deterministic tie-breaker. The view itself does not guarantee row order
--     or apply featured fallback ranking; consumers must add ORDER BY and use
--     PostgREST count=exact/range or equivalent stable pagination.
--   * Featured ordering is a catalog-loader responsibility. The loader must
--     sort by explicit is_featured first, then in_stock first, rating desc,
--     review_count desc, created_at desc, and id asc. is_featured remains the
--     strict attributes.featured === true marker (no truthy coercion).
--   * Brand, featured, category chain, image ordering, review aggregates and
--     in-stock derivation safely handle malformed or missing source values.

create view public.public_catalog_products
with (security_barrier = true, security_invoker = false)
as
with recursive category_hierarchy as (
  select
    c.id,
    c.parent_id,
    c.slug,
    c.name,
    c.is_active,
    c.root_slug,
    c.root_name,
    c.chain_active,
    c.chain_ids
  from (
    select
      c.id,
      c.parent_id,
      c.slug,
      c.name,
      c.is_active,
      c.slug as root_slug,
      c.name as root_name,
      c.is_active as chain_active,
      array[c.id] as chain_ids
    from public.categories c
    where c.parent_id is null
  ) c
  union all
  select
    child.id,
    child.parent_id,
    child.slug,
    child.name,
    child.is_active,
    parent.root_slug,
    parent.root_name,
    parent.chain_active and child.is_active as chain_active,
    parent.chain_ids || child.id as chain_ids
  from public.categories child
  join category_hierarchy parent
    on child.parent_id = parent.id
  where not (child.id = any(parent.chain_ids))
    and child.id <> parent.id
),
resolved_categories as (
  select
    ch.id,
    case when ch.chain_active then ch.slug else null end as category_slug,
    case when ch.chain_active then ch.name else null end as category_name,
    case
      when ch.chain_active
        and ch.root_slug in (
          'electronics',
          'fashion',
          'home-living',
          'beauty',
          'sports',
          'books',
          'toys',
          'accessories'
        )
      then ch.root_slug
      else 'other'
    end as storefront_category_slug,
    case
      when ch.chain_active then
        case ch.root_slug
          when 'electronics' then 'Electronics'
          when 'fashion' then 'Fashion'
          when 'home-living' then 'Home & Living'
          when 'beauty' then 'Beauty'
          when 'sports' then 'Sports'
          when 'books' then 'Books'
          when 'toys' then 'Toys'
          when 'accessories' then 'Accessories'
          else 'Other'
        end
      else 'Other'
    end as storefront_category_label
  from category_hierarchy ch
),
review_stats as (
  select
    r.product_id,
    count(*)::integer as review_count,
    round(avg(r.rating)::numeric, 1)::numeric(3, 1) as rating
  from public.public_product_reviews r
  group by r.product_id
),
inventory_stats as (
  select
    pi.product_id,
    bool_or(pi.variant_id is null) as has_product_level_row,
    bool_or(pi.variant_id is null and pi.in_stock) as product_level_in_stock,
    bool_or(pi.variant_id is not null and pi.in_stock) as variant_in_stock
  from public.public_inventory pi
  group by pi.product_id
),
base_products as (
  select
    p.id,
    p.category_id,
    p.name,
    p.slug,
    p.description,
    p.short_description,
    p.price,
    p.compare_at_price,
    p.currency::text as currency,
    p.attributes,
    p.created_at,
    p.updated_at,
    ss.business_name as seller_business_name,
    ss.city as seller_city,
    ss.state as seller_state,
    ss.country as seller_country,
    case
      when jsonb_typeof(p.attributes -> 'brand') = 'string' then
        nullif(
          btrim(
            regexp_replace(
              regexp_replace(
                p.attributes ->> 'brand',
                '[[:cntrl:]]',
                ' ',
                'g'
              ),
              '[[:space:]]+',
              ' ',
              'g'
            )
          ),
          ''
        )
      else null
    end as raw_brand,
    -- Strict boolean marker only: attributes.featured must be JSON true.
    coalesce(
      (p.attributes -> 'featured') = 'true'::jsonb,
      false
    ) as is_featured
  from public.products p
  join public.public_seller_storefronts ss
    on ss.id = p.seller_id
  where p.status = 'active'
),
catalog_rows as (
  select
    bp.id,
    bp.category_id,
    rc.category_slug,
    rc.category_name,
    coalesce(rc.storefront_category_slug, 'other') as storefront_category_slug,
    coalesce(rc.storefront_category_label, 'Other') as storefront_category_label,
    bp.name,
    bp.slug,
    bp.description,
    bp.short_description,
    bp.price,
    bp.compare_at_price,
    bp.currency,
    case
      when bp.raw_brand is not null and char_length(bp.raw_brand) <= 80
        then bp.raw_brand
      else 'Unbranded'
    end as brand,
    bp.is_featured,
    bp.created_at,
    bp.updated_at,
    bp.seller_business_name,
    bp.seller_city,
    bp.seller_state,
    bp.seller_country,
    img.url as primary_image_url,
    img.display_order as primary_image_display_order,
    img.is_primary as primary_image_is_primary,
    coalesce(rs.rating, 0::numeric(3, 1))::numeric(3, 1) as rating,
    coalesce(rs.review_count, 0) as review_count,
    case
      when inv.has_product_level_row is true
        then coalesce(inv.product_level_in_stock, false)
      else coalesce(inv.variant_in_stock, false)
    end as in_stock
  from base_products bp
  left join resolved_categories rc
    on rc.id = bp.category_id
  left join review_stats rs
    on rs.product_id = bp.id
  left join inventory_stats inv
    on inv.product_id = bp.id
  left join lateral (
    -- Validate and normalize before ordering so an invalid primary image is
    -- skipped in favor of the first valid image. URL rules mirror
    -- sanitizeImageUrl() in app/data/product-mapper.ts; the HTTPS hostname
    -- grammar is intentionally stricter (canonical DNS labels ending in an
    -- alphabetic TLD) so credentials, protocol-relative URLs, unsafe schemes,
    -- whitespace, control characters, backslashes, ports, raw IPs, malformed
    -- labels, underscores, and percent/Unicode host tricks cannot pass.
    select
      normalized.url,
      pi.display_order,
      pi.is_primary
    from public.product_images pi
    cross join lateral (
      select btrim(pi.url) as url
    ) normalized
    where pi.product_id = bp.id
      and normalized.url is not null
      and char_length(normalized.url) between 1 and 2048
      and normalized.url !~ '[[:space:][:cntrl:]]'
      and strpos(normalized.url, chr(92)) = 0
      and (
        normalized.url ~* '^https://(?!(?:[^/?#]+\.)*(?:localhost|localdomain)(?:[/?#]|$))(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(?:[/?#][^[:space:][:cntrl:]]*)?$'
        or normalized.url = '/'
        or normalized.url ~ '^/[^/]'
      )
    order by
      pi.is_primary desc nulls last,
      pi.display_order asc nulls last,
      pi.created_at asc nulls last,
      pi.id asc nulls last
    limit 1
  ) img on true
)
select
  cr.id,
  cr.category_id,
  cr.category_slug,
  cr.category_name,
  cr.storefront_category_slug,
  cr.storefront_category_label,
  cr.name,
  cr.slug,
  cr.description,
  cr.short_description,
  cr.price,
  cr.compare_at_price,
  cr.currency,
  cr.brand,
  cr.is_featured,
  cr.created_at,
  cr.updated_at,
  cr.seller_business_name,
  cr.seller_city,
  cr.seller_state,
  cr.seller_country,
  cr.primary_image_url,
  cr.primary_image_display_order,
  cr.primary_image_is_primary,
  cr.rating,
  cr.review_count,
  cr.in_stock,
  concat_ws(
    ' ',
    cr.name,
    cr.short_description,
    cr.description,
    cr.brand,
    cr.seller_business_name,
    cr.category_slug,
    cr.category_name,
    cr.storefront_category_slug,
    cr.storefront_category_label
  ) as search_text
from catalog_rows cr;

comment on view public.public_catalog_products is
  'Read-only public storefront catalog: active products from approved sellers with safe category, seller, primary image, review aggregate, and public in-stock status.';

-- Strictly read-only, least-privilege access. The storefront catalog view is
-- intentionally not granted to service_role.
revoke all on public.public_catalog_products
  from public, anon, authenticated, service_role;
grant select on public.public_catalog_products
  to anon, authenticated;
