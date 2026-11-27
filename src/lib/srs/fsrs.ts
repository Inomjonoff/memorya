import { DefaultScheduler, Rating, type Grade } from "ts-fsrs";
import type {
  LearningStatus,
  ReviewOrder,
  UserWordProgress,
  WordBundle,
} from "@/types/database";

type Fsrs6Scheduler = Awaited<ReturnType<typeof DefaultScheduler<"FSRS-6">>>;

let deterministicSchedulerPromise: Promise<Fsrs6Scheduler> | null = null;
let fuzzedSchedulerPromise: Promise<Fsrs6Scheduler> | null = null;

export async function getFsrsScheduler(enableFuzz = true): Promise<Fsrs6Scheduler> {
  if (enableFuzz) {
    if (!fuzzedSchedulerPromise) {
      fuzzedSchedulerPromise = DefaultScheduler({
        version: "FSRS-6",
        enableFuzz: true,
        enableShortTerm: true,
        requestRetention: 0.9,
      } as Parameters<typeof DefaultScheduler<"FSRS-6">>[0]);
    }
    return fuzzedSchedulerPromise;
  }

  if (!deterministicSchedulerPromise) {
    deterministicSchedulerPromise = DefaultScheduler({
      version: "FSRS-6",
      enableFuzz: false,
      enableShortTerm: true,
      requestRetention: 0.9,
    } as Parameters<typeof DefaultScheduler<"FSRS-6">>[0]);
  }
  return deterministicSchedulerPromise;
}

