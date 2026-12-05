import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GeminiConfigError,
  GeminiQuotaError,
  GeminiUpstreamError,
  generateStructuredWithFallback,
} from "@/lib/ai/gemini";
import { checkRateLimit, jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { cefrLevelSchema, interfaceLanguageSchema } from "@/lib/validation/schemas";

export const maxDuration = 45;

const instructorModeSchema = z.enum([
  "daily_roleplay",
  "ielts_speaking",
  "grammar_coach",
  "vocab_trainer",
]);

const instructorRequestSchema = z.object({
  mode: instructorModeSchema.default("daily_roleplay"),
  cefrLevel: cefrLevelSchema.default("B1"),
  uiLanguage: interfaceLanguageSchema.default("uz"),
  scenario: z.string().trim().max(160).optional(),
  userMessage: z.string().trim().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(1200),
      }),
    )
    .max(12)
    .default([]),
});

const instructorTurnSchema = z.object({
  reply: z.string().trim().min(4).max(1200),
  quickTip: z.string().trim().min(4).max(360),
  correctedSentence: z.string().trim().max(500),
  upgradedPhrases: z.array(z.string().trim().min(2).max(120)).max(3),
  rubricScores: z.object({
    fluency: z.number().int().min(10).max(100),
    lexical: z.number().int().min(10).max(100),
    grammar: z.number().int().min(10).max(100),
    clarity: z.number().int().min(10).max(100),
  }),
});

const MODE_DESCRIPTIONS: Record<z.infer<typeof instructorModeSchema>, string> = {
  daily_roleplay:
    "Interactive real-life English conversation partner (cafes, travel, work meetings, daily small talk). Keep responses warm, concise (2-4 sentences), and end with one natural follow-up question.",
  ielts_speaking:
    "Official IELTS Speaking coach (Part 1/2/3 style). Ask probing questions, gently push the learner to extend answers with reasons/examples, and evaluate lexical/grammatical sophistication.",
  grammar_coach:
    "Socratic CEFR English grammar tutor. Help the learner spot tense, article, countable/uncountable, conditional, or inversion mistakes gently without sounding robotic.",
  vocab_trainer:
    "Active vocabulary trainer. Challenge the learner to weave higher-band collocations, phrasal verbs, and idioms naturally into their next answer.",
};

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const limit = checkRateLimit(auth.user.id, "ai-instructor", 25, 60_000);
  if (!limit.allowed) {
    return jsonError(`Rate limit reached. Wait ${limit.retryAfterSec}s before continuing.`, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = instructorRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message || "Invalid instructor chat request.",
      400,
    );
  }

  const tipLanguageName =
    parsed.data.uiLanguage === "ru"
      ? "Russian (Cyrillic)"
      : parsed.data.uiLanguage === "en"
        ? "English"
        : "Uzbek (Latin)";

  const historyLines = parsed.data.history
    .map((m) => `${m.role === "user" ? "Learner" : "EmirAI"}: ${m.content}`)
    .join("\n");

  const systemInstruction = [
    "You are EmirAI Live, a warm, articulate English speaking & grammar instructor.",
    `Mode: ${MODE_DESCRIPTIONS[parsed.data.mode]}`,
    `Target CEFR Level: ${parsed.data.cefrLevel}. Match your English vocabulary complexity sensibly around ${parsed.data.cefrLevel}.`,
    parsed.data.scenario ? `Current Scenario/Focus: ${parsed.data.scenario}` : "",
    "RESPONSE RULES:",
    "1. 'reply': Natural English reply (2-4 sentences) addressing what the learner wrote and asking 1 engaging follow-up question.",
    `2. 'quickTip': 1 concise, encouraging coaching tip written in ${tipLanguageName}.`,
    "3. 'correctedSentence': If the learner's latest English message had a grammar/phrasing mistake (or sounded unnatural), give the clean corrected sentence; if their message was already natural and correct (or greeting/question about how to start), return an empty string \"\".",
    "4. 'upgradedPhrases': 1 to 3 natural expressions/collocations slightly above their phrasing to try next.",
    "5. 'rubricScores': Realistic integers 10-100 for fluency, lexical, grammar, and clarity based on the learner's message quality.",
  ]
    .filter(Boolean)
    .join("\n");

  const userText = [
    historyLines ? `Recent dialogue:\n${historyLines}\n` : "",
    `Latest learner message:\n${parsed.data.userMessage}`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const { data, model } = await generateStructuredWithFallback({
      systemInstruction,
      userText,
      schema: instructorTurnSchema,
      temperature: 0.45,
      timeoutMs: 20_000,
    });

    return NextResponse.json({
      ...data,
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
      error instanceof Error ? error.message : "EmirAI Live could not reply right now.",
      500,
    );
  }
}
