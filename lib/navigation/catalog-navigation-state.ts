export type RouterTransitionType = "push" | "replace" | "traverse";

export type ExternalNavigationSource =
  | "anchor"
  | "native"
  | "programmatic"
  | "history";

export interface NavigationDestination {
  readonly origin: string;
  readonly pathname: string;
  readonly search: string;
}

export interface TransitionStartMeta {
  readonly id: string;
  readonly timestamp: number;
  readonly fromRoutes: readonly string[];
  readonly prefetchIntent: "full" | "auto" | "none" | null;
}

export type NavigationOwnerPhase =
  | "awaiting-start"
  | "started"
  | "awaiting-commit"
  | "settled";

export type LocalNavigationOrigin =
  | "filter"
  | "pagination"
  | "sort"
  | "clear-search"
  | "clear-all"
  | "recovery"
  | "search-debounce"
  | "history"
  | "canonical";

export interface NavigationOwnerBase {
  readonly seq: number;
  readonly href: string;
  readonly baseCatalogQuery: string | null;
  readonly expectedNavigationType: "push" | "replace" | "any";
  readonly phase: NavigationOwnerPhase;
  readonly transitionId: string | null;
}

export type NavigationOwner =
  | (NavigationOwnerBase & {
      readonly kind: "local";
      readonly origin: LocalNavigationOrigin;
    })
  | (NavigationOwnerBase & {
      readonly kind: "external";
      readonly destination: NavigationDestination | null;
      readonly source: ExternalNavigationSource;
    });

export type SearchOverlayMode =
  | "idle"
  | "debouncing"
  | "deferred"
  | "replaying";

export interface SearchOverlay {
  readonly draft: string;
  readonly revision: number;
  readonly mode: SearchOverlayMode;
  readonly scheduledRevision: number | null;
}

export interface DerivedSearchNavigation {
  readonly href: string;
  readonly query: string;
  readonly revision: number;
  readonly phase: "awaiting-start" | "started" | "settled";
  readonly transitionId: string | null;
}

export interface StaleFingerprint {
  readonly transitionId: string | null;
  readonly destinationKey: string;
  readonly query: string | null;
  readonly ownerSeq: number | null;
}

export interface CorrectionState {
  readonly desiredSeq: number;
  readonly desiredHref: string;
  readonly attemptedAgainstQuery: string;
}

export interface RecoveryHintState {
  readonly ownerSeq: number;
  readonly source: ExternalNavigationSource;
}

export interface CatalogNavigationState {
  readonly nextOwnerSeq: number;
  readonly nextSearchRevision: number;
  readonly owner: NavigationOwner | null;
  readonly search: SearchOverlay;
  readonly derivedSearch: DerivedSearchNavigation | null;
  readonly committedServerQuery: string;
  readonly committedHref: string;
  readonly seenTransitionIds: readonly string[];
  readonly staleFingerprints: readonly StaleFingerprint[];
  readonly correction: CorrectionState | null;
  readonly recoveryHint: RecoveryHintState | null;
}

export type NavigationEffect =
  | { readonly type: "clear-search-timer" }
  | {
      readonly type: "schedule-search-debounce";
      readonly revision: number;
    }
  | {
      readonly type: "schedule-recovery-watch";
      readonly ownerSeq: number;
      readonly source: ExternalNavigationSource;
    }
  | { readonly type: "clear-recovery-watch" };

export interface ProgrammaticNavigation {
  readonly navigationType: "push" | "replace";
  readonly href: string;
  readonly ownerSeq: number;
}

export interface NavigationUpdate {
  readonly state: CatalogNavigationState;
  readonly effects: readonly NavigationEffect[];
  readonly navigation?: ProgrammaticNavigation;
}

export type ServerCommitOutcome =
  | "accepted-final"
  | "accepted-base"
  | "ignored-repeat"
  | "rejected"
  | "rejected-corrected";

