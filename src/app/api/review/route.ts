import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { applyReviewMutation } from "@/lib/data/vocabulary-service";
import { reviewSubmissionSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = reviewSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid review payload.", 400, parsed.error.flatten());
  }

  try {
    const result = await applyReviewMutation(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to save review.",
      500,
    );
  }
}
