import { NextResponse } from "next/server";
import { contributeBatchToDictionaryBase } from "@/lib/ai/dictionary-base";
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

  const parsed = wordInputSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid vocabulary entry.", 400, parsed.error.flatten());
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
