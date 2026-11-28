import { describe, expect, it } from "vitest";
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
});
