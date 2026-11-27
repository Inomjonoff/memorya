import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  applyQuizSubmission,
  applyReviewMutation,
  upsertStudySession,
} from "@/lib/data/vocabulary-service";
import { syncBatchSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = syncBatchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid sync payload.", 400, parsed.error.flatten());
  }

  const acknowledgedIds: string[] = [];
  const failedIds: Array<{ id: string; reason: string }> = [];

  for (const session of parsed.data.sessions) {
    try {
      await upsertStudySession(auth.supabase, auth.user.id, session);
      acknowledgedIds.push(session.clientSessionId);
    } catch (error) {
      failedIds.push({
        id: session.clientSessionId,
        reason: error instanceof Error ? error.message : "Session sync failed",
      });
    }
  }

  for (const review of parsed.data.reviews) {
    try {
      await applyReviewMutation(auth.supabase, auth.user.id, review);
      acknowledgedIds.push(review.clientEventId);
    } catch (error) {
      failedIds.push({
        id: review.clientEventId,
        reason: error instanceof Error ? error.message : "Review sync failed",
      });
    }
  }

  for (const quiz of parsed.data.quizzes) {
    try {
      await applyQuizSubmission(auth.supabase, auth.user.id, quiz);
      acknowledgedIds.push(quiz.clientQuizId);
    } catch (error) {
      failedIds.push({
        id: quiz.clientQuizId,
        reason: error instanceof Error ? error.message : "Quiz sync failed",
      });
    }
  }

  return NextResponse.json({
    acknowledgedIds,
    failedIds,
    syncedAt: new Date().toISOString(),
  });
}
