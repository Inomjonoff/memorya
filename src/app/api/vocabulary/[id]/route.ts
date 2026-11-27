import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  deleteWordForUser,
  DuplicateWordError,
  getWordBundleById,
  updateWordForUser,
} from "@/lib/data/vocabulary-service";
import { wordUpdateSchema } from "@/lib/validation/schemas";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return jsonError("Invalid word ID.", 400);
  }

  try {
    const result = await getWordBundleById(auth.supabase, auth.user.id, id);
    if (!result) return jsonError("Word not found.", 404);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to fetch word details.",
      500,
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return jsonError("Invalid word ID.", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = wordUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Validation failed.", 400, parsed.error.flatten());
  }

  try {
    const word = await updateWordForUser(auth.supabase, auth.user.id, id, parsed.data);
    return NextResponse.json({ word });
  } catch (error) {
    if (error instanceof DuplicateWordError) {
      return jsonError(error.message, 409);
    }
    return jsonError(
      error instanceof Error ? error.message : "Failed to update word.",
      500,
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return jsonError("Invalid word ID.", 400);
  }

  try {
    const deleted = await deleteWordForUser(auth.supabase, auth.user.id, id);
    if (!deleted) return jsonError("Word not found or cannot be deleted.", 404);
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to delete word.",
      500,
    );
  }
}
