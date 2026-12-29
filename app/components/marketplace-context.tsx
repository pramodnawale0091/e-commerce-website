"use client";

import Image from "next/image";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  FREE_DELIVERY_THRESHOLD,
  PRODUCTS,
  STANDARD_DELIVERY_FEE,
  formatINR,
  normalizeProductId,
  type CategoryId,
  type Product,
  type ProductId,
} from "../data/marketplace";
import {
  CART_STORAGE_KEY_V1,
  CART_STORAGE_KEY_V2,
  addCartQuantity,
  adjustCartQuantity,
  loadCartFromStorage,
  parseCartV2,
  removeCartQuantity,
  saveCartToStorage,
  toggleWishlistId,
  type CartQuantities,
} from "../data/cart-storage";
import {
  CheckIcon,
  CloseIcon,
  HeartIcon,
  InfoIcon,
  MinusIcon,
  PlusIcon,
  ShoppingCartIcon,
  TrashIcon,
} from "./icons";
import { ProductVisual } from "./product-visual";

export interface PlaceholderNotice {
  title: string;
  message: string;
  tag?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

interface MarketplaceContextValue {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  activeCategory: CategoryId | "all";
  setActiveCategory: (category: CategoryId | "all") => void;
  cartCount: number;
  cartReady: boolean;
  cartItems: CartItem[];
  cartSubtotal: number;
  cartSavings: number;
  cartOriginalTotal: number;
  cartDeliveryFee: number;
  cartTotal: number;
  recentlyAddedId: ProductId | null;
  addToCart: (productId: ProductId, productName: string, quantity?: number) => void;
  updateCartQuantity: (productId: ProductId, delta: number) => void;
  removeFromCart: (productId: ProductId) => void;
  wishlistIds: ProductId[];
  toggleWishlist: (productId: ProductId, productName: string) => void;
  resetFilters: () => void;
  openCart: () => void;
  openWishlist: () => void;
  openNotice: (notice: PlaceholderNotice) => void;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

interface CartStoreSnapshot {
  quantities: CartQuantities;
  ready: boolean;
}

const EMPTY_CART: CartQuantities = {};
const SERVER_CART_SNAPSHOT: CartStoreSnapshot = {
  quantities: EMPTY_CART,
  ready: false,
};

let clientCartSnapshot: CartStoreSnapshot | null = null;
const cartListeners = new Set<() => void>();

function getSafeStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getCartSnapshot(): CartStoreSnapshot {
  if (typeof window === "undefined") return SERVER_CART_SNAPSHOT;
  if (clientCartSnapshot) return clientCartSnapshot;

  const quantities = loadCartFromStorage(getSafeStorage());
  clientCartSnapshot = { quantities, ready: true };
  return clientCartSnapshot;
}

function getServerCartSnapshot(): CartStoreSnapshot {
  return SERVER_CART_SNAPSHOT;
}

function subscribeToCart(listener: () => void): () => void {
  cartListeners.add(listener);
  return () => {
    cartListeners.delete(listener);
  };
}

function notifyCartListeners() {
  for (const listener of cartListeners) listener();
}

function saveCart(quantities: CartQuantities) {
  clientCartSnapshot = { quantities, ready: true };
  saveCartToStorage(getSafeStorage(), quantities);
  notifyCartListeners();
}

function updateCart(
  updater: (prev: CartQuantities) => CartQuantities
) {
  const current = getCartSnapshot().quantities;
  const next = updater(current);
  if (next === current) return;
  saveCart(next);
}

function syncCartFromV2Storage(raw: string | null) {
  const quantities = raw === null ? {} : (parseCartV2(raw) ?? {});
  clientCartSnapshot = {
    quantities,
    ready: true,
  };
  notifyCartListeners();
}

export function MarketplaceProvider({ children }: { children: ReactNode }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<CategoryId | "all">("all");
  const { quantities: cartQuantities, ready: cartReady } = useSyncExternalStore(
    subscribeToCart,
    getCartSnapshot,
    getServerCartSnapshot
  );
  const [wishlistIds, setWishlistIds] = useState<ProductId[]>([]);
  const [recentlyAddedId, setRecentlyAddedId] = useState<ProductId | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<"cart" | "wishlist" | null>(null);
  const [notice, setNotice] = useState<PlaceholderNotice | null>(null);

  // Keep the cart in sync when it changes in another browser tab.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CART_STORAGE_KEY_V2) {
        syncCartFromV2Storage(event.newValue);
        return;
      }

