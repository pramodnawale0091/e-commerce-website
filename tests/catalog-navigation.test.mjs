import assert from "node:assert/strict";
import test from "node:test";
import {
  PROGRAMMATIC_CATALOG_INTENT_EVENT,
  publishProgrammaticCatalogIntent,
  subscribeToProgrammaticCatalogIntents,
} from "../lib/navigation/router-transition-bus.ts";
import {
  MAX_SEEN_TRANSITION_IDS,
  MAX_STALE_FINGERPRINTS,
  acknowledgeClientDesiredMatch,
  applyPopState,
  applyRouterTransitionStart,
  applySearchDebounceFired,
  applySearchTyping,
  applyServerCommit,
  beginExternalIntent,
  beginLocalNavigation,
  beginRecoveryNavigation,
  buildCatalogHref,
  clearSearchOverlay,
  confirmNativeStart,
  createCatalogNavigationState,
  destinationMatchesUrl,
  dismissRecoveryHint,
  isExternalNavigationStarted,
  navigationDestinationFromUrl,
  navigationUrlsMatch,
  settleSearchWithoutNavigation,
  shouldSyncSearchDraft,
} from "../lib/navigation/catalog-navigation-state.ts";

const ORIGIN = "https://shop.test";
const CATALOG_KEYS = [
  "q",
  "category",
  "brand",
  "minPrice",
  "maxPrice",
  "minRating",
  "inStock",
  "sort",
  "page",
];

function url(pathnameAndSearch, hash = "") {
  return new URL(`${ORIGIN}${pathnameAndSearch}${hash}`);
}

function destination(pathnameAndSearch, hash = "") {
  return navigationDestinationFromUrl(url(pathnameAndSearch, hash));
}

function catalogQuery(pathnameAndSearch) {
  const params = new URL(`${ORIGIN}${pathnameAndSearch}`).searchParams;
  params.delete("coupon");
  params.sort();
  return params.toString();
}

function transitionEvent(id, overrides = {}) {
  return {
    id,
    timestamp: 1_700_000_000_000,
    fromRoutes: ["/products"],
    prefetchIntent: null,
    ...overrides,
  };
}

function startTransition(
  state,
  pathnameAndSearch,
  {
    id = "transition-default",
    type = "push",
    event = undefined,
    hash = "",
  } = {}
) {
  return applyRouterTransitionStart(state, {
    url: url(pathnameAndSearch, hash),
    navigationType: type,
    event: event === undefined ? transitionEvent(id) : event,
    getCatalogQuery: (target) => {
      const params = new URLSearchParams(target.searchParams);
      params.delete("coupon");
      params.sort();
      return params.toString();
    },
  });
}

function externalIntent(
  state,
  pathnameAndSearch,
  {
    source = "anchor",
    navigationType = "push",
    targetCatalogQuery = undefined,
    hash = "",
  } = {}
) {
  const parsed = url(pathnameAndSearch, hash);
  const query =
    targetCatalogQuery === undefined
      ? parsed.pathname === "/products"
        ? catalogQuery(pathnameAndSearch)
        : null
      : targetCatalogQuery;
  return beginExternalIntent(state, {
    href: parsed.href,
    destination: navigationDestinationFromUrl(parsed),
    targetCatalogQuery: query,
    source,
    navigationType,
  });
}

function localMove(
  state,
  query,
  {
    origin = "filter",
    type = "push",
    searchAction = "preserve",
    draft = undefined,
    path = `/products${query ? `?${query}` : ""}`,
  } = {}
) {
  return beginLocalNavigation(state, {
    origin,
    href: path,
    query,
    navigationType: type,
    searchAction,
    draft,
  });
}

function querySearch(query) {
  return new URLSearchParams(query).get("q") ?? "";
}

function applyDraftToBase(baseQuery, draft, overlayActive) {
  const baseSearch = querySearch(baseQuery);
  if (!overlayActive || draft === baseSearch) {
    return { desiredQuery: baseQuery, draftSearch: baseSearch };
  }
  const params = new URLSearchParams(baseQuery);
  if (draft === "") params.delete("q");
  else params.set("q", draft);
  params.delete("page");
  params.sort();
  return { desiredQuery: params.toString(), draftSearch: draft };
}

/**
 * Mirror the component's server-commit reconciliation input so reducer tests
 * exercise the same desired-query computation as the integration.
 */
function reconcile(
  state,
  serverQuery,
  {
    optimisticQuery,
    draft = state.search.draft,
    browserQuery = serverQuery,
    desiredHref,
  } = {}
) {
  const optimisticBase =
    optimisticQuery ?? state.committedServerQuery;
  const owner = state.owner;
  let base = optimisticBase;
  if (
    owner !== null &&
    owner.kind === "external" &&
    owner.phase !== "settled" &&
    owner.baseCatalogQuery !== null
  ) {
    base = owner.baseCatalogQuery;
  }
  const { desiredQuery, draftSearch } = applyDraftToBase(
    base,
    draft,
    state.search.mode !== "idle"
  );
  return applyServerCommit(state, {
    serverQuery,
    serverSearch: querySearch(serverQuery),
    desiredQuery,
    desiredHref:
      desiredHref ??
      `/products${desiredQuery ? `?${desiredQuery}` : ""}`,
    draftSearch,
    browserQuery,
  });
}

function assertInvariants(state) {
  assert.ok(state.seenTransitionIds.length <= MAX_SEEN_TRANSITION_IDS);
  assert.ok(state.staleFingerprints.length <= MAX_STALE_FINGERPRINTS);
  assert.equal(
    new Set(state.seenTransitionIds).size,
    state.seenTransitionIds.length
  );
  assert.ok(
    state.search.scheduledRevision === null ||
      state.search.scheduledRevision === state.search.revision
  );
  if (state.search.mode !== "debouncing") {
    assert.equal(state.search.scheduledRevision, null);
  }
  if (state.owner !== null) {
    assert.ok(state.owner.seq <= state.nextOwnerSeq);
    assert.ok(state.owner.href.length > 0);
    assert.ok(
      ["awaiting-start", "started", "awaiting-commit", "settled"].includes(
        state.owner.phase
      )
    );
    if (state.owner.kind === "local") {
      assert.ok(
        [
          "filter",
          "pagination",
          "sort",
          "clear-search",
          "clear-all",
          "recovery",
          "search-debounce",
          "history",
          "canonical",
        ].includes(state.owner.origin)
      );
    } else {
      assert.ok(
        ["anchor", "native", "programmatic", "history"].includes(
          state.owner.source
        )
      );
    }
  }
}

