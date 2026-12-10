import { describe, expect, it } from "vitest";
import {
  CANONICAL_SITE_ORIGIN,
  resolveBrowserOAuthOrigin,
  shouldRedirectHostToCanonical,
} from "../src/lib/config/site";
import {
  isUnsupportedOAuthProviderError,
  normalizeInterfaceLangParam,
  resolveAuthDisplayName,
  sanitizeAuthNextPath,
} from "../src/lib/supabase/auth-helpers";

describe("Auth helpers for Google, Apple, and Email", () => {
  it("sanitizes post-login redirect targets to block open redirects", () => {
    expect(sanitizeAuthNextPath("/vocabulary?tab=analyze")).toBe("/vocabulary?tab=analyze");
    expect(sanitizeAuthNextPath("//evil.example.com")).toBe("/dashboard");
    expect(sanitizeAuthNextPath("https://evil.example.com")).toBe("/dashboard");
    expect(sanitizeAuthNextPath("/\\evil")).toBe("/dashboard");
    expect(sanitizeAuthNextPath(null)).toBe("/dashboard");
  });

  it("resolves display names from Google/Apple metadata cleanly", () => {
    expect(
      resolveAuthDisplayName({
        email: "naim@gmail.com",
        userMetadata: { full_name: "Naimjon" },
      }),
    ).toBe("Naimjon");

    expect(
      resolveAuthDisplayName({
        email: "hidden@privaterelay.appleid.com",
        userMetadata: {},
      }),
    ).toBe("Learner");

    expect(
      resolveAuthDisplayName({
        email: "learner@example.com",
        userMetadata: {},
      }),
    ).toBe("learner");
  });

  it("normalizes supported interface language params", () => {
    expect(normalizeInterfaceLangParam("uz")).toBe("uz");
    expect(normalizeInterfaceLangParam("en")).toBe("en");
    expect(normalizeInterfaceLangParam("ru")).toBe("ru");
    expect(normalizeInterfaceLangParam("fr")).toBeUndefined();
  });

  it("detects unconfigured Supabase OAuth provider messages", () => {
    expect(
      isUnsupportedOAuthProviderError("Unsupported provider: provider is not enabled"),
    ).toBe(true);
    expect(isUnsupportedOAuthProviderError("Invalid login credentials")).toBe(false);
  });

  it("enforces canonical memorya.naimjon.uz host redirects safely", () => {
    expect(shouldRedirectHostToCanonical("memorya-phi.vercel.app", "/login")).toBe(true);
    expect(shouldRedirectHostToCanonical("memorya-phi.vercel.app", "/auth/callback")).toBe(true);
    expect(shouldRedirectHostToCanonical("memorya-phi.vercel.app", "/api/health")).toBe(false);
    expect(shouldRedirectHostToCanonical("memorya-phi.vercel.app", "/downloads/memorya-android.apk")).toBe(false);
    expect(shouldRedirectHostToCanonical("memorya.naimjon.uz", "/dashboard")).toBe(false);
    expect(shouldRedirectHostToCanonical("localhost:3000", "/dashboard")).toBe(false);
    expect(resolveBrowserOAuthOrigin("https://memorya-phi.vercel.app")).toBe(CANONICAL_SITE_ORIGIN);
    expect(resolveBrowserOAuthOrigin("https://memorya.naimjon.uz")).toBe("https://memorya.naimjon.uz");
    expect(resolveBrowserOAuthOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });
});
