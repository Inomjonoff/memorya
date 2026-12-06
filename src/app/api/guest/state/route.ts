import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GUEST_COOKIE_NAME, verifyGuestToken } from "@/lib/auth/guest";
import {
  buildInitialGuestSnapshot,
  clearGuestCookieOnResponse,
  deleteGuestSnapshotFromDb,
  loadGuestSnapshotFromDb,
  sanitizeGuestSnapshot,
  saveGuestSnapshotToDb,
  setGuestCookieOnResponse,
} from "@/lib/auth/guest-server";
import { checkRateLimit, jsonError } from "@/lib/api/route-helpers";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";

export async function GET() {
  const cookieStore = await cookies();
  const token = await verifyGuestToken(cookieStore.get(GUEST_COOKIE_NAME)?.value);
  if (!token) {
    const res = NextResponse.json(
      { error: "Guest session missing or expired after 7 days of inactivity.", expired: true },
      { status: 401 },
    );
    clearGuestCookieOnResponse(res);
    return res;
  }

  const refreshedToken = { ...token, lastActiveAt: Date.now() };
  let snapshot = buildInitialGuestSnapshot(token.id);
  let dbStatus: "ok" | "missing" | "unavailable" = "unavailable";

  if (hasServerSupabaseEnv()) {
    const supabase = await createClient();
    const res = await loadGuestSnapshotFromDb(supabase, refreshedToken);
    dbStatus = res.status;
    if (res.status === "ok") {
      snapshot = res.snapshot;
    }
  }

  const response = NextResponse.json({
    ok: true,
    guestId: token.id,
    dbStatus,
    snapshot,
  });
  await setGuestCookieOnResponse(response, refreshedToken);
  return response;
}

export async function PUT(request: Request) {
  const cookieStore = await cookies();
  const token = await verifyGuestToken(cookieStore.get(GUEST_COOKIE_NAME)?.value);
  if (!token) {
    const res = NextResponse.json(
      { error: "Guest session missing or expired.", expired: true },
      { status: 401 },
    );
    clearGuestCookieOnResponse(res);
    return res;
  }

  const rate = checkRateLimit(token.id, "guest-save", 60, 60_000);
  if (!rate.allowed) {
    return jsonError(`Too many sync updates. Retry in ${rate.retryAfterSec}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const snapshot = sanitizeGuestSnapshot(body, token.id);
  snapshot.updatedAt = new Date().toISOString();

  const refreshedToken = { ...token, lastActiveAt: Date.now() };
  let saved = false;
  let unavailable = false;

  if (hasServerSupabaseEnv()) {
    const supabase = await createClient();
    const res = await saveGuestSnapshotToDb(supabase, refreshedToken, snapshot);
    saved = res.saved;
    unavailable = Boolean(res.unavailable);
  } else {
    unavailable = true;
  }

  const response = NextResponse.json({
    ok: true,
    saved,
    unavailable,
    updatedAt: snapshot.updatedAt,
  });
  await setGuestCookieOnResponse(response, refreshedToken);
  return response;
}

export async function DELETE() {
  const cookieStore = await cookies();
  const token = await verifyGuestToken(cookieStore.get(GUEST_COOKIE_NAME)?.value);

  if (token && hasServerSupabaseEnv()) {
    const supabase = await createClient();
    await deleteGuestSnapshotFromDb(supabase, token);
  }

  const response = NextResponse.json({ ok: true });
  clearGuestCookieOnResponse(response);
  return response;
}