test("url matching and catalog href helpers preserve semantics", () => {
  const target = destination("/products?category=audio&coupon=SAVE#top");
  assert.equal(
    destinationMatchesUrl(
      target,
      url("/products?coupon=SAVE&category=audio#other")
    ),
    true
  );
  assert.equal(
    destinationMatchesUrl(target, url("/products?category=audio#other")),
    false
  );
  assert.equal(
    destinationMatchesUrl(
      target,
      url("/products?category=audio&coupon=SAVE&extra=1")
    ),
    false
  );
  assert.equal(
    navigationUrlsMatch(
      url("/products?q=a&q=b#one"),
      url("/products?q=a&q=b#two")
    ),
    true
  );
  assert.equal(
    navigationUrlsMatch(
      url("/products?q=a&coupon=SAVE"),
      url("/products?q=a")
    ),
    false
  );

  const href = buildCatalogHref(
    "https://shop.test/products?q=old&category=audio&coupon=SAVE&tag=a&tag=b#reviews",
    "/products",
    "q=new&brand=Acme&page=2",
    CATALOG_KEYS
  );
  assert.equal(
    href,
    "/products?coupon=SAVE&tag=a&tag=b&q=new&brand=Acme&page=2#reviews"
  );
  const parsed = new URL(href, ORIGIN);
  assert.equal(parsed.hash, "#reviews");
  assert.equal(parsed.searchParams.get("coupon"), "SAVE");
  assert.deepEqual(parsed.searchParams.getAll("tag"), ["a", "b"]);
  assert.equal(parsed.searchParams.has("category"), false);
  assert.equal(parsed.searchParams.get("q"), "new");

  const base = {
    draft: "speaker",
    previousOptimisticSearch: "speaker",
    serverSearch: "audio",
  };
  assert.equal(
    shouldSyncSearchDraft({
      ...base,
      hasPendingSearchTimer: false,
      hasDeferredSearch: false,
    }),
    true
  );
  assert.equal(
    shouldSyncSearchDraft({
      ...base,
      hasPendingSearchTimer: true,
      hasDeferredSearch: false,
    }),
    false
  );
  assert.equal(
    shouldSyncSearchDraft({
      ...base,
      hasPendingSearchTimer: false,
      hasDeferredSearch: true,
    }),
    false
  );
  assert.equal(
    shouldSyncSearchDraft({
      ...base,
      draft: "typed after response",
      hasPendingSearchTimer: false,
      hasDeferredSearch: false,
    }),
    false
  );
  assert.equal(
    shouldSyncSearchDraft({
      ...base,
      draft: "audio",
      serverSearch: "audio",
      hasPendingSearchTimer: false,
      hasDeferredSearch: false,
    }),
    false
  );
});

test("search typing is an independent overlay and transition starts never create owners", () => {
  let state = createCatalogNavigationState("", "", "");
  const first = localMove(state, "brand=Acme", { origin: "filter" });
  state = first.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "awaiting-start");

  const typed = applySearchTyping(state, "speaker");
  state = typed.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.search.draft, "speaker");
  assert.equal(state.search.revision, 1);
  assert.equal(state.search.mode, "debouncing");
  assert.equal(state.search.scheduledRevision, 1);
  assert.deepEqual(typed.effects, [
    { type: "clear-search-timer" },
    { type: "schedule-search-debounce", revision: 1 },
  ]);

  const typedAgain = applySearchTyping(state, "speakers");
  state = typedAgain.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.search.revision, 2);
  assert.deepEqual(typedAgain.effects, [
    { type: "clear-search-timer" },
    { type: "schedule-search-debounce", revision: 2 },
  ]);

  // An unrelated transition start cannot create or replace an owner.
  const stray = startTransition(state, "/products?category=audio", {
    id: "stray-start",
  });
  state = stray.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.equal(state.search.draft, "speakers");
  assert.equal(state.staleFingerprints.length, 1);
  assertInvariants(state);
});

test("same destination abandoned intents cannot own, and stale commits correct once", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  const second = externalIntent(state, "/products?category=audio");
  state = second.state;
  assert.equal(state.owner?.seq, 2);

  const filter = localMove(state, "brand=Acme", { origin: "filter" });
  state = filter.state;
  assert.equal(state.owner?.seq, 3);
  assert.equal(state.owner?.kind, "local");

  const firstStart = startTransition(state, "/products?category=audio", {
    id: "abandoned-1",
  });
  state = firstStart.state;
  const secondStart = startTransition(state, "/products?category=audio", {
    id: "abandoned-2",
  });
  state = secondStart.state;

  assert.equal(state.owner?.seq, 3);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.equal(state.seenTransitionIds.length, 2);
  assert.equal(state.staleFingerprints.length, 2);
  assertInvariants(state);

  const filterStart = startTransition(state, "/products?brand=Acme", {
    id: "filter-start",
  });
  state = filterStart.state;
  const filterCommit = reconcile(filterStart.state, "brand=Acme", {
    optimisticQuery: "brand=Acme",
  });
  assert.equal(filterCommit.outcome, "accepted-final");
  state = filterCommit.state;
  assert.equal(state.owner?.phase, "settled");

  const staleCommit = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(staleCommit.outcome, "rejected-corrected");
  assert.equal(staleCommit.correctionHref, "/products?brand=Acme");
  state = staleCommit.state;

  const repeatedStale = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(repeatedStale.outcome, "rejected");
  assert.equal(repeatedStale.correctionHref, null);
  assert.equal(repeatedStale.state, state);
  assert.equal(state.owner?.seq, 3);
  assert.equal(state.search.draft, "");
  assertInvariants(state);
});

test("new legitimate navigation to a stale destination URL takes ownership cleanly", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  const filter = localMove(state, "brand=Acme", { origin: "filter" });
  state = filter.state;

  const staleStart = startTransition(state, "/products?category=audio", {
    id: "old-b",
  });
  state = staleStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");

  const newIntent = externalIntent(state, "/products?category=audio");
  state = newIntent.state;
  assert.equal(state.owner?.seq, 3);
  assert.equal(state.owner?.kind, "external");
  assert.equal(state.owner?.phase, "awaiting-start");

  const newStart = startTransition(state, "/products?category=audio", {
    id: "new-b",
  });
  state = newStart.state;
  assert.equal(state.owner?.seq, 3);
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "new-b");
  assert.equal(state.recoveryHint?.ownerSeq, 3);
  assert.notEqual(state.owner?.transitionId, "old-b");

  const commit = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(commit.outcome, "accepted-final");
  assert.equal(commit.state.owner?.seq, 3);
  assert.equal(commit.state.owner?.phase, "settled");
  assertInvariants(commit.state);
});