export function ratingToGrade(rating: 1 | 2 | 3 | 4): Grade {
  switch (rating) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

export function deriveLearningStatus(params: {
  fsrsState: number;
  scheduledDays: number;
  reps: number;
  correctCount: number;
  lapses: number;
}): LearningStatus {
  if (params.reps === 0 && params.fsrsState === 0) {
    return "new";
  }
  if (params.fsrsState === 1 || params.fsrsState === 3) {
    return "learning";
  }
  if (
    params.fsrsState === 2 &&
    params.scheduledDays >= 21 &&
    params.correctCount >= 3 &&
    params.correctCount > params.lapses * 2
  ) {
    return "mastered";
  }
  return "reviewing";
}

function buildSchedulerCard(
  scheduler: Fsrs6Scheduler,
  progress: UserWordProgress | null,
  wordId: string,
  now: Date,
) {
  if (!progress || (progress.reps === 0 && progress.fsrs_state === 0)) {
    const empty = scheduler.newCard({ now, cardId: wordId });
    return empty;
  }

  return {
    cardId: wordId,
    state: progress.fsrs_state as 0 | 1 | 2 | 3,
    scheduleStatus:
      progress.fsrs_state === 0
        ? ("new" as const)
        : progress.fsrs_state === 2
          ? ("review" as const)
          : ("learning" as const),
    stability: progress.stability,
    difficulty: progress.difficulty,
    dueAt: progress.next_review_at ? new Date(progress.next_review_at) : now,
    lastReviewAt: progress.last_reviewed_at ? new Date(progress.last_reviewed_at) : null,
    reps: progress.reps,
    lapses: progress.lapses,
    scheduledDays: progress.scheduled_days,
    learningStep: progress.learning_steps,
  };
}

export interface ScheduledReviewOutput {
  wasCorrect: boolean;
  previousIntervalDays: number;
  newIntervalDays: number;
  nextProgress: {
    status: LearningStatus;
    fsrs_state: number;
    stability: number;
    difficulty: number;
    elapsed_days: number;
    scheduled_days: number;
    learning_steps: number;
    reps: number;
    lapses: number;
    ease_factor: number;
    interval_days: number;
    correct_count: number;
    incorrect_count: number;
    last_reviewed_at: string;
    next_review_at: string;
    learned_at: string | null;
  };
}

export async function scheduleWordReview(
  progress: UserWordProgress | null,
  wordId: string,
  rating: 1 | 2 | 3 | 4,
  now: Date = new Date(),
  options: { enableFuzz?: boolean } = {},
): Promise<ScheduledReviewOutput> {
  const scheduler = await getFsrsScheduler(options.enableFuzz ?? true);
  const card = buildSchedulerCard(scheduler, progress, wordId, now);
  const grade = ratingToGrade(rating);

  const result = scheduler.review({
    card,
    grade,
    now,
  });

  const nextCard = result.card;
  const wasCorrect = rating >= 2;
  const previousIntervalDays = progress?.interval_days ?? 0;
  const elapsedDays = progress?.last_reviewed_at
    ? Math.max(
        0,
        Math.floor(
          (now.getTime() - new Date(progress.last_reviewed_at).getTime()) /
            (1000 * 60 * 60 * 24),
        ),
      )
    : 0;

  const newIntervalDays = Math.max(
    nextCard.scheduledDays,
    Math.round((nextCard.dueAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
  );

  const correctCount = (progress?.correct_count ?? 0) + (wasCorrect ? 1 : 0);
  const incorrectCount = (progress?.incorrect_count ?? 0) + (wasCorrect ? 0 : 1);

  const status = deriveLearningStatus({
    fsrsState: nextCard.state,
    scheduledDays: nextCard.scheduledDays,
    reps: nextCard.reps,
    correctCount,
    lapses: nextCard.lapses,
  });

  const easeFactor = Number(
    Math.max(1.3, Math.min(3.5, 3.0 - nextCard.difficulty * 0.15)).toFixed(2),
  );

  return {
    wasCorrect,
    previousIntervalDays,
    newIntervalDays,
    nextProgress: {
      status,
      fsrs_state: nextCard.state,
      stability: Number(nextCard.stability.toFixed(4)),
      difficulty: Number(nextCard.difficulty.toFixed(4)),
      elapsed_days: elapsedDays,
      scheduled_days: nextCard.scheduledDays,
      learning_steps: nextCard.learningStep,
      reps: nextCard.reps,
      lapses: nextCard.lapses,
      ease_factor: easeFactor,
      interval_days: newIntervalDays,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      last_reviewed_at: now.toISOString(),
      next_review_at: nextCard.dueAt.toISOString(),
      learned_at: progress?.learned_at ?? now.toISOString(),
    },
  };
}

export function formatDurationUntil(targetDate: Date, now: Date): string {
  const diffMs = Math.max(0, targetDate.getTime() - now.getTime());
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 60) {
    return `${Math.max(1, minutes)}m`;
  }
  const hours = Math.round(diffMs / 3_600_000);
  if (hours < 24) {
    return `${hours}h`;
  }
  const days = Math.round(diffMs / 86_400_000);
  if (days < 30) {
    return `${days}d`;
  }
  const months = Math.round((days / 30) * 10) / 10;
  return `${months}mo`;
}

export async function previewReviewIntervals(
  progress: UserWordProgress | null,
  wordId: string,
  now: Date = new Date(),
): Promise<Record<1 | 2 | 3 | 4, string>> {
  const scheduler = await getFsrsScheduler(false);
  const card = buildSchedulerCard(scheduler, progress, wordId, now);
  const preview = scheduler.preview({ card, now });

  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: "1m",
    2: "6m",
    3: "10m",
    4: "4d",
  };

  for (const entry of preview) {
    const gradeNum = entry.grade as 1 | 2 | 3 | 4;
    if (gradeNum >= 1 && gradeNum <= 4) {
      labels[gradeNum] = formatDurationUntil(entry.card.dueAt, now);
    }
  }

  return labels;
}

export function isWordDue(
  progress: UserWordProgress | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!progress || progress.status === "new" || !progress.next_review_at) {
    return false;
  }
  const dueTime = new Date(progress.next_review_at).getTime();
  return Number.isFinite(dueTime) && dueTime <= now.getTime();
}

export function computeWeaknessScore(progress: UserWordProgress | null | undefined): number {
  if (!progress) return 0;
  const totalAttempts = progress.correct_count + progress.incorrect_count;
  if (totalAttempts === 0 && progress.lapses === 0) return 0;
  const errorRate = totalAttempts > 0 ? progress.incorrect_count / totalAttempts : 0;
  return Number(
    (progress.lapses * 2.5 + progress.incorrect_count * 1.4 + errorRate * 5 + progress.difficulty * 0.4).toFixed(2),
  );
}

export function sortDueWords(
  words: WordBundle[],
  order: ReviewOrder = "due_first",
  now: Date = new Date(),
): WordBundle[] {
  const due = words.filter((item) => isWordDue(item.progress, now));

  if (order === "random") {
    const copy = [...due];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = copy[i];
      const b = copy[j];
      if (a && b) {
        copy[i] = b;
        copy[j] = a;
      }
    }
    return copy;
  }

  return [...due].sort((a, b) => {
    if (order === "hard_first") {
      const diffScore = computeWeaknessScore(b.progress) - computeWeaknessScore(a.progress);
      if (diffScore !== 0) return diffScore;
    }
    const aDue = a.progress?.next_review_at
      ? new Date(a.progress.next_review_at).getTime()
      : 0;
    const bDue = b.progress?.next_review_at
      ? new Date(b.progress.next_review_at).getTime()
      : 0;
    return aDue - bDue;
  });
}
