import { describe, expect, it } from "vitest";
import { buildOfflineDashboardSummary } from "../src/lib/offline/hydration";
import type { DashboardSummary, Profile, WordBundle } from "../src/types/database";

const BASE_PROFILE: Profile = {
  id: "user-1",
  display_name: "Test User",
  interface_language: "uz",
  translation_languages: ["uz", "ru"],
  default_cefr_level: "B1",
  daily_new_word_goal: 15,
  review_order: "due_first",
  reminder_enabled: false,
  reminder_time: "09:00",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

const BASE_SUMMARY: DashboardSummary = {
  profile: BASE_PROFILE,
  totalWords: 0,
  learnedWords: 0,
  learningWords: 0,
  dueReviewCount: 0,
  streakDays: 3,
  todayNewWords: 2,
  todayReviews: 5,
  dailyTarget: 15,
  weeklyActivity: [],
  cefrProgress: [],
  recentLogs: [],
  weakWords: [],
};

function makeWord(
  id: string,
  word: string,
  cefr: WordBundle["cefr_level"],
  status: "new" | "learning" | "reviewing" | "mastered",
  nextReviewIso: string | null,
  lapses = 0,
): WordBundle {
  return {
    id,
    user_id: "user-1",
    is_public: false,
    unit_id: null,
    import_batch_id: null,
    word,
    normalized_word: word.toLowerCase(),
    lemma: word.toLowerCase(),
    ipa: null,
    part_of_speech: "noun",
    cefr_level: cefr,
    cefr_confidence: 0.9,
    source_type: "user",
    english_definition: `Definition of ${word}`,
    uzbek_translation: `${word} uz`,
    russian_translation: `${word} ru`,
    usage_notes: null,
    common_mistakes: null,
    difficulty_explanation: null,
    ai_metadata: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    examples: [],
    relations: [],
    progress: {
      id: `prog-${id}`,
      user_id: "user-1",
      word_id: id,
      status,
      fsrs_state: status === "new" ? 0 : status === "learning" ? 1 : 2,
      stability: 4,
      difficulty: 5,
      elapsed_days: 1,
      scheduled_days: status === "mastered" ? 30 : 2,
      learning_steps: 0,
      reps: status === "new" ? 0 : 4,
      lapses,
      ease_factor: 2.5,
      interval_days: status === "mastered" ? 30 : 2,
      last_reviewed_at: status === "new" ? null : "2026-01-02T00:00:00.000Z",
      next_review_at: nextReviewIso,
      learned_at: status === "new" ? null : "2026-01-02T00:00:00.000Z",
      correct_count: status === "new" ? 0 : 3,
      incorrect_count: lapses,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
    },
  };
}

describe("Offline dashboard hydration", () => {
  it("recomputes totals, CEFR buckets, due count, and weak words from cached IndexedDB words", () => {
    const now = new Date("2026-12-06T12:00:00.000Z");
    const words: WordBundle[] = [
      makeWord("w1", "resilient", "B2", "learning", "2026-12-06T10:00:00.000Z", 2),
      makeWord("w2", "ubiquitous", "C1", "mastered", "2026-12-20T00:00:00.000Z", 0),
      makeWord("w3", "coffee", "A1", "new", null, 0),
    ];

    const updatedProfile: Profile = {
      ...BASE_PROFILE,
      daily_new_word_goal: 20,
      interface_language: "en",
    };

    const result = buildOfflineDashboardSummary(BASE_SUMMARY, words, updatedProfile, now);

    expect(result.totalWords).toBe(3);
    expect(result.learnedWords).toBe(2);
    expect(result.learningWords).toBe(1);
    expect(result.dueReviewCount).toBe(1);
    expect(result.dailyTarget).toBe(20);
    expect(result.profile.interface_language).toBe("en");
    expect(result.weakWords[0]?.id).toBe("w1");
    expect(result.weakWords.map((w) => w.id)).toEqual(["w1", "w2"]);
    expect(result.cefrProgress.find((c) => c.level === "C1")).toEqual({
      level: "C1",
      total: 1,
      learned: 1,
      mastered: 1,
    });
  });
});