test("older delayed external cannot overwrite a newer filter or loop corrections", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  const bStart = startTransition(state, "/products?category=audio", {
    id: "b-start",
  });
  state = bStart.state;
  assert.equal(state.owner?.phase, "started");

  const filter = localMove(state, "brand=Acme", { origin: "filter" });
  state = filter.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.ok(state.staleFingerprints.some((entry) => entry.ownerSeq === 1));

  const filterStart = startTransition(state, "/products?brand=Acme", {
    id: "filter-start",
  });
  state = filterStart.state;
  const lateExternalStart = startTransition(
    filterStart.state,
    "/products?category=audio",
    { id: "b-late-start" }
  );
  state = lateExternalStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "started");

  const staleCommit = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(staleCommit.outcome, "rejected-corrected");
  assert.equal(staleCommit.correctionHref, "/products?brand=Acme");
  state = staleCommit.state;

  const repeat = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(repeat.outcome, "rejected");
  assert.equal(repeat.correctionHref, null);
  assert.equal(repeat.state, state);
  assertInvariants(state);
});

test("clear-search and clear-all preserve cleared drafts and reject older external state", () => {
  // Clear search
  let state = createCatalogNavigationState(
    "category=audio&q=speaker",
    "/products?category=audio&q=speaker",
    "speaker"
  );
  state = externalIntent(
    state,
    "/products?category=audio&q=old"
  ).state;
  state = startTransition(
    state,
    "/products?category=audio&q=old",
    { id: "b-search-start" }
  ).state;
  const cleared = localMove(state, "category=audio", {
    origin: "clear-search",
    searchAction: "clear",
    path: "/products?category=audio",
  });
  state = cleared.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.origin, "clear-search");
  assert.equal(state.search.draft, "");
  assert.equal(state.search.mode, "idle");
  assert.equal(state.search.scheduledRevision, null);
  assert.ok(cleared.effects.some((effect) => effect.type === "clear-search-timer"));

  const delayedSearchStart = startTransition(
    state,
    "/products?category=audio&q=old",
    { id: "b-search-late" }
  );
  state = delayedSearchStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.search.draft, "");

  const staleSearchCommit = reconcile(
    state,
    "category=audio&q=old",
    {
      optimisticQuery: "category=audio",
      browserQuery: "category=audio&q=old",
      draft: "",
    }
  );
  assert.equal(staleSearchCommit.outcome, "rejected-corrected");
  assert.equal(
    staleSearchCommit.correctionHref,
    "/products?category=audio"
  );
  state = staleSearchCommit.state;
  assert.equal(state.search.draft, "");
  assert.equal(state.search.mode, "idle");
  assertInvariants(state);

  // Clear all
  state = createCatalogNavigationState(
    "category=audio&q=speaker",
    "/products?category=audio&q=speaker",
    "speaker"
  );
  state = externalIntent(
    state,
    "/products?category=audio&q=old&brand=Old"
  ).state;
  state = startTransition(
    state,
    "/products?category=audio&q=old&brand=Old",
    { id: "b-all-start" }
  ).state;
  const clearedAll = localMove(state, "", {
    origin: "clear-all",
    searchAction: "clear",
    path: "/products",
  });
  state = clearedAll.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.origin, "clear-all");
  assert.equal(state.search.draft, "");
  assert.equal(state.search.mode, "idle");

  const delayedAllStart = startTransition(
    state,
    "/products?category=audio&q=old&brand=Old",
    { id: "b-all-late" }
  );
  state = delayedAllStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");

  const staleAllCommit = reconcile(
    state,
    "category=audio&q=old&brand=Old",
    {
      optimisticQuery: "",
      browserQuery: "category=audio&q=old&brand=Old",
      draft: "",
    }
  );
  assert.equal(staleAllCommit.outcome, "rejected-corrected");
  assert.equal(staleAllCommit.correctionHref, "/products");
  state = staleAllCommit.state;
  assert.equal(state.search.draft, "");
  assert.equal(state.search.mode, "idle");
  assertInvariants(state);
});

test("popstate owns history traversal and ignores delayed pushes and traverse starts", () => {
  let state = createCatalogNavigationState();
  const filter = localMove(state, "brand=Acme", { origin: "filter" });
  state = startTransition(filter.state, "/products?brand=Acme", {
    id: "d-start",
  }).state;
  state = reconcile(state, "brand=Acme", {
    optimisticQuery: "brand=Acme",
  }).state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.phase, "settled");

  const pop = applyPopState(state, {
    href: `${ORIGIN}/products?category=books`,
    query: "category=books",
    draft: "",
  });
  state = pop.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "external");
  assert.equal(state.owner?.source, "history");
  assert.equal(state.owner?.phase, "awaiting-commit");
  assert.equal(state.owner?.baseCatalogQuery, "category=books");
  assert.ok(isExternalNavigationStarted(state));
  assert.ok(pop.effects.some((effect) => effect.type === "schedule-recovery-watch"));
  assertInvariants(state);

  const delayedPush = startTransition(
    state,
    "/products?brand=Acme",
    { id: "old-push" }
  );
  state = delayedPush.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.source, "history");
  assert.equal(state.owner?.phase, "awaiting-commit");

  const traverse = startTransition(
    state,
    "/products?category=books",
    { id: "traverse-1", type: "traverse" }
  );
  state = traverse.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.source, "history");
  assert.equal(state.owner?.phase, "awaiting-commit");
  assert.deepEqual(traverse.effects, []);
  assert.equal(state.owner?.transitionId, null);

  const staleCommit = reconcile(state, "brand=Acme", {
    optimisticQuery: "category=books",
    browserQuery: "brand=Acme",
  });
  assert.equal(staleCommit.outcome, "rejected-corrected");
  assert.equal(
    staleCommit.correctionHref,
    "/products?category=books"
  );
  state = staleCommit.state;

  const historyCommit = reconcile(state, "category=books", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=books",
  });
  assert.equal(historyCommit.outcome, "accepted-final");
  assert.equal(historyCommit.state.owner?.phase, "settled");
  assert.equal(historyCommit.state.owner?.seq, 2);
  assert.equal(historyCommit.state.committedServerQuery, "category=books");

  // Same-query popstate settles immediately with no recovery watch.
  const popMatches = applyPopState(historyCommit.state, {
    href: `${ORIGIN}/products?category=books#reviews`,
    query: "category=books",
    draft: "",
  });
  assert.equal(popMatches.state.owner?.phase, "settled");
  assert.equal(
    popMatches.effects.some(
      (effect) => effect.type === "schedule-recovery-watch"
    ),
    false
  );
  assertInvariants(popMatches.state);
});