export interface ServerCommitUpdate extends NavigationUpdate {
  readonly outcome: ServerCommitOutcome;
  readonly applyServerBase: boolean;
  readonly settledFinal: boolean;
  readonly correctionHref: string | null;
}

export const MAX_SEEN_TRANSITION_IDS = 64;
export const MAX_STALE_FINGERPRINTS = 32;

function sortedSearchEntries(searchParams: URLSearchParams): string[][] {
  return Array.from(searchParams.entries()).sort((left, right) => {
    if (left[0] !== right[0]) return left[0] < right[0] ? -1 : 1;
    if (left[1] === right[1]) return 0;
    return left[1] < right[1] ? -1 : 1;
  });
}

function searchParamsMatch(
  left: URLSearchParams,
  right: URLSearchParams
): boolean {
  const leftEntries = sortedSearchEntries(left);
  const rightEntries = sortedSearchEntries(right);
  if (leftEntries.length !== rightEntries.length) return false;

  return leftEntries.every(
    (entry, index) =>
      rightEntries[index][0] === entry[0] &&
      rightEntries[index][1] === entry[1]
  );
}

/** Compare route origin, pathname, and all query parameters; hash is ignored. */
export function navigationUrlsMatch(left: URL, right: URL): boolean {
  return (
    left.origin === right.origin &&
    left.pathname === right.pathname &&
    searchParamsMatch(left.searchParams, right.searchParams)
  );
}

export function destinationMatchesUrl(
  destination: NavigationDestination,
  url: URL
): boolean {
  if (
    url.origin !== destination.origin ||
    url.pathname !== destination.pathname
  ) {
    return false;
  }

  return searchParamsMatch(
    new URLSearchParams(destination.search),
    url.searchParams
  );
}

export function navigationDestinationFromUrl(
  url: URL
): NavigationDestination {
  return {
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
  };
}

/**
 * Replace only catalog-owned query parameters while preserving unrelated query
 * parameters, repeated values, and the current hash fragment.
 */
export function buildCatalogHref(
  currentHref: string,
  pathname: string,
  catalogQuery: string,
  catalogOwnedKeys: readonly string[]
): string {
  const url = new URL(currentHref);
  for (const key of catalogOwnedKeys) {
    url.searchParams.delete(key);
  }

  const catalogParams = new URLSearchParams(catalogQuery);
  for (const [key, value] of catalogParams) {
    url.searchParams.append(key, value);
  }

  return `${pathname}${url.search}${url.hash}`;
}

export function shouldSyncSearchDraft(input: {
  readonly draft: string;
  readonly previousOptimisticSearch: string;
  readonly serverSearch: string;
  readonly hasPendingSearchTimer: boolean;
  readonly hasDeferredSearch: boolean;
}): boolean {
  if (input.hasPendingSearchTimer || input.hasDeferredSearch) return false;
  if (input.draft !== input.previousOptimisticSearch) return false;
  return input.draft !== input.serverSearch;
}

export function createCatalogNavigationState(
  initialQuery = "",
  initialHref = "",
  initialSearchDraft = ""
): CatalogNavigationState {
  return {
    nextOwnerSeq: 0,
    nextSearchRevision: 0,
    owner: null,
    search: {
      draft: initialSearchDraft,
      revision: 0,
      mode: "idle",
      scheduledRevision: null,
    },
    derivedSearch: null,
    committedServerQuery: initialQuery,
    committedHref: initialHref,
    seenTransitionIds: [],
    staleFingerprints: [],
    correction: null,
    recoveryHint: null,
  };
}

function destinationKeyFromHref(href: string): string {
  try {
    const url = new URL(href, "http://catalog.local");
    const params = sortedSearchEntries(url.searchParams)
      .map(([key, value]) => `${key}=${value}`)
      .join("&");
    return `${url.pathname}?${params}`;
  } catch {
    return href.split("#")[0];
  }
}

