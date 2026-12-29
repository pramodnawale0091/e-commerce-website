import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

/**
 * Creates a Supabase client for use on the server (Server Components,
 * Server Functions, and Route Handlers). Must be called per request so
 * cookies are never shared across users. Uses only public credentials.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseConfig();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. Once authentication is
          // added, session refreshes should happen in proxy/middleware or a
          // Server Function instead.
        }
      },
    },
  });
}
