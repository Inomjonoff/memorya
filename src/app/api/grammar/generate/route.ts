import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GeminiConfigError,
  GeminiQuotaError,
  GeminiUpstreamError,
  generateStructuredWithFallback,
} from "@/lib/ai/gemini";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { getGrammarLessonBySlug } from "@/lib/data/grammar-curriculum";

export const maxDuration = 45;

const requestSchema = z.object({
  topicSlug: z.string().trim().min(2).max(100),
});

const generatedDrillsSchema = z.object({
  questions: z.array(
    z.object({
      prompt: z.string().trim().min(10).max(300),
      options: z.array(z.string().trim().min(1).max(120)).min(4).max(4),
      correctIndex: z.number().int().min(0).max(3),
      explanationUz: z.string().trim().min(6).max(350),
      explanationEn: z.string().trim().min(6).max(350),
      explanationRu: z.string().trim().min(6).max(350),
    }),
  ),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "grammar-ai-generate", 12, 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many requests. Wait ${limit.retryAfterSec}s before trying again.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Valid grammar topicSlug is required.", 400);
  }

  const lesson = getGrammarLessonBySlug(parsed.data.topicSlug);
  if (!lesson) {
    return jsonError("Grammar topic not found.", 404);
  }

  try {
    const existingPrompts = lesson.quizQuestions.map((q) => q.prompt).join(" | ");
    const systemInstruction = [
      "You are EmirAI, an expert CEFR English grammar examiner and instructor.",
      "Generate EXACTLY 5 original multiple-choice mastery quiz questions for the given CEFR grammar topic.",
      "RULES:",
      "1. Every question MUST test ONLY the target grammar rule unambiguously — only ONE option out of 4 may be grammatically natural.",
      "2. Mix sentence-completion gaps (using ___) and error-identification formats.",
      "3. Provide clear, helpful explanations in Uzbek (Latin script), English, and Russian (Cyrillic script).",
      "4. Do NOT duplicate the existing built-in prompts.",
      "5. Match the target CEFR level accurately.",
    ].join("\n");

    const userText = [
      `CEFR Level: ${lesson.cefrLevel}`,
      `Topic: ${lesson.titleEn}`,
      `Formula: ${lesson.formula}`,
      `Summary: ${lesson.summaryEn}`,
      `Existing prompts to avoid repeating: ${existingPrompts}`,
    ].join("\n");

    const { data, model } = await generateStructuredWithFallback({
      systemInstruction,
      userText,
      schema: generatedDrillsSchema,
      temperature: 0.35,
      timeoutMs: 22_000,
    });

    const timestamp = Date.now();
    const formatted = data.questions.slice(0, 5).map((q, idx) => ({
      id: `emirai-${lesson.slug}-${timestamp}-${idx}`,
      prompt: q.prompt,
      options: [q.options[0]!, q.options[1]!, q.options[2]!, q.options[3]!] as [
        string,
        string,
        string,
        string,
      ],
      correctIndex: q.correctIndex as 0 | 1 | 2 | 3,
      explanationUz: q.explanationUz,
      explanationEn: q.explanationEn,
      explanationRu: q.explanationRu,
    }));

    return NextResponse.json({
      questions: formatted,
      model,
    });
  } catch (error) {
    if (error instanceof GeminiConfigError) {
      return jsonError(error.message, 503);
    }
    if (error instanceof GeminiQuotaError) {
      return jsonError(error.message, 429);
    }
    if (error instanceof GeminiUpstreamError) {
      return jsonError(error.message, 502);
    }
    return jsonError(
      error instanceof Error
        ? error.message
        : "EmirAI failed to generate extra grammar drills.",
      500,
    );
  }
}
