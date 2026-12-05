import { NextResponse } from "next/server";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { getGrammarLessonBySlug } from "@/lib/data/grammar-curriculum";
import {
  readGrammarProgressFromUser,
  saveGrammarAttemptForUser,
} from "@/lib/grammar/progress";
import { grammarAttemptSchema } from "@/lib/validation/schemas";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    progress: readGrammarProgressFromUser(auth.user),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "grammar-attempt", 40, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many requests. Retry in ${limit.retryAfterSec}s.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = grammarAttemptSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid grammar quiz attempt payload.",
      400,
    );
  }

  const lesson = getGrammarLessonBySlug(parsed.data.topicSlug);
  if (!lesson) {
    return jsonError("Unknown grammar lesson topic.", 404);
  }

  try {
    const result = await saveGrammarAttemptForUser(auth.supabase, auth.user, {
      topicSlug: lesson.slug,
      cefrLevel: lesson.cefrLevel,
      correctCount: parsed.data.correctCount,
      totalCount: parsed.data.totalCount,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to save grammar progress.",
      500,
    );
  }
}