function addSeenTransitionId(
  state: CatalogNavigationState,
  transitionId: string
): CatalogNavigationState {
  if (state.seenTransitionIds.includes(transitionId)) return state;
  return {
    ...state,
    seenTransitionIds: [
      ...state.seenTransitionIds,
      transitionId,
    ].slice(-MAX_SEEN_TRANSITION_IDS),
  };
}

function addStaleFingerprint(
  state: CatalogNavigationState,
  fingerprint: StaleFingerprint
): CatalogNavigationState {
  const exists = state.staleFingerprints.some(
    (entry) =>
      entry.destinationKey === fingerprint.destinationKey &&
      entry.transitionId === fingerprint.transitionId &&
      entry.ownerSeq === fingerprint.ownerSeq
  );
  if (exists) return state;
  return {
    ...state,
    staleFingerprints: [...state.staleFingerprints, fingerprint].slice(
      -MAX_STALE_FINGERPRINTS
    ),
  };
}

function fingerprintForOwner(
  owner: NavigationOwner
): StaleFingerprint | null {
  if (owner.phase === "awaiting-start") return null;
  return {
    transitionId: owner.transitionId,
    destinationKey: destinationKeyFromHref(owner.href),
    query: owner.baseCatalogQuery,
    ownerSeq: owner.seq,
  };
}

function fingerprintForDerived(
  derived: DerivedSearchNavigation
): StaleFingerprint {
  return {
    transitionId: derived.transitionId,
    destinationKey: destinationKeyFromHref(derived.href),
    query: derived.query,
    ownerSeq: null,
  };
}

function supersedeOwner(
  state: CatalogNavigationState,
  replacement: NavigationOwner
): CatalogNavigationState {
  let next = state;
  if (next.owner !== null) {
    const fingerprint = fingerprintForOwner(next.owner);
    if (fingerprint !== null) next = addStaleFingerprint(next, fingerprint);
  }
  if (
    next.derivedSearch !== null &&
    next.derivedSearch.phase !== "awaiting-start"
  ) {
    next = addStaleFingerprint(next, fingerprintForDerived(next.derivedSearch));
  }
  return {
    ...next,
    nextOwnerSeq: Math.max(next.nextOwnerSeq, replacement.seq),
    owner: replacement,
    derivedSearch: null,
    correction: null,
    recoveryHint: null,
  };
}

function nextOwnerSeq(state: CatalogNavigationState): number {
  return state.nextOwnerSeq + 1;
}

function ownerMatchesTransition(
  owner: NavigationOwner,
  url: URL,
  navigationType: RouterTransitionType
): boolean {
  if (navigationType === "traverse") return false;
  if (
    owner.expectedNavigationType !== "any" &&
    owner.expectedNavigationType !== navigationType
  ) {
    return false;
  }
  if (owner.kind === "external" && owner.destination !== null) {
    return destinationMatchesUrl(owner.destination, url);
  }
  try {
    return navigationUrlsMatch(new URL(owner.href, url), url);
  } catch {
    return false;
  }
}

function derivedMatchesTransition(
  derived: DerivedSearchNavigation,
  url: URL,
  navigationType: RouterTransitionType
): boolean {
  if (navigationType !== "push") return false;
  try {
    return navigationUrlsMatch(new URL(derived.href, url), url);
  } catch {
    return false;
  }
}

export function applySearchTyping(
  state: CatalogNavigationState,
  value: string
): NavigationUpdate {
  const revision = state.nextSearchRevision + 1;
  let next = state;
  if (
    next.derivedSearch !== null &&
    next.derivedSearch.phase !== "awaiting-start"
  ) {
    next = addStaleFingerprint(next, fingerprintForDerived(next.derivedSearch));
  }
  return {
    state: {
      ...next,
      nextSearchRevision: revision,
      derivedSearch: null,
      search: {
        draft: value,
        revision,
        mode: "debouncing",
        scheduledRevision: revision,
      },
    },
    effects: [
      { type: "clear-search-timer" },
      { type: "schedule-search-debounce", revision },
    ],
  };
}

