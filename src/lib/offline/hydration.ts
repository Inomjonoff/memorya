"use client";

import {
  cacheDictionariesOffline,
  cacheWordsOffline,
  getCachedDictionaries,
  getCachedWords,
  getPendingMutationsCount,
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

let lastWordsSig = "";
let lastDictsSig = "";

function computeWordsSig(words: WordBundle[]): string {
  let maxUpdated = "";
  for (const w of words) {
    if (w.updated_at > maxUpdated) maxUpdated = w.updated_at;
    if (w.progress?.updated_at && w.progress.updated_at > maxUpdated) {
      maxUpdated = w.progress.updated_at;
    }
  }
  return `${words.length}:${maxUpdated}`;
}

function computeDictsSig(dicts: SourceDictionary[]): string {
  const totalWords = dicts.reduce((sum, d) => sum + d.word_count, 0);
  return `${dicts.length}:${totalWords}`;
}

export async function resolveClientWords(
  initialWords: WordBundle[],
  isOnline: boolean,
  isGuest = false,
): Promise<WordBundle[]> {
  if (isGuest) {
    const cached = await getCachedWords();
    return cached.length > 0 ? cached : initialWords;
  }

  const pendingCount = await getPendingMutationsCount();
  if (!isOnline || pendingCount > 0 || initialWords.length === 0) {
    const cached = await getCachedWords();
    return cached.length > 0 ? cached : initialWords;
  }

  const sig = computeWordsSig(initialWords);
  const hasFullDetails = initialWords.some((w) => w.examples.length > 0);
  if (sig !== lastWordsSig && (hasFullDetails || lastWordsSig === "")) {
    lastWordsSig = sig;
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        void cacheWordsOffline(initialWords);
      }, 800);
    }
  }
  return initialWords;
}

export async function resolveClientDictionaries(
  initialDictionaries: SourceDictionary[],
  isOnline: boolean,
  isGuest = false,
): Promise<SourceDictionary[]> {
  if (isGuest) {
    const cached = await getCachedDictionaries();
    return cached.length > 0 ? cached : initialDictionaries;
  }

  if (!isOnline || initialDictionaries.length === 0) {
    const cached = await getCachedDictionaries();
    return cached.length > 0 ? cached : initialDictionaries;
  }

  const sig = computeDictsSig(initialDictionaries);
  if (sig !== lastDictsSig) {
    lastDictsSig = sig;
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        void cacheDictionariesOffline(initialDictionaries);
      }, 800);
    }
  }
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
