import type { InterfaceLanguage } from "@/types/database";

/**
 * Validates and sanitizes post-auth `next` paths to prevent open redirects.
 */
export function sanitizeAuthNextPath(rawNext: string | null | undefined): string {
  if (!rawNext) return "/dashboard";
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/")) return "/dashboard";
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return "/dashboard";
  if (/[\r\n\0]/.test(trimmed)) return "/dashboard";
  return trimmed;
}

/**
 * Resolves a human-friendly display name across Email/Password, Google OAuth, and Apple Sign-In metadata.
 */
export function resolveAuthDisplayName(params: {
  email?: string | null;
  userMetadata?: Record<string, unknown> | null;
}): string {
  const meta = params.userMetadata ?? {};
  const candidates = [meta.display_name, meta.full_name, meta.name, meta.given_name];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim().slice(0, 100);
    }
  }

  if (params.email) {
    const [rawLocal, rawDomain] = params.email.split("@");
    const localPart = rawLocal?.trim();
    const isAppleRelay = rawDomain?.toLowerCase().includes("privaterelay.appleid.com");
    if (localPart && !isAppleRelay) {
      return localPart.slice(0, 100);
    }
  }

  return "Learner";
}

export function normalizeInterfaceLangParam(
  rawLang: string | null | undefined,
): InterfaceLanguage | undefined {
  if (rawLang === "uz" || rawLang === "en" || rawLang === "ru") {
    return rawLang;
  }
  return undefined;
}

export function isUnsupportedOAuthProviderError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("unsupported provider") ||
    lower.includes("provider is not enabled") ||
    lower.includes("not enabled")
  );
}
