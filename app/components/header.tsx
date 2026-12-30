import { Suspense, cache } from "react";
import { getCurrentProfile, getCurrentUser } from "../../lib/auth/dal";
import HeaderClient, { HeaderAccountLink } from "./header-client";
import { UserIcon } from "./icons";

// Deduplicate the verified auth lookup across desktop and mobile slots within
// a single server render while keeping the rest of the header statically
// prerenderable under Next.js Cache Components.
const getHeaderUser = cache(getCurrentUser);
const getHeaderProfile = cache(getCurrentProfile);

function DesktopAuthFallback() {
  return (
    <span
      aria-hidden="true"
      className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-[#0F172A] whitespace-nowrap"
    >
      <UserIcon className="h-4.5 w-4.5 shrink-0 text-[#64748B]" />
      <span className="h-4 w-16 rounded bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
    </span>
  );
}

function MobileAuthFallback() {
  return (
    <span
      aria-hidden="true"
      className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5"
    >
      <UserIcon className="h-4.5 w-4.5 shrink-0 text-[#64748B]" />
      <span className="h-4 w-24 rounded bg-[#E2E8F0] animate-pulse motion-reduce:animate-none" />
    </span>
  );
}

async function DesktopAuthSlot() {
  const user = await getHeaderUser();
  const profile = user ? await getHeaderProfile() : null;
  return (
    <HeaderAccountLink
      variant="desktop"
      isAuthenticated={user !== null}
      isAdmin={profile?.role === "admin"}
    />
  );
}

async function MobileAuthSlot() {
  const user = await getHeaderUser();
  const profile = user ? await getHeaderProfile() : null;
  return (
    <HeaderAccountLink
      variant="mobile"
      isAuthenticated={user !== null}
      isAdmin={profile?.role === "admin"}
    />
  );
}

export default function Header() {
  return (
    <HeaderClient
      desktopAuthSlot={
        <Suspense fallback={<DesktopAuthFallback />}>
          <DesktopAuthSlot />
        </Suspense>
      }
      mobileAuthSlot={
        <Suspense fallback={<MobileAuthFallback />}>
          <MobileAuthSlot />
        </Suspense>
      }
    />
  );
}
