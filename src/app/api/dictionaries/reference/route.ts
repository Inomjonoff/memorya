import { NextResponse } from "next/server";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  deleteReferencePackForUser,
  importReferencePackForUser,
} from "@/lib/data/vocabulary-service";
import { referencePackImportSchema } from "@/lib/validation/schemas";

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "reference-pack-import", 15, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = referencePackImportSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Valid reference packId is required.", 400);
  }

  try {
    const result = await importReferencePackForUser(
      auth.supabase,
      auth.user.id,
      parsed.data.packId,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to import reference table.",
      500,
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  let rawPackId: unknown = url.searchParams.get("packId");
  if (!rawPackId) {
    try {
      const body = (await request.json()) as { packId?: unknown };
      rawPackId = body?.packId;
    } catch {
      rawPackId = null;
    }
  }

  const parsed = referencePackImportSchema.safeParse({ packId: rawPackId });
  if (!parsed.success) {
    return jsonError("Valid reference packId is required.", 400);
  }

  try {
    const result = await deleteReferencePackForUser(
      auth.supabase,
      auth.user.id,
      parsed.data.packId,
    );
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to delete reference table.",
      500,
    );
  }
}
