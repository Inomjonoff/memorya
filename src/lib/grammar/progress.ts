import type { SupabaseClient, User } from "@supabase/supabase-js";
import { incrementDailyStats } from "@/lib/data/vocabulary-service";
import { toIsoDateKey } from "@/lib/utils";
import type { CefrLevelCode, GrammarTopicProgress } from "@/types/database";

export function readGrammarProgressFromUser(
  user: User | null | undefined,
): Record<string, GrammarTopicProgress> {
  const raw = user?.user_metadata?.grammar_progress;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const parsed: Record<string, GrammarTopicProgress> = {};
  for (const [slug, item] of Object.entries(raw as Record<string, unknown>)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const cefr = String(obj.cefrLevel ?? "A1") as CefrLevelCode;
    const bestScorePct = Number(obj.bestScorePct ?? 0);
    const attempts = Number(obj.attempts ?? 0);
    parsed[slug] = {
      topicSlug: slug,
      cefrLevel: cefr,
      completed: Boolean(obj.completed) || bestScorePct >= 60,
      bestScorePct: Number.isFinite(bestScorePct) ? bestScorePct : 0,
      attempts: Number.isFinite(attempts) ? attempts : 0,
      lastPracticedAt: String(obj.lastPracticedAt ?? new Date().toISOString()),
    };
  }
  return parsed;
}

export async function saveGrammarAttemptForUser(
  supabase: SupabaseClient,
  user: User,
  input: {
    topicSlug: string;
    cefrLevel: CefrLevelCode;
    correctCount: number;
    totalCount: number;
  },
): Promise<{
  progressMap: Record<string, GrammarTopicProgress>;
  updatedTopic: GrammarTopicProgress;
}> {
  const existingMap = readGrammarProgressFromUser(user);
  const prev = existingMap[input.topicSlug];
  const scorePct = Math.min(
    100,
    Math.max(0, Math.round((input.correctCount / Math.max(1, input.totalCount)) * 100)),
  );
  const bestScorePct = Math.max(prev?.bestScorePct ?? 0, scorePct);
  const updatedTopic: GrammarTopicProgress = {
    topicSlug: input.topicSlug,
    cefrLevel: input.cefrLevel,
    completed: Boolean(prev?.completed) || bestScorePct >= 60,
    bestScorePct,
    attempts: (prev?.attempts ?? 0) + 1,
    lastPracticedAt: new Date().toISOString(),
  };

  const nextMap: Record<string, GrammarTopicProgress> = {
    ...existingMap,
    [input.topicSlug]: updatedTopic,
  };

  const { error } = await supabase.auth.updateUser({
    data: { grammar_progress: nextMap },
  });

  if (error) {
    throw new Error(`Failed to persist grammar progress: ${error.message}`);
  }

  const now = new Date();
  await incrementDailyStats(supabase, user.id, toIsoDateKey(now), {
    quizzes: 1,
    correct: input.correctCount,
    incorrect: Math.max(0, input.totalCount - input.correctCount),
    studyMinutes: 2,
  });

  return { progressMap: nextMap, updatedTopic };
}