export function settleSearchWithoutNavigation(
  state: CatalogNavigationState,
  revision: number
): NavigationUpdate {
  if (
    state.search.revision !== revision ||
    state.search.mode !== "debouncing"
  ) {
    return { state, effects: [] };
  }
  return {
    state: {
      ...state,
      search: {
        ...state.search,
        mode: "idle",
        scheduledRevision: null,
      },
    },
    effects: [{ type: "clear-search-timer" }],
  };
}

export function clearSearchOverlay(
  state: CatalogNavigationState
): NavigationUpdate {
  const revision = state.nextSearchRevision + 1;
  return {
    state: {
      ...state,
      nextSearchRevision: revision,
      search: {
        draft: "",
        revision,
        mode: "idle",
        scheduledRevision: null,
      },
    },
    effects: [{ type: "clear-search-timer" }],
  };
}

export function beginLocalNavigation(
  state: CatalogNavigationState,
  input: {
    readonly origin: LocalNavigationOrigin;
    readonly href: string;
    readonly query: string;
    readonly navigationType: "push" | "replace";
    readonly searchAction: "preserve" | "fold" | "clear";
    readonly draft?: string;
  }
): NavigationUpdate {
  const seq = nextOwnerSeq(state);
  const replacement: NavigationOwner = {
    seq,
    kind: "local",
    origin: input.origin,
    href: input.href,
    baseCatalogQuery: input.query,
    expectedNavigationType: input.navigationType,
    phase: "awaiting-start",
    transitionId: null,
  };
  let next = supersedeOwner(state, replacement);
  const effects: NavigationEffect[] = [{ type: "clear-recovery-watch" }];

  if (input.searchAction === "clear") {
    const revision = next.nextSearchRevision + 1;
    next = {
      ...next,
      nextSearchRevision: revision,
      search: {
        draft: "",
        revision,
        mode: "idle",
        scheduledRevision: null,
      },
    };
    effects.push({ type: "clear-search-timer" });
  } else if (input.searchAction === "fold") {
    next = {
      ...next,
      search: {
        ...next.search,
        draft: input.draft ?? next.search.draft,
        mode: "idle",
        scheduledRevision: null,
      },
    };
    effects.push({ type: "clear-search-timer" });
  }

  return {
    state: next,
    effects,
    navigation: {
      navigationType: input.navigationType,
      href: input.href,
      ownerSeq: seq,
    },
  };
}

