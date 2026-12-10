export const CANONICAL_SITE_ORIGIN = "https://memorya.naimjon.uz";

const LEGACY_VERCEL_HOSTS = new Set([
  "memorya-phi.vercel.app",
  "memorya-inomjonoffs-projects.vercel.app",
  "memorya-git-main-inomjonoffs-projects.vercel.app",
]);

/**
 * Returns the canonical public origin for production redirects and OAuth callbacks.
 */
export function getCanonicalSiteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (
    configured &&
    /^https?:\/\//i.test(configured) &&
    !configured.includes("localhost") &&
    !configured.includes("127.0.0.1")
  ) {
    return configured;
  }
  return CANONICAL_SITE_ORIGIN;
}

/**
 * Checks whether an incoming hostname belongs to a legacy vercel.app deployment
 * alias and should be normalized to the canonical custom domain.
 */
export function shouldRedirectHostToCanonical(
  hostname: string,
  pathname: string,
): boolean {
  const cleanHost = hostname.split(":")[0]?.trim().toLowerCase() ?? "";
  if (!cleanHost) return false;
  if (cleanHost === "localhost" || cleanHost === "127.0.0.1") return false;
  if (pathname.startsWith("/api/") || pathname.startsWith("/downloads/")) {
    return false;
  }

  const targetHost = new URL(getCanonicalSiteOrigin()).hostname.toLowerCase();
  if (cleanHost === targetHost) return false;

  return (
    LEGACY_VERCEL_HOSTS.has(cleanHost) ||
    /^memorya(?:-[a-z0-9-]+)*\.vercel\.app$/.test(cleanHost)
  );
}

/**
 * Resolves the browser origin used for client OAuth `redirectTo` targets,
 * preferring the canonical domain when running on a legacy vercel.app host.
 */
export function resolveBrowserOAuthOrigin(windowOrigin: string): string {
  try {
    const parsed = new URL(windowOrigin);
    if (shouldRedirectHostToCanonical(parsed.hostname, "/auth/callback")) {
      return getCanonicalSiteOrigin();
    }
    return parsed.origin;
  } catch {
    return getCanonicalSiteOrigin();
  }
}
