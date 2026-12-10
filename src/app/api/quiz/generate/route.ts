import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { listUserWords } from "@/lib/data/vocabulary-service";
import { generateQuizQuestions } from "@/lib/quiz/generator";
import { cefrLevelSchema, quizFormatSchema } from "@/lib/validation/schemas";

const generateQuizReqSchema = z.object({
  format: quizFormatSchema,
  count: z.number().int().min(1).max(50).default(10),
  cefr: z.union([cefrLevelSchema, z.literal("all")]).default("all"),
  scope: z.enum(["all", "due", "weak", "learned"]).default("all"),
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

  const parsed = generateQuizReqSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid quiz configuration.", 400, parsed.error.flatten());
  }

  try {
    let words = await listUserWords(auth.supabase, auth.user.id, {
      cefr: parsed.data.cefr,
    });

    if (parsed.data.scope === "learned") {
      words = words.filter((w) => w.progress && w.progress.status !== "new");
    } else if (parsed.data.scope === "weak") {
      const weak = words.filter(
        (w) => (w.progress?.lapses ?? 0) > 0 || (w.progress?.incorrect_count ?? 0) > 0,
      );
      if (weak.length > 0) words = weak;
    }

    if (words.length === 0) {
      return jsonError(
        "No matching words available for this quiz configuration.",
        400,
      );
    }

    const questions = generateQuizQuestions(
      words,
      parsed.data.format,
      parsed.data.count,
    );

    return NextResponse.json({ questions });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to generate quiz.",
      500,
    );
  }
}