export function applySearchDebounceFired(
  state: CatalogNavigationState,
  input: {
    readonly revision: number;
    readonly href: string;
    readonly query: string;
    readonly navigationNeeded: boolean;
  }
): NavigationUpdate {
  if (
    state.search.revision !== input.revision ||
    state.search.mode !== "debouncing"
  ) {
    return { state, effects: [] };
  }

  if (!input.navigationNeeded) {
    return settleSearchWithoutNavigation(state, input.revision);
  }

  const owner = state.owner;

  if (
    owner !== null &&
    owner.kind === "external" &&
    (owner.phase === "started" || owner.phase === "awaiting-commit")
  ) {
    return {
      state: {
        ...state,
        search: {
          ...state.search,
          mode: "deferred",
          scheduledRevision: null,
        },
      },
      effects: [{ type: "clear-search-timer" }],
    };
  }

  if (
    owner !== null &&
    owner.kind === "local" &&
    (owner.phase === "awaiting-start" ||
      owner.phase === "started" ||
      owner.phase === "awaiting-commit")
  ) {
    return {
      state: {
        ...state,
        search: {
          ...state.search,
          mode: "replaying",
          scheduledRevision: null,
        },
      },
      effects: [{ type: "clear-search-timer" }],
    };
  }

  if (
    owner !== null &&
    owner.kind === "external" &&
    owner.phase === "awaiting-start"
  ) {
    const derived: DerivedSearchNavigation = {
      href: input.href,
      query: input.query,
      revision: input.revision,
      phase: "awaiting-start",
      transitionId: null,
    };
    return {
      state: {
        ...state,
        derivedSearch: derived,
        search: {
          ...state.search,
          mode: "replaying",
          scheduledRevision: null,
        },
      },
      effects: [{ type: "clear-search-timer" }],
      navigation: {
        navigationType: "push",
        href: input.href,
        ownerSeq: owner.seq,
      },
    };
  }

  const seq = nextOwnerSeq(state);
  const replacement: NavigationOwner = {
    seq,
    kind: "local",
    origin: "search-debounce",
    href: input.href,
    baseCatalogQuery: input.query,
    expectedNavigationType: "push",
    phase: "awaiting-start",
    transitionId: null,
  };
  let next = supersedeOwner(state, replacement);
  next = {
    ...next,
    search: {
      ...next.search,
      mode: "replaying",
      scheduledRevision: null,
    },
  };
  return {
    state: next,
    effects: [
      { type: "clear-search-timer" },
      { type: "clear-recovery-watch" },
    ],
    navigation: {
      navigationType: "push",
      href: input.href,
      ownerSeq: seq,
    },
  };
}

export function beginExternalIntent(
  state: CatalogNavigationState,
  input: {
    readonly href: string;
    readonly destination: NavigationDestination | null;
    readonly targetCatalogQuery: string | null;
    readonly source: "anchor" | "programmatic";
    readonly navigationType: "push" | "replace" | "any";
  }
): NavigationUpdate {
  const seq = nextOwnerSeq(state);
  const replacement: NavigationOwner = {
    seq,
    kind: "external",
    href: input.href,
    destination: input.destination,
    baseCatalogQuery: input.targetCatalogQuery,
    expectedNavigationType: input.navigationType,
    phase: "awaiting-start",
    transitionId: null,
    source: input.source,
  };
  let next = supersedeOwner(state, replacement);
  const effects: NavigationEffect[] = [{ type: "clear-recovery-watch" }];

  if (
    next.search.mode === "deferred" ||
    next.search.mode === "replaying"
  ) {
    next = {
      ...next,
      search: {
        ...next.search,
        mode: "debouncing",
        scheduledRevision: next.search.revision,
      },
    };
    effects.push({
      type: "schedule-search-debounce",
      revision: next.search.revision,
    });
  }

  const navigation: ProgrammaticNavigation | undefined =
    input.source === "programmatic" && input.navigationType !== "any"
      ? {
          navigationType: input.navigationType,
          href: input.href,
          ownerSeq: seq,
        }
      : undefined;

  return { state: next, effects, navigation };
}

export function confirmNativeStart(
  state: CatalogNavigationState,
  ownerSeq: number
): NavigationUpdate {
  const owner = state.owner;
  if (
    owner === null ||
    owner.seq !== ownerSeq ||
    owner.kind !== "external" ||
    owner.phase !== "awaiting-start"
  ) {
    return { state, effects: [] };
  }

  const startedOwner: NavigationOwner = {
    ...owner,
    phase: "started",
    transitionId: null,
  };
  let search = state.search;
  const effects: NavigationEffect[] = [];
  if (search.mode === "debouncing") {
    search = { ...search, mode: "deferred", scheduledRevision: null };
    effects.push({ type: "clear-search-timer" });
  } else if (search.mode === "replaying") {
    search = { ...search, mode: "deferred", scheduledRevision: null };
  }
  effects.push({
    type: "schedule-recovery-watch",
    ownerSeq: owner.seq,
    source: owner.source,
  });

  let next: CatalogNavigationState = {
    ...state,
    owner: startedOwner,
    search,
    derivedSearch: null,
    recoveryHint: { ownerSeq: owner.seq, source: owner.source },
  };
  if (state.derivedSearch !== null) {
    next = addStaleFingerprint(next, fingerprintForDerived(state.derivedSearch));
  }
  return { state: next, effects };
}

