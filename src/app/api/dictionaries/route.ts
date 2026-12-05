import { NextResponse } from "next/server";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  createUserDictionary,
  deleteWordsBySourceType,
  listUserDictionaries,
} from "@/lib/data/vocabulary-service";
import { sourceDictionaryCreateSchema, wordSourceSchema } from "@/lib/validation/schemas";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const dictionaries = await listUserDictionaries(auth.supabase, auth.user.id);
    return NextResponse.json({ dictionaries });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to load source dictionaries.",
      500,
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "dictionaries-create", 30, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = sourceDictionaryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid source dictionary payload.",
      400,
    );
  }

  try {
    const dictionary = await createUserDictionary(auth.supabase, auth.user.id, {
      title: parsed.data.title,
      sourceType: parsed.data.sourceType,
      cefrLevel: parsed.data.cefrLevel ?? null,
    });
    return NextResponse.json({ dictionary }, { status: 201 });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to create source dictionary.",
      500,
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "dictionaries-bulk-delete", 12, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many delete requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  const url = new URL(request.url);
  const rawSource = url.searchParams.get("sourceType");
  const parsedSource = wordSourceSchema.safeParse(rawSource);
  if (!parsedSource.success) {
    return jsonError("Valid sourceType query parameter is required.", 400);
  }

  try {
    const result = await deleteWordsBySourceType(
      auth.supabase,
      auth.user.id,
      parsedSource.data,
    );
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to delete words for source type.",
      500,
    );
  }
}
