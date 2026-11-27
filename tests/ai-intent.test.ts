import { describe, expect, it } from "vitest";
import { toGeminiResponseSchema } from "../src/lib/ai/gemini";
import {
  detectAnalyzerIntent,
  extractRequestedCountFromPrompt,
  parseMovieWordsList,
} from "../src/lib/ai/intent";
import {
  aiBatchRequestSchema,
  geminiBatchWordsSchema,
} from "../src/lib/validation/schemas";

describe("AI Analyzer intent & movie wordlist parsing", () => {
  it("keeps genuine single English words and short idioms in single-word mode", () => {
    expect(detectAnalyzerIntent("resilient")).toEqual({ mode: "single" });
    expect(detectAnalyzerIntent("take into account")).toEqual({ mode: "single" });
  });

  it("detects Uzbek, English, and Russian batch generation prompts with exact count", () => {
    expect(detectAnalyzerIntent("manga 100 ta a1 level lug'at qoshib ber")).toEqual({
      mode: "prompt",
      requestedCount: 100,
    });
    expect(detectAnalyzerIntent("give me 30 B2 business words")).toEqual({
      mode: "prompt",
      requestedCount: 30,
    });
    expect(detectAnalyzerIntent("подбери 25 слов уровня A2")).toEqual({
      mode: "prompt",
      requestedCount: 25,
    });
  });

  it("clamps extracted word counts cleanly to 1..100", () => {
    expect(extractRequestedCountFromPrompt("150 ta so'z ber")).toBe(100);
    expect(extractRequestedCountFromPrompt("no numbers here", 20)).toBe(20);
  });

  it("parses comma-separated, numbered, and bulleted movie watchlists cleanly", () => {
    const raw = `
      1. resilient - strong
      2) take a toll
      - out of the blue; bleak
      Resilient
    `;
    expect(parseMovieWordsList(raw)).toEqual([
      "resilient",
      "take a toll",
      "out of the blue",
      "bleak",
    ]);
    expect(detectAnalyzerIntent("bleak, take a toll, resilient")).toEqual({
      mode: "movie_words",
      parsedTerms: ["bleak", "take a toll", "resilient"],
    });
  });

  it("validates batch request schema bounds", () => {
    const ok = aiBatchRequestSchema.parse({
      mode: "prompt",
      input: "100 ta A1 so'z",
      requestedCount: 50,
    });
    expect(ok.autoSave).toBe(true);
    expect(
      aiBatchRequestSchema.safeParse({
        mode: "prompt",
        input: "abc",
        requestedCount: 51,
      }).success,
    ).toBe(false);
  });

  it("strips length and item count constraints from Gemini wire JSON schemas", () => {
    const serialized = JSON.stringify(toGeminiResponseSchema(geminiBatchWordsSchema));
    expect(serialized).not.toContain("minItems");
    expect(serialized).not.toContain("maxItems");
    expect(serialized).not.toContain("minLength");
    expect(serialized).not.toContain("maxLength");
    expect(serialized).toContain("uzbekTranslation");
  });
});