test("duplicate transition IDs are idempotent before and after reconciliation, including null metadata", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  const started = startTransition(state, "/products?category=audio", {
    id: "dup-id",
  });
  state = started.state;
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "dup-id");

  const duplicateBefore = startTransition(state, "/products?category=audio", {
    id: "dup-id",
  });
  assert.equal(duplicateBefore.state, state);
  assert.deepEqual(duplicateBefore.effects, []);
  state = duplicateBefore.state;

  const committed = reconcile(state, "category=audio");
  assert.equal(committed.outcome, "accepted-final");
  state = committed.state;
  const seenBefore = [...state.seenTransitionIds];
  assert.ok(seenBefore.includes("dup-id"));

  const duplicateAfter = startTransition(state, "/products?category=audio", {
    id: "dup-id",
  });
  assert.equal(duplicateAfter.state, state);
  assert.deepEqual(duplicateAfter.effects, []);
  assert.equal(duplicateAfter.navigation, undefined);
  assert.equal(state.owner?.phase, "settled");

  // Metadata unavailable: no ID ring dedup, but ownership still cannot change.
  let nullState = createCatalogNavigationState();
  nullState = externalIntent(nullState, "/products?category=video").state;
  const nullStart = startTransition(nullState, "/products?category=video", {
    event: null,
  });
  nullState = nullStart.state;
  assert.equal(nullState.owner?.phase, "started");
  assert.equal(nullState.owner?.transitionId, null);
  const nullDuplicateBefore = startTransition(
    nullState,
    "/products?category=video",
    { event: null }
  );
  assert.equal(nullDuplicateBefore.state, nullState);
  assert.deepEqual(nullDuplicateBefore.effects, []);

  const nullCommit = reconcile(nullState, "category=video");
  assert.equal(nullCommit.outcome, "accepted-final");
  nullState = nullCommit.state;
  const nullDuplicateAfter = startTransition(
    nullState,
    "/products?category=video",
    { event: null }
  );
  assert.equal(nullDuplicateAfter.state.owner?.phase, "settled");
  assert.equal(nullDuplicateAfter.state.owner?.seq, 1);
  assert.equal(nullDuplicateAfter.navigation, undefined);
  assert.equal(
    nullDuplicateAfter.state.staleFingerprints.length,
    1
  );
  const repeatedNullAfter = startTransition(
    nullDuplicateAfter.state,
    "/products?category=video",
    { event: null }
  );
  assert.equal(repeatedNullAfter.state, nullDuplicateAfter.state);
  assertInvariants(nullDuplicateAfter.state);
});

test("overlapping external transitions keep only the latest owner across orderings", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  const second = externalIntent(state, "/products?category=video");
  state = second.state;
  assert.equal(state.owner?.seq, 2);

  const lateBStart = startTransition(state, "/products?category=audio", {
    id: "b-start",
  });
  state = lateBStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.equal(state.owner?.destination?.pathname, "/products");

  const staleBCommitBeforeC = reconcile(state, "category=audio", {
    optimisticQuery: "",
    browserQuery: "category=audio",
  });
  assert.equal(staleBCommitBeforeC.outcome, "rejected");
  assert.equal(staleBCommitBeforeC.correctionHref, null);
  assert.equal(staleBCommitBeforeC.state.owner?.seq, 2);
  state = staleBCommitBeforeC.state;

  const cStart = startTransition(state, "/products?category=video", {
    id: "c-start",
  });
  state = cStart.state;
  assert.equal(state.owner?.phase, "started");

  const staleBCommitAfterC = reconcile(state, "category=audio", {
    optimisticQuery: "",
    browserQuery: "category=audio",
  });
  assert.equal(staleBCommitAfterC.outcome, "rejected");
  assert.equal(staleBCommitAfterC.state.owner?.seq, 2);

  const cCommit = reconcile(state, "category=video", {
    optimisticQuery: "",
    browserQuery: "category=video",
  });
  assert.equal(cCommit.outcome, "accepted-final");
  state = cCommit.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.phase, "settled");

  const local = localMove(state, "brand=Acme", { origin: "filter" });
  state = local.state;
  const staleBCommitAfterLocal = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(staleBCommitAfterLocal.outcome, "rejected-corrected");
  assert.equal(
    staleBCommitAfterLocal.correctionHref,
    "/products?brand=Acme"
  );
  state = staleBCommitAfterLocal.state;

  // Reverse ordering: C starts before B's stale start arrives.
  let reverse = createCatalogNavigationState();
  reverse = externalIntent(reverse, "/products?category=audio").state;
  reverse = externalIntent(reverse, "/products?category=video").state;
  reverse = startTransition(reverse, "/products?category=video", {
    id: "reverse-c-start",
  }).state;
  reverse = startTransition(reverse, "/products?category=audio", {
    id: "reverse-b-start",
  }).state;
  assert.equal(reverse.owner?.seq, 2);
  assert.equal(reverse.owner?.phase, "started");
  assert.equal(reverse.owner?.transitionId, "reverse-c-start");
  assertInvariants(reverse);
  assertInvariants(state);
});

test("delayed search start-before-debounce commits base then replays only the newest draft once", () => {
  let state = createCatalogNavigationState();
  const typed = applySearchTyping(state, "speaker");
  state = typed.state;
  assert.equal(state.search.revision, 1);

  const intent = externalIntent(state, "/products?category=audio");
  state = intent.state;
  assert.equal(state.search.mode, "debouncing");
  assert.deepEqual(intent.effects, [{ type: "clear-recovery-watch" }]);

  const started = startTransition(state, "/products?category=audio", {
    id: "b-start",
  });
  state = started.state;
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.search.mode, "deferred");
  assert.equal(state.search.scheduledRevision, null);
  assert.ok(started.effects.some((effect) => effect.type === "clear-search-timer"));
  assert.ok(
    started.effects.some(
      (effect) => effect.type === "schedule-recovery-watch"
    )
  );

  const baseCommit = reconcile(state, "category=audio", {
    optimisticQuery: "",
    draft: "speaker",
  });
  assert.equal(baseCommit.outcome, "accepted-base");
  assert.equal(baseCommit.state.owner?.phase, "settled");
  assert.equal(baseCommit.state.search.mode, "debouncing");
  assert.equal(baseCommit.state.search.revision, 1);
  assert.equal(
    baseCommit.effects.filter(
      (effect) => effect.type === "schedule-search-debounce"
    ).length,
    1
  );
  state = baseCommit.state;

  // Typing again before the replay fires must supersede the old draft.
  const retyped = applySearchTyping(state, "speakers");
  state = retyped.state;
  assert.equal(state.search.revision, 2);

  const staleReplay = applySearchDebounceFired(state, {
    revision: 1,
    href: "/products?category=audio&q=speaker",
    query: "category=audio&q=speaker",
    navigationNeeded: true,
  });
  assert.equal(staleReplay.state, state);
  assert.equal(staleReplay.navigation, undefined);

  const replay = applySearchDebounceFired(state, {
    revision: 2,
    href: "/products?category=audio&q=speakers",
    query: "category=audio&q=speakers",
    navigationNeeded: true,
  });
  assert.equal(
    replay.navigation?.href,
    "/products?category=audio&q=speakers"
  );
  assert.equal(replay.navigation?.navigationType, "push");
  assert.equal(replay.state.owner?.seq, 2);
  assert.equal(replay.state.owner?.kind, "local");
  assert.equal(replay.state.owner?.origin, "search-debounce");
  assert.equal(replay.state.owner?.baseCatalogQuery, "category=audio&q=speakers");
  assert.equal(replay.state.search.mode, "replaying");
  assert.equal(replay.state.derivedSearch, null);
  state = replay.state;

  const final = reconcile(state, "category=audio&q=speakers", {
    optimisticQuery: "category=audio&q=speakers",
    draft: "speakers",
  });
  assert.equal(final.outcome, "accepted-final");
  assert.equal(final.state.search.mode, "idle");
  assertInvariants(final.state);
});