      if (event.key !== CART_STORAGE_KEY_V1) return;

      // Only fall back to a legacy v1 update while no v2 cart exists.
      const storage = getSafeStorage();
      if (!storage) return;
      try {
        if (storage.getItem(CART_STORAGE_KEY_V2) !== null) return;
      } catch {
        return;
      }
      clientCartSnapshot = {
        quantities: loadCartFromStorage(storage),
        ready: true,
      };
      notifyCartListeners();
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (recentlyAddedId === null) return;
    const timer = window.setTimeout(() => setRecentlyAddedId(null), 1400);
    return () => window.clearTimeout(timer);
  }, [recentlyAddedId]);

  useEffect(() => {
    const isOverlayOpen = activeDrawer !== null || notice !== null;
    if (!isOverlayOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveDrawer(null);
        setNotice(null);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeDrawer, notice]);

  const addToCart = useCallback(
    (productId: ProductId, productName: string, quantity = 1) => {
      const normalizedId = normalizeProductId(productId);
      const safeQty = Math.max(1, quantity);
      updateCart((prev) => addCartQuantity(prev, normalizedId, safeQty));
      setRecentlyAddedId(normalizedId);
      setToastMessage(
        safeQty > 1
          ? `Added ${safeQty} × "${productName}" to cart`
          : `Added "${productName}" to cart`
      );
    },
    []
  );

  const updateCartQuantity = useCallback((productId: ProductId, delta: number) => {
    const normalizedId = normalizeProductId(productId);
    updateCart((prev) => adjustCartQuantity(prev, normalizedId, delta));
  }, []);

  const removeFromCart = useCallback((productId: ProductId) => {
    const normalizedId = normalizeProductId(productId);
    updateCart((prev) => removeCartQuantity(prev, normalizedId));
  }, []);

  const toggleWishlist = useCallback((productId: ProductId, productName: string) => {
    const normalizedId = normalizeProductId(productId);
    setWishlistIds((prev) => {
      const exists = prev.includes(normalizedId);
      setToastMessage(
        exists
          ? `Removed "${productName}" from wishlist`
          : `Saved "${productName}" to wishlist`
      );
      return toggleWishlistId(prev, normalizedId);
    });
  }, []);

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setActiveCategory("all");
  }, []);

  const openCart = useCallback(() => {
    setNotice(null);
    setActiveDrawer("cart");
  }, []);

  const openWishlist = useCallback(() => {
    setNotice(null);
    setActiveDrawer("wishlist");
  }, []);

  const openNotice = useCallback((nextNotice: PlaceholderNotice) => {
    setActiveDrawer(null);
    setNotice(nextNotice);
  }, []);

  const cartItems = useMemo<CartItem[]>(
    () =>
      PRODUCTS.filter((product) => (cartQuantities[product.id] ?? 0) > 0).map(
        (product) => ({
          product,
          quantity: cartQuantities[product.id] ?? 0,
        })
      ),
    [cartQuantities]
  );

  const wishlistItems = useMemo(
    () => PRODUCTS.filter((product) => wishlistIds.includes(product.id)),
    [wishlistIds]
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + item.product.price * item.quantity,
        0
      ),
    [cartItems]
  );

  const cartSavings = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) =>
          sum + (item.product.originalPrice - item.product.price) * item.quantity,
        0
      ),
    [cartItems]
  );

  const cartOriginalTotal = useMemo(
    () => cartSubtotal + cartSavings,
    [cartSubtotal, cartSavings]
  );

  const cartDeliveryFee = useMemo(() => {
    if (cartItems.length === 0) return 0;
    return cartSubtotal > FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  }, [cartItems.length, cartSubtotal]);

  const cartTotal = useMemo(
    () => cartSubtotal + cartDeliveryFee,
    [cartSubtotal, cartDeliveryFee]
  );

  const value = useMemo(
    () => ({
      searchQuery,
      setSearchQuery,
      activeCategory,
      setActiveCategory,
      cartCount,
      cartReady,
      cartItems,
      cartSubtotal,
      cartSavings,
      cartOriginalTotal,
      cartDeliveryFee,
      cartTotal,
      recentlyAddedId,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      wishlistIds,
      toggleWishlist,
      resetFilters,
      openCart,
      openWishlist,
      openNotice,
    }),
    [
      searchQuery,
      activeCategory,
      cartCount,
      cartReady,
      cartItems,
      cartSubtotal,
      cartSavings,
      cartOriginalTotal,
      cartDeliveryFee,
      cartTotal,
      recentlyAddedId,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      wishlistIds,
      toggleWishlist,
      resetFilters,
      openCart,
      openWishlist,
      openNotice,
    ]
  );

  return (
    <MarketplaceContext.Provider value={value}>
      {children}

      {/* Subtle Bottom-Right Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 flex items-center gap-2.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] shadow-lg shadow-slate-900/10"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white">
            <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
          </span>
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Cart & Wishlist Slide-Over Drawer */}
      {activeDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={activeDrawer === "cart" ? "Shopping Cart" : "Saved Wishlist"}
        >
          <button
            type="button"
            aria-label="Close panel"
            onClick={() => setActiveDrawer(null)}
            className="absolute inset-0 bg-slate-900/25 backdrop-blur-[1px]"
          />

          <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                  {activeDrawer === "cart" ? (
                    <ShoppingCartIcon className="h-4.5 w-4.5" />
                  ) : (
                    <HeartIcon className="h-4.5 w-4.5" />
                  )}
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">
                    {activeDrawer === "cart" ? "Your Cart" : "Your Wishlist"}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {activeDrawer === "cart"
                      ? `${cartCount} ${cartCount === 1 ? "item" : "items"} selected`
                      : `${wishlistItems.length} ${wishlistItems.length === 1 ? "item" : "items"} saved`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label="Close drawer"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"
              >
                <CloseIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeDrawer === "cart" ? (
                cartItems.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center px-4">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B]">
                      <ShoppingCartIcon className="h-6 w-6" />
                    </span>
                    <p className="mt-4 text-base font-semibold text-[#0F172A]">
                      Your cart is empty
                    </p>
                    <p className="mt-1 text-sm text-[#64748B]">
                      Browse featured picks and add items to preview your bag.
                    </p>
                    <Link
                      href="/products"
                      onClick={() => setActiveDrawer(null)}
                      className="mt-5 inline-flex items-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                    >
                      Explore Products
                    </Link>
                  </div>
                ) : (
                  <ul className="space-y-3.5">
                    {cartItems.map(({ product, quantity }) => (
                      <li
                        key={product.id}
                        className="flex gap-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                      >
                        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] flex items-center justify-center">
                          {product.imageSrc ? (
                            <Image
                              src={product.imageSrc}
                              alt={product.name}
                              fill
                              sizes="80px"
                              className="object-cover"
                            />
                          ) : (
                            <ProductVisual
                              visualKey={product.visualKey}
                              className="h-16 w-16"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/products/${product.id}`}
                              onClick={() => setActiveDrawer(null)}
                              className="text-sm font-semibold text-[#0F172A] hover:text-[#2563EB] line-clamp-2 leading-snug transition-colors"
                            >
                              {product.name}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeFromCart(product.id)}
                              aria-label={`Remove ${product.name}`}
                              className="shrink-0 rounded-lg p-1 text-[#64748B] hover:bg-white hover:text-rose-500 transition-colors"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            {product.seller}
                          </p>
                          <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#0F172A]">
                              {formatINR(product.price * quantity)}
                            </span>
                            <div className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(product.id, -1)}
                                aria-label={`Decrease quantity of ${product.name}`}
                                className="flex h-7 w-7 items-center justify-center rounded-l-full text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                              >
                                <MinusIcon className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-6 text-center text-xs font-semibold text-[#0F172A]">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(product.id, 1)}
                                aria-label={`Increase quantity of ${product.name}`}
                                className="flex h-7 w-7 items-center justify-center rounded-r-full text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                              >
                                <PlusIcon className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              ) : wishlistItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center px-4">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B]">
                    <HeartIcon className="h-6 w-6" />
                  </span>
                  <p className="mt-4 text-base font-semibold text-[#0F172A]">
                    No saved items yet
                  </p>
                  <p className="mt-1 text-sm text-[#64748B]">
                    Tap the heart icon on any product to keep it here for later.
                  </p>
                  <Link
                    href="/products"
                    onClick={() => setActiveDrawer(null)}
                    className="mt-5 inline-flex items-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    Browse Products
                  </Link>
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {wishlistItems.map((product) => (
                    <li
                      key={product.id}
                      className="flex gap-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                    >
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] flex items-center justify-center">
                        {product.imageSrc ? (
                          <Image
                            src={product.imageSrc}
                            alt={product.name}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        ) : (
                          <ProductVisual
                            visualKey={product.visualKey}
                            className="h-16 w-16"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/products/${product.id}`}
                            onClick={() => setActiveDrawer(null)}
                            className="text-sm font-semibold text-[#0F172A] hover:text-[#2563EB] line-clamp-2 leading-snug transition-colors"
                          >
                            {product.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => toggleWishlist(product.id, product.name)}
                            aria-label={`Remove ${product.name} from wishlist`}
                            className="shrink-0 rounded-lg p-1 text-[#64748B] hover:bg-white hover:text-rose-500 transition-colors"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="text-sm font-bold text-[#0F172A] mt-1">
                          {formatINR(product.price)}
                        </p>
                        <button
                          type="button"
                          onClick={() => addToCart(product.id, product.name)}
                          className="mt-auto self-start inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                        >
                          <ShoppingCartIcon className="h-3.5 w-3.5" />
                          <span>Move to Cart</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Cart Footer Summary */}
            {activeDrawer === "cart" && cartItems.length > 0 && (
              <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#64748B]">Subtotal</span>
                  <span className="font-semibold text-[#0F172A]">
                    {formatINR(cartSubtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#64748B]">Delivery</span>
                  <span className="font-semibold text-[#0F172A]">
                    {cartDeliveryFee === 0 ? (
                      <span className="text-emerald-700">FREE</span>
                    ) : (
                      formatINR(cartDeliveryFee)
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-dashed border-[#CBD5E1] pt-3">
                  <span className="text-sm font-bold text-[#0F172A]">Total</span>
                  <span className="text-lg font-bold text-[#0F172A]">
                    {formatINR(cartTotal)}
                  </span>
                </div>
                {cartSavings > 0 && (
                  <p className="text-xs font-semibold text-emerald-700">
                    You save {formatINR(cartSavings)} on this order
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    href="/cart"
                    onClick={() => setActiveDrawer(null)}
                    className="inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                  >
                    View Cart
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={() => setActiveDrawer(null)}
                    className="inline-flex items-center justify-center rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    Checkout
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Honest Placeholder Info Modal */}
      {notice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="placeholder-modal-title"
        >
          <button
            type="button"
            aria-label="Close dialog"
            onClick={() => setNotice(null)}
            className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]"
          />

          <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-7 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                <InfoIcon className="h-5 w-5" />
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Close dialog"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {notice.tag && (
              <span className="mt-4 inline-flex rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#2563EB]">
                {notice.tag}
              </span>
            )}

            <h2
              id="placeholder-modal-title"
              className="mt-3 text-xl font-bold text-[#0F172A]"
            >
              {notice.title}
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              {notice.message}
            </p>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const context = useContext(MarketplaceContext);
  if (!context) {
    throw new Error("useMarketplace must be used inside MarketplaceProvider");
  }
  return context;
}
