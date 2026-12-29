export interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

/**
 * Reads the public Supabase credentials from environment variables.
 * Throws a clear error when placeholders are still empty so callers fail
 * with an actionable message instead of an opaque network error.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    throw new Error(
      "Missing Supabase environment variables. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local."
    );
  }

  return { url, publishableKey };
}
