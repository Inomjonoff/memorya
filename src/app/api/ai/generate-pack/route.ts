import { NextResponse } from "next/server";
import {
  contributeBatchToDictionaryBase,
  findDictionaryBaseCandidatesForPrompt,
  findDictionaryBaseEntriesForTerms,
} from "@/lib/ai/dictionary-base";
import {
  enrichMovieWordsWithGemini,
  GeminiConfigError,
  GeminiQuotaError,
  GeminiUpstreamError,
  generateWordPackWithGemini,
} from "@/lib/ai/gemini";
import { extractPromptCriteria, parseMovieWordsList } from "@/lib/ai/intent";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  createWordsBatchForUser,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { normalizeWord } from "@/lib/utils";
import { aiBatchRequestSchema, type AiBatchEntry } from "@/lib/validation/schemas";

export const maxDuration = 60;

function formatSourceLabel(cacheHits: number, aiGenerated: number, aiModel: string): string {
  if (aiGenerated === 0 && cacheHits > 0) return "dictionary-base";
  if (cacheHits > 0 && aiGenerated > 0) return `dictionary-base + ${aiModel}`;
  return aiModel;
}

function mergeDistinctEntries(
  primary: AiBatchEntry[],
  secondary: AiBatchEntry[],
): AiBatchEntry[] {
  const seen = new Set<string>();
  const merged: AiBatchEntry[] = [];
  for (const entry of [...primary, ...secondary]) {
    const norm = normalizeWord(entry.word);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    merged.push(entry);
  }
  return merged;
}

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
    const requestExcludedNorms = new Set([
      ...existingNormSet,
      ...parsed.data.excludeWords.map((w) => normalizeWord(w)).filter(Boolean),
    ]);

    if (parsed.data.mode === "movie_words") {
      const parsedTerms = parseMovieWordsList(parsed.data.input, 50);
      if (parsedTerms.length === 0) {
        return jsonError(
          "Could not detect English words in your input. Separate words with commas or new lines.",
          400,
        );
      }

      const alreadyInLibrary: string[] = [];
      const neededTerms: string[] = [];
      for (const term of parsedTerms) {
        if (requestExcludedNorms.has(normalizeWord(term))) {
          alreadyInLibrary.push(term);
        } else {
          neededTerms.push(term);
        }
      }

      if (neededTerms.length === 0) {
        return NextResponse.json({
          mode: "movie_words",
          autoSaved: false,
          model: "dictionary-base",
          cacheHitsCount: 0,
          aiGeneratedCount: 0,
          entries: [],
          savedWords: [],
          skippedDuplicates: alreadyInLibrary.map((word) => ({ word })),
        });
      }

      // 1. Resolve matching entries from Shared Dictionary Base first
      const baseLookup = await findDictionaryBaseEntriesForTerms(
        auth.supabase,
        neededTerms,
      );

      let aiEntries: AiBatchEntry[] = [];
      let aiModel = "EmirAI";

      // 2. Call EmirAI ONLY for terms absent from Dictionary Base
      if (baseLookup.missingTerms.length > 0) {
        const enriched = await enrichMovieWordsWithGemini({
          rawInput: baseLookup.missingTerms.join("\n"),
          excludedWords: Array.from(requestExcludedNorms),
        });
        aiEntries = enriched.entries;
        aiModel = enriched.model;

        if (aiEntries.length > 0) {
          await contributeBatchToDictionaryBase(
            auth.supabase,
            aiEntries,
            aiModel,
            ["media"],
            "emir_ai",
          );
        }
      }

      const entries = mergeDistinctEntries(baseLookup.entries, aiEntries);
      const model = formatSourceLabel(
        baseLookup.entries.length,
        aiEntries.length,
        aiModel,
      );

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
          cacheHitsCount: baseLookup.entries.length,
          aiGeneratedCount: aiEntries.length,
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
        cacheHitsCount: baseLookup.entries.length,
        aiGeneratedCount: aiEntries.length,
        entries: entries.map((entry) => ({
          ...entry,
          alreadyExists: existingNormSet.has(normalizeWord(entry.word)),
        })),
        savedWords: [],
        skippedDuplicates: alreadyInLibrary.map((word) => ({ word })),
      });
    }

    // Prompt mode: 1) Check Shared Dictionary Base excluding user's own words;
    // 2) Only call EmirAI if non-duplicate base matches fall short of requested count (or all matched base words are already in user's vocabulary).
    const criteria = extractPromptCriteria(
      parsed.data.input,
      parsed.data.requestedCount,
    );

    const baseResult = await findDictionaryBaseCandidatesForPrompt(
      auth.supabase,
      criteria,
      requestExcludedNorms,
    );

    const remainingNeeded = Math.max(0, criteria.count - baseResult.entries.length);
    let aiEntries: AiBatchEntry[] = [];
    let aiModel = "EmirAI";

    if (remainingNeeded > 0) {
      const prioritizedExisting = [
        ...existingWords.filter(
          (w) => !criteria.cefrLevel || w.cefr_level === criteria.cefrLevel,
        ),
        ...existingWords.filter(
          (w) => criteria.cefrLevel && w.cefr_level !== criteria.cefrLevel,
        ),
      ].map((w) => w.word);

      const aiExcludedWords = Array.from(
        new Set([
          ...baseResult.entries.map((e) => e.word),
          ...parsed.data.excludeWords,
          ...prioritizedExisting,
        ]),
      );

      const generated = await generateWordPackWithGemini({
        prompt: parsed.data.input,
        requestedCount: remainingNeeded,
        excludedWords: aiExcludedWords,
      });

      aiEntries = generated.entries;
      aiModel = generated.model;

      if (aiEntries.length > 0) {
        await contributeBatchToDictionaryBase(
          auth.supabase,
          aiEntries,
          aiModel,
          criteria.topicKeywords,
          "emir_ai",
        );
      }
    }

    const entries = mergeDistinctEntries(baseResult.entries, aiEntries).slice(
      0,
      criteria.count,
    );
    const model = formatSourceLabel(
      baseResult.entries.length,
      aiEntries.length,
      aiModel,
    );

    if (parsed.data.autoSave && entries.length > 0) {
      const { savedWords, skippedDuplicates } = await createWordsBatchForUser(
        auth.supabase,
        auth.user.id,
        entries,
        {
          sourceType: "gemini",
          unitId: parsed.data.unitId ?? null,
          unitTitle: parsed.data.unitTitle || null,
          modelUsed: model,
        },
      );

      return NextResponse.json({
        mode: "prompt",
        autoSaved: true,
        model,
        cacheHitsCount: baseResult.entries.length,
        aiGeneratedCount: aiEntries.length,
        entries,
        savedWords,
        skippedDuplicates,
      });
    }

    return NextResponse.json({
      mode: "prompt",
      autoSaved: false,
      model,
      cacheHitsCount: baseResult.entries.length,
      aiGeneratedCount: aiEntries.length,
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
