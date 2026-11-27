import { describe, expect, it } from "vitest";
import {
  computeWeaknessScore,
  deriveLearningStatus,
  formatDurationUntil,
  isWordDue,
  previewReviewIntervals,
  scheduleWordReview,
  sortDueWords,
} from "@/lib/srs/fsrs";
import type { UserWordProgress, WordBundle } from "@/types/database";

function makeWordBundle(
  id: string,
  word: string,
  progress: Partial<UserWordProgress> | null,
): WordBundle {
  return {
    id,
    user_id: "00000000-0000-0000-0000-000000000001",
    is_public: false,
    word,
    normalized_word: word.toLowerCase(),
    lemma: word.toLowerCase(),
    ipa: null,
    part_of_speech: "noun",
    cefr_level: "B2",
    cefr_confidence: 0.9,
    source_type: "user",
    unit_id: null,
    import_batch_id: null,
    english_definition: "Test definition",
    uzbek_translation: "Sinov tarjimasi",
    russian_translation: "Тестовый перевод",
    usage_notes: null,
    common_mistakes: null,
    difficulty_explanation: null,
    ai_metadata: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    examples: [],
    relations: [],
    unit: null,
    progress: progress
      ? {
          id: `prog-${id}`,
          user_id: "00000000-0000-0000-0000-000000000001",
          word_id: id,
          status: "learning",
          fsrs_state: 1,
          stability: 1,
          difficulty: 5,
          elapsed_days: 0,
          scheduled_days: 0,
          learning_steps: 0,
          reps: 1,
          lapses: 0,
          ease_factor: 2.5,
          interval_days: 0,
          correct_count: 1,
          incorrect_count: 0,
          last_reviewed_at: "2026-01-01T00:00:00.000Z",
          next_review_at: "2026-01-01T01:00:00.000Z",
          learned_at: "2026-01-01T00:00:00.000Z",
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-01T00:00:00.000Z",
          ...progress,
        }
      : null,
  };
}

describe("FSRS Spaced Repetition Scheduler", () => {
  it("schedules Easy farther into the future than Again on a new word", async () => {
    const now = new Date("2026-10-01T10:00:00.000Z");
    const againRes = await scheduleWordReview(null, "w1", 1, now, { enableFuzz: false });
    const easyRes = await scheduleWordReview(null, "w1", 4, now, { enableFuzz: false });

    expect(againRes.wasCorrect).toBe(false);
    expect(easyRes.wasCorrect).toBe(true);
    expect(againRes.nextProgress.incorrect_count).toBe(1);
    expect(easyRes.nextProgress.correct_count).toBe(1);

    const againDue = new Date(againRes.nextProgress.next_review_at).getTime();
    const easyDue = new Date(easyRes.nextProgress.next_review_at).getTime();
    expect(easyDue).toBeGreaterThan(againDue);
    expect(easyRes.newIntervalDays).toBeGreaterThan(againRes.newIntervalDays);
  });

  it("grows intervals across consecutive Good reviews and preserves date ordering", async () => {
    const day1 = new Date("2026-10-01T09:00:00.000Z");
    const first = await scheduleWordReview(null, "w2", 3, day1, { enableFuzz: false });
    const firstProgress: UserWordProgress = {
      id: "p1",
      user_id: "u1",
      word_id: "w2",
      created_at: day1.toISOString(),
      updated_at: day1.toISOString(),
      ...first.nextProgress,
    };

    const secondTime = new Date(firstProgress.next_review_at!);
    const second = await scheduleWordReview(firstProgress, "w2", 3, secondTime, {
      enableFuzz: false,
    });

    const secondProgress: UserWordProgress = {
      ...firstProgress,
      ...second.nextProgress,
    };

    const thirdTime = new Date(secondProgress.next_review_at!);
    const third = await scheduleWordReview(secondProgress, "w2", 3, thirdTime, {
      enableFuzz: false,
    });

    expect(third.nextProgress.reps).toBe(3);
    expect(third.newIntervalDays).toBeGreaterThanOrEqual(second.newIntervalDays);
    expect(new Date(third.nextProgress.next_review_at).getTime()).toBeGreaterThan(
      thirdTime.getTime(),
    );
  });

  it("generates preview labels for all 4 rating options", async () => {
    const now = new Date("2026-10-01T12:00:00.000Z");
    const labels = await previewReviewIntervals(null, "w3", now);
    expect(labels[1]).toBeTruthy();
    expect(labels[2]).toBeTruthy();
    expect(labels[3]).toBeTruthy();
    expect(labels[4]).toBeTruthy();
  });

  it("accurately identifies due words and sorts difficult words first when configured", () => {
    const now = new Date("2026-10-05T12:00:00.000Z");
    const futureWord = makeWordBundle("1", "future", {
      status: "reviewing",
      next_review_at: "2026-10-10T12:00:00.000Z",
    });
    const newWord = makeWordBundle("2", "unseen", {
      status: "new",
      next_review_at: "2026-10-01T12:00:00.000Z",
    });
    const easyDue = makeWordBundle("3", "easyDue", {
      status: "reviewing",
      lapses: 0,
      incorrect_count: 0,
      difficulty: 2,
      next_review_at: "2026-10-03T12:00:00.000Z",
    });
    const hardDue = makeWordBundle("4", "hardDue", {
      status: "learning",
      lapses: 4,
      incorrect_count: 5,
      difficulty: 8.5,
      next_review_at: "2026-10-04T12:00:00.000Z",
    });

    expect(isWordDue(futureWord.progress, now)).toBe(false);
    expect(isWordDue(newWord.progress, now)).toBe(false);
    expect(isWordDue(easyDue.progress, now)).toBe(true);
    expect(isWordDue(hardDue.progress, now)).toBe(true);

    const dueFirst = sortDueWords([futureWord, newWord, hardDue, easyDue], "due_first", now);
    expect(dueFirst.map((w) => w.id)).toEqual(["3", "4"]);

    const hardFirst = sortDueWords([futureWord, newWord, easyDue, hardDue], "hard_first", now);
    expect(hardFirst.map((w) => w.id)).toEqual(["4", "3"]);
    expect(computeWeaknessScore(hardDue.progress)).toBeGreaterThan(
      computeWeaknessScore(easyDue.progress),
    );
  });

  it("derives mastered status only after long stability and consistent accuracy", () => {
    expect(
      deriveLearningStatus({
        fsrsState: 2,
        scheduledDays: 25,
        reps: 5,
        correctCount: 5,
        lapses: 0,
      }),
    ).toBe("mastered");

    expect(
      deriveLearningStatus({
        fsrsState: 2,
        scheduledDays: 5,
        reps: 2,
        correctCount: 2,
        lapses: 0,
      }),
    ).toBe("reviewing");

    expect(formatDurationUntil(new Date("2026-10-01T10:15:00.000Z"), new Date("2026-10-01T10:00:00.000Z"))).toBe("15m");
    expect(formatDurationUntil(new Date("2026-10-04T10:00:00.000Z"), new Date("2026-10-01T10:00:00.000Z"))).toBe("3d");
  });
});
