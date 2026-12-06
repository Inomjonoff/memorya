import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import {
  GUEST_COOKIE_NAME,
  GUEST_INACTIVITY_DAYS,
  signGuestToken,
  type GuestTokenPayload,
} from "@/lib/auth/guest";
import { OPEN_CEFR_STARTER_WORDS } from "@/lib/data/open-cefr-starter";
import type { TableStudyProgressRecord } from "@/lib/offline/db";
import { computeWeaknessScore, isWordDue } from "@/lib/srs/fsrs";
import { normalizeWord, toIsoDateKey } from "@/lib/utils";
import type {
  CefrLevelCode,
  DashboardSummary,
  GrammarTopicProgress,
  InterfaceLanguage,
  Profile,
  SourceDictionary,
  WordBundle,
} from "@/types/database";

const CEFR_ORDER: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export interface GuestSnapshotPayload {
  version: 1;
  profile: Profile;
  words: WordBundle[];
  dictionaries: SourceDictionary[];
  grammarProgress: Record<string, GrammarTopicProgress>;
  tableProgress: TableStudyProgressRecord[];
  updatedAt: string;
}

export function buildGuestCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: GUEST_INACTIVITY_DAYS * 24 * 60 * 60,
  };
}

export async function setGuestCookieOnResponse(
  response: NextResponse,
  payload: GuestTokenPayload,
): Promise<void> {
  const token = await signGuestToken(payload);
  response.cookies.set(GUEST_COOKIE_NAME, token, buildGuestCookieOptions());
}

export function clearGuestCookieOnResponse(response: NextResponse): void {
  response.cookies.set(GUEST_COOKIE_NAME, "", {
    ...buildGuestCookieOptions(),
    maxAge: 0,
  });
}

export function buildGuestUser(guestId: string, createdAtIso?: string): User {
  const nowIso = createdAtIso ?? new Date().toISOString();
  return {
    id: guestId,
    app_metadata: { provider: "guest" },
    user_metadata: {
      full_name: "Mehmon",
      is_guest: true,
    },
    aud: "authenticated",
    created_at: nowIso,
    email: undefined,
  } as User;
}

export function buildDefaultGuestProfile(
  guestId: string,
  preferredLanguage: InterfaceLanguage = "uz",
): Profile {
  const nowIso = new Date().toISOString();
  return {
    id: guestId,
    display_name: "Mehmon",
    daily_new_word_goal: 30,
    interface_language: preferredLanguage,
    translation_languages: ["uz", "ru"],
    default_cefr_level: "B1",
    reminder_enabled: false,
    reminder_time: "20:00:00",
    review_order: "due_first",
    created_at: nowIso,
    updated_at: nowIso,
  };
}

export function buildDefaultGuestWords(guestId: string): WordBundle[] {
  const nowIso = new Date().toISOString();
  return OPEN_CEFR_STARTER_WORDS.map((item, idx) => {
    const wordId = `00000000-0000-4000-8000-0000000001${String(idx + 1).padStart(2, "0")}`;
    return {
      id: wordId,
      user_id: guestId,
      is_public: false,
      word: item.word,
      normalized_word: normalizeWord(item.word),
      lemma: item.lemma,
      ipa: item.ipa,
      part_of_speech: item.part_of_speech,
      cefr_level: item.cefr_level,
      cefr_confidence: item.cefr_confidence,
      source_type: "cefr",
      unit_id: null,
      import_batch_id: null,
      english_definition: item.english_definition,
      uzbek_translation: item.uzbek_translation,
      russian_translation: item.russian_translation,
      usage_notes: item.usage_notes,
      common_mistakes: item.common_mistakes,
      difficulty_explanation: item.difficulty_explanation,
      ai_metadata: null,
      created_at: nowIso,
      updated_at: nowIso,
      examples: item.examples.map((ex, exIdx) => ({
        id: `00000000-0000-4000-9000-000000000${idx + 1}${exIdx + 1}`,
        word_id: wordId,
        user_id: guestId,
        english_sentence: ex.english_sentence,
        uzbek_translation: ex.uzbek_translation,
        russian_translation: ex.russian_translation,
        sort_order: exIdx,
        created_at: nowIso,
      })),
      relations: [
        ...item.synonyms.map((term, rIdx) => ({
          id: `00000000-0000-4000-a000-000000000${idx + 1}${rIdx + 1}`,
          word_id: wordId,
          user_id: guestId,
          relation_type: "synonym" as const,
          related_term: term,
          related_word_id: null,
          created_at: nowIso,
        })),
        ...item.collocations.map((term, rIdx) => ({
          id: `00000000-0000-4000-b000-000000000${idx + 1}${rIdx + 1}`,
          word_id: wordId,
          user_id: guestId,
          relation_type: "collocation" as const,
          related_term: term,
          related_word_id: null,
          created_at: nowIso,
        })),
      ],
      progress: null,
      unit: null,
    };
  });
}

