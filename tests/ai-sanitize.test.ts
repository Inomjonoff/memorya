import { describe, expect, it } from "vitest";
import {
  extractJsonText,
  normalizeCefrLevel,
  normalizeRawBatchEntries,
  normalizeRawWordAnalysis,
} from "@/lib/ai/sanitize";
import {
  geminiBatchWordsSchema,
  geminiWordAnalysisSchema,
} from "@/lib/validation/schemas";

describe("AI output sanitization & schema resilience", () => {
  it("strips markdown code fences and surrounding prose from JSON", () => {
    const fenced = `Here is your JSON:\n\`\`\`json\n{"word":"resilient"}\n\`\`\`\nDone!`;
    expect(extractJsonText(fenced)).toBe('{"word":"resilient"}');
  });

  it("normalizes noisy CEFR strings safely", () => {
    expect(normalizeCefrLevel("b2+")).toBe("B2");
    expect(normalizeCefrLevel("level a1/a2")).toBe("A1");
    expect(normalizeCefrLevel("unknown", "B1")).toBe("B1");
  });

  it("repairs partial single-word AI responses so schema validation never fails", () => {
    const dirty = {
      originalWord: "  resilient  ",
      cefrLevel: "b2+",
      cefrConfidence: 88, // percentage instead of 0..1
      englishDefinition: "able to recover quickly from difficulties",
      uzbekTranslation: "chidamli, moslashuvchan",
      russianTranslation: "устойчивый, гибкий",
      examples: [
        {
          englishSentence: "Children are often remarkably resilient.",
          uzbekTranslation: "Bolalar ko'pincha juda chidamli bo'lishadi.",
          russianTranslation: "",
        },
        {
          englishSentence: "", // invalid blank example should be dropped
        },
      ],
      synonyms: ["tough", "Tough", "adaptable", ""],
    };

    const normalized = normalizeRawWordAnalysis(dirty, "resilient");
    const validated = geminiWordAnalysisSchema.parse(normalized);

    expect(validated.cefrLevel).toBe("B2");
    expect(validated.cefrConfidence).toBeCloseTo(0.88, 2);
    expect(validated.examples).toHaveLength(3);
    expect(validated.examples[0]?.englishSentence).toBe(
      "Children are often remarkably resilient.",
    );
    expect(validated.examples[0]?.russianTranslation.length).toBeGreaterThanOrEqual(2);
    expect(validated.synonyms).toEqual(["tough", "adaptable"]);
    expect(validated.commonMistakes.length).toBeGreaterThanOrEqual(3);
  });

  it("recovers valid entries from mixed batch responses and skips malformed rows", () => {
    const mixed = {
      entries: [
        {
          word: "perseverance",
          cefrLevel: "c1",
          partOfSpeech: "noun",
          englishDefinition: "continued effort despite difficulties",
          uzbekTranslation: "matonat, qat'iyat",
          russianTranslation: "упорство",
        },
        {
          word: "   ", // missing word -> skipped
          uzbekTranslation: "bo'sh",
        },
        {
          word: "perseverance", // duplicate -> deduplicated
          cefrLevel: "C1",
          uzbekTranslation: "qat'iyat",
        },
        {
          word: "thrive",
          cefrLevel: "B2+",
          uzbekTranslation: "gullab-yashnamoq",
        },
      ],
    };

    const normalized = normalizeRawBatchEntries(mixed);
    const validated = geminiBatchWordsSchema.parse(normalized);

    expect(validated.entries).toHaveLength(2);
    expect(validated.entries[0]?.word).toBe("perseverance");
    expect(validated.entries[1]?.cefrLevel).toBe("B2");
    expect(validated.entries[1]?.russianTranslation).toBe("gullab-yashnamoq");
  });
});
