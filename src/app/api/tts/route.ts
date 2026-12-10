import { NextResponse } from "next/server";
import { checkRateLimit, jsonError } from "@/lib/api/route-helpers";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";
import { synthesizeSmartSpeech, TtsUnavailableError } from "@/lib/tts/server";
import { ttsRequestSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

const PUBLIC_MAX_TEXT_LENGTH = 160;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "anonymous";
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Invalid TTS request.", 400);
  }

  // Only pay the remote Supabase auth roundtrip when long text or explicit Gemini TTS is requested.
  const needsAuth =
    parsed.data.engine === "gemini" ||
    parsed.data.text.length > PUBLIC_MAX_TEXT_LENGTH;

  let userId: string | null = null;
  if (needsAuth && hasServerSupabaseEnv()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userId = user?.id ?? null;
    } catch {
      userId = null;
    }
  }

  const rateLimit = userId
    ? checkRateLimit(userId, "tts-auth", 120, 60_000)
    : checkRateLimit(`ip:${getClientIp(request)}`, "tts-public", 120, 60_000);

  if (!rateLimit.allowed) {
    return jsonError(
      `TTS rate limit reached. Wait ${rateLimit.retryAfterSec}s before trying again.`,
      429,
    );
  }

  if (!userId && parsed.data.text.length > PUBLIC_MAX_TEXT_LENGTH) {
    return jsonError(
      `Public preview pronunciation is limited to ${PUBLIC_MAX_TEXT_LENGTH} characters.`,
      403,
    );
  }

  if (!userId && parsed.data.engine === "gemini") {
    return jsonError("Authentication required for EmirAI TTS.", 401);
  }

  try {
    const result = await synthesizeSmartSpeech({
      text: parsed.data.text,
      accent: parsed.data.accent,
      rate: parsed.data.rate,
      engine: parsed.data.engine,
      allowGemini: Boolean(userId),
    });

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Length": String(result.buffer.byteLength),
        "X-TTS-Provider": result.provider,
        "Cache-Control":
          result.provider === "gemini"
            ? "private, max-age=86400"
            : "public, max-age=604800, s-maxage=604800",
      },
    });
  } catch (error) {
    if (error instanceof TtsUnavailableError) {
      return jsonError(error.message, 503);
    }
    return jsonError("Speech synthesis failed unexpectedly.", 502);
  }
}