export function buildInitialGuestSnapshot(
  guestId: string,
  preferredLanguage: InterfaceLanguage = "uz",
): GuestSnapshotPayload {
  return {
    version: 1,
    profile: buildDefaultGuestProfile(guestId, preferredLanguage),
    words: buildDefaultGuestWords(guestId),
    dictionaries: [],
    grammarProgress: {},
    tableProgress: [],
    updatedAt: new Date().toISOString(),
  };
}

export function buildDashboardSummaryFromGuestSnapshot(
  snapshot: GuestSnapshotPayload,
): DashboardSummary {
  const now = new Date();
  const todayKey = toIsoDateKey(now);

  let learnedWords = 0;
  let learningWords = 0;
  let dueReviewCount = 0;
  let todayNewWords = 0;
  let todayReviews = 0;

  const cefrCounts = new Map<CefrLevelCode, { total: number; learned: number; mastered: number }>();
  for (const level of CEFR_ORDER) {
    cefrCounts.set(level, { total: 0, learned: 0, mastered: 0 });
  }

  for (const word of snapshot.words) {
    const bucket = cefrCounts.get(word.cefr_level);
    if (bucket) {
      bucket.total += 1;
    }

    const prog = word.progress;
    if (prog) {
      if (prog.status !== "new") {
        learnedWords += 1;
        if (bucket) bucket.learned += 1;
      }
      if (prog.status === "learning" || prog.status === "reviewing") {
        learningWords += 1;
      }
      if (prog.status === "mastered" && bucket) {
        bucket.mastered += 1;
      }
      if (isWordDue(prog, now)) {
        dueReviewCount += 1;
      }
      if (prog.learned_at && toIsoDateKey(new Date(prog.learned_at)) === todayKey) {
        todayNewWords += 1;
      }
      if (prog.last_reviewed_at && toIsoDateKey(new Date(prog.last_reviewed_at)) === todayKey) {
        todayReviews += 1;
      }
    }
  }

  const weakWords = [...snapshot.words]
    .filter((w) => w.progress && computeWeaknessScore(w.progress) > 0)
    .sort(
      (a, b) =>
        computeWeaknessScore(b.progress) - computeWeaknessScore(a.progress),
    )
    .slice(0, 6);

  const weeklyActivity: DashboardSummary["weeklyActivity"] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = toIsoDateKey(d);
    const label = d.toLocaleDateString("en-US", { weekday: "short" });
    weeklyActivity.push({
      date: key,
      label,
      newWords: key === todayKey ? todayNewWords : 0,
      reviews: key === todayKey ? todayReviews : 0,
    });
  }

  const recentLogs: DashboardSummary["recentLogs"] = snapshot.words
    .filter((w) => Boolean(w.progress?.last_reviewed_at))
    .sort((a, b) =>
      String(b.progress?.last_reviewed_at ?? "").localeCompare(
        String(a.progress?.last_reviewed_at ?? ""),
      ),
    )
    .slice(0, 8)
    .map((w) => ({
      id: `guest-log-${w.id}`,
      wordId: w.id,
      word: w.word,
      rating: w.progress!.incorrect_count > w.progress!.correct_count ? 2 : 3,
      mode: "learn",
      wasCorrect: w.progress!.correct_count >= w.progress!.incorrect_count,
      reviewedAt: w.progress!.last_reviewed_at!,
    }));

  const cefrProgress = CEFR_ORDER.map((level) => {
    const stats = cefrCounts.get(level) ?? { total: 0, learned: 0, mastered: 0 };
    return {
      level,
      total: stats.total,
      learned: stats.learned,
      mastered: stats.mastered,
    };
  });

  return {
    profile: snapshot.profile,
    totalWords: snapshot.words.length,
    learnedWords,
    learningWords,
    dueReviewCount,
    streakDays: todayNewWords + todayReviews > 0 ? 1 : 0,
    todayNewWords,
    todayReviews,
    dailyTarget: snapshot.profile.daily_new_word_goal,
    weeklyActivity,
    cefrProgress,
    recentLogs,
    weakWords,
  };
}

