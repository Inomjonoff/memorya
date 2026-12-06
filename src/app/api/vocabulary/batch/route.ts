import { NextResponse } from "next/server";
import { contributeBatchToDictionaryBase } from "@/lib/ai/dictionary-base";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { createWordsBatchForUser } from "@/lib/data/vocabulary-service";
import { vocabularyBatchSaveSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "vocab-batch-save", 20, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many batch save requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = vocabularyBatchSaveSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid vocabulary batch payload.",
      400,
    );
  }

  try {
    const result = await createWordsBatchForUser(
      auth.supabase,
      auth.user.id,
      parsed.data.entries,
      {
        sourceType: parsed.data.sourceType,
        unitId: parsed.data.unitId ?? null,
        unitTitle: parsed.data.unitTitle ?? null,
      },
    );

    if (
      parsed.data.sourceType === "gemini" ||
      parsed.data.sourceType === "cefr"
    ) {
      await contributeBatchToDictionaryBase(
        auth.supabase,
        parsed.data.entries,
        "user-curated-batch",
        [],
        parsed.data.sourceType === "gemini" ? "emir_ai" : "curated",
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to save generated words.",
      500,
    );
  }
}
