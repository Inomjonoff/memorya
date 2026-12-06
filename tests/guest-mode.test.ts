import { describe, expect, it } from "vitest";
import {
  createGuestCredentials,
  GUEST_INACTIVITY_MS,
  signGuestToken,
  verifyGuestToken,
} from "@/lib/auth/guest";
import {
  buildDashboardSummaryFromGuestSnapshot,
  buildInitialGuestSnapshot,
  sanitizeGuestSnapshot,
} from "@/lib/auth/guest-server";

describe("Guest mode signed tokens & 7-day inactivity expiry", () => {
  it("signs and verifies a valid fresh guest token", async () => {
    const creds = createGuestCredentials();
    const token = await signGuestToken(creds);
    const verified = await verifyGuestToken(token);

    expect(verified).not.toBeNull();
    expect(verified?.id).toBe(creds.id);
    expect(verified?.sec).toBe(creds.sec);
  });

  it("rejects tampered tokens", async () => {
    const creds = createGuestCredentials();
    const token = await signGuestToken(creds);
    const tampered = `${token.slice(0, -4)}AAAA`;

    expect(await verifyGuestToken(tampered)).toBeNull();
    expect(await verifyGuestToken("not.a.valid.token")).toBeNull();
    expect(await verifyGuestToken(null)).toBeNull();
  });

  it("expires tokens inactive for more than 7 days", async () => {
    const creds = createGuestCredentials();
    creds.lastActiveAt = Date.now() - GUEST_INACTIVITY_MS - 60_000;
    const staleToken = await signGuestToken(creds);

    expect(await verifyGuestToken(staleToken)).toBeNull();
  });

  it("creates starter guest snapshot and computes live dashboard counts", () => {
    const snap = buildInitialGuestSnapshot("00000000-0000-4000-8000-000000000999", "uz");
    expect(snap.words.length).toBeGreaterThanOrEqual(6);

    const sanitized = sanitizeGuestSnapshot(
      { ...snap, profile: { ...snap.profile, display_name: "Tester" } },
      snap.profile.id,
    );
    expect(sanitized.profile.display_name).toBe("Tester");

    const dashboard = buildDashboardSummaryFromGuestSnapshot(sanitized);
    expect(dashboard.totalWords).toBe(snap.words.length);
    expect(dashboard.learnedWords).toBe(0);
    expect(dashboard.cefrProgress.length).toBe(6);
  });
});