export function buildStatisticsAnalyticsFromGuestSnapshot(
  snapshot: GuestSnapshotPayload,
) {
  const now = new Date();
  const todayKey = toIsoDateKey(now);

  let totalMastered = 0;
  let totalBeingLearned = 0;
  let awaitingReview = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let todayNew = 0;
  let todayReviews = 0;

  const groupMap = new Map<CefrLevelCode, { sum: number; count: number }>();
  const recentLogs: Array<{
    id: string;
    user_id: string;
    word_id: string;
    session_id: string | null;
    client_event_id: string;
    rating: 1 | 2 | 3 | 4;
    mode: "learn" | "review" | "quiz";
    was_correct: boolean;
    previous_interval: number;
    new_interval: number;
    stability_after: number | null;
    difficulty_after: number | null;
    reviewed_at: string;
  }> = [];

  for (const w of snapshot.words) {
    const p = w.progress;
    if (!p) continue;
    if (p.status === "mastered") totalMastered += 1;
    if (p.status === "learning" || p.status === "reviewing") totalBeingLearned += 1;
    if (isWordDue(p, now)) awaitingReview += 1;
    totalCorrect += p.correct_count;
    totalIncorrect += p.incorrect_count;

    if (p.learned_at && toIsoDateKey(new Date(p.learned_at)) === todayKey) {
      todayNew += 1;
    }
    if (p.last_reviewed_at && toIsoDateKey(new Date(p.last_reviewed_at)) === todayKey) {
      todayReviews += 1;
    }

    const weakness = computeWeaknessScore(p);
    if (weakness > 0) {
      const existing = groupMap.get(w.cefr_level) ?? { sum: 0, count: 0 };
      existing.sum += weakness;
      existing.count += 1;
      groupMap.set(w.cefr_level, existing);
    }

    if (p.last_reviewed_at) {
      recentLogs.push({
        id: `guest-stat-${w.id}`,
        user_id: snapshot.profile.id,
        word_id: w.id,
        session_id: null,
        client_event_id: `guest-evt-${w.id}`,
        rating: p.incorrect_count > p.correct_count ? 2 : 3,
        mode: "learn",
        was_correct: p.correct_count >= p.incorrect_count,
        previous_interval: 0,
        new_interval: p.interval_days,
        stability_after: p.stability,
        difficulty_after: p.difficulty,
        reviewed_at: p.last_reviewed_at,
      });
    }
  }

  recentLogs.sort((a, b) => b.reviewed_at.localeCompare(a.reviewed_at));

  const weakestGroups = Array.from(groupMap.entries())
    .map(([group, val]) => ({
      group,
      avgWeakness: Number((val.sum / val.count).toFixed(2)),
      wordCount: val.count,
    }))
    .sort((a, b) => b.avgWeakness - a.avgWeakness)
    .slice(0, 6);

  const totalAttempts = totalCorrect + totalIncorrect;
  const quizAccuracyPct =
    totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const dailyStats =
    todayNew > 0 || todayReviews > 0
      ? [
          {
            id: `guest-day-${todayKey}`,
            user_id: snapshot.profile.id,
            stat_date: todayKey,
            new_words_learned: todayNew,
            reviews_completed: todayReviews,
            quizzes_completed: 0,
            correct_answers: totalCorrect,
            incorrect_answers: totalIncorrect,
            study_minutes: Math.max(1, Math.round((todayNew + todayReviews) * 0.5)),
            created_at: now.toISOString(),
            updated_at: now.toISOString(),
          },
        ]
      : [];

  return {
    dailyStats,
    quizResults: [],
    recentLogs: recentLogs.slice(0, 20),
    totalMastered,
    totalBeingLearned,
    awaitingReview,
    quizAccuracyPct,
    totalCorrect,
    totalIncorrect,
    weakestGroups,
  };
}

