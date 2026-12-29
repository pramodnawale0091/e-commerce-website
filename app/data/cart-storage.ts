import {
  LEGACY_PRODUCT_ID_TO_UUID,
  isProductId,
  normalizeProductId,
  type ProductId,
} from "./marketplace";

export const CART_STORAGE_KEY_V1 = "shopsphere.cart.v1";
export const CART_STORAGE_KEY_V2 = "shopsphere.cart.v2";
export const CART_STORAGE_VERSION = 2;

export type CartQuantities = Record<ProductId, number>;

export interface CartStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function parseQuantity(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const quantity = Math.floor(value);
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
  return quantity;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse the version 2 cart envelope. Returns null for missing or invalid v2
 * data so callers can distinguish absent v2 from a valid empty v2 cart.
 */
export function parseCartV2(raw: string | null): CartQuantities | null {
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed) || parsed.version !== CART_STORAGE_VERSION) {
      return null;
    }
    if (!isPlainRecord(parsed.items)) return null;

    const quantities: CartQuantities = {};
    for (const [key, value] of Object.entries(parsed.items)) {
      const productId = normalizeProductId(key);
      if (!isProductId(productId)) continue;
      const quantity = parseQuantity(value);
      if (quantity === null) continue;
      quantities[productId] = (quantities[productId] ?? 0) + quantity;
    }
    return quantities;
  } catch {
    return null;
  }
}

/**
 * Parse the legacy numeric-key cart. Entries that are not valid legacy fixture
 * IDs with positive quantities are ignored safely.
 */
export function parseLegacyCartV1(raw: string | null): CartQuantities {
  if (raw === null) return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return {};

    const quantities: CartQuantities = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!/^[1-9]\d*$/.test(key)) continue;
      const legacyId = Number(key);
      if (!Number.isSafeInteger(legacyId)) continue;
      const productId = LEGACY_PRODUCT_ID_TO_UUID[legacyId];
      if (!productId) continue;
      const quantity = parseQuantity(value);
      if (quantity === null) continue;
      quantities[productId] = (quantities[productId] ?? 0) + quantity;
    }
    return quantities;
  } catch {
    return {};
  }
}

export function serializeCartV2(quantities: CartQuantities): string {
  return JSON.stringify({
    version: CART_STORAGE_VERSION,
    items: quantities,
  });
}

/**
 * Load the cart from storage, migrating v1 to v2 once when v2 is absent.
 * A valid v2 cart is authoritative even when its items object is empty.
 * The legacy v1 key is never modified or deleted.
 */
export function loadCartFromStorage(storage: CartStorage | null): CartQuantities {
  if (!storage) return {};

  let rawV2: string | null;
  try {
    rawV2 = storage.getItem(CART_STORAGE_KEY_V2);
  } catch {
    return {};
  }

  if (rawV2 !== null) {
    return parseCartV2(rawV2) ?? {};
  }

  let rawV1: string | null;
  try {
    rawV1 = storage.getItem(CART_STORAGE_KEY_V1);
  } catch {
    return {};
  }

  if (rawV1 === null) return {};

  const migrated = parseLegacyCartV1(rawV1);
  try {
    storage.setItem(CART_STORAGE_KEY_V2, serializeCartV2(migrated));
  } catch {
    // Storage can be unavailable or full; keep the migrated cart in memory
    // and leave v1 untouched as a backup.
  }
  return migrated;
}

export function saveCartToStorage(
  storage: CartStorage | null,
  quantities: CartQuantities
): void {
  if (!storage) return;
  try {
    storage.setItem(CART_STORAGE_KEY_V2, serializeCartV2(quantities));
  } catch {
    // Storage can be unavailable (private browsing, quota); keep cart in memory.
  }
}

export function addCartQuantity(
  quantities: CartQuantities,
  productId: ProductId,
  quantity = 1
): CartQuantities {
  const id = normalizeProductId(productId);
  const safeQuantity = Math.max(1, quantity);
  return {
    ...quantities,
    [id]: (quantities[id] ?? 0) + safeQuantity,
  };
}

export function adjustCartQuantity(
  quantities: CartQuantities,
  productId: ProductId,
  delta: number
): CartQuantities {
  const id = normalizeProductId(productId);
  const nextQuantity = (quantities[id] ?? 0) + delta;
  if (nextQuantity <= 0) {
    const rest = { ...quantities };
    delete rest[id];
    return rest;
  }
  return { ...quantities, [id]: nextQuantity };
}

export function removeCartQuantity(
  quantities: CartQuantities,
  productId: ProductId
): CartQuantities {
  const id = normalizeProductId(productId);
  if (!(id in quantities)) return quantities;
  const rest = { ...quantities };
  delete rest[id];
  return rest;
}

export function toggleWishlistId(
  wishlistIds: ProductId[],
  productId: ProductId
): ProductId[] {
  const id = normalizeProductId(productId);
  return wishlistIds.includes(id)
    ? wishlistIds.filter((candidate) => candidate !== id)
    : [...wishlistIds, id];
}
