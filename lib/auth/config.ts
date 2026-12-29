import "server-only";

export const SITE_ORIGIN_ENV_NAME = "NEXT_PUBLIC_SITE_URL" as const;

export const SITE_ORIGIN_CONFIGURATION_ERROR =
  "Application origin configuration is missing or invalid.";

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Reads and validates the trusted public application origin.
 *
 * The value must be a bare HTTP(S) origin with no credentials, path, query,
 * or fragment. The fixed error message deliberately never includes the raw
 * environment value.
 */
export function getSiteOrigin(): string {
  const rawValue = process.env[SITE_ORIGIN_ENV_NAME];
  if (typeof rawValue !== "string" || hasControlCharacters(rawValue)) {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }

  const value = rawValue.trim();
  if (
    !value ||
    value.includes("?") ||
    value.includes("#") ||
    value.includes("\\")
  ) {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }
  if (url.username || url.password) {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }

  const schemeSeparator = value.indexOf("://");
  const afterScheme = value.slice(schemeSeparator + 3);
  const pathSeparator = afterScheme.indexOf("/");
  if (
    schemeSeparator === -1 ||
    (pathSeparator !== -1 && pathSeparator !== afterScheme.length - 1)
  ) {
    throw new Error(SITE_ORIGIN_CONFIGURATION_ERROR);
  }

  return url.origin;
}