test("delayed search derived navigation preserves external ownership until delayed start and base commit", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  const typed = applySearchTyping(state, "speaker");
  state = typed.state;

  const derived = applySearchDebounceFired(state, {
    revision: 1,
    href: "/products?q=speaker",
    query: "q=speaker",
    navigationNeeded: true,
  });
  assert.equal(derived.navigation?.href, "/products?q=speaker");
  assert.equal(derived.navigation?.ownerSeq, 1);
  assert.equal(derived.state.owner?.seq, 1);
  assert.equal(derived.state.owner?.kind, "external");
  assert.equal(derived.state.owner?.phase, "awaiting-start");
  assert.equal(derived.state.derivedSearch?.query, "q=speaker");
  assert.equal(derived.state.derivedSearch?.phase, "awaiting-start");
  assert.equal(derived.state.search.mode, "replaying");
  state = derived.state;

  const derivedStart = startTransition(state, "/products?q=speaker", {
    id: "search-start",
  });
  state = derivedStart.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.kind, "external");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.equal(state.derivedSearch?.phase, "started");
  assert.equal(state.derivedSearch?.transitionId, "search-start");

  const derivedCommit = reconcile(state, "q=speaker", {
    optimisticQuery: "q=speaker",
    draft: "speaker",
    browserQuery: "q=speaker",
  });
  assert.equal(derivedCommit.outcome, "rejected");
  assert.equal(derivedCommit.state.owner?.seq, 1);
  assert.equal(derivedCommit.state.owner?.phase, "awaiting-start");
  state = derivedCommit.state;

  const delayedStart = startTransition(
    state,
    "/products?category=audio",
    { id: "b-delayed-start" }
  );
  state = delayedStart.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "b-delayed-start");
  assert.equal(state.derivedSearch, null);
  assert.equal(state.search.mode, "deferred");
  assert.ok(
    state.staleFingerprints.some((entry) => entry.transitionId === "search-start")
  );

  const baseCommit = reconcile(state, "category=audio", {
    optimisticQuery: "q=speaker",
    draft: "speaker",
    browserQuery: "category=audio",
  });
  assert.equal(baseCommit.outcome, "accepted-base");
  assert.equal(baseCommit.state.owner?.phase, "settled");
  assert.equal(baseCommit.state.search.mode, "debouncing");
  assert.equal(baseCommit.state.search.revision, 1);
  state = baseCommit.state;

  const stressed = applySearchTyping(state, "speakers");
  state = stressed.state;
  assert.equal(state.search.revision, 2);

  const replay = applySearchDebounceFired(state, {
    revision: 2,
    href: "/products?category=audio&q=speakers",
    query: "category=audio&q=speakers",
    navigationNeeded: true,
  });
  assert.equal(
    replay.navigation?.href,
    "/products?category=audio&q=speakers"
  );
  assert.equal(replay.state.owner?.seq, 2);
  assert.equal(replay.state.owner?.origin, "search-debounce");
  assert.equal(replay.state.derivedSearch, null);

  const final = reconcile(replay.state, "category=audio&q=speakers", {
    optimisticQuery: "category=audio&q=speakers",
    draft: "speakers",
  });
  assert.equal(final.outcome, "accepted-final");
  assertInvariants(final.state);
});

test("abandoned intents that never start keep state bounded and usable", () => {
  let state = createCatalogNavigationState();
  for (let index = 0; index < 250; index += 1) {
    state = externalIntent(
      state,
      `/products?category=audio&page=${(index % 17) + 1}`
    ).state;
  }
  assert.equal(state.owner?.seq, 250);
  assert.equal(state.owner?.kind, "external");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.equal(state.derivedSearch, null);
  assert.ok(state.seenTransitionIds.length <= MAX_SEEN_TRANSITION_IDS);
  assert.ok(state.staleFingerprints.length <= MAX_STALE_FINGERPRINTS);
  assert.equal(state.seenTransitionIds.length, 0);
  assert.equal(state.staleFingerprints.length, 0);

  const filter = localMove(state, "brand=Acme", { origin: "filter" });
  state = filter.state;
  assert.equal(state.owner?.seq, 251);
  assert.equal(state.owner?.kind, "local");
  assert.equal(filter.navigation?.href, "/products?brand=Acme");
  assert.equal(filter.navigation?.ownerSeq, 251);

  const typed = applySearchTyping(state, "speaker");
  state = typed.state;
  assert.equal(state.search.mode, "debouncing");
  assert.equal(state.owner?.seq, 251);
  assertInvariants(state);
});

