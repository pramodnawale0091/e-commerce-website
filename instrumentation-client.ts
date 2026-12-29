import type {
  RouterTransitionStartEvent,
  RouterTransitionType,
} from "next";
import { publishRouterTransitionStart } from "./lib/navigation/router-transition-bus";

/**
 * Observe the start of App Router navigations through Next.js's documented
 * client instrumentation hook. The catalog listens for the namespaced browser
 * event rather than sharing a module instance with this entry point.
 *
 * The third argument is populated when
 * `experimental.instrumentationClientRouterTransitionEvents` is enabled and is
 * `null` otherwise. The extra metadata only strengthens deduplication and
 * stale diagnostics; navigation ownership never depends on it.
 */
export function onRouterTransitionStart(
  url: string,
  navigationType: RouterTransitionType,
  event: RouterTransitionStartEvent | null
): void {
  publishRouterTransitionStart(
    url,
    navigationType,
    event === null
      ? null
      : {
          id: event.id,
          timestamp: event.timestamp,
          fromRoutes: event.fromRoutes,
          prefetchIntent: event.prefetchIntent,
        }
  );
}
