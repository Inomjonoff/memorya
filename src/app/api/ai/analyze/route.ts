import { NextResponse } from "next/server";
import {
  analyzeEnglishEntryWithGemini,
  GeminiConfigError,
  GeminiQuotaError,
  GeminiUpstreamError,
} from "@/lib/ai/gemini";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { findDuplicateWord } from "@/lib/data/vocabulary-service";
import { analyzeWordRequestSchema } from "@/lib/validation/schemas";

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "ai-analyze", 15, 60_000);
  if (!limit.allowed) {
    return jsonError(
      `AI analysis rate limit reached. Wait ${limit.retryAfterSec}s before trying again.`,
      429,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = analyzeWordRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid entry.",
      400,
    );
  }

  try {
    const { analysis, model } = await analyzeEnglishEntryWithGemini(parsed.data.term);
    const existing = await findDuplicateWord(
      auth.supabase,
      auth.user.id,
      analysis.originalWord,
      analysis.partOfSpeech,
    );

    // Return preview only — never auto-save to vocabulary without user approval!
    return NextResponse.json({
      previewOnly: true,
      model,
      analysis,
      duplicateWordId: existing?.id ?? null,
    });
  } catch (error) {
    if (error instanceof GeminiConfigError) {
      return jsonError(error.message, 503);
    }
    if (error instanceof GeminiQuotaError) {
      return jsonError(error.message, 429);
    }
    if (error instanceof GeminiUpstreamError) {
      return jsonError(error.message, 502);
    }
    return jsonError("Unexpected error while analyzing word.", 500);
  }
}
