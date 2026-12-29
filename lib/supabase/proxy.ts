import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server.js";
import { getSupabaseConfig } from "./config";

export interface SessionProxyDependencies {
  readonly createServerClient: typeof createServerClient;
  readonly getSupabaseConfig: typeof getSupabaseConfig;
}

export type UpdateSession = (request: NextRequest) => Promise<NextResponse>;

type PendingCookie = {
  readonly value: string;
  readonly options: CookieOptions;
};

/**
 * Creates a Supabase session refresh helper for Next.js Proxy.
 *
 * The proxy only refreshes the authenticated session cookies before the
 * request reaches application code. It deliberately performs no redirects or
 * authorization checks; those remain in the server-side DAL.
 *
 * Refreshed cookies are mirrored onto the incoming request cookies and
 * written to the outgoing response with their original cookie options. The
 * response is recreated from the updated request so downstream handlers see
 * the refreshed request state.
 */
export function createSessionUpdater(
  overrides: Partial<SessionProxyDependencies> = {}
): UpdateSession {
  const dependencies: SessionProxyDependencies = {
    createServerClient,
    getSupabaseConfig,
    ...overrides,
  };

  return async function updateSession(
    request: NextRequest
  ): Promise<NextResponse> {
    let response = NextResponse.next({ request });
    const pendingCookies = new Map<string, PendingCookie>();
    const pendingHeaders = new Map<string, string>();

    try {
      const { url, publishableKey } = dependencies.getSupabaseConfig();

      const supabase = dependencies.createServerClient(url, publishableKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet, headers) {
            for (const { name, value, options } of cookiesToSet) {
              request.cookies.set(name, value);
              pendingCookies.set(name, {
                value,
                options: options ?? {},
              });
            }

            if (headers) {
              for (const [key, headerValue] of Object.entries(headers)) {
                pendingHeaders.set(key, headerValue);
              }
            }

            response = NextResponse.next({ request });
            for (const [name, cookie] of pendingCookies) {
              response.cookies.set(name, cookie.value, cookie.options);
            }
            for (const [key, headerValue] of pendingHeaders) {
              response.headers.set(key, headerValue);
            }
          },
        },
      });

      // Triggers session validation and any refresh/rotation cookie writes.
      // No raw auth result or error is returned or exposed by the proxy.
      await supabase.auth.getUser();
    } catch {
      // Session refresh is best-effort at the proxy layer. Authorization is
      // enforced by the DAL, and configuration/network failures must not
      // expose internal details or break public routes.
    }

    return response;
  };
}

export const updateSession: UpdateSession = createSessionUpdater();
