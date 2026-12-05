import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { deleteUserDictionary } from "@/lib/data/vocabulary-service";

const uuidSchema = z.string().uuid();

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "dictionaries-delete", 20, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many delete requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError("Invalid dictionary identifier.", 400);
  }

  const url = new URL(request.url);
  const deleteWords = url.searchParams.get("deleteWords") === "true";

  try {
    const result = await deleteUserDictionary(
      auth.supabase,
      auth.user.id,
      parsedId.data,
      deleteWords,
    );
    if (!result.deletedDictionary) {
      return jsonError("Source dictionary not found.", 404);
    }
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to delete source dictionary.",
      500,
    );
  }
}