test("recovery supersedes a delayed external owner and consumes the draft exactly once", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  state = applySearchTyping(state, "speaker").state;
  state = startTransition(state, "/products?category=audio", {
    id: "b-start",
  }).state;
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.recoveryHint?.ownerSeq, 1);

  const wrongDismiss = dismissRecoveryHint(state, 99);
  assert.equal(wrongDismiss, state);
  const dismissed = dismissRecoveryHint(state, 1);
  assert.equal(dismissed.recoveryHint, null);
  assert.equal(dismissed.owner?.phase, "started");
  assert.equal(dismissed.search.mode, "deferred");
  state = dismissed;

  const recovery = beginRecoveryNavigation(state, {
    ownerSeq: 1,
    href: "/products?q=speaker",
    query: "q=speaker",
    draft: "speaker",
  });
  assert.ok(recovery);
  assert.equal(recovery.navigation?.navigationType, "replace");
  assert.equal(recovery.navigation?.href, "/products?q=speaker");
  assert.equal(recovery.navigation?.ownerSeq, 2);
  state = recovery.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.origin, "recovery");
  assert.equal(state.owner?.expectedNavigationType, "replace");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.equal(state.search.draft, "speaker");
  assert.equal(state.search.mode, "idle");
  assert.equal(state.search.scheduledRevision, null);
  assert.ok(
    state.staleFingerprints.some((entry) => entry.ownerSeq === 1)
  );
  assert.equal(
    recovery.effects.some(
      (effect) => effect.type === "schedule-search-debounce"
    ),
    false
  );

  assert.equal(
    beginRecoveryNavigation(recovery.state, {
      ownerSeq: 1,
      href: "/products?q=speaker",
      query: "q=speaker",
      draft: "speaker",
    }),
    null
  );

  const lateStart = startTransition(
    state,
    "/products?category=audio",
    { id: "b-late" }
  );
  state = lateStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");

  const recoveryStart = startTransition(state, "/products?q=speaker", {
    id: "recovery-start",
    type: "replace",
  });
  state = recoveryStart.state;
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "recovery-start");

  const staleExternal = reconcile(state, "category=audio", {
    optimisticQuery: "q=speaker",
    draft: "speaker",
    browserQuery: "category=audio",
  });
  assert.equal(staleExternal.outcome, "rejected-corrected");
  assert.equal(staleExternal.correctionHref, "/products?q=speaker");
  state = staleExternal.state;
  assert.equal(state.search.draft, "speaker");
  assert.equal(state.search.mode, "idle");

  const final = reconcile(state, "q=speaker", {
    optimisticQuery: "q=speaker",
    draft: "speaker",
  });
  assert.equal(final.outcome, "accepted-final");
  assert.equal(final.state.search.mode, "idle");
  assertInvariants(final.state);
});

test("wrapped programmatic external navigation replaces local ownership and unwrapped starts cannot", () => {
  let state = createCatalogNavigationState();
  state = localMove(state, "brand=Acme", { origin: "filter" }).state;
  state = startTransition(state, "/products?brand=Acme", {
    id: "d-start",
  }).state;
  assert.equal(state.owner?.seq, 1);

  const unwrapped = startTransition(state, "/products?category=audio", {
    id: "unknown-programmatic",
  });
  state = unwrapped.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "started");
  assert.ok(
    state.staleFingerprints.some(
      (entry) => entry.transitionId === "unknown-programmatic"
    )
  );

  const wrapped = beginExternalIntent(state, {
    href: `${ORIGIN}/products?category=audio`,
    destination: destination("/products?category=audio"),
    targetCatalogQuery: "category=audio",
    source: "programmatic",
    navigationType: "replace",
  });
  state = wrapped.state;
  assert.equal(wrapped.navigation?.navigationType, "replace");
  assert.equal(wrapped.navigation?.href, `${ORIGIN}/products?category=audio`);
  assert.equal(wrapped.navigation?.ownerSeq, 2);
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "external");
  assert.equal(state.owner?.source, "programmatic");
  assert.equal(state.owner?.expectedNavigationType, "replace");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.ok(state.staleFingerprints.some((entry) => entry.ownerSeq === 1));

  const wrongType = startTransition(state, "/products?category=audio", {
    id: "wrap-push",
    type: "push",
  });
  assert.equal(wrongType.state.owner?.seq, 2);
  assert.equal(wrongType.state.owner?.phase, "awaiting-start");

  const confirmed = startTransition(wrongType.state, "/products?category=audio", {
    id: "wrap-replace",
    type: "replace",
  });
  state = confirmed.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "wrap-replace");
  assertInvariants(state);
});

test("ring eviction never compromises ownership or bounded state", () => {
  let state = createCatalogNavigationState();
  state = localMove(state, "brand=Acme", { origin: "filter" }).state;
  state = startTransition(state, "/products?brand=Acme", {
    id: "d-start",
  }).state;
  state = reconcile(state, "brand=Acme", {
    optimisticQuery: "brand=Acme",
  }).state;

  const floodCount = MAX_SEEN_TRANSITION_IDS + 24;
  for (let index = 0; index < floodCount; index += 1) {
    state = startTransition(
      state,
      `/products?category=audio&page=${index + 1}`,
      { id: `flood-${index}` }
    ).state;
  }
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.phase, "settled");
  assert.equal(state.seenTransitionIds.length, MAX_SEEN_TRANSITION_IDS);
  assert.equal(state.staleFingerprints.length, MAX_STALE_FINGERPRINTS);
  assert.equal(state.seenTransitionIds.includes("flood-0"), false);

  const newer = localMove(state, "brand=Globex", { origin: "filter" });
  state = startTransition(newer.state, "/products?brand=Globex", {
    id: "newer-start",
  }).state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "started");

  const evictedStaleStart = startTransition(
    state,
    "/products?category=audio&page=1",
    { id: "flood-0" }
  );
  state = evictedStaleStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assert.equal(state.owner?.phase, "started");
  assert.ok(state.seenTransitionIds.length <= MAX_SEEN_TRANSITION_IDS);
  assert.ok(state.staleFingerprints.length <= MAX_STALE_FINGERPRINTS);

  const staleCommit = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Globex",
    browserQuery: "category=audio",
  });
  assert.equal(staleCommit.outcome, "rejected-corrected");
  assert.equal(staleCommit.correctionHref, "/products?brand=Globex");
  state = staleCommit.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.kind, "local");
  assertInvariants(state);
});

test("correction key clears on matching observation and allows one later correction", () => {
  let state = createCatalogNavigationState();
  state = localMove(state, "brand=Acme", { origin: "filter" }).state;
  state = startTransition(state, "/products?brand=Acme", {
    id: "d-start",
  }).state;
  state = reconcile(state, "brand=Acme", {
    optimisticQuery: "brand=Acme",
  }).state;

  const desiredHref = buildCatalogHref(
    `${ORIGIN}/products?category=audio&coupon=SAVE&tag=a&tag=b#reviews`,
    "/products",
    "brand=Acme",
    CATALOG_KEYS
  );
  assert.equal(
    desiredHref,
    "/products?coupon=SAVE&tag=a&tag=b&brand=Acme#reviews"
  );

  const firstStale = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
    desiredHref,
  });
  assert.equal(firstStale.outcome, "rejected-corrected");
  assert.equal(firstStale.correctionHref, desiredHref);
  state = firstStale.state;
  assert.notEqual(state.correction, null);

  const repeatStale = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
    desiredHref,
  });
  assert.equal(repeatStale.outcome, "rejected");
  assert.equal(repeatStale.state, state);

  const clientAcknowledged = acknowledgeClientDesiredMatch(
    state,
    "brand=Acme",
    "brand=Acme"
  );
  assert.equal(clientAcknowledged.correction, null);
  assert.notEqual(state.correction, null);

  const matched = reconcile(state, "brand=Acme", {
    optimisticQuery: "brand=Acme",
    browserQuery: "brand=Acme",
  });
  assert.equal(matched.outcome, "accepted-final");
  assert.equal(matched.state.correction, null);
  state = matched.state;

  const laterStale = reconcile(state, "category=audio", {
    optimisticQuery: "brand=Acme",
    browserQuery: "category=audio",
  });
  assert.equal(laterStale.outcome, "rejected-corrected");
  assert.equal(laterStale.state.correction?.desiredSeq, 1);
  assertInvariants(laterStale.state);
});

