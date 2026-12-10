import { NextResponse } from "next/server";
import { contributeBatchToDictionaryBase } from "@/lib/ai/dictionary-base";
import { normalizeCefrLevel } from "@/lib/ai/sanitize";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  createWordForUser,
  DuplicateWordError,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import {
  cefrLevelSchema,
  learningStatusSchema,
  wordInputSchema,
  wordSourceSchema,
} from "@/lib/validation/schemas";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? undefined;
  const cefrParam = searchParams.get("cefr");
  const sourceParam = searchParams.get("source");
  const statusParam = searchParams.get("status");
  const limitParam = searchParams.get("limit");

  const cefr =
    cefrParam && cefrParam !== "all" && cefrLevelSchema.safeParse(cefrParam).success
      ? cefrLevelSchema.parse(cefrParam)
      : "all";
  const source =
    sourceParam && sourceParam !== "all" && wordSourceSchema.safeParse(sourceParam).success
      ? wordSourceSchema.parse(sourceParam)
      : "all";
  const status =
    statusParam && statusParam !== "all" && learningStatusSchema.safeParse(statusParam).success
      ? learningStatusSchema.parse(statusParam)
      : "all";
  const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
  const limit =
    parsedLimit && Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 3000)
      : undefined;

  try {
    const words = await listUserWords(auth.supabase, auth.user.id, {
      search,
      cefr,
      source,
      status,
      limit,
    });
    return NextResponse.json({ words });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to list vocabulary.",
      500,
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const raw =
    body && typeof body === "object" ? { ...(body as Record<string, unknown>) } : {};

  const cleanWord =
    typeof raw.word === "string" ? raw.word.trim().slice(0, 120) : "";
  const cleanUz =
    typeof raw.uzbek_translation === "string"
      ? raw.uzbek_translation.trim().slice(0, 400)
      : "";
  const cleanRu =
    typeof raw.russian_translation === "string"
      ? raw.russian_translation.trim().slice(0, 400)
      : "";
  const cleanDef =
    typeof raw.english_definition === "string"
      ? raw.english_definition.trim().slice(0, 1000)
      : "";

  const sanitizedBody = {
    ...raw,
    word: cleanWord,
    lemma:
      typeof raw.lemma === "string" && raw.lemma.trim()
        ? raw.lemma.trim().slice(0, 120)
        : cleanWord || undefined,
    part_of_speech:
      typeof raw.part_of_speech === "string" && raw.part_of_speech.trim()
        ? raw.part_of_speech.trim().slice(0, 60)
        : "word",
    cefr_level: normalizeCefrLevel(raw.cefr_level, "B1"),
    english_definition:
      cleanDef.length >= 2
        ? cleanDef
        : cleanWord
          ? `Meaning and usage of "${cleanWord}".`
          : "",
    uzbek_translation: cleanUz || cleanRu || cleanWord,
    russian_translation: cleanRu || cleanUz || cleanWord,
    examples: Array.isArray(raw.examples)
      ? raw.examples
          .filter(
            (ex): ex is Record<string, unknown> =>
              Boolean(ex && typeof ex === "object"),
          )
          .map((ex) => ({
            english_sentence:
              typeof ex.english_sentence === "string"
                ? ex.english_sentence.trim().slice(0, 500)
                : "",
            uzbek_translation:
              typeof ex.uzbek_translation === "string"
                ? ex.uzbek_translation.trim().slice(0, 500)
                : "",
            russian_translation:
              typeof ex.russian_translation === "string"
                ? ex.russian_translation.trim().slice(0, 500)
                : "",
          }))
          .filter((ex) => ex.english_sentence.length >= 3)
          .slice(0, 10)
      : [],
    relations: Array.isArray(raw.relations)
      ? raw.relations
          .filter(
            (rel): rel is Record<string, unknown> =>
              Boolean(rel && typeof rel === "object"),
          )
          .map((rel) => ({
            relation_type: rel.relation_type,
            related_term:
              typeof rel.related_term === "string"
                ? rel.related_term.trim().slice(0, 120)
                : "",
          }))
          .filter((rel) => rel.related_term.length >= 1)
          .slice(0, 40)
      : [],
  };

  const parsed = wordInputSchema.safeParse(sanitizedBody);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid vocabulary entry.",
      400,
      parsed.error.flatten(),
    );
  }

  try {
    const word = await createWordForUser(auth.supabase, auth.user.id, parsed.data);
    if (parsed.data.source_type === "gemini") {
      const firstEx = parsed.data.examples[0];
      await contributeBatchToDictionaryBase(
        auth.supabase,
        [
          {
            word: parsed.data.word,
            lemma: parsed.data.lemma || parsed.data.word,
            ipa: parsed.data.ipa ?? "",
            partOfSpeech: parsed.data.part_of_speech,
            cefrLevel: parsed.data.cefr_level,
            englishDefinition: parsed.data.english_definition,
            uzbekTranslation: parsed.data.uzbek_translation,
            russianTranslation: parsed.data.russian_translation,
            exampleSentence: firstEx?.english_sentence ?? "",
            exampleUzbek: firstEx?.uzbek_translation ?? "",
            exampleRussian: firstEx?.russian_translation ?? "",
          },
        ],
        "emir_ai",
        [],
        "emir_ai",
      );
    }
    return NextResponse.json({ word }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateWordError) {
      return NextResponse.json(
        {
          error: error.message,
          duplicate: true,
          existingWordId: error.existingWordId ?? null,
        },
        { status: 409 },
      );
    }
    return jsonError(
      error instanceof Error ? error.message : "Failed to save vocabulary word.",
      500,
    );
  }
}
