import { NextResponse } from "next/server";
import { purgeExpiredGuestsInDb } from "@/lib/auth/guest-server";
import { checkRateLimit, jsonError } from "@/lib/api/route-helpers";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";

async function handleCleanup(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get("authorization") ?? "";
    if (authHeader !== `Bearer ${cronSecret}`) {
      return jsonError("Unauthorized cron invocation.", 401);
    }
  }

  const rate = checkRateLimit("guest-cleanup", "cron", 12, 60_000);
  if (!rate.allowed) {
    return jsonError(`Too many cleanup requests. Retry in ${rate.retryAfterSec}s.`, 429);
  }

  if (!hasServerSupabaseEnv()) {
    return NextResponse.json({
      ok: true,
      purgedCount: 0,
      skipped: "Supabase environment not configured.",
    });
  }

  const supabase = await createClient();
  const purgedCount = await purgeExpiredGuestsInDb(supabase);

  return NextResponse.json({
    ok: true,
    purgedCount: purgedCount ?? 0,
    migrationApplied: purgedCount !== null,
  });
}

export async function GET(request: Request) {
  return handleCleanup(request);
}

export async function POST(request: Request) {
  return handleCleanup(request);
}
