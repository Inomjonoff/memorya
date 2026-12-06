import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  createGuestCredentials,
  GUEST_COOKIE_NAME,
  verifyGuestToken,
} from "@/lib/auth/guest";
import {
  buildInitialGuestSnapshot,
  loadGuestSnapshotFromDb,
  saveGuestSnapshotToDb,
  setGuestCookieOnResponse,
} from "@/lib/auth/guest-server";
import { checkRateLimit, jsonError } from "@/lib/api/route-helpers";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";
import type { InterfaceLanguage } from "@/types/database";

export async function POST(request: Request) {
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "guest-start";
  const rate = checkRateLimit(clientIp, "guest-start", 20, 60_000);
  if (!rate.allowed) {
    return jsonError(`Too many requests. Retry in ${rate.retryAfterSec}s.`, 429);
  }

  let preferredLanguage: InterfaceLanguage = "uz";
  try {
    const body = (await request.json().catch(() => ({}))) as {
      preferredLanguage?: unknown;
    };
    if (
      body.preferredLanguage === "uz" ||
      body.preferredLanguage === "en" ||
      body.preferredLanguage === "ru"
    ) {
      preferredLanguage = body.preferredLanguage;
    }
  } catch {
    // Ignore optional body parse issues
  }

  const cookieStore = await cookies();
  const existingToken = await verifyGuestToken(
    cookieStore.get(GUEST_COOKIE_NAME)?.value,
  );

  const credentials = existingToken
    ? { ...existingToken, lastActiveAt: Date.now() }
    : createGuestCredentials();

  let snapshot = buildInitialGuestSnapshot(credentials.id, preferredLanguage);
  let savedToDb = false;

  if (hasServerSupabaseEnv()) {
    const supabase = await createClient();
    if (existingToken) {
      const loaded = await loadGuestSnapshotFromDb(supabase, credentials);
      if (loaded.status === "ok") {
        snapshot = loaded.snapshot;
        savedToDb = true;
      } else {
        const saved = await saveGuestSnapshotToDb(supabase, credentials, snapshot);
        savedToDb = saved.saved;
      }
    } else {
      const saved = await saveGuestSnapshotToDb(supabase, credentials, snapshot);
      savedToDb = saved.saved;
    }
  }

  const response = NextResponse.json({
    ok: true,
    guestId: credentials.id,
    savedToDb,
    snapshot,
  });

  await setGuestCookieOnResponse(response, credentials);
  return response;
}
