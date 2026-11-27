import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GeminiConfigError,
  GeminiQuotaError,
  GeminiUpstreamError,
  generateRecommendationsWithGemini,
} from "@/lib/ai/gemini";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { listUserWords } from "@/lib/data/vocabulary-service";
import { computeWeaknessScore } from "@/lib/srs/fsrs";
import { normalizeWord } from "@/lib/utils";

const generateReqSchema = z.object({
  count: z.number().int().min(3).max(10).default(6),
});

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("ai_recommendations")
    .select("*")
    .eq("user_id", auth.user.id)
    .in("status", ["pending", "saved_for_later"])
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) {
    return jsonError(error.message, 500);
  }

  return NextResponse.json({ recommendations: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "ai-recommendations", 6, 60_000);
  if (!limit.allowed) {
    return jsonError(
      `Recommendation limit reached. Retry in ${limit.retryAfterSec}s.`,
      429,
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty POST body
  }

  const parsed = generateReqSchema.safeParse(body);
  const count = parsed.success ? parsed.data.count : 6;

  try {
    const [words, existingRecsRes] = await Promise.all([
      listUserWords(auth.supabase, auth.user.id),
      auth.supabase
        .from("ai_recommendations")
        .select("normalized_word, status")
        .eq("user_id", auth.user.id),
    ]);

    if (words.length < 3) {
      return jsonError(
        "Add at least 3 vocabulary words first so MEMORYA can analyze your knowledge graph.",
        400,
      );
    }

    const knownWords = words
      .filter((w) => w.progress?.status === "mastered" || w.progress?.status === "reviewing")
      .map((w) => ({
        word: w.word,
        cefr_level: w.cefr_level,
        part_of_speech: w.part_of_speech,
      }));

    const learningWords = words
      .filter((w) => !w.progress || w.progress.status === "new" || w.progress.status === "learning")
      .map((w) => ({
        word: w.word,
        cefr_level: w.cefr_level,
        part_of_speech: w.part_of_speech,
      }));

    const weakWords = words
      .filter((w) => computeWeaknessScore(w.progress) > 0)
      .slice(0, 15)
      .map((w) => ({
        word: w.word,
        cefr_level: w.cefr_level,
      }));

    const excludedWords = Array.from(
      new Set([
        ...words.map((w) => w.normalized_word),
        ...(existingRecsRes.data ?? []).map((r) => r.normalized_word as string),
      ]),
    );

    const { recommendations, model } = await generateRecommendationsWithGemini({
      targetCefrLevel: auth.profile.default_cefr_level,
      knownWords: knownWords.length > 0 ? knownWords : learningWords,
      learningWords,
      weakWords,
      excludedWords,
      count,
    });

    const excludedSet = new Set(excludedWords);
    const freshRows = recommendations
      .filter((rec) => !excludedSet.has(normalizeWord(rec.suggestedWord)))
      .map((rec) => ({
        user_id: auth.user.id,
        suggested_word: rec.suggestedWord.trim(),
        normalized_word: normalizeWord(rec.suggestedWord),
        cefr_level: rec.cefrLevel,
        part_of_speech: rec.partOfSpeech.trim().toLowerCase(),
        uzbek_translation: rec.uzbekTranslation.trim(),
        russian_translation: rec.russianTranslation.trim(),
        short_definition: rec.shortDefinition.trim(),
        reason: rec.reason.trim(),
        related_known_words: rec.relatedKnownWords,
        status: "pending",
      }));

    if (freshRows.length === 0) {
      return NextResponse.json({ recommendations: [], model });
    }

    const { data: inserted, error: insertErr } = await auth.supabase
      .from("ai_recommendations")
      .upsert(freshRows, {
        onConflict: "user_id,normalized_word",
        ignoreDuplicates: true,
      })
      .select("*");

    if (insertErr) {
      return jsonError(insertErr.message, 500);
    }

    return NextResponse.json({
      recommendations: inserted ?? [],
      model,
    });
  } catch (error) {
    if (error instanceof GeminiConfigError) return jsonError(error.message, 503);
    if (error instanceof GeminiQuotaError) return jsonError(error.message, 429);
    if (error instanceof GeminiUpstreamError) return jsonError(error.message, 502);
    return jsonError("Failed to generate AI recommendations.", 500);
  }
}