test("same-destination new actions with distinct IDs are accepted without duplicate attempts", () => {
  let state = createCatalogNavigationState();
  state = externalIntent(state, "/products?category=audio").state;
  state = startTransition(state, "/products?category=audio", {
    id: "first-id",
  }).state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.transitionId, "first-id");

  const newer = externalIntent(state, "/products?category=audio");
  state = newer.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.ok(state.staleFingerprints.some((entry) => entry.ownerSeq === 1));

  const newerStart = startTransition(state, "/products?category=audio", {
    id: "second-id",
  });
  state = newerStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "second-id");
  assert.equal(state.recoveryHint?.ownerSeq, 2);

  // Replayed old ID is deduplicated by the ring.
  const oldDuplicate = startTransition(state, "/products?category=audio", {
    id: "first-id",
  });
  assert.equal(oldDuplicate.state, state);
  assert.deepEqual(oldDuplicate.effects, []);

  // A different old ID for the same live owner is only an idempotent
  // confirmation, never a new ownership attempt.
  const oldDistinct = startTransition(state, "/products?category=audio", {
    id: "first-other-id",
  });
  assert.equal(oldDistinct.state.owner?.seq, 2);
  assert.equal(oldDistinct.state.owner?.transitionId, "second-id");
  assert.equal(oldDistinct.state.owner?.phase, "started");
  assert.equal(oldDistinct.navigation, undefined);
  state = oldDistinct.state;

  const commit = reconcile(state, "category=audio");
  assert.equal(commit.outcome, "accepted-final");
  state = commit.state;

  const oldAfterCommit = startTransition(
    state,
    "/products?category=audio",
    { id: "late-old-distinct" }
  );
  assert.equal(oldAfterCommit.state.owner?.seq, 2);
  assert.equal(oldAfterCommit.state.owner?.phase, "settled");
  assert.equal(oldAfterCommit.state.owner?.transitionId, "second-id");
  assert.equal(oldAfterCommit.navigation, undefined);
  assertInvariants(oldAfterCommit.state);
});

test("native confirmation, deferred search helpers, and status helpers remain bounded", () => {
  let state = createCatalogNavigationState();
  const intent = externalIntent(state, "/products?category=audio");
  state = intent.state;
  const native = confirmNativeStart(state, state.owner?.seq ?? 0);
  state = native.state;
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, null);
  assert.equal(state.recoveryHint?.ownerSeq, 1);
  assert.equal(isExternalNavigationStarted(state), true);
  assert.equal(confirmNativeStart(state, 999).state, state);

  const wrongSettle = settleSearchWithoutNavigation(state, 99);
  assert.equal(wrongSettle.state, state);
  assert.deepEqual(wrongSettle.effects, []);

  const cleared = clearSearchOverlay(state);
  assert.equal(cleared.state.search.draft, "");
  assert.equal(cleared.state.search.mode, "idle");
  assert.equal(cleared.state.owner?.seq, 1);
  assert.deepEqual(cleared.effects, [{ type: "clear-search-timer" }]);
  assertInvariants(cleared.state);
});

/**
 * Install a minimal EventTarget-backed window shim for testing the synchronous
 * navigation bus in Node without extra dependencies.
 */
function withMockWindow(fn) {
  const previousWindow = globalThis.window;
  const previousCustomEvent = globalThis.CustomEvent;
  const target = new EventTarget();
  const mockWindow = {
    location: { href: `${ORIGIN}/products`, origin: ORIGIN },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };

  class MockCustomEvent extends Event {
    constructor(type, init = {}) {
      super(type);
      this.detail = init.detail;
    }
  }

  globalThis.window = mockWindow;
  if (typeof globalThis.CustomEvent === "undefined") {
    globalThis.CustomEvent = MockCustomEvent;
  }

  try {
    return fn(mockWindow);
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
    if (previousCustomEvent === undefined) {
      delete globalThis.CustomEvent;
    } else {
      globalThis.CustomEvent = previousCustomEvent;
    }
  }
}

function handleProgrammaticIntentLikeCatalog(state, detail, windowOrigin = ORIGIN) {
  let parsedUrl;
  try {
    parsedUrl = new URL(detail.href, `${windowOrigin}/products`);
  } catch {
    return { state, effects: [] };
  }
  if (parsedUrl.origin !== windowOrigin || parsedUrl.pathname !== "/products") {
    return { state, effects: [] };
  }
  const currentOwner = state.owner;
  if (
    currentOwner !== null &&
    currentOwner.kind === "external" &&
    currentOwner.source === "programmatic" &&
    currentOwner.phase === "awaiting-start" &&
    currentOwner.expectedNavigationType === detail.navigationType &&
    currentOwner.destination !== null &&
    destinationMatchesUrl(currentOwner.destination, parsedUrl)
  ) {
    return { state, effects: [] };
  }
  return beginExternalIntent(state, {
    href: parsedUrl.href,
    destination: navigationDestinationFromUrl(parsedUrl),
    targetCatalogQuery: catalogQuery(`${parsedUrl.pathname}${parsedUrl.search}`),
    source: "programmatic",
    navigationType: detail.navigationType,
  });
}

