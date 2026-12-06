"use client";

import {
  cacheDictionariesOffline,
  cacheWordsOffline,
  getCachedDictionaries,
  getCachedWords,
  getPendingMutations,
} from "@/lib/offline/db";
import { computeWeaknessScore, isWordDue } from "@/lib/srs/fsrs";
import type {
  CefrLevelCode,
  DashboardSummary,
  Profile,
  SourceDictionary,
  WordBundle,
} from "@/types/database";

const CEFR_ORDER: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export async function resolveClientWords(
  initialWords: WordBundle[],
  isOnline: boolean,
  isGuest = false,
): Promise<WordBundle[]> {
  const [pending, cached] = await Promise.all([
    getPendingMutations(),
    getCachedWords(),
  ]);

  if (isGuest && cached.length > 0) {
    return cached;
  }

  if (!isOnline || pending.length > 0 || initialWords.length === 0) {
    return cached.length > 0 ? cached : initialWords;
  }

  await cacheWordsOffline(initialWords);
  return initialWords;
}

export async function resolveClientDictionaries(
  initialDictionaries: SourceDictionary[],
  isOnline: boolean,
  isGuest = false,
): Promise<SourceDictionary[]> {
  const cached = await getCachedDictionaries();

  if (isGuest && cached.length > 0) {
    return cached;
  }

  if (!isOnline || initialDictionaries.length === 0) {
    return cached.length > 0 ? cached : initialDictionaries;
  }

  await cacheDictionariesOffline(initialDictionaries);
  return initialDictionaries;
}

export function buildOfflineDashboardSummary(
  base: DashboardSummary,
  words: WordBundle[],
  cachedProfile: Profile | null,
  now: Date = new Date(),
): DashboardSummary {
  const profile = cachedProfile ?? base.profile;
  if (words.length === 0) {
    return {
      ...base,
      profile,
      dailyTarget: profile.daily_new_word_goal,
    };
  }

  let learnedWords = 0;
  let learningWords = 0;
  let dueReviewCount = 0;

  const cefrBuckets = new Map<
    CefrLevelCode,
    { level: CefrLevelCode; total: number; learned: number; mastered: number }
  >(
    CEFR_ORDER.map((level) => [
      level,
      { level, total: 0, learned: 0, mastered: 0 },
    ]),
  );

  for (const w of words) {
    const bucket = cefrBuckets.get(w.cefr_level);
    const status = w.progress?.status ?? "new";
    if (bucket) bucket.total += 1;

    if (status !== "new") {
      learnedWords += 1;
      if (bucket) bucket.learned += 1;
    }
    if (status === "learning" || status === "reviewing") {
      learningWords += 1;
    }
    if (status === "mastered" && bucket) {
      bucket.mastered += 1;
    }
    if (isWordDue(w.progress, now)) {
      dueReviewCount += 1;
    }
  }

  const weakWords = [...words]
    .filter((w) => computeWeaknessScore(w.progress) > 0)
    .sort(
      (a, b) =>
        computeWeaknessScore(b.progress) - computeWeaknessScore(a.progress),
    )
    .slice(0, 6);

  return {
    ...base,
    profile,
    totalWords: words.length,
    learnedWords,
    learningWords,
    dueReviewCount,
    dailyTarget: profile.daily_new_word_goal,
    cefrProgress: CEFR_ORDER.map((lvl) => cefrBuckets.get(lvl)!),
    weakWords,
  };
}
