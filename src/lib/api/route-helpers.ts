import { NextResponse } from "next/server";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";
import { ensureUserProfile } from "@/lib/data/vocabulary-service";
import type { Profile } from "@/types/database";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const rateWindowMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  userId: string,
  bucket: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const key = `${userId}:${bucket}`;
  const now = Date.now();
  const entry = rateWindowMap.get(key);

  if (!entry || entry.resetAt <= now) {
    rateWindowMap.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      error: message,
      ...(details !== undefined ? { details } : {}),
    },
    { status },
  );
}

export async function requireApiUser(): Promise<
  | { ok: true; supabase: SupabaseClient; user: User; profile: Profile }
  | { ok: false; response: NextResponse }
> {
  if (!hasServerSupabaseEnv()) {
    return {
      ok: false,
      response: jsonError(
        "Supabase environment variables are not configured.",
        503,
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: jsonError("Authentication required.", 401),
    };
  }

  const profile = await ensureUserProfile(supabase, user);
  return { ok: true, supabase, user, profile };
}