export function sanitizeGuestSnapshot(
  raw: unknown,
  guestId: string,
): GuestSnapshotPayload {
  const fallback = buildInitialGuestSnapshot(guestId);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fallback;
  }

  const obj = raw as Record<string, unknown>;
  const rawProfile = obj.profile && typeof obj.profile === "object"
    ? (obj.profile as Partial<Profile>)
    : null;

  const profile: Profile = {
    ...fallback.profile,
    ...(rawProfile ?? {}),
    id: guestId,
    display_name:
      typeof rawProfile?.display_name === "string" && rawProfile.display_name.trim()
        ? rawProfile.display_name.trim().slice(0, 80)
        : fallback.profile.display_name,
  };

  const words = Array.isArray(obj.words)
    ? (obj.words as WordBundle[]).slice(0, 2500)
    : fallback.words;

  const dictionaries = Array.isArray(obj.dictionaries)
    ? (obj.dictionaries as SourceDictionary[]).slice(0, 120)
    : [];

  const grammarProgress =
    obj.grammarProgress &&
    typeof obj.grammarProgress === "object" &&
    !Array.isArray(obj.grammarProgress)
      ? (obj.grammarProgress as Record<string, GrammarTopicProgress>)
      : {};

  const tableProgress = Array.isArray(obj.tableProgress)
    ? (obj.tableProgress as TableStudyProgressRecord[]).slice(0, 2500)
    : [];

  return {
    version: 1,
    profile,
    words,
    dictionaries,
    grammarProgress,
    tableProgress,
    updatedAt:
      typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

export async function loadGuestSnapshotFromDb(
  supabase: SupabaseClient,
  token: GuestTokenPayload,
): Promise<
  | { status: "ok"; snapshot: GuestSnapshotPayload }
  | { status: "missing" }
  | { status: "unavailable" }
> {
  try {
    const { data, error } = await supabase.rpc("load_guest_workspace", {
      p_guest_id: token.id,
      p_secret: token.sec,
    });

    if (error) {
      return { status: "unavailable" };
    }

    if (data === null || data === undefined) {
      return { status: "missing" };
    }

    return {
      status: "ok",
      snapshot: sanitizeGuestSnapshot(data, token.id),
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function saveGuestSnapshotToDb(
  supabase: SupabaseClient,
  token: GuestTokenPayload,
  payload: GuestSnapshotPayload,
): Promise<{ saved: boolean; unavailable?: boolean }> {
  try {
    const { data, error } = await supabase.rpc("save_guest_workspace", {
      p_guest_id: token.id,
      p_secret: token.sec,
      p_payload: payload,
    });

    if (error) {
      return { saved: false, unavailable: true };
    }

    return { saved: Boolean(data) };
  } catch {
    return { saved: false, unavailable: true };
  }
}

export async function deleteGuestSnapshotFromDb(
  supabase: SupabaseClient,
  token: GuestTokenPayload,
): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("delete_guest_workspace", {
      p_guest_id: token.id,
      p_secret: token.sec,
    });
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function purgeExpiredGuestsInDb(
  supabase: SupabaseClient,
): Promise<number | null> {
  try {
    const { data, error } = await supabase.rpc("purge_expired_guest_workspaces");
    if (error) return null;
    return typeof data === "number" ? data : 0;
  } catch {
    return null;
  }
}
