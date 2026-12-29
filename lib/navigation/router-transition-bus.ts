export const ROUTER_TRANSITION_EVENT =
  "shopsphere:router-transition-start" as const;

export const PROGRAMMATIC_CATALOG_INTENT_EVENT =
  "shopsphere:programmatic-catalog-intent" as const;

export type RouterTransitionType = "push" | "replace" | "traverse";

export type ProgrammaticCatalogNavigationType = "push" | "replace";

export type RouterTransitionPrefetchIntent = "full" | "auto" | "none";

export interface RouterTransitionEventDetail {
  readonly id: string;
  readonly timestamp: number;
  readonly fromRoutes: readonly string[];
  readonly prefetchIntent: RouterTransitionPrefetchIntent | null;
}

export interface RouterTransitionDetail {
  readonly url: string;
  readonly navigationType: RouterTransitionType;
  readonly event: RouterTransitionEventDetail | null;
}

export interface ProgrammaticCatalogIntentDetail {
  readonly href: string;
  readonly navigationType: ProgrammaticCatalogNavigationType;
}

export type RouterTransitionListener = (
  detail: RouterTransitionDetail
) => void;

export type ProgrammaticCatalogIntentListener = (
  detail: ProgrammaticCatalogIntentDetail
) => void;

function isRouterTransitionType(
  value: unknown
): value is RouterTransitionType {
  return value === "push" || value === "replace" || value === "traverse";
}

function isProgrammaticCatalogNavigationType(
  value: unknown
): value is ProgrammaticCatalogNavigationType {
  return value === "push" || value === "replace";
}

function isPrefetchIntent(
  value: unknown
): value is RouterTransitionPrefetchIntent {
  return value === "full" || value === "auto" || value === "none";
}

function parseTransitionEvent(
  value: unknown
): RouterTransitionEventDetail | null {
  if (typeof value !== "object" || value === null) return null;

  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    candidate.id.length === 0 ||
    typeof candidate.timestamp !== "number" ||
    !Number.isFinite(candidate.timestamp) ||
    !Array.isArray(candidate.fromRoutes) ||
    !candidate.fromRoutes.every((route) => typeof route === "string")
  ) {
    return null;
  }

  const prefetchIntent =
    candidate.prefetchIntent === null ||
    candidate.prefetchIntent === undefined
      ? null
      : isPrefetchIntent(candidate.prefetchIntent)
        ? candidate.prefetchIntent
        : null;

  return {
    id: candidate.id,
    timestamp: candidate.timestamp,
    fromRoutes: [...candidate.fromRoutes],
    prefetchIntent,
  };
}

function parseRouterTransitionDetail(
  event: Event
): RouterTransitionDetail | null {
  if (!(event instanceof CustomEvent)) return null;
  const detail: unknown = event.detail;
  if (typeof detail !== "object" || detail === null) return null;

  const candidate = detail as Record<string, unknown>;
  if (
    typeof candidate.url !== "string" ||
    candidate.url.length === 0 ||
    !isRouterTransitionType(candidate.navigationType)
  ) {
    return null;
  }

  return {
    url: candidate.url,
    navigationType: candidate.navigationType,
    event: parseTransitionEvent(candidate.event),
  };
}

export function publishRouterTransitionStart(
  url: string,
  navigationType: RouterTransitionType,
  event: RouterTransitionEventDetail | null = null
): void {
  if (typeof window === "undefined") return;

  try {
    window.dispatchEvent(
      new CustomEvent<RouterTransitionDetail>(ROUTER_TRANSITION_EVENT, {
        detail: { url, navigationType, event },
      })
    );
  } catch {
    // Navigation observation must never interfere with the actual navigation.
  }
}

export function subscribeToRouterTransitions(
  listener: RouterTransitionListener
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleEvent = (event: Event) => {
    const detail = parseRouterTransitionDetail(event);
    if (detail === null) return;

    try {
      listener(detail);
    } catch {
      // A catalog listener failure must not affect instrumentation consumers.
    }
  };

  window.addEventListener(ROUTER_TRANSITION_EVENT, handleEvent);
  return () => {
    window.removeEventListener(ROUTER_TRANSITION_EVENT, handleEvent);
  };
}

function parseProgrammaticCatalogIntentDetail(
  event: Event
): ProgrammaticCatalogIntentDetail | null {
  if (!(event instanceof CustomEvent)) return null;
  const detail: unknown = event.detail;
  if (typeof detail !== "object" || detail === null) return null;

  const candidate = detail as Record<string, unknown>;
  if (
    typeof candidate.href !== "string" ||
    candidate.href.length === 0 ||
    !isProgrammaticCatalogNavigationType(candidate.navigationType)
  ) {
    return null;
  }

  return {
    href: candidate.href,
    navigationType: candidate.navigationType,
  };
}

export function publishProgrammaticCatalogIntent(
  href: string,
  navigationType: ProgrammaticCatalogNavigationType
): void {
  if (typeof window === "undefined") return;
  if (
    typeof href !== "string" ||
    href.length === 0 ||
    !isProgrammaticCatalogNavigationType(navigationType)
  ) {
    return;
  }

  try {
    window.dispatchEvent(
      new CustomEvent<ProgrammaticCatalogIntentDetail>(
        PROGRAMMATIC_CATALOG_INTENT_EVENT,
        {
          detail: { href, navigationType },
        }
      )
    );
  } catch {
    // Intent observation must never interfere with the actual navigation.
  }
}

export function subscribeToProgrammaticCatalogIntents(
  listener: ProgrammaticCatalogIntentListener
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleEvent = (event: Event) => {
    const detail = parseProgrammaticCatalogIntentDetail(event);
    if (detail === null) return;

    try {
      listener(detail);
    } catch {
      // A catalog listener failure must not affect the navigation caller.
    }
  };

  window.addEventListener(PROGRAMMATIC_CATALOG_INTENT_EVENT, handleEvent);
  return () => {
    window.removeEventListener(PROGRAMMATIC_CATALOG_INTENT_EVENT, handleEvent);
  };
}
