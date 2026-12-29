import "server-only";

import { notFound, redirect } from "next/navigation.js";
import type { createClient as createServerClient } from "../supabase/server";
import { sanitizeRedirectDestination } from "./validation";

export const USER_ROLES = ["customer", "seller", "admin"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string | null;
}

export interface AuthProfile {
  readonly id: string;
  readonly fullName: string;
  readonly role: UserRole;
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

/**
 * Server-only authentication Data Access Layer.
 *
 * Authorization decisions rely exclusively on the verified Supabase Auth user
 * and the row returned from public.profiles under RLS. Client-supplied roles
 * and auth metadata are never trusted.
 *
 * Access policy:
 * - Unauthenticated callers of protected functions are redirected to /login
 *   with an optional sanitized relative `next` destination.
 * - Authenticated callers without a valid profile, or with an insufficient
 *   database role, receive a not-found response. Roles are distinct and have
 *   no implicit hierarchy.
 */

export interface AuthDalDependencies {
  readonly createClient: () => Promise<ServerSupabaseClient>;
  readonly redirect: typeof redirect;
  readonly notFound: typeof notFound;
}

export interface AuthDal {
  getCurrentUser(): Promise<AuthenticatedUser | null>;
  getCurrentProfile(): Promise<AuthProfile | null>;
  requireUser(nextPath?: string): Promise<AuthenticatedUser>;
  requireRole(role: UserRole, nextPath?: string): Promise<AuthProfile>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

function isLoginDestination(destination: string): boolean {
  const queryIndex = destination.indexOf("?");
  const hashIndex = destination.indexOf("#");
  let end = destination.length;
  if (queryIndex !== -1) {
    end = Math.min(end, queryIndex);
  }
  if (hashIndex !== -1) {
    end = Math.min(end, hashIndex);
  }

  const pathname = destination.slice(0, end);
  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(pathname);
  } catch {
    return true;
  }

  return decodedPathname === "/login" || decodedPathname.startsWith("/login/");
}

function buildLoginRedirect(nextPath?: string): string {
  if (typeof nextPath !== "string" || nextPath.trim() === "") {
    return "/login";
  }

  // Using /login as the sanitizer fallback lets us drop invalid next values
  // instead of forwarding the default protected destination.
  const safeNext = sanitizeRedirectDestination(nextPath, "/login");
  if (safeNext === "/login" || isLoginDestination(safeNext)) {
    return "/login";
  }

  return `/login?next=${encodeURIComponent(safeNext)}`;
}

export function createAuthDal(
  overrides: Partial<AuthDalDependencies> = {}
): AuthDal {
  const dependencies: AuthDalDependencies = {
    // Loaded lazily so pure DAL unit tests can inject dependencies without
    // resolving Next.js request APIs. Production callers use the existing
    // request-scoped server client from lib/supabase/server.ts.
    async createClient() {
      const { createClient } = await import("../supabase/server");
      return createClient();
    },
    redirect,
    notFound,
    ...overrides,
  };

  async function getClientSafely(): Promise<ServerSupabaseClient | null> {
    try {
      return await dependencies.createClient();
    } catch {
      return null;
    }
  }

  async function readUserSafely(
    supabase: ServerSupabaseClient
  ): Promise<AuthenticatedUser | null> {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) {
        return null;
      }

      const user: unknown = data?.user;
      if (!isRecord(user)) {
        return null;
      }

      const rawId = user.id;
      if (typeof rawId !== "string") {
        return null;
      }
      const id = rawId.trim();
      if (!id) {
        return null;
      }

      const rawEmail = user.email;
      const email =
        typeof rawEmail === "string" && rawEmail.trim().length > 0
          ? rawEmail.trim()
          : null;

      return { id, email };
    } catch {
      return null;
    }
  }

  async function readProfileSafely(
    supabase: ServerSupabaseClient,
    userId: string
  ): Promise<AuthProfile | null> {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        return null;
      }

      const row: unknown = data;
      if (!isRecord(row)) {
        return null;
      }

      const rowId = row.id;
      const fullName = row.full_name;
      const role = row.role;

      if (
        rowId !== userId ||
        typeof fullName !== "string" ||
        !isUserRole(role)
      ) {
        return null;
      }

      return {
        id: rowId,
        fullName,
        role,
      };
    } catch {
      return null;
    }
  }

  async function getCurrentUser(): Promise<AuthenticatedUser | null> {
    const supabase = await getClientSafely();
    if (!supabase) {
      return null;
    }
    return readUserSafely(supabase);
  }

  async function getCurrentProfile(): Promise<AuthProfile | null> {
    const supabase = await getClientSafely();
    if (!supabase) {
      return null;
    }

    const user = await readUserSafely(supabase);
    if (!user) {
      return null;
    }

    return readProfileSafely(supabase, user.id);
  }

  async function requireUser(nextPath?: string): Promise<AuthenticatedUser> {
    const user = await getCurrentUser();
    if (!user) {
      return dependencies.redirect(buildLoginRedirect(nextPath));
    }
    return user;
  }

  async function requireRole(
    role: UserRole,
    nextPath?: string
  ): Promise<AuthProfile> {
    if (!isUserRole(role)) {
      return dependencies.notFound();
    }

    const supabase = await getClientSafely();
    if (!supabase) {
      return dependencies.redirect(buildLoginRedirect(nextPath));
    }

    const user = await readUserSafely(supabase);
    if (!user) {
      return dependencies.redirect(buildLoginRedirect(nextPath));
    }

    const profile = await readProfileSafely(supabase, user.id);
    if (!profile || profile.role !== role) {
      return dependencies.notFound();
    }

    return profile;
  }

  return {
    getCurrentUser,
    getCurrentProfile,
    requireUser,
    requireRole,
  };
}

const defaultDal = createAuthDal();

export function getCurrentUser(): Promise<AuthenticatedUser | null> {
  return defaultDal.getCurrentUser();
}

export function getCurrentProfile(): Promise<AuthProfile | null> {
  return defaultDal.getCurrentProfile();
}

export function requireUser(nextPath?: string): Promise<AuthenticatedUser> {
  return defaultDal.requireUser(nextPath);
}

export function requireRole(
  role: UserRole,
  nextPath?: string
): Promise<AuthProfile> {
  return defaultDal.requireRole(role, nextPath);
}
