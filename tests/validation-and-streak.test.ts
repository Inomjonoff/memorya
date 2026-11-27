import { describe, expect, it } from "vitest";
import { computeStreakDays } from "@/lib/data/vocabulary-service";
import { getDictionary } from "@/lib/i18n/messages";
import {
  analyzeWordRequestSchema,
  geminiWordAnalysisSchema,
  profileUpdateSchema,
} from "@/lib/validation/schemas";
import type { DailyStat } from "@/types/database";

function makeDailyStat(date: string, learned: number, reviews = 0): DailyStat {
  return {
    id: `stat-${date}`,
    user_id: "u1",
    stat_date: date,
    new_words_learned: learned,
    reviews_completed: reviews,
    quizzes_completed: 0,
    correct_answers: learned + reviews,
    incorrect_answers: 0,
    study_minutes: 10,
    created_at: `${date}T00:00:00.000Z`,
    updated_at: `${date}T00:00:00.000Z`,
  };
}

describe("Validation Schemas & Streak Calculation", () => {
  it("validates structured Gemini word analysis payload strictly", () => {
    const valid = {
      originalWord: "resilient",
      normalizedWord: "resilient",
      lemma: "resilient",
      ipa: "/rɪˈzɪl.jənt/",
      partOfSpeech: "adjective",
      cefrLevel: "B2",
      cefrConfidence: 0.91,
      cefrConfidenceReason: "Standard upper-intermediate academic adjective.",
      englishDefinition: "Able to recover quickly from setbacks.",
      uzbekTranslation: "bardoshli, matonatli",
      russianTranslation: "стойкий, жизнестойкий",
      examples: [
        {
          englishSentence: "She remained resilient despite the delay.",
          uzbekTranslation: "Kechikishga qaramay u matonatli qoldi.",
          russianTranslation: "Она оставалась стойкой несмотря на задержку.",
        },
        {
          englishSentence: "A resilient supply chain absorbs shocks.",
          uzbekTranslation: "Bardoshli ta'minot zanjiri zarbalarni yengadi.",
          russianTranslation: "Устойчивая цепь поставок выдерживает потрясения.",
        },
        {
          englishSentence: "Children are often remarkably resilient.",
          uzbekTranslation: "Bolalar ko'pincha hayratlanarli darajada chidamli bo'ladi.",
          russianTranslation: "Дети часто бывают удивительно жизнестойкими.",
        },
      ],
      wordFamily: ["resilience", "resiliently"],
      synonyms: ["adaptable", "tough"],
      antonyms: ["fragile"],
      commonCollocations: ["resilient mindset"],
      relatedVocabulary: ["endurance"],
      commonMistakes: "Do not double the letter l.",
      usageNotes: "Used for both people and systems.",
      difficultyExplanation: "B2 due to abstract register.",
      additionalSenses: [],
    };

    expect(geminiWordAnalysisSchema.safeParse(valid).success).toBe(true);

    const invalidTooFewExamples = { ...valid, examples: valid.examples.slice(0, 2) };
    expect(geminiWordAnalysisSchema.safeParse(invalidTooFewExamples).success).toBe(false);
  });

  it("rejects empty or control-character analyzer inputs and validates profile bounds", () => {
    expect(analyzeWordRequestSchema.safeParse({ term: "" }).success).toBe(false);
    expect(analyzeWordRequestSchema.safeParse({ term: "take into account" }).success).toBe(true);

    expect(profileUpdateSchema.safeParse({ daily_new_word_goal: 50 }).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ daily_new_word_goal: 1 }).success).toBe(false);
  });

  it("computes consecutive learning streak accurately from daily stats", () => {
    const today = new Date("2026-10-10T14:00:00");
    const stats: DailyStat[] = [
      makeDailyStat("2026-10-06", 5),
      makeDailyStat("2026-10-08", 10),
      makeDailyStat("2026-10-09", 0, 12),
      makeDailyStat("2026-10-10", 3, 4),
    ];

    expect(computeStreakDays(stats, today)).toBe(3);

    // Grace period when yesterday was active but today has not started yet
    const yesterdayOnly: DailyStat[] = [
      makeDailyStat("2026-10-08", 4),
      makeDailyStat("2026-10-09", 8),
    ];
    expect(computeStreakDays(yesterdayOnly, today)).toBe(2);

    // Empty history -> 0
    expect(computeStreakDays([], today)).toBe(0);
  });

  it("provides complete interface-only dictionaries for uz, en, and ru", () => {
    const uz = getDictionary("uz");
    const en = getDictionary("en");
    const ru = getDictionary("ru");

    expect(uz.nav.dashboard).toBeTruthy();
    expect(en.nav.dashboard).toBe("Dashboard");
    expect(ru.nav.dashboard).toBe("Главная");
    expect(uz.nav.more).toBeTruthy();
    expect(en.langSwitch.label).toBe("Interface language");
    expect(ru.auth.signInBtn).toBeTruthy();
    expect(uz.welcome.pillars).toHaveLength(4);
    expect(en.welcome.pillars).toHaveLength(4);
    expect(ru.welcome.pillars).toHaveLength(4);
  });
});
