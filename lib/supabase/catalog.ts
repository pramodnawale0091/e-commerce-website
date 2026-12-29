import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

/**
 * Creates a stateless Supabase client for public catalog reads.
 *
 * This client is intentionally cookie-free so it can be used by cached
 * server-side catalog loaders. It uses only the public project URL and
 * publishable key; it must never be imported from a Client Component.
 */
export function createCatalogClient() {
  const { url, publishableKey } = getSupabaseConfig();

  return createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
