"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  CATEGORIES,
  PRICE_RANGE_PRESETS,
  SORT_OPTIONS,
  formatINR,
  type SortOption,
} from "../data/marketplace";
import {
  CATALOG_LISTING_PARAM_KEYS,
  normalizeCatalogListingParams,
  parseCatalogListingParams,
  serializeCatalogListingParams,
  type CatalogFacets,
  type CatalogListing,
  type CatalogListingParams,
} from "../data/catalog-query";
import ProductCard from "./product-card";
import {
  ChevronRightIcon,
  CloseIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
} from "./icons";
import {
  acknowledgeClientDesiredMatch,
  acknowledgeDesiredServerMatch,
  applyPopState,
  applyRouterTransitionStart,
  applySearchDebounceFired,
  applySearchTyping,
  applyServerCommit,
  beginExternalIntent,
  beginLocalNavigation,
  beginRecoveryNavigation,
  buildCatalogHref as buildCatalogHrefFromState,
  clearSearchOverlay,
  confirmNativeStart,
  createCatalogNavigationState,
  destinationMatchesUrl,
  dismissRecoveryHint,
  navigationDestinationFromUrl,
  settleSearchWithoutNavigation,
  shouldSyncSearchDraft,
  type CatalogNavigationState,
  type ExternalNavigationSource,
  type LocalNavigationOrigin,
  type NavigationEffect,
  type NavigationUpdate,
  type TransitionStartMeta,
} from "../../lib/navigation/catalog-navigation-state";
import {
  subscribeToProgrammaticCatalogIntents,
  subscribeToRouterTransitions,
} from "../../lib/navigation/router-transition-bus";

const SEARCH_DEBOUNCE_MS = 350;
const NAVIGATION_RECOVERY_TIMEOUT_MS = 10000;
const RATING_OPTIONS = [
  { value: 0, label: "All ratings" },
  { value: 4.5, label: "4.5 & above" },
  { value: 4.0, label: "4.0 & above" },
  { value: 3.5, label: "3.5 & above" },
];

interface ProductsCatalogProps {
  readonly initialParams: CatalogListingParams;
  readonly listing: CatalogListing | null;
  readonly facets: CatalogFacets | null;
}

interface BrandFilterOption {
  readonly brand: string;
  readonly count: number | null;
}

interface PanelPriceInputRefs {
  min: HTMLInputElement | null;
  max: HTMLInputElement | null;
}

interface CatalogNavigateOptions {
  readonly preserveSearchDraft?: boolean;
  readonly origin?: LocalNavigationOrigin;
}

interface RecoveryNotice {
  readonly ownerSeq: number;
  readonly source: ExternalNavigationSource;
}

const CATALOG_OWNED_QUERY_KEYS = Object.values(CATALOG_LISTING_PARAM_KEYS);

function clearTimer(timerRef: {
  current: ReturnType<typeof setTimeout> | null;
}) {
  if (timerRef.current !== null) {
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }
}

function readBrowserCatalogParams(): CatalogListingParams | null {
  if (typeof window === "undefined") return null;
  return parseCatalogListingParams(new URLSearchParams(window.location.search));
}

function readBrowserCatalogQuery(): string | null {
  const params = readBrowserCatalogParams();
  return params === null ? null : serializeCatalogListingParams(params);
}

function buildCatalogHref(pathname: string, catalogQuery: string): string {
  return buildCatalogHrefFromState(
    window.location.href,
    pathname,
    catalogQuery,
    CATALOG_OWNED_QUERY_KEYS
  );
}

function parseCatalogQueryFromUrl(url: URL): string {
  return serializeCatalogListingParams(
    parseCatalogListingParams(url.searchParams)
  );
}

