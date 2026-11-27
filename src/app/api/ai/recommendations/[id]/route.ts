import { NextResponse } from "next/server";
import { analyzeEnglishEntryWithGemini } from "@/lib/ai/gemini";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { createWordForUser, DuplicateWordError } from "@/lib/data/vocabulary-service";
import type { WordInput } from "@/lib/data/service-types";
import { recommendationActionSchema } from "@/lib/validation/schemas";
import type { AiRecommendation } from "@/types/database";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = recommendationActionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid action.", 400);
  }

  const { data: recData, error: fetchErr } = await auth.supabase
    .from("ai_recommendations")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (fetchErr) return jsonError(fetchErr.message, 500);
  if (!recData) return jsonError("Recommendation not found.", 404);

  const rec = recData as AiRecommendation;

  if (parsed.data.action === "reject" || parsed.data.action === "save_for_later") {
    const newStatus = parsed.data.action === "reject" ? "rejected" : "saved_for_later";
    const { data: updated, error } = await auth.supabase
      .from("ai_recommendations")
      .update({ status: newStatus })
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .select("*")
      .single();

    if (error) return jsonError(error.message, 500);
    return NextResponse.json({ recommendation: updated });
  }

  // User explicitly approved adding this recommendation to their vocabulary.
  // Enrich via Gemini if available, or fall back to the recommendation's core definition cleanly.
  let savedWordId = rec.accepted_word_id;
  if (!savedWordId) {
    let enrichedInput: WordInput = {
      word: rec.suggested_word,
      lemma: rec.suggested_word,
      ipa: null as string | null,
      part_of_speech: rec.part_of_speech,
      cefr_level: rec.cefr_level,
      cefr_confidence: 0.8 as number | null,
      source_type: "gemini" as const,
      english_definition: rec.short_definition,
      uzbek_translation: rec.uzbek_translation,
      russian_translation: rec.russian_translation,
      usage_notes: rec.reason,
      common_mistakes: null as string | null,
      difficulty_explanation: null as string | null,
      examples: [] as Array<{
        english_sentence: string;
        uzbek_translation: string;
        russian_translation: string;
      }>,
      relations: rec.related_known_words.map((term) => ({
        relation_type: "related" as const,
        related_term: term,
      })),
    };

    try {
      const { analysis } = await analyzeEnglishEntryWithGemini(rec.suggested_word);
      enrichedInput = {
        word: analysis.originalWord,
        lemma: analysis.lemma,
        ipa: analysis.ipa,
        part_of_speech: analysis.partOfSpeech,
        cefr_level: analysis.cefrLevel,
        cefr_confidence: analysis.cefrConfidence,
        source_type: "gemini",
        english_definition: analysis.englishDefinition,
        uzbek_translation: analysis.uzbekTranslation,
        russian_translation: analysis.russianTranslation,
        usage_notes: analysis.usageNotes,
        common_mistakes: analysis.commonMistakes,
        difficulty_explanation: analysis.difficultyExplanation,
        examples: analysis.examples.map((ex) => ({
          english_sentence: ex.englishSentence,
          uzbek_translation: ex.uzbekTranslation,
          russian_translation: ex.russianTranslation,
        })),
        relations: [
          ...analysis.synonyms.map((s) => ({ relation_type: "synonym" as const, related_term: s })),
          ...analysis.antonyms.map((a) => ({ relation_type: "antonym" as const, related_term: a })),
          ...analysis.wordFamily.map((wf) => ({ relation_type: "word_family" as const, related_term: wf })),
          ...analysis.commonCollocations.map((c) => ({ relation_type: "collocation" as const, related_term: c })),
          ...analysis.relatedVocabulary.map((r) => ({ relation_type: "related" as const, related_term: r })),
        ],
      };
    } catch {
      // Keep core recommendation fields if enrichment call is unavailable or rate-limited
    }

    try {
      const created = await createWordForUser(auth.supabase, auth.user.id, enrichedInput);
      savedWordId = created.id;
    } catch (error) {
      if (error instanceof DuplicateWordError && error.existingWordId) {
        savedWordId = error.existingWordId;
      } else {
        return jsonError(
          error instanceof Error ? error.message : "Could not save accepted recommendation.",
          500,
        );
      }
    }
  }

  const { data: updated, error: updateErr } = await auth.supabase
    .from("ai_recommendations")
    .update({
      status: "accepted",
      accepted_word_id: savedWordId,
    })
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (updateErr) return jsonError(updateErr.message, 500);
  return NextResponse.json({ recommendation: updated, wordId: savedWordId });
}