test("programmatic header intent creates owner synchronously before transition start and confirms cleanly", () => {
  withMockWindow(() => {
    let state = createCatalogNavigationState("", `${ORIGIN}/products`, "");
    const observedEffects = [];
    const sequence = [];

    const unsubscribe = subscribeToProgrammaticCatalogIntents((detail) => {
      sequence.push(`intent:${detail.navigationType}:${detail.href}`);
      const update = handleProgrammaticIntentLikeCatalog(state, detail);
      state = update.state;
      observedEffects.push(update.effects);
    });

    try {
      const searchHref = `/products?q=${encodeURIComponent("wireless headphones")}`;
      publishProgrammaticCatalogIntent(searchHref, "push");
      sequence.push("after-publish-before-router-push");

      assert.deepEqual(sequence, [
        `intent:push:${searchHref}`,
        "after-publish-before-router-push",
      ]);
      assert.equal(state.owner?.seq, 1);
      assert.equal(state.owner?.kind, "external");
      assert.equal(state.owner?.source, "programmatic");
      assert.equal(state.owner?.expectedNavigationType, "push");
      assert.equal(state.owner?.phase, "awaiting-start");
      assert.equal(
        state.owner?.href,
        `${ORIGIN}/products?q=wireless%20headphones`
      );
      assert.equal(state.owner?.baseCatalogQuery, "q=wireless+headphones");
      assert.deepEqual(observedEffects[0], [{ type: "clear-recovery-watch" }]);

      // Corresponding Next transition-start confirms the existing owner.
      const started = startTransition(state, searchHref, {
        id: "header-search-1",
        type: "push",
      });
      state = started.state;
      assert.equal(state.owner?.seq, 1);
      assert.equal(state.owner?.kind, "external");
      assert.equal(state.owner?.source, "programmatic");
      assert.equal(state.owner?.phase, "started");
      assert.equal(state.owner?.transitionId, "header-search-1");
      assert.deepEqual(started.effects, [
        {
          type: "schedule-recovery-watch",
          ownerSeq: 1,
          source: "programmatic",
        },
      ]);

      const commit = reconcile(state, "q=wireless+headphones", {
        optimisticQuery: "",
        browserQuery: "q=wireless+headphones",
      });
      assert.equal(commit.outcome, "accepted-final");
      assert.equal(commit.state.owner?.seq, 1);
      assert.equal(commit.state.owner?.phase, "settled");
      assert.equal(
        commit.state.committedServerQuery,
        "q=wireless+headphones"
      );
      assert.deepEqual(commit.effects, [{ type: "clear-recovery-watch" }]);
      assertInvariants(commit.state);
    } finally {
      unsubscribe();
    }
  });
});

test("programmatic header search and category destinations are preserved and invalid payloads ignored", () => {
  withMockWindow((mockWindow) => {
    const received = [];
    const unsubscribe = subscribeToProgrammaticCatalogIntents((detail) => {
      received.push(detail);
    });

    try {
      const searchHref = `/products?q=${encodeURIComponent("smart watch & strap")}`;
      const categoryHref = "/products?category=electronics";
      const allHref = "/products";

      publishProgrammaticCatalogIntent(searchHref, "push");
      publishProgrammaticCatalogIntent(categoryHref, "push");
      publishProgrammaticCatalogIntent(allHref, "push");

      // Invalid payloads must be ignored cleanly by both publisher & subscriber.
      publishProgrammaticCatalogIntent("", "push");
      publishProgrammaticCatalogIntent("/products", "traverse");
      mockWindow.dispatchEvent(
        new CustomEvent(PROGRAMMATIC_CATALOG_INTENT_EVENT, {
          detail: { href: "", navigationType: "push" },
        })
      );
      mockWindow.dispatchEvent(
        new CustomEvent(PROGRAMMATIC_CATALOG_INTENT_EVENT, {
          detail: { href: "/products", navigationType: "invalid" },
        })
      );
      mockWindow.dispatchEvent(
        new CustomEvent(PROGRAMMATIC_CATALOG_INTENT_EVENT, {
          detail: null,
        })
      );

      assert.deepEqual(received, [
        { href: searchHref, navigationType: "push" },
        { href: categoryHref, navigationType: "push" },
        { href: allHref, navigationType: "push" },
      ]);

      // Verify unsubscribe stops delivery.
      unsubscribe();
      publishProgrammaticCatalogIntent("/products?category=books", "push");
      assert.equal(received.length, 3);
    } finally {
      unsubscribe();
    }
  });
});

test("older external start cannot supersede header owner and duplicate intent/start events stay idempotent", () => {
  let state = createCatalogNavigationState("", `${ORIGIN}/products`, "");

  // Existing older anchor navigation already started.
  const olderAnchor = externalIntent(state, "/products?category=fashion");
  state = olderAnchor.state;
  const olderStart = startTransition(state, "/products?category=fashion", {
    id: "older-anchor-1",
    type: "push",
  });
  state = olderStart.state;
  assert.equal(state.owner?.seq, 1);
  assert.equal(state.owner?.source, "anchor");
  assert.equal(state.owner?.phase, "started");

  // Header category pick supersedes the older anchor owner.
  const headerIntent = handleProgrammaticIntentLikeCatalog(state, {
    href: "/products?category=electronics",
    navigationType: "push",
  });
  state = headerIntent.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.source, "programmatic");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.deepEqual(headerIntent.effects, [{ type: "clear-recovery-watch" }]);
  assert.ok(state.staleFingerprints.some((entry) => entry.ownerSeq === 1));

  // Duplicate programmatic intent while awaiting-start does not bump seq.
  const duplicateIntent = handleProgrammaticIntentLikeCatalog(state, {
    href: "/products?category=electronics",
    navigationType: "push",
  });
  assert.equal(duplicateIntent.state, state);
  assert.deepEqual(duplicateIntent.effects, []);
  assert.equal(duplicateIntent.state.owner?.seq, 2);

  // Older delayed external start cannot supersede the header owner.
  const lateOlderStart = startTransition(state, "/products?category=fashion", {
    id: "older-anchor-late",
    type: "push",
  });
  state = lateOlderStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.source, "programmatic");
  assert.equal(state.owner?.phase, "awaiting-start");
  assert.deepEqual(lateOlderStart.effects, []);

  // Matching transition start confirms header owner (seq stays 2).
  const headerStart = startTransition(state, "/products?category=electronics", {
    id: "header-cat-1",
    type: "push",
  });
  state = headerStart.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.phase, "started");
  assert.equal(state.owner?.transitionId, "header-cat-1");
  assert.deepEqual(headerStart.effects, [
    {
      type: "schedule-recovery-watch",
      ownerSeq: 2,
      source: "programmatic",
    },
  ]);

  // Duplicate transition start with same ID is ignored with no effects.
  const duplicateStartSameId = startTransition(
    state,
    "/products?category=electronics",
    { id: "header-cat-1", type: "push" }
  );
  assert.equal(duplicateStartSameId.state, state);
  assert.deepEqual(duplicateStartSameId.effects, []);

  // Duplicate transition start with a different ID confirms idempotently.
  const duplicateStartNewId = startTransition(
    state,
    "/products?category=electronics",
    { id: "header-cat-2", type: "push" }
  );
  state = duplicateStartNewId.state;
  assert.equal(state.owner?.seq, 2);
  assert.equal(state.owner?.transitionId, "header-cat-1");
  assert.equal(state.owner?.phase, "started");
  assert.deepEqual(duplicateStartNewId.effects, []);

  // Server commit for the header destination is accepted.
  const commit = reconcile(state, "category=electronics", {
    optimisticQuery: "",
    browserQuery: "category=electronics",
  });
  assert.equal(commit.outcome, "accepted-final");
  assert.equal(commit.state.owner?.seq, 2);
  assert.equal(commit.state.owner?.phase, "settled");
  assert.equal(commit.state.committedServerQuery, "category=electronics");
  assert.deepEqual(commit.effects, [{ type: "clear-recovery-watch" }]);
  assertInvariants(commit.state);
});