export default function ProductsCatalog({
  initialParams,
  listing,
  facets,
}: ProductsCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const serverFilters = initialParams;
  const [filters, setFilters] = useState<CatalogListingParams>(initialParams);
  const filtersRef = useRef<CatalogListingParams>(initialParams);
  const initialServerQuery = serializeCatalogListingParams(initialParams);
  const navigationStateRef = useRef<CatalogNavigationState>(
    createCatalogNavigationState(
      initialServerQuery,
      "",
      initialParams.search
    )
  );
  const [recoveryNotice, setRecoveryNotice] = useState<RecoveryNotice | null>(
    null
  );

  const [searchDraft, setSearchDraft] = useState(initialParams.search);
  const searchDraftRef = useRef(initialParams.search);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationWatchTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const canonicalCorrectionAttemptKeyRef = useRef<string | null>(null);
  const [navigationRevision, setNavigationRevision] = useState(0);
  const desktopPriceInputRefs = useRef<PanelPriceInputRefs>({
    min: null,
    max: null,
  });
  const mobilePriceInputRefs = useRef<PanelPriceInputRefs>({
    min: null,
    max: null,
  });

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  const applyOptimisticFilters = useCallback(
    (next: CatalogListingParams) => {
      const nextQuery = serializeCatalogListingParams(next);
      const currentQuery = serializeCatalogListingParams(filtersRef.current);
      filtersRef.current = next;
      if (nextQuery !== currentQuery) {
        setFilters(next);
      }
    },
    []
  );

  const updateSearchDraft = useCallback((value: string) => {
    searchDraftRef.current = value;
    setSearchDraft(value);
  }, []);

  // The single timer/effect executor for reducer output. Recovery timeouts are
  // hints only: they never invalidate ownership or clear the active target.
  const runSearchCommitRef = useRef<(revision: number) => void>(() => {});

  const runNavigationEffects = useCallback(
    (effects: readonly NavigationEffect[]) => {
      for (const effect of effects) {
        if (effect.type === "clear-search-timer") {
          clearTimer(searchTimerRef);
          continue;
        }

        if (effect.type === "schedule-search-debounce") {
          clearTimer(searchTimerRef);
          const revision = effect.revision;
          searchTimerRef.current = setTimeout(() => {
            searchTimerRef.current = null;
            runSearchCommitRef.current(revision);
          }, SEARCH_DEBOUNCE_MS);
          continue;
        }

        if (effect.type === "clear-recovery-watch") {
          clearTimer(navigationWatchTimerRef);
          setRecoveryNotice(null);
          continue;
        }

        clearTimer(navigationWatchTimerRef);
        const ownerSeq = effect.ownerSeq;
        const source = effect.source;
        navigationWatchTimerRef.current = setTimeout(() => {
          navigationWatchTimerRef.current = null;
          const current = navigationStateRef.current;
          if (
            current.owner === null ||
            current.owner.seq !== ownerSeq ||
            current.owner.kind !== "external" ||
            (current.owner.phase !== "started" &&
              current.owner.phase !== "awaiting-commit") ||
            current.recoveryHint === null ||
            current.recoveryHint.ownerSeq !== ownerSeq
          ) {
            return;
          }
          // Elapsed time is only a hint. It never marks the navigation failed
          // or clears ownership; the user decides whether to keep waiting or
          // recover.
          setRecoveryNotice({ ownerSeq, source });
        }, NAVIGATION_RECOVERY_TIMEOUT_MS);
      }
    },
    []
  );

  // The single shared dispatcher for every application-owned programmatic
  // catalog navigation. It applies reducer state/effects, optional optimistic
  // target and search draft updates, then performs the only router.push /
  // router.replace calls in the catalog component.
  const dispatchCatalogNavigation = useCallback(
    (input: {
      readonly update: NavigationUpdate;
      readonly optimisticTarget?: CatalogListingParams;
      readonly draft?: string;
      readonly focusSearch?: boolean;
    }): boolean => {
      navigationStateRef.current = input.update.state;
      runNavigationEffects(input.update.effects);

      if (input.optimisticTarget !== undefined) {
        applyOptimisticFilters(input.optimisticTarget);
      }
      if (input.draft !== undefined) {
        updateSearchDraft(input.draft);
      }

      const navigation = input.update.navigation;
      if (navigation === undefined) return false;

      startTransition(() => {
        if (navigation.navigationType === "replace") {
          router.replace(navigation.href, { scroll: false });
        } else {
          router.push(navigation.href, { scroll: false });
        }
      });

      if (input.focusSearch) {
        searchInputRef.current?.focus();
      }
      return true;
    },
    [
      applyOptimisticFilters,
      router,
      runNavigationEffects,
      startTransition,
      updateSearchDraft,
    ]
  );

  const computeDesiredTarget = useCallback(
    (state: CatalogNavigationState) => {
      let base = normalizeCatalogListingParams(filtersRef.current);
      const owner = state.owner;
      if (
        owner !== null &&
        owner.kind === "external" &&
        owner.phase !== "settled" &&
        owner.baseCatalogQuery !== null
      ) {
        base = normalizeCatalogListingParams(
          parseCatalogListingParams(new URLSearchParams(owner.baseCatalogQuery))
        );
      }

      const overlayActive = state.search.mode !== "idle";
      let draftSearch = base.search;
      let target = base;
      if (overlayActive) {
        draftSearch = normalizeCatalogListingParams({
          ...base,
          search: searchDraftRef.current,
        }).search;
        if (draftSearch !== base.search) {
          target = normalizeCatalogListingParams({
            ...base,
            search: draftSearch,
            page: 1,
          });
        }
      }

      const query = serializeCatalogListingParams(target);
      return {
        target,
        draftSearch,
        query,
        href: buildCatalogHref(pathname, query),
      };
    },
    [pathname]
  );

  const commitCatalogTarget = useCallback(
    (
      requestedTarget: CatalogListingParams,
      options: {
        readonly origin: LocalNavigationOrigin;
        readonly navigationType?: "push" | "replace";
        readonly preserveSearchDraft?: boolean;
        readonly searchAction?: "preserve" | "fold" | "clear";
        readonly draft?: string;
      }
    ): boolean => {
      const currentOptimistic = normalizeCatalogListingParams(
        filtersRef.current
      );
      const currentQuery = serializeCatalogListingParams(currentOptimistic);
      let target = normalizeCatalogListingParams(requestedTarget);
      let searchAction: "preserve" | "fold" | "clear" =
        options.searchAction ?? "preserve";
      let foldedDraft = options.draft;

      if (searchAction === "preserve" && !options.preserveSearchDraft) {
        const state = navigationStateRef.current;
        const overlayPending =
          state.search.mode !== "idle" ||
          state.search.scheduledRevision !== null ||
          searchTimerRef.current !== null;
        if (overlayPending) {
          const draftSearch = normalizeCatalogListingParams({
            ...target,
            search: searchDraftRef.current,
          }).search;
          if (draftSearch !== currentOptimistic.search) {
            // Fold the pending draft into this explicit action so no hidden
            // search timer remains queued behind a filter/pagination change.
            target = normalizeCatalogListingParams({
              ...target,
              search: draftSearch,
              page: 1,
            });
            searchAction = "fold";
            foldedDraft = draftSearch;
          }
        }
      }

      const query = serializeCatalogListingParams(target);
      if (query === currentQuery && searchAction !== "clear") {
        return false;
      }

      const state = navigationStateRef.current;
      const href = buildCatalogHref(pathname, query);

      if (searchAction === "clear" && query === currentQuery) {
        const update = clearSearchOverlay(state);
        dispatchCatalogNavigation({
          update,
          optimisticTarget: target,
          draft: "",
        });
        return false;
      }

      const update = beginLocalNavigation(state, {
        origin: options.origin,
        href,
        query,
        navigationType: options.navigationType ?? "push",
        searchAction,
        draft: foldedDraft,
      });

      dispatchCatalogNavigation({
        update,
        optimisticTarget: target,
        draft:
          searchAction === "clear"
            ? ""
            : searchAction === "fold"
              ? foldedDraft
              : undefined,
      });
      return true;
    },
    [dispatchCatalogNavigation, pathname]
  );

  const navigateToParams = useCallback(
    (
      nextParams: CatalogListingParams,
      options: CatalogNavigateOptions = {}
    ): boolean => {
      return commitCatalogTarget(nextParams, {
        origin: options.origin ?? "filter",
        preserveSearchDraft: options.preserveSearchDraft,
      });
    },
    [commitCatalogTarget]
  );

  const commitFilters = useCallback(
    (
      patch: Partial<CatalogListingParams>,
      options: CatalogNavigateOptions = {}
    ): boolean => {
      const next = normalizeCatalogListingParams({
        ...filtersRef.current,
        ...patch,
      });
      return navigateToParams(next, options);
    },
    [navigateToParams]
  );

  const runSearchCommit = useCallback(
    (revision: number) => {
      const state = navigationStateRef.current;
      if (
        state.search.revision !== revision ||
        state.search.mode !== "debouncing"
      ) {
        return;
      }
      if (window.location.pathname !== pathname) {
        const settled = settleSearchWithoutNavigation(state, revision);
        dispatchCatalogNavigation({ update: settled });
        return;
      }

      const current = normalizeCatalogListingParams(filtersRef.current);
      const draftSearch = normalizeCatalogListingParams({
        ...current,
        search: searchDraftRef.current,
      }).search;

      if (draftSearch === current.search) {
        // No URL navigation is needed, but settle the visible draft on the
        // normalized search value once the debounce window completes.
        const settled = settleSearchWithoutNavigation(state, revision);
        dispatchCatalogNavigation({
          update: settled,
          draft: current.search,
        });
        return;
      }

      const target = normalizeCatalogListingParams({
        ...current,
        search: draftSearch,
        page: 1,
      });
      const query = serializeCatalogListingParams(target);
      const href = buildCatalogHref(pathname, query);
      const update = applySearchDebounceFired(state, {
        revision,
        href,
        query,
        navigationNeeded: true,
      });

      if (update.navigation !== undefined) {
        dispatchCatalogNavigation({
          update,
          optimisticTarget: target,
        });
      } else {
        dispatchCatalogNavigation({ update });
      }
    },
    [dispatchCatalogNavigation, pathname]
  );

  useEffect(() => {
    runSearchCommitRef.current = runSearchCommit;
  }, [runSearchCommit]);

  // Reconcile server state only when it matches the current desired target,
  // the base target of an in-flight owner with a pending search overlay, or an
  // already-settled repeat. Stale server commits never overwrite newer local
  // state; they are corrected at most once per observed stale render.
  useEffect(() => {
    const serverQuery = serializeCatalogListingParams(serverFilters);
    let state = navigationStateRef.current;
    const previousOptimisticSearch = normalizeCatalogListingParams(
      filtersRef.current
    ).search;
    const desired = computeDesiredTarget(state);
    const browserQuery = readBrowserCatalogQuery();

    if (state.correction !== null) {
      state = acknowledgeDesiredServerMatch(
        state,
        serverQuery,
        desired.query
      );
      state = acknowledgeClientDesiredMatch(
        state,
        browserQuery,
        desired.query
      );
      navigationStateRef.current = state;
    }

    const update = applyServerCommit(state, {
      serverQuery,
      serverSearch: serverFilters.search,
      desiredQuery: desired.query,
      desiredHref: desired.href,
      draftSearch: desired.draftSearch,
      browserQuery,
    });

    if (update.outcome === "ignored-repeat") return;

    if (
      update.outcome === "accepted-final" ||
      update.outcome === "accepted-base"
    ) {
      navigationStateRef.current = update.state;
      runNavigationEffects(update.effects);
      applyOptimisticFilters(serverFilters);

      const hasPendingOverlay =
        update.state.search.mode !== "idle" ||
        update.state.search.scheduledRevision !== null;
      if (
        shouldSyncSearchDraft({
          draft: searchDraftRef.current,
          previousOptimisticSearch,
          serverSearch: serverFilters.search,
          hasPendingSearchTimer: searchTimerRef.current !== null,
          hasDeferredSearch: hasPendingOverlay,
        })
      ) {
        updateSearchDraft(serverFilters.search);
      }
      return;
    }

    if (update.outcome === "rejected-corrected" && update.correctionHref !== null) {
      navigationStateRef.current = update.state;
      dispatchCatalogNavigation({
        update: {
          state: update.state,
          effects: update.effects,
          navigation: {
            navigationType: "replace",
            href: update.correctionHref,
            ownerSeq: update.state.owner?.seq ?? 0,
          },
        },
      });
    }
    // Rejected commits without corrective navigation preserve all optimistic
    // filters, clear/search state, and the active search draft untouched.
  }, [
    serverFilters,
    applyOptimisticFilters,
    computeDesiredTarget,
    dispatchCatalogNavigation,
    runNavigationEffects,
    updateSearchDraft,
  ]);

  // When the server clamps an out-of-range page to the last valid page, reflect
  // that page in the URL without disturbing unrelated query parameters or hash.
  useEffect(() => {
    if (listing === null || listing.page === initialParams.page) {
      canonicalCorrectionAttemptKeyRef.current = null;
      return;
    }

    const state = navigationStateRef.current;
    if (state.owner !== null && state.owner.phase !== "settled") {
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const canonicalParams = normalizeCatalogListingParams({
      ...parseCatalogListingParams(urlParams),
      page: listing.page,
    });
    const canonicalQuery = serializeCatalogListingParams(canonicalParams);
    const nextHref = buildCatalogHref(pathname, canonicalQuery);
    const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (nextHref === currentHref) {
      canonicalCorrectionAttemptKeyRef.current = null;
      return;
    }

    const correctionAttemptKey = `${nextHref}\u0000${currentHref}\u0000${listing.page}\u0000${initialParams.page}\u0000${state.owner?.seq ?? 0}\u0000${navigationRevision}`;
    if (canonicalCorrectionAttemptKeyRef.current === correctionAttemptKey) {
      // Do not retry the same unchanged failed correction. A real URL, server
      // page, ownership, or navigation-state change produces a new key.
      return;
    }

    canonicalCorrectionAttemptKeyRef.current = correctionAttemptKey;
    dispatchCatalogNavigation({
      update: {
        state,
        effects: [],
        navigation: {
          navigationType: "replace",
          href: nextHref,
          ownerSeq: state.owner?.seq ?? 0,
        },
      },
      optimisticTarget: canonicalParams,
    });
  }, [
    initialParams.page,
    listing,
    pathname,
    navigationRevision,
    dispatchCatalogNavigation,
  ]);

  // Close mobile filter drawer cleanly on Escape or desktop resize
  useEffect(() => {
    if (!mobileFiltersOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileFiltersOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) setMobileFiltersOpen(false);
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileFiltersOpen]);

  useEffect(() => {
    if (!mobileFiltersOpen) return;

    const refs = mobilePriceInputRefs.current;
    const current = filtersRef.current;
    if (refs.min) refs.min.value = String(current.minPrice);
    if (refs.max) {
      refs.max.value =
        current.maxPrice !== null ? String(current.maxPrice) : "";
    }
  }, [mobileFiltersOpen]);

  // Popstate is authoritative for history traversal. Traverse transition
  // starts are always ignored for ownership, whether they arrive before or
  // after this handler.
  useEffect(() => {
    const handlePopState = () => {
      const nextParams = parseCatalogListingParams(
        new URLSearchParams(window.location.search)
      );
      const nextQuery = serializeCatalogListingParams(nextParams);
      const update = applyPopState(navigationStateRef.current, {
        href: `${window.location.pathname}${window.location.search}${window.location.hash}`,
        query: nextQuery,
        draft: nextParams.search,
      });
      navigationStateRef.current = update.state;
      runNavigationEffects(update.effects);
      applyOptimisticFilters(nextParams);
      updateSearchDraft(nextParams.search);

      if (update.state.owner?.phase === "settled") {
        // Hash-only or raw-query history changes do not produce new server
        // props. Bump the revision so canonical correction can re-evaluate.
        setNavigationRevision((revision) => revision + 1);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [
    applyOptimisticFilters,
    runNavigationEffects,
    updateSearchDraft,
  ]);

  useEffect(() => {
    return () => {
      clearTimer(searchTimerRef);
      clearTimer(navigationWatchTimerRef);
    };
  }, []);

  // Observe programmatic catalog intents (such as header search/category pushes)
  // synchronously before router.push() so ownership is registered before the
  // corresponding Next.js transition-start event arrives.
  useEffect(() => {
    return subscribeToProgrammaticCatalogIntents((detail) => {
      let url: URL;
      try {
        url = new URL(detail.href, window.location.href);
      } catch {
        return;
      }

      if (url.origin !== window.location.origin || url.pathname !== "/products") {
        return;
      }

      const currentOwner = navigationStateRef.current.owner;
      if (
        currentOwner !== null &&
        currentOwner.kind === "external" &&
        currentOwner.source === "programmatic" &&
        currentOwner.phase === "awaiting-start" &&
        currentOwner.expectedNavigationType === detail.navigationType &&
        currentOwner.destination !== null &&
        destinationMatchesUrl(currentOwner.destination, url)
      ) {
        return;
      }

      const update = beginExternalIntent(navigationStateRef.current, {
        href: url.href,
        destination: navigationDestinationFromUrl(url),
        targetCatalogQuery: parseCatalogQueryFromUrl(url),
        source: "programmatic",
        navigationType: detail.navigationType,
      });
      navigationStateRef.current = update.state;
      runNavigationEffects(update.effects);
    });
  }, [runNavigationEffects]);

  // Observe App Router transition starts through the public instrumentation
  // event bridge. Starts only confirm an existing awaiting-start owner or a
  // derived search navigation; they never create or replace an owner.
  useEffect(() => {
    return subscribeToRouterTransitions((detail) => {
      let url: URL;
      try {
        url = new URL(detail.url, window.location.href);
      } catch {
        return;
      }

      const event: TransitionStartMeta | null =
        detail.event === null
          ? null
          : {
              id: detail.event.id,
              timestamp: detail.event.timestamp,
              fromRoutes: detail.event.fromRoutes,
              prefetchIntent: detail.event.prefetchIntent,
            };
      const update = applyRouterTransitionStart(
        navigationStateRef.current,
        {
          url,
          navigationType: detail.navigationType,
          event,
          getCatalogQuery: parseCatalogQueryFromUrl,
        }
      );
      navigationStateRef.current = update.state;
      runNavigationEffects(update.effects);
    });
  }, [runNavigationEffects]);

  // Anchor clicks record intent before Next's Link handler runs. A microtask
  // observes whether the browser default was prevented: prevented clicks wait
  // for the public router-start event, while an unprevented click is a native
  // top-level navigation that can no longer be canceled from JavaScript.
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute("download")) return;

      const targetAttribute = anchor.getAttribute("target");
      if (
        targetAttribute !== null &&
        targetAttribute.toLowerCase() !== "_self"
      ) {
        return;
      }

      let destination: URL;
      try {
        destination = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (
        destination.protocol !== "http:" &&
        destination.protocol !== "https:"
      ) {
        return;
      }

      const current = new URL(window.location.href);
      if (
        destination.origin === current.origin &&
        destination.pathname === current.pathname &&
        destination.search === current.search
      ) {
        return;
      }

      const targetCatalogQuery =
        destination.origin === current.origin &&
        destination.pathname === pathname
          ? parseCatalogQueryFromUrl(destination)
          : null;
      const intent = beginExternalIntent(navigationStateRef.current, {
        href: destination.href,
        destination: navigationDestinationFromUrl(destination),
        targetCatalogQuery,
        source: "anchor",
        navigationType: "push",
      });
      navigationStateRef.current = intent.state;
      runNavigationEffects(intent.effects);

      const ownerSeq = intent.state.owner?.seq ?? 0;
      queueMicrotask(() => {
        const state = navigationStateRef.current;
        if (
          state.owner === null ||
          state.owner.seq !== ownerSeq ||
          state.owner.kind !== "external" ||
          state.owner.phase !== "awaiting-start"
        ) {
          return;
        }
        if (!event.defaultPrevented) {
          const confirmation = confirmNativeStart(state, ownerSeq);
          navigationStateRef.current = confirmation.state;
          runNavigationEffects(confirmation.effects);
        }
      });
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [pathname, runNavigationEffects]);

  const handleSearchChange = (value: string) => {
    updateSearchDraft(value);
    const update = applySearchTyping(navigationStateRef.current, value);
    dispatchCatalogNavigation({ update });
  };

  const clearSearch = () => {
    commitCatalogTarget(
      normalizeCatalogListingParams({
        ...filtersRef.current,
        search: "",
        page: 1,
      }),
      { origin: "clear-search", searchAction: "clear" }
    );
  };

  const handleKeepWaiting = (ownerSeq: number) => {
    const state = navigationStateRef.current;
    const next = dismissRecoveryHint(state, ownerSeq);
    if (next === state) return;
    navigationStateRef.current = next;
    setRecoveryNotice(null);
    searchInputRef.current?.focus();
  };

  const handleStayAndContinue = (ownerSeq: number) => {
    const state = navigationStateRef.current;
    if (
      state.owner === null ||
      state.owner.seq !== ownerSeq ||
      state.owner.kind !== "external" ||
      (state.owner.phase !== "started" &&
        state.owner.phase !== "awaiting-commit")
    ) {
      return;
    }

    const current = normalizeCatalogListingParams(filtersRef.current);
    const normalizedDraft = normalizeCatalogListingParams({
      ...current,
      search: searchDraftRef.current,
    });
    const target = normalizeCatalogListingParams({
      ...current,
      search: normalizedDraft.search,
      page:
        normalizedDraft.search !== current.search ? 1 : current.page,
    });
    const targetQuery = serializeCatalogListingParams(target);
    const href = buildCatalogHref(pathname, targetQuery);

    const update = beginRecoveryNavigation(state, {
      ownerSeq,
      query: targetQuery,
      href,
      draft: normalizedDraft.search,
    });
    if (update === null) return;

    dispatchCatalogNavigation({
      update,
      optimisticTarget: target,
      draft: normalizedDraft.search,
      focusSearch: true,
    });
  };

  const parsePriceDraft = (value: string): number | null => {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const syncPriceInputs = (
    refs: PanelPriceInputRefs,
    minPrice: number,
    maxPrice: number | null
  ) => {
    if (refs.min) refs.min.value = String(minPrice);
    if (refs.max) refs.max.value = maxPrice !== null ? String(maxPrice) : "";
  };

  const syncAllPriceInputs = (minPrice: number, maxPrice: number | null) => {
    syncPriceInputs(desktopPriceInputRefs.current, minPrice, maxPrice);
    syncPriceInputs(mobilePriceInputRefs.current, minPrice, maxPrice);
  };

  const commitPriceRange = (nextMinDraft: string, nextMaxDraft: string) => {
    const next = normalizeCatalogListingParams({
      ...filtersRef.current,
      minPrice: parsePriceDraft(nextMinDraft) ?? 0,
      maxPrice: parsePriceDraft(nextMaxDraft),
      page: 1,
    });
    syncAllPriceInputs(next.minPrice, next.maxPrice);
    navigateToParams(next);
  };

  const commitSliderMax = (value: string, refs: PanelPriceInputRefs) => {
    const currentMinDraft =
      refs.min?.value ?? String(filtersRef.current.minPrice);

    if (priceBounds !== null && Number(value) >= priceBounds.max) {
      commitPriceRange(currentMinDraft, "");
      return;
    }
    commitPriceRange(currentMinDraft, value);
  };

  const toggleBrand = (brand: string) => {
    const currentBrands = filtersRef.current.brands;
    const nextBrands = currentBrands.includes(brand)
      ? currentBrands.filter((entry) => entry !== brand)
      : [...currentBrands, brand];
    commitFilters({ brands: nextBrands, page: 1 });
  };

  const applyPricePreset = (
    preset: (typeof PRICE_RANGE_PRESETS)[number]
  ) => {
    if (preset.id === "all") {
      commitPriceRange("0", "");
      return;
    }

    if (priceBounds === null) return;
    if (preset.min > priceBounds.max || preset.max < priceBounds.min) return;

    const nextMax = Math.min(preset.max, priceBounds.max);
    commitPriceRange(String(preset.min), String(nextMax));
  };

  const clearAllFilters = () => {
    const target = normalizeCatalogListingParams({
      search: "",
      category: "all",
      brands: [],
      minPrice: 0,
      maxPrice: null,
      minRating: 0,
      inStockOnly: false,
      page: 1,
    });
    syncAllPriceInputs(0, null);
    commitCatalogTarget(target, {
      origin: "clear-all",
      searchAction: "clear",
    });
  };

  const completeScan =
    facets !== null && facets.scan.status === "complete" ? facets.scan : null;
  const brandCounts = completeScan?.brandCounts ?? null;
  const priceBounds = completeScan?.priceBounds ?? null;

  const brandOptions = useMemo<BrandFilterOption[]>(() => {
    if (brandCounts === null) return [];

    const knownBrands = new Set(brandCounts.map((entry) => entry.brand));
    const facetOptions: BrandFilterOption[] = brandCounts.map((entry) => ({
      brand: entry.brand,
      count: entry.count,
    }));
    const selectedOnlyOptions: BrandFilterOption[] = filters.brands
      .filter((brand) => !knownBrands.has(brand))
      .map((brand) => ({ brand, count: null }));

    return [...facetOptions, ...selectedOnlyOptions];
  }, [brandCounts, filters.brands]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.category !== "all") count += 1;
    if (filters.search !== "") count += 1;
    if (filters.minPrice > 0 || filters.maxPrice !== null) count += 1;
    count += filters.brands.length;
    if (filters.minRating > 0) count += 1;
    if (filters.inStockOnly) count += 1;
    return count;
  }, [filters]);

  const activeCategoryName =
    filters.category === "all"
      ? null
      : CATEGORIES.find((category) => category.id === filters.category)?.name ??
        null;

  const hasPriceFilter =
    filters.minPrice > 0 || filters.maxPrice !== null;

  const priceFilterLabel =
    filters.maxPrice !== null
      ? filters.minPrice > 0
        ? `${formatINR(filters.minPrice)} – ${formatINR(filters.maxPrice)}`
        : `Up to ${formatINR(filters.maxPrice)}`
      : `From ${formatINR(filters.minPrice)}`;

  let effectiveSliderMax = 0;
  if (priceBounds !== null) {
    const requestedValue = filters.maxPrice ?? priceBounds.max;
    effectiveSliderMax = Math.min(
      Math.max(requestedValue, priceBounds.min),
      priceBounds.max
    );
  }

  const renderFilterPanel = (panel: "desktop" | "mobile") => {
    const priceInputRefs =
      panel === "desktop"
        ? desktopPriceInputRefs.current
        : mobilePriceInputRefs.current;

    return (
    <div className="space-y-6">
      {/* Header inside panel */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-2">
          <SlidersIcon className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-sm font-bold text-[#0F172A]">Filters</h2>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]">
              {activeFilterCount}
            </span>
          )}
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            Reset all
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-3">
          Category
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => commitFilters({ category: "all", page: 1 })}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
              filters.category === "all"
                ? "bg-[#EFF6FF] font-semibold text-[#2563EB]"
                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            }`}
          >
            <span>All Categories</span>
            {facets && (
              <span className="text-xs text-[#64748B]">
                {facets.totalCount}
              </span>
            )}
          </button>
          {CATEGORIES.map((category) => {
            const isActive = filters.category === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() =>
                  commitFilters({ category: category.id, page: 1 })
                }
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? "bg-[#EFF6FF] font-semibold text-[#2563EB]"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                }`}
              >
                <span>{category.name}</span>
                {facets && (
                  <span className="text-xs text-[#64748B]">
                    {facets.categoryCounts[category.id]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!facets && (
          <p className="mt-2 text-[11px] leading-relaxed text-[#64748B]">
            Category counts are temporarily unavailable.
          </p>
        )}
      </div>

      {/* Price Range Filter */}
      <div className="pt-5 border-t border-[#E2E8F0]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
            Price Range
          </h3>
          {priceBounds && (
            <span className="text-xs font-medium text-[#64748B]">
              Up to {formatINR(filters.maxPrice ?? priceBounds.max)}
            </span>
          )}
        </div>

        {priceBounds ? (
          <>
            <input
              key={`max-slider-${priceBounds.min}-${priceBounds.max}-${
                filters.maxPrice ?? "all"
              }`}
              type="range"
              min={priceBounds.min}
              max={priceBounds.max}
              step="any"
              defaultValue={effectiveSliderMax}
              disabled={priceBounds.min >= priceBounds.max}
              onPointerUp={(e) =>
                commitSliderMax(
                  (e.currentTarget as HTMLInputElement).value,
                  priceInputRefs
                )
              }
              onKeyUp={(e) =>
                commitSliderMax(
                  (e.currentTarget as HTMLInputElement).value,
                  priceInputRefs
                )
              }
              onBlur={(e) =>
                commitSliderMax(e.currentTarget.value, priceInputRefs)
              }
              aria-label="Maximum price"
              className="w-full accent-[#2563EB] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            />

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                  Min (₹)
                </label>
                <input
                  key={`min-price-${filters.minPrice}`}
                  ref={(element) => {
                    priceInputRefs.min = element;
                  }}
                  type="number"
                  min={0}
                  defaultValue={filters.minPrice}
                  onBlur={(e) =>
                    commitPriceRange(
                      e.currentTarget.value,
                      priceInputRefs.max?.value ??
                        (filtersRef.current.maxPrice !== null
                          ? String(filtersRef.current.maxPrice)
                          : "")
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-sm text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                  Max (₹)
                </label>
                <input
                  key={`max-price-${filters.maxPrice ?? "none"}`}
                  ref={(element) => {
                    priceInputRefs.max = element;
                  }}
                  type="number"
                  min={priceBounds.min}
                  max={priceBounds.max}
                  defaultValue={
                    filters.maxPrice !== null ? String(filters.maxPrice) : ""
                  }
                  placeholder={String(priceBounds.max)}
                  onBlur={(e) =>
                    commitPriceRange(
                      priceInputRefs.min?.value ??
                        String(filtersRef.current.minPrice),
                      e.currentTarget.value
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {PRICE_RANGE_PRESETS.map((preset) => {
                const isAllPreset = preset.id === "all";
                const presetMax = isAllPreset
                  ? preset.max
                  : Math.min(preset.max, priceBounds.max);
                const isDisabled =
                  !isAllPreset &&
                  (preset.min > priceBounds.max ||
                    preset.max < priceBounds.min);
                const isSelected = isAllPreset
                  ? filters.minPrice === 0 && filters.maxPrice === null
                  : filters.minPrice === preset.min &&
                    filters.maxPrice === presetMax;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => applyPricePreset(preset)}
                    className={`rounded-full border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                        : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#93C5FD]"
                    } disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#E2E8F0]`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-xs leading-relaxed text-[#64748B]">
            Price filtering is currently unavailable. No price range has been
            guessed.
            {hasPriceFilter &&
              " Your active price filter can still be removed from the chips."}
          </div>
        )}
      </div>

      {/* Brand Filter */}
      <div className="pt-5 border-t border-[#E2E8F0]">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-3">
          Brand
        </h3>
        {brandCounts !== null ? (
          brandOptions.length > 0 ? (
            <div className="space-y-2">
              {brandOptions.map((option) => {
                const checked = filters.brands.includes(option.brand);
                return (
                  <label
                    key={option.brand}
                    className="flex cursor-pointer items-center justify-between gap-2 text-sm text-[#475569] hover:text-[#0F172A]"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBrand(option.brand)}
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#2563EB] cursor-pointer"
                      />
                      <span className="truncate font-medium">
                        {option.brand}
                      </span>
                    </span>
                    {option.count !== null && (
                      <span className="text-xs text-[#64748B]">
                        {option.count}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-xs leading-relaxed text-[#64748B]">
              No brand filters are available.
            </div>
          )
        ) : (
          <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-xs leading-relaxed text-[#64748B]">
            Brand filters are currently unavailable. Brand counts have not been
            guessed.
            {filters.brands.length > 0 &&
              " Your active brand filters can still be removed from the chips."}
          </div>
        )}
      </div>

      {/* Customer Rating Filter */}
      <div className="pt-5 border-t border-[#E2E8F0]">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-3">
          Customer Rating
        </h3>
        <div className="space-y-1.5">
          {RATING_OPTIONS.map((option) => {
            const isSelected = filters.minRating === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  commitFilters({ minRating: option.value, page: 1 })
                }
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs sm:text-sm transition-colors ${
                  isSelected
                    ? "border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#2563EB]"
                    : "border-transparent text-[#475569] hover:bg-[#F8FAFC]"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {option.value > 0 && (
                    <StarIcon className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  <span>{option.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Availability Filter */}
      <div className="pt-5 border-t border-[#E2E8F0]">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-3">
          Availability
        </h3>
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A]">
          <span>In Stock Only</span>
          <input
            type="checkbox"
            checked={filters.inStockOnly}
            onChange={(e) =>
              commitFilters({ inStockOnly: e.target.checked, page: 1 })
            }
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#2563EB] cursor-pointer"
          />
        </label>
      </div>
    </div>
    );
  };

  const productWord =
    listing !== null &&
    listing.totalCount === 1 &&
    (facets === null || facets.totalCount === 1)
      ? "product"
      : "products";

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-200px)]">
      {/* Top Breadcrumb + Page Title Band */}
      <div className="bg-white border-b border-[#E2E8F0]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-[#64748B]"
          >
            <Link href="/" className="hover:text-[#2563EB] transition-colors">
              Home
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
            <button
              type="button"
              onClick={() => commitFilters({ category: "all", page: 1 })}
              className={`hover:text-[#2563EB] transition-colors ${
                !activeCategoryName ? "font-semibold text-[#0F172A]" : ""
              }`}
            >
              All Products
            </button>
            {activeCategoryName && (
              <>
                <ChevronRightIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span className="font-semibold text-[#0F172A]">
                  {activeCategoryName}
                </span>
              </>
            )}
          </nav>

          {/* Title + Result Count */}
          <div className="mt-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0F172A]">
                All Products
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-[#64748B]">
                Explore curated picks from trusted multi-vendor sellers across India.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {isPending && (
                <span
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB]"
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#BFDBFE] border-t-[#2563EB]"
                  />
                  Updating...
                </span>
              )}
              {listing === null ? (
                <p className="text-sm font-medium text-[#B91C1C]">
                  Catalog unavailable
                </p>
              ) : (
                <p className="text-sm text-[#64748B]">
                  Showing{" "}
                  <strong className="font-semibold text-[#0F172A]">
                    {listing.totalCount}
                  </strong>
                  {facets && <> of {facets.totalCount}</>}{" "}
                  {productWord}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="flex flex-col lg:flex-row gap-6 xl:gap-8">
          {/* Desktop Sticky Filter Sidebar */}
          <aside className="hidden lg:block w-64 xl:w-72 shrink-0">
            <div className="sticky top-44 max-h-[calc(100vh-190px)] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              {renderFilterPanel("desktop")}
            </div>
          </aside>

          {/* Right Toolbar + Product Grid */}
          <div className="flex-1 min-w-0">
            {/* Search + Sort + Mobile Filter Button Toolbar */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4 shadow-xs">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Search Input */}
                <div className="relative flex flex-1 items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus-within:border-[#2563EB] focus-within:bg-white focus-within:ring-3 focus-within:ring-blue-500/10">
                  <SearchIcon className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#64748B]" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchDraft}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Search products, brands, or sellers..."
                    aria-label="Search products"
                    className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
                  />
                  {searchDraft && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      aria-label="Clear product search"
                      className="mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A]"
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Controls Group */}
                <div className="flex items-center gap-2.5 shrink-0">
                  {/* Mobile Filters Trigger */}
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="lg:hidden inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors"
                  >
                    <SlidersIcon className="h-4 w-4" />
                    <span>Filters</span>
                    {activeFilterCount > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1.5 text-[11px] font-semibold text-white">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {/* Sort Dropdown */}
                  <div className="flex flex-1 sm:flex-initial items-center gap-2">
                    <label
                      htmlFor="catalog-sort"
                      className="hidden sm:inline text-xs font-semibold text-[#64748B] whitespace-nowrap"
                    >
                      Sort by:
                    </label>
                    <select
                      id="catalog-sort"
                      value={filters.sort}
                      onChange={(e) =>
                        commitFilters(
                          {
                            sort: e.target.value as SortOption,
                            page: 1,
                          },
                          { origin: "sort" }
                        )
                      }
                      aria-label="Sort products"
                      className="w-full sm:w-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-3 focus:ring-blue-500/10 cursor-pointer"
                    >
                      {SORT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {recoveryNotice && (
                <div className="mt-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-3 text-sm text-[#1E3A8A]">
                  <p
                    id="catalog-navigation-recovery-status"
                    role="status"
                    aria-live="polite"
                  >
                    {recoveryNotice.source === "native"
                      ? "Your browser is opening this link. Staying here clears this page's waiting state, but it cannot cancel the browser navigation, which may still leave this page."
                      : "A navigation is taking longer than expected. Search updates are waiting for it to finish."}
                  </p>
                  <div
                    role="group"
                    aria-label="Navigation recovery actions"
                    aria-describedby="catalog-navigation-recovery-status"
                    className="mt-2 flex flex-wrap gap-2"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleKeepWaiting(recoveryNotice.ownerSeq)
                      }
                      className="rounded-full border border-[#93C5FD] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
                    >
                      Keep waiting
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleStayAndContinue(recoveryNotice.ownerSeq)
                      }
                      className="rounded-full bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                    >
                      Stay and continue
                    </button>
                  </div>
                </div>
              )}

              {/* Active Filter Chips */}
              {activeFilterCount > 0 && (
                <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2">
                  {activeCategoryName && (
                    <button
                      type="button"
                      onClick={() =>
                        commitFilters({ category: "all", page: 1 })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB]"
                    >
                      <span>{activeCategoryName}</span>
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  )}
                  {filters.search !== "" && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB]"
                    >
                      <span>&ldquo;{filters.search}&rdquo;</span>
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  )}
                  {hasPriceFilter && (
                    <button
                      type="button"
                      onClick={() => applyPricePreset(PRICE_RANGE_PRESETS[0])}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB]"
                    >
                      <span>{priceFilterLabel}</span>
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  )}
                  {filters.brands.map((brand) => (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => toggleBrand(brand)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB]"
                    >
                      <span>{brand}</span>
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  ))}
                  {filters.minRating > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        commitFilters({ minRating: 0, page: 1 })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB]"
                    >
                      <span>{filters.minRating}+ ★</span>
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  )}
                  {filters.inStockOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        commitFilters({ inStockOnly: false, page: 1 })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#2563EB]"
                    >
                      <span>In Stock Only</span>
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="ml-auto text-xs font-semibold text-[#64748B] hover:text-[#0F172A] transition-colors"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>

            {/* Product Grid */}
            <div
              aria-busy={isPending}
              className={`transition-opacity duration-150 ${
                isPending ? "opacity-60" : "opacity-100"
              }`}
            >
              {listing === null ? (
                <div className="mt-6 rounded-3xl border border-[#FECACA] bg-white px-6 py-16 text-center">
                  <p className="text-lg font-semibold text-[#0F172A]">
                    Catalog unavailable
                  </p>
                  <p className="mt-1.5 text-sm text-[#64748B]">
                    We couldn&apos;t load products right now. Please try again
                    in a moment.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      startTransition(() => {
                        router.refresh();
                      })
                    }
                    disabled={isPending}
                    className="mt-5 inline-flex items-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Try Again
                  </button>
                </div>
              ) : listing.products.length === 0 ? (
                <div className="mt-6 rounded-3xl border border-dashed border-[#CBD5E1] bg-white px-6 py-16 text-center">
                  <p className="text-lg font-semibold text-[#0F172A]">
                    No products match your filters
                  </p>
                  <p className="mt-1.5 text-sm text-[#64748B]">
                    Try widening your price range, clearing search keywords, or
                    picking another category.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="mt-5 inline-flex items-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                  {listing.products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}

              {listing && listing.totalPages > 1 && (
                <nav
                  aria-label="Product pagination"
                  className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      commitFilters(
                        { page: listing.page - 1 },
                        { origin: "pagination" }
                      )
                    }
                    disabled={listing.page <= 1 || isPending}
                    className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#93C5FD] hover:text-[#2563EB] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-[#64748B]">
                    Page{" "}
                    <strong className="font-semibold text-[#0F172A]">
                      {listing.page}
                    </strong>{" "}
                    of {listing.totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      commitFilters(
                        { page: listing.page + 1 },
                        { origin: "pagination" }
                      )
                    }
                    disabled={
                      listing.page >= listing.totalPages || isPending
                    }
                    className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#93C5FD] hover:text-[#2563EB] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </nav>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Slide-Over Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Product Filters"
        >
          <button
            type="button"
            aria-label="Close filters"
            onClick={() => setMobileFiltersOpen(false)}
            className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]"
          />

          <div className="relative z-10 flex h-full w-full max-w-sm flex-col border-l border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <h2 className="text-base font-bold text-[#0F172A]">
                Filter Products
              </h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filter drawer"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <CloseIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {renderFilterPanel("mobile")}
            </div>

            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center gap-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-[1.6] rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
              >
                {listing
                  ? `Show ${listing.totalCount} Result${
                      listing.totalCount === 1 ? "" : "s"
                    }`
                  : "Close Filters"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
