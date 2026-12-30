/**
 * Deterministic date formatting for admin seller application review pages.
 * Uses UTC so server-rendered output never depends on the host timezone.
 */
export function formatAdminSellerDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return "Date unavailable";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
