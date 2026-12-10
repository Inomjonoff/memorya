import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import type { WordExample } from "@/types/database";

const examplesBatchSchema = z.object({
  wordIds: z.array(z.string().uuid()).min(1).max(60),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = examplesBatchSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid wordIds payload.", 400, parsed.error.flatten());
  }

  const { data, error } = await auth.supabase
    .from("word_examples")
    .select("*")
    .in("word_id", parsed.data.wordIds)
    .order("sort_order", { ascending: true });

  if (error) {
    return jsonError(error.message, 500);
  }

  const examplesByWordId: Record<string, WordExample[]> = {};
  for (const row of (data ?? []) as WordExample[]) {
    if (!examplesByWordId[row.word_id]) {
      examplesByWordId[row.word_id] = [];
    }
    examplesByWordId[row.word_id]!.push(row);
  }

  return NextResponse.json({ examplesByWordId });
}
