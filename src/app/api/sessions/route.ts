import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { upsertStudySession } from "@/lib/data/vocabulary-service";
import { sessionUpsertSchema } from "@/lib/validation/schemas";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");

  let query = auth.supabase
    .from("study_sessions")
    .select("*")
    .eq("user_id", auth.user.id)
    .in("status", ["in_progress", "paused"])
    .order("updated_at", { ascending: false })
    .limit(5);

  if (type === "learn" || type === "review" || type === "quiz") {
    query = query.eq("session_type", type);
  }

  const { data, error } = await query;
  if (error) return jsonError(error.message, 500);

  return NextResponse.json({ sessions: data ?? [] });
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

  const parsed = sessionUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid session payload.", 400, parsed.error.flatten());
  }

  try {
    const session = await upsertStudySession(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json({ session });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to save study session.",
      500,
    );
  }
}