export function applyRouterTransitionStart(
  state: CatalogNavigationState,
  input: {
    readonly url: URL;
    readonly navigationType: RouterTransitionType;
    readonly event: TransitionStartMeta | null;
    readonly getCatalogQuery: (url: URL) => string;
  }
): NavigationUpdate {
  const transitionId = input.event?.id ?? null;
  let next = state;
  if (transitionId !== null) {
    if (next.seenTransitionIds.includes(transitionId)) {
      return { state, effects: [] };
    }
    next = addSeenTransitionId(next, transitionId);
  }

  if (input.navigationType === "traverse") {
    return { state: next, effects: [] };
  }

  const owner = next.owner;
  if (
    owner !== null &&
    owner.phase === "awaiting-start" &&
    ownerMatchesTransition(owner, input.url, input.navigationType)
  ) {
    const startedOwner: NavigationOwner = {
      ...owner,
      phase: "started",
      transitionId: transitionId ?? owner.transitionId,
    };
    let updated: CatalogNavigationState = {
      ...next,
      owner: startedOwner,
    };
    const effects: NavigationEffect[] = [];

    if (owner.kind === "external") {
      if (next.derivedSearch !== null) {
        updated = addStaleFingerprint(
          updated,
          fingerprintForDerived(next.derivedSearch)
        );
      }
      updated = {
        ...updated,
        derivedSearch: null,
        recoveryHint: { ownerSeq: owner.seq, source: owner.source },
      };
      if (updated.search.mode === "debouncing") {
        updated = {
          ...updated,
          search: {
            ...updated.search,
            mode: "deferred",
            scheduledRevision: null,
          },
        };
        effects.push({ type: "clear-search-timer" });
      } else if (updated.search.mode === "replaying") {
        updated = {
          ...updated,
          search: {
            ...updated.search,
            mode: "deferred",
            scheduledRevision: null,
          },
        };
      }
      effects.push({
        type: "schedule-recovery-watch",
        ownerSeq: owner.seq,
        source: owner.source,
      });
    }

    return { state: updated, effects };
  }

  const derived = next.derivedSearch;
  if (
    derived !== null &&
    derived.phase === "awaiting-start" &&
    derivedMatchesTransition(derived, input.url, input.navigationType)
  ) {
    return {
      state: {
        ...next,
        derivedSearch: {
          ...derived,
          phase: "started",
          transitionId: transitionId ?? derived.transitionId,
        },
      },
      effects: [],
    };
  }

  if (
    owner !== null &&
    owner.phase !== "settled" &&
    owner.phase !== "awaiting-start" &&
    ownerMatchesTransition(owner, input.url, input.navigationType)
  ) {
    return { state: next, effects: [] };
  }

  if (
    derived !== null &&
    derived.phase !== "settled" &&
    derived.phase !== "awaiting-start" &&
    derivedMatchesTransition(derived, input.url, input.navigationType)
  ) {
    return { state: next, effects: [] };
  }

  const query =
    input.url.pathname === "/products" ? input.getCatalogQuery(input.url) : null;
  next = addStaleFingerprint(next, {
    transitionId,
    destinationKey: destinationKeyFromHref(input.url.href),
    query,
    ownerSeq: owner?.seq ?? null,
  });
  return { state: next, effects: [] };
}

