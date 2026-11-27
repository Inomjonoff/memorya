import { describe, expect, it } from "vitest";
import {
  CSV_TEMPLATE_SAMPLE,
  parseVocabularyCsv,
  serializeVocabularyToCsv,
} from "@/lib/csv/vocab-csv";
import {
  buildUniqueOptions,
  checkQuizAnswer,
  generateQuizQuestions,
} from "@/lib/quiz/generator";
import type { QuizFormat, WordBundle } from "@/types/database";

function makeSampleWords(): WordBundle[] {
  const base = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      word: "resilient",
      uz: "bardoshli",
      ru: "стойкий",
      def: "Able to recover quickly from difficulties.",
      ex: "Resilient teams adapt quickly after unexpected setbacks.",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      word: "allocate",
      uz: "taqsimlamoq",
      ru: "распределять",
      def: "To distribute resources for a particular purpose.",
      ex: "We allocate an hour every morning for vocabulary review.",
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      word: "coherent",
      uz: "mantiqan bog'langan",
      ru: "связный, последовательный",
      def: "Logical, consistent, and easy to understand.",
      ex: "She presented a coherent argument during the seminar.",
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      word: "ubiquitous",
      uz: "hamma joyda mavjud",
      ru: "вездесущий",
      def: "Present or found everywhere.",
      ex: "Mobile phones have become ubiquitous in modern education.",
    },
  ];

  return base.map((item) => ({
    id: item.id,
    user_id: "u1",
    is_public: false,
    word: item.word,
    normalized_word: item.word,
    lemma: item.word,
    ipa: null,
    part_of_speech: "adjective",
    cefr_level: "B2",
    cefr_confidence: 0.9,
    source_type: "cefr",
    unit_id: null,
    import_batch_id: null,
    english_definition: item.def,
    uzbek_translation: item.uz,
    russian_translation: item.ru,
    usage_notes: null,
    common_mistakes: null,
    difficulty_explanation: null,
    ai_metadata: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    examples: [
      {
        id: `ex-${item.id}`,
        word_id: item.id,
        user_id: "u1",
        english_sentence: item.ex,
        uzbek_translation: item.uz,
        russian_translation: item.ru,
        sort_order: 0,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    relations: [],
    progress: null,
    unit: null,
  }));
}

describe("Quiz Generator & Deduplication", () => {
  it("never produces duplicate options in multiple-choice pools", () => {
    const options = buildUniqueOptions(
      "bardoshli",
      ["bardoshli", "BARDOSHLI", "taqsimlamoq", "taqsimlamoq", "mantiqiy", "  ", "tez"],
      4,
    );
    const normalized = options.map((o) => o.toLowerCase());
    expect(new Set(normalized).size).toBe(options.length);
    expect(options).toContain("bardoshli");
    expect(options.length).toBe(4);
  });

  it("generates valid questions for all 8 quiz formats", () => {
    const words = makeSampleWords();
    const formats: QuizFormat[] = [
      "en_to_uz",
      "en_to_ru",
      "translation_to_en",
      "multiple_choice",
      "fill_missing_word",
      "type_english",
      "match_definitions",
      "context_completion",
    ];

    for (const fmt of formats) {
      const qs = generateQuizQuestions(words, fmt, 4);
      expect(qs.length).toBe(4);
      for (const q of qs) {
        expect(q.prompt.length).toBeGreaterThan(0);
        expect(q.correctAnswer.length).toBeGreaterThan(0);
        expect(q.explanation.length).toBeGreaterThan(0);
        if (fmt === "type_english") {
          expect(q.options).toBeUndefined();
        } else {
          expect(q.options).toContain(q.correctAnswer);
          expect(new Set(q.options!.map((x) => x.toLowerCase())).size).toBe(
            q.options!.length,
          );
        }
      }
    }
  });

  it("checks typed answers case-insensitively and trims whitespace", () => {
    expect(checkQuizAnswer("  Resilient ", "resilient")).toBe(true);
    expect(checkQuizAnswer("resilience", "resilient")).toBe(false);
  });
});

describe("CSV Import & Export", () => {
  it("parses the official template sample cleanly including book/unit metadata", () => {
    const parsed = parseVocabularyCsv(CSV_TEMPLATE_SAMPLE, "cefr", "B1");
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.validRows).toHaveLength(2);
    expect(parsed.validRows[0]?.data.word).toBe("resilient");
    expect(parsed.validRows[1]?.data.book_number).toBe(1);
    expect(parsed.validRows[1]?.data.unit_number).toBe(1);
    expect(parsed.validRows[1]?.data.source_type).toBe("essential_4000");
  });

  it("flags invalid rows missing required translations", () => {
    const csv = "word,cefr_level,english_definition,uzbek_translation,russian_translation\nbroken,B1,Only definition,,";
    const parsed = parseVocabularyCsv(csv);
    expect(parsed.validRows).toHaveLength(0);
    expect(parsed.errors).toHaveLength(1);
  });

  it("serializes vocabulary bundles to CSV", () => {
    const csv = serializeVocabularyToCsv(makeSampleWords());
    expect(csv).toContain("resilient");
    expect(csv).toContain("bardoshli");
    expect(csv).toContain("стойкий");
  });
});
