import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { parseVocabularyCsv } from "@/lib/csv/vocab-csv";
import { OPEN_CEFR_STARTER_WORDS } from "@/lib/data/open-cefr-starter";
import { createWordForUser, DuplicateWordError } from "@/lib/data/vocabulary-service";
import { wordSourceSchema } from "@/lib/validation/schemas";

const importRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(200).default("vocabulary-import.csv"),
  csvText: z.string().min(1).max(5_000_000),
  defaultSource: wordSourceSchema.default("cefr"),
  unitId: z.string().uuid().nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "csv-import", 10, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many import requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = importRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid CSV import payload.", 400, parsed.error.flatten());
  }

  const csvResult = parseVocabularyCsv(
    parsed.data.csvText,
    parsed.data.defaultSource,
    auth.profile.default_cefr_level,
  );

  if (csvResult.totalRows === 0) {
    return jsonError("CSV file contains no data rows.", 400);
  }

  if (csvResult.totalRows > 1500) {
    return jsonError("Please import up to 1,500 rows per CSV batch.", 400);
  }

  const { data: batch, error: batchErr } = await auth.supabase
    .from("import_batches")
    .insert({
      user_id: auth.user.id,
      file_name: parsed.data.fileName,
      source_type: parsed.data.defaultSource,
      total_rows: csvResult.totalRows,
      status: "processing",
    })
    .select("*")
    .single();

  if (batchErr || !batch) {
    return jsonError("Failed to create import batch log.", 500);
  }

  let insertedRows = 0;
  let skippedDuplicates = 0;
  const errors = [...csvResult.errors];

  for (const row of csvResult.validRows) {
    try {
      await createWordForUser(
        auth.supabase,
        auth.user.id,
        {
          word: row.data.word,
          lemma: row.data.word,
          ipa: row.data.ipa || null,
          part_of_speech: row.data.part_of_speech,
          cefr_level: row.data.cefr_level,
          source_type: row.data.source_type,
          unit_id: parsed.data.unitId ?? null,
          book_number: row.data.book_number ?? null,
          unit_number: row.data.unit_number ?? null,
          unit_title: row.data.unit_title || null,
          english_definition: row.data.english_definition,
          uzbek_translation: row.data.uzbek_translation,
          russian_translation: row.data.russian_translation,
          examples: row.data.example_en
            ? [
                {
                  english_sentence: row.data.example_en,
                  uzbek_translation: row.data.example_uz || "",
                  russian_translation: row.data.example_ru || "",
                },
              ]
            : [],
          relations: [],
        },
        batch.id,
      );
      insertedRows += 1;
    } catch (error) {
      if (error instanceof DuplicateWordError) {
        skippedDuplicates += 1;
      } else {
        errors.push({
          row: row.rowNumber,
          word: row.data.word,
          reason: error instanceof Error ? error.message : "Failed to insert row",
        });
      }
    }
  }

  const { data: finalBatch } = await auth.supabase
    .from("import_batches")
    .update({
      inserted_rows: insertedRows,
      skipped_duplicates: skippedDuplicates,
      error_rows: errors.length,
      status: "completed",
      error_summary: errors.slice(0, 50),
    })
    .eq("id", batch.id)
    .select("*")
    .single();

  return NextResponse.json({
    batch: finalBatch ?? batch,
    insertedRows,
    skippedDuplicates,
    errorRows: errors.length,
    errors: errors.slice(0, 25),
  });
}

// Optional user-triggered open CEFR starter sample (never auto-inserted on signup)
export async function PATCH() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let inserted = 0;
  let skipped = 0;

  for (const seed of OPEN_CEFR_STARTER_WORDS) {
    try {
      await createWordForUser(auth.supabase, auth.user.id, {
        word: seed.word,
        lemma: seed.lemma,
        ipa: seed.ipa,
        part_of_speech: seed.part_of_speech,
        cefr_level: seed.cefr_level,
        cefr_confidence: seed.cefr_confidence,
        source_type: "cefr",
        english_definition: seed.english_definition,
        uzbek_translation: seed.uzbek_translation,
        russian_translation: seed.russian_translation,
        usage_notes: seed.usage_notes,
        common_mistakes: seed.common_mistakes,
        difficulty_explanation: seed.difficulty_explanation,
        examples: seed.examples,
        relations: [
          ...seed.synonyms.map((s) => ({
            relation_type: "synonym" as const,
            related_term: s,
          })),
          ...seed.collocations.map((c) => ({
            relation_type: "collocation" as const,
            related_term: c,
          })),
        ],
      });
      inserted += 1;
    } catch (error) {
      if (error instanceof DuplicateWordError) {
        skipped += 1;
      } else {
        return jsonError(
          error instanceof Error ? error.message : "Starter import failed.",
          500,
        );
      }
    }
  }

  return NextResponse.json({ inserted, skipped });
}