export function applyPopState(
  state: CatalogNavigationState,
  input: {
    readonly href: string;
    readonly query: string;
    readonly draft: string;
  }
): NavigationUpdate {
  const seq = nextOwnerSeq(state);
  const queryMatchesCommitted = input.query === state.committedServerQuery;
  const replacement: NavigationOwner = {
    seq,
    kind: "external",
    href: input.href,
    destination: null,
    baseCatalogQuery: input.query,
    expectedNavigationType: "any",
    phase: queryMatchesCommitted ? "settled" : "awaiting-commit",
    transitionId: null,
    source: "history",
  };
  let next = supersedeOwner(state, replacement);
  const revision = next.nextSearchRevision + 1;
  next = {
    ...next,
    nextSearchRevision: revision,
    search: {
      draft: input.draft,
      revision,
      mode: "idle",
      scheduledRevision: null,
    },
    recoveryHint: null,
  };
  const effects: NavigationEffect[] = [
    { type: "clear-search-timer" },
    { type: "clear-recovery-watch" },
  ];
  if (!queryMatchesCommitted) {
    effects.push({
      type: "schedule-recovery-watch",
      ownerSeq: seq,
      source: "history",
    });
  }
  return { state: next, effects };
}

export function beginRecoveryNavigation(
  state: CatalogNavigationState,
  input: {
    readonly ownerSeq: number;
    readonly href: string;
    readonly query: string;
    readonly draft: string;
  }
): NavigationUpdate | null {
  const owner = state.owner;
  if (
    owner === null ||
    owner.seq !== input.ownerSeq ||
    owner.kind !== "external" ||
    (owner.phase !== "started" && owner.phase !== "awaiting-commit")
  ) {
    return null;
  }

  const seq = nextOwnerSeq(state);
  const replacement: NavigationOwner = {
    seq,
    kind: "local",
    origin: "recovery",
    href: input.href,
    baseCatalogQuery: input.query,
    expectedNavigationType: "replace",
    phase: "awaiting-start",
    transitionId: null,
  };
  let next = supersedeOwner(state, replacement);
  next = {
    ...next,
    search: {
      draft: input.draft,
      revision: next.search.revision,
      mode: "idle",
      scheduledRevision: null,
    },
  };
  return {
    state: next,
    effects: [
      { type: "clear-search-timer" },
      { type: "clear-recovery-watch" },
    ],
    navigation: {
      navigationType: "replace",
      href: input.href,
      ownerSeq: seq,
    },
  };
}

