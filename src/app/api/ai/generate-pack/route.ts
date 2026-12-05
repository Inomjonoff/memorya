import { NextResponse } from "next/server";
import {
  enrichMovieWordsWithGemini,
  GeminiConfigError,
  GeminiQuotaError,
  GeminiUpstreamError,
  generateWordPackWithGemini,
} from "@/lib/ai/gemini";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  createWordsBatchForUser,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { normalizeWord } from "@/lib/utils";
import { aiBatchRequestSchema } from "@/lib/validation/schemas";

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "ai-generate-pack", 12, 60_000);
  if (!limit.allowed) {
    return jsonError(
      `AI batch rate limit reached. Wait ${limit.retryAfterSec}s before trying again.`,
      429,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = aiBatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid AI batch request.",
      400,
    );
  }

  try {
    const existingWords = await listUserWords(auth.supabase, auth.user.id);
    const existingNormSet = new Set(existingWords.map((w) => w.normalized_word));
    const excludedWords = Array.from(
      new Set([
        ...existingWords.map((w) => w.word),
        ...parsed.data.excludeWords,
      ]),
    );

    if (parsed.data.mode === "movie_words") {
      const { entries, alreadyInLibrary, model } =
        await enrichMovieWordsWithGemini({
          rawInput: parsed.data.input,
          excludedWords,
        });

      if (parsed.data.autoSave && entries.length > 0) {
        const { savedWords, skippedDuplicates } = await createWordsBatchForUser(
          auth.supabase,
          auth.user.id,
          entries,
          {
            sourceType: "gemini",
            unitId: parsed.data.unitId ?? null,
            unitTitle: parsed.data.unitTitle || "Movie & Media Notes",
            modelUsed: model,
          },
        );

        return NextResponse.json({
          mode: "movie_words",
          autoSaved: true,
          model,
          entries,
          savedWords,
          skippedDuplicates: [
            ...alreadyInLibrary.map((word) => ({ word })),
            ...skippedDuplicates,
          ],
        });
      }

      return NextResponse.json({
        mode: "movie_words",
        autoSaved: false,
        model,
        entries: entries.map((entry) => ({
          ...entry,
          alreadyExists: existingNormSet.has(normalizeWord(entry.word)),
        })),
        savedWords: [],
        skippedDuplicates: alreadyInLibrary.map((word) => ({ word })),
      });
    }

    const { entries, model } = await generateWordPackWithGemini({
      prompt: parsed.data.input,
      requestedCount: parsed.data.requestedCount,
      excludedWords,
    });

    if (parsed.data.autoSave && entries.length > 0) {
      const { savedWords, skippedDuplicates } = await createWordsBatchForUser(
        auth.supabase,
        auth.user.id,
        entries,
        {
          sourceType: "gemini",
          unitTitle: parsed.data.unitTitle || null,
          modelUsed: model,
        },
      );

      return NextResponse.json({
        mode: "prompt",
        autoSaved: true,
        model,
        entries,
        savedWords,
        skippedDuplicates,
      });
    }

    return NextResponse.json({
      mode: "prompt",
      autoSaved: false,
      model,
      entries: entries.map((entry) => ({
        ...entry,
        alreadyExists: existingNormSet.has(normalizeWord(entry.word)),
      })),
      savedWords: [],
      skippedDuplicates: [],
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
    return jsonError(
      error instanceof Error ? error.message : "Failed to generate vocabulary pack.",
      500,
    );
  }
}