export function applyServerCommit(
  state: CatalogNavigationState,
  input: {
    readonly serverQuery: string;
    readonly serverSearch: string;
    readonly desiredQuery: string;
    readonly desiredHref: string;
    readonly draftSearch: string;
    readonly browserQuery: string | null;
  }
): ServerCommitUpdate {
  if (input.serverQuery === input.desiredQuery) {
    const alreadySettled =
      state.committedServerQuery === input.serverQuery &&
      (state.owner === null || state.owner.phase === "settled") &&
      state.search.mode === "idle" &&
      state.correction === null &&
      state.recoveryHint === null;
    if (alreadySettled) {
      return {
        state,
        effects: [],
        outcome: "ignored-repeat",
        applyServerBase: false,
        settledFinal: true,
        correctionHref: null,
      };
    }

    const owner =
      state.owner === null
        ? null
        : ({ ...state.owner, phase: "settled" } as NavigationOwner);
    const hadUrgentTimer =
      state.search.mode === "debouncing" || state.search.mode === "replaying";
    const effects: NavigationEffect[] = [
      { type: "clear-search-timer" },
      { type: "clear-recovery-watch" },
    ];
    if (!hadUrgentTimer) {
      effects.splice(0, 1);
    }
    return {
      state: {
        ...state,
        owner,
        search: {
          ...state.search,
          mode: "idle",
          scheduledRevision: null,
        },
        derivedSearch: null,
        correction: null,
        recoveryHint: null,
        committedServerQuery: input.serverQuery,
        committedHref: input.desiredHref,
      },
      effects,
      outcome: "accepted-final",
      applyServerBase: true,
      settledFinal: true,
      correctionHref: null,
    };
  }

  const owner = state.owner;
  const ownerBase = owner?.baseCatalogQuery ?? null;
  const canAcceptBase =
    owner !== null &&
    (owner.phase === "started" || owner.phase === "awaiting-commit") &&
    ownerBase !== null &&
    input.serverQuery === ownerBase;

  if (canAcceptBase) {
    const replaySearch = input.draftSearch !== input.serverSearch;
    const settledOwner: NavigationOwner = {
      ...owner,
      phase: "settled",
    };
    const effects: NavigationEffect[] = [
      { type: "clear-search-timer" },
      { type: "clear-recovery-watch" },
    ];
    let search = state.search;
    if (replaySearch) {
      search = {
        ...state.search,
        mode: "debouncing",
        scheduledRevision: state.search.revision,
      };
      effects.push({
        type: "schedule-search-debounce",
        revision: state.search.revision,
      });
    } else {
      search = {
        ...state.search,
        mode: "idle",
        scheduledRevision: null,
      };
    }

    return {
      state: {
        ...state,
        owner: settledOwner,
        search,
        derivedSearch: null,
        correction: null,
        recoveryHint: null,
        committedServerQuery: input.serverQuery,
        committedHref: owner.href,
      },
      effects,
      outcome: "accepted-base",
      applyServerBase: true,
      settledFinal: false,
      correctionHref: null,
    };
  }

  const ownerIsAuthoritativeLocal =
    owner !== null &&
    (owner.kind === "local" ||
      (owner.kind === "external" && owner.source === "history") ||
      (owner.kind === "external" &&
        owner.phase === "settled" &&
        state.search.mode !== "idle"));

  const browserCommittedStale =
    input.browserQuery !== null && input.browserQuery === input.serverQuery;

  if (!ownerIsAuthoritativeLocal || !browserCommittedStale) {
    return {
      state,
      effects: [],
      outcome: "rejected",
      applyServerBase: false,
      settledFinal: false,
      correctionHref: null,
    };
  }

  const desiredSeq = owner.seq;
  if (
    state.correction !== null &&
    state.correction.desiredSeq === desiredSeq &&
    state.correction.desiredHref === input.desiredHref &&
    state.correction.attemptedAgainstQuery === input.serverQuery
  ) {
    return {
      state,
      effects: [],
      outcome: "rejected",
      applyServerBase: false,
      settledFinal: false,
      correctionHref: null,
    };
  }

  const correction: CorrectionState = {
    desiredSeq,
    desiredHref: input.desiredHref,
    attemptedAgainstQuery: input.serverQuery,
  };
  return {
    state: {
      ...state,
      correction,
    },
    effects: [],
    outcome: "rejected-corrected",
    applyServerBase: false,
    settledFinal: false,
    correctionHref: input.desiredHref,
  };
}

export function acknowledgeDesiredServerMatch(
  state: CatalogNavigationState,
  serverQuery: string,
  desiredQuery: string
): CatalogNavigationState {
  if (
    state.correction !== null &&
    serverQuery === desiredQuery
  ) {
    return { ...state, correction: null };
  }
  return state;
}

export function acknowledgeClientDesiredMatch(
  state: CatalogNavigationState,
  browserQuery: string | null,
  desiredQuery: string
): CatalogNavigationState {
  if (
    state.correction !== null &&
    browserQuery !== null &&
    browserQuery === desiredQuery
  ) {
    return { ...state, correction: null };
  }
  return state;
}

export function dismissRecoveryHint(
  state: CatalogNavigationState,
  ownerSeq: number
): CatalogNavigationState {
  if (
    state.recoveryHint === null ||
    state.recoveryHint.ownerSeq !== ownerSeq
  ) {
    return state;
  }
  return { ...state, recoveryHint: null };
}

export function isExternalNavigationStarted(
  state: CatalogNavigationState
): boolean {
  return (
    state.owner !== null &&
    state.owner.kind === "external" &&
    (state.owner.phase === "started" ||
      state.owner.phase === "awaiting-commit")
  );
}
