"use client";

import { getReferencePackById, type ReferencePackId } from "@/lib/data/reference-tables";
import {
  cacheDictionariesOffline,
  cacheGrammarProgressOffline,
  cacheProfileOffline,
  cacheTableProgressOffline,
  cacheWordsOffline,
  clearOfflineWorkspace,
  deleteCachedWord,
  getAllTableStudyProgressList,
  getCachedDictionaries,
  getCachedGrammarProgress,
  getCachedProfile,
  getCachedWords,
  saveTableStudyProgress,
  setSyncMeta,
  upsertCachedWord,
  upsertOfflineGrammarProgress,
} from "@/lib/offline/db";
import { scheduleWordReview } from "@/lib/srs/fsrs";
import { createUuid, normalizeWord } from "@/lib/utils";
import type {
  CefrLevelCode,
  GrammarTopicProgress,
  InterfaceLanguage,
  Profile,
  SourceDictionary,
  WordBundle,
  WordSourceType,
} from "@/types/database";

export const GUEST_PENDING_FLAG = "memorya_guest_pending";

export interface ClientGuestSnapshot {
  version: 1;
  profile: Profile;
  words: WordBundle[];
  dictionaries: SourceDictionary[];
  grammarProgress: Record<string, GrammarTopicProgress>;
  tableProgress: Array<{
    key: string;
    packId: string;
    word: string;
    known: boolean;
    studiedAt: string;
  }>;
  updatedAt: string;
}

export function markGuestMigrationPending(active: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (active) {
      window.localStorage.setItem(GUEST_PENDING_FLAG, "1");
    } else {
      window.localStorage.removeItem(GUEST_PENDING_FLAG);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function hasPendingGuestMigration(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(GUEST_PENDING_FLAG) === "1";
  } catch {
    return false;
  }
}

export async function startGuestSession(
  preferredLanguage: InterfaceLanguage = "uz",
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("/api/guest/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLanguage }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      snapshot?: ClientGuestSnapshot;
    };

    if (!res.ok || !data.ok || !data.snapshot) {
      return { ok: false, error: data.error || "Could not start guest workspace." };
    }

    await clearOfflineWorkspace();
    await hydrateIndexedDbFromGuestSnapshot(data.snapshot);
    await setSyncMeta("guestLastActiveAt", Date.now());
    markGuestMigrationPending(true);

    return { ok: true };
  } catch {
    return { ok: false, error: "Network error starting guest mode." };
  }
}

export async function hydrateIndexedDbFromGuestSnapshot(
  snapshot: ClientGuestSnapshot,
): Promise<void> {
  await Promise.all([
    cacheProfileOffline(snapshot.profile),
    cacheWordsOffline(snapshot.words ?? []),
    cacheDictionariesOffline(snapshot.dictionaries ?? []),
    cacheGrammarProgressOffline(snapshot.grammarProgress ?? {}),
    cacheTableProgressOffline(snapshot.tableProgress ?? []),
  ]);
}

export async function buildClientGuestSnapshot(
  fallbackProfile: Profile | null,
): Promise<ClientGuestSnapshot | null> {
  const [profile, words, dictionaries, grammarProgress, tableProgress] =
    await Promise.all([
      getCachedProfile(),
      getCachedWords(),
      getCachedDictionaries(),
      getCachedGrammarProgress(),
      getAllTableStudyProgressList(),
    ]);

  const resolvedProfile = profile ?? fallbackProfile;
  if (!resolvedProfile) return null;

  return {
    version: 1,
    profile: resolvedProfile,
    words,
    dictionaries,
    grammarProgress,
    tableProgress,
    updatedAt: new Date().toISOString(),
  };
}

let guestSyncTimer: number | null = null;

export async function syncGuestWorkspaceNow(
  fallbackProfile: Profile | null,
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  await setSyncMeta("guestLastActiveAt", Date.now());
  markGuestMigrationPending(true);

  if (!navigator.onLine) {
    return false;
  }

  const snapshot = await buildClientGuestSnapshot(fallbackProfile);
  if (!snapshot) return false;

  try {
    const res = await fetch("/api/guest/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function scheduleGuestWorkspaceSync(fallbackProfile: Profile | null) {
  if (typeof window === "undefined") return;
  if (guestSyncTimer !== null) {
    window.clearTimeout(guestSyncTimer);
  }
  guestSyncTimer = window.setTimeout(() => {
    guestSyncTimer = null;
    void syncGuestWorkspaceNow(fallbackProfile);
  }, 350);
}

export async function guestCreateWord(
  input: {
    word: string;
    lemma?: string;
    ipa?: string | null;
    part_of_speech: string;
    cefr_level: CefrLevelCode;
    source_type: WordSourceType;
    unit_id?: string | null;
    english_definition: string;
    uzbek_translation: string;
    russian_translation: string;
    usage_notes?: string | null;
    common_mistakes?: string | null;
    examples?: Array<{
      english_sentence: string;
      uzbek_translation?: string;
      russian_translation?: string;
    }>;
  },
  profile: Profile | null,
): Promise<WordBundle> {
  const existing = await getCachedWords();
  const norm = normalizeWord(input.word);
  const pos = (input.part_of_speech || "noun").toLowerCase();
  const dup = existing.find(
    (w) => w.normalized_word === norm && w.part_of_speech.toLowerCase() === pos,
  );
  if (dup) {
    throw new Error(`"${input.word}" is already in your workspace.`);
  }

  const nowIso = new Date().toISOString();
  const wordId = createUuid();
  const userId = profile?.id ?? "guest";

  const bundle: WordBundle = {
    id: wordId,
    user_id: userId,
    is_public: false,
    word: input.word.trim(),
    normalized_word: norm,
    lemma: (input.lemma || input.word).trim(),
    ipa: input.ipa ?? null,
    part_of_speech: input.part_of_speech || "noun",
    cefr_level: input.cefr_level || "B1",
    cefr_confidence: 0.9,
    source_type: input.source_type || "user",
    unit_id: input.unit_id ?? null,
    import_batch_id: null,
    english_definition: input.english_definition.trim(),
    uzbek_translation: input.uzbek_translation.trim(),
    russian_translation: input.russian_translation.trim(),
    usage_notes: input.usage_notes ?? null,
    common_mistakes: input.common_mistakes ?? null,
    difficulty_explanation: null,
    ai_metadata: null,
    created_at: nowIso,
    updated_at: nowIso,
    examples: (input.examples ?? []).map((ex, idx) => ({
      id: createUuid(),
      word_id: wordId,
      user_id: userId,
      english_sentence: ex.english_sentence,
      uzbek_translation: ex.uzbek_translation ?? "",
      russian_translation: ex.russian_translation ?? "",
      sort_order: idx,
      created_at: nowIso,
    })),
    relations: [],
    progress: null,
    unit: null,
  };

  await upsertCachedWord(bundle);
  if (input.unit_id) {
    const dicts = await getCachedDictionaries();
    const updatedDicts = dicts.map((d) =>
      d.id === input.unit_id ? { ...d, word_count: d.word_count + 1 } : d,
    );
    await cacheDictionariesOffline(updatedDicts);
  }
  scheduleGuestWorkspaceSync(profile);
  return bundle;
}

export async function guestUpdateWord(
  wordId: string,
  input: {
    word: string;
    lemma?: string;
    ipa?: string | null;
    part_of_speech: string;
    cefr_level: CefrLevelCode;
    source_type: WordSourceType;
    unit_id?: string | null;
    english_definition: string;
    uzbek_translation: string;
    russian_translation: string;
    usage_notes?: string | null;
    common_mistakes?: string | null;
    examples?: Array<{
      english_sentence: string;
      uzbek_translation?: string;
      russian_translation?: string;
    }>;
  },
  profile: Profile | null,
): Promise<WordBundle | null> {
  const words = await getCachedWords();
  const target = words.find((w) => w.id === wordId);
  if (!target) return null;

  const nowIso = new Date().toISOString();
  const userId = profile?.id ?? target.user_id ?? "guest";
  const updated: WordBundle = {
    ...target,
    word: input.word.trim(),
    normalized_word: normalizeWord(input.word),
    lemma: (input.lemma || input.word).trim(),
    ipa: input.ipa ?? null,
    part_of_speech: input.part_of_speech || target.part_of_speech,
    cefr_level: input.cefr_level || target.cefr_level,
    source_type: input.source_type || target.source_type,
    unit_id: input.unit_id ?? null,
    english_definition: input.english_definition.trim(),
    uzbek_translation: input.uzbek_translation.trim(),
    russian_translation: input.russian_translation.trim(),
    usage_notes: input.usage_notes ?? null,
    common_mistakes: input.common_mistakes ?? null,
    updated_at: nowIso,
    examples: (input.examples ?? []).map((ex, idx) => ({
      id: createUuid(),
      word_id: wordId,
      user_id: userId,
      english_sentence: ex.english_sentence,
      uzbek_translation: ex.uzbek_translation ?? "",
      russian_translation: ex.russian_translation ?? "",
      sort_order: idx,
      created_at: nowIso,
    })),
  };

  await upsertCachedWord(updated);
  scheduleGuestWorkspaceSync(profile);
  return updated;
}

export async function guestDeleteWord(
  wordId: string,
  profile: Profile | null,
): Promise<void> {
  const words = await getCachedWords();
  const target = words.find((w) => w.id === wordId);
  await deleteCachedWord(wordId);
  if (target?.unit_id) {
    const dicts = await getCachedDictionaries();
    await cacheDictionariesOffline(
      dicts.map((d) =>
        d.id === target.unit_id
          ? { ...d, word_count: Math.max(0, d.word_count - 1) }
          : d,
      ),
    );
  }
  scheduleGuestWorkspaceSync(profile);
}

export async function guestCreateDictionary(
  input: {
    title: string;
    sourceType: WordSourceType;
    cefrLevel?: CefrLevelCode | null;
  },
  profile: Profile | null,
): Promise<SourceDictionary> {
  const dicts = await getCachedDictionaries();
  const existing = dicts.find(
    (d) => d.title.trim().toLowerCase() === input.title.trim().toLowerCase(),
  );
  if (existing) return existing;

  const created: SourceDictionary = {
    id: createUuid(),
    user_id: profile?.id ?? "guest",
    source_type: input.sourceType,
    book_number: null,
    unit_number: null,
    title: input.title.trim(),
    cefr_level: input.cefrLevel ?? null,
    word_count: 0,
    created_at: new Date().toISOString(),
  };

  await cacheDictionariesOffline([created, ...dicts]);
  scheduleGuestWorkspaceSync(profile);
  return created;
}

export async function guestDeleteDictionary(
  dictId: string,
  deleteWords: boolean,
  profile: Profile | null,
): Promise<{ deletedDictionary: boolean; deletedWords: number }> {
  const [dicts, words] = await Promise.all([
    getCachedDictionaries(),
    getCachedWords(),
  ]);
  const nextDicts = dicts.filter((d) => d.id !== dictId);
  await cacheDictionariesOffline(nextDicts);

  let deletedWords = 0;
  if (deleteWords) {
    const kept = words.filter((w) => {
      if (w.unit_id === dictId) {
        deletedWords += 1;
        return false;
      }
      return true;
    });
    await cacheWordsOffline(kept);
  } else {
    const unlinked = words.map((w) =>
      w.unit_id === dictId ? { ...w, unit_id: null } : w,
    );
    await cacheWordsOffline(unlinked);
  }

  scheduleGuestWorkspaceSync(profile);
  return { deletedDictionary: true, deletedWords };
}

export async function guestDeleteWordsBySource(
  sourceType: WordSourceType,
  profile: Profile | null,
): Promise<{ deletedWords: number }> {
  const words = await getCachedWords();
  const kept = words.filter((w) => w.source_type !== sourceType);
  const deletedWords = words.length - kept.length;
  await cacheWordsOffline(kept);
  scheduleGuestWorkspaceSync(profile);
  return { deletedWords };
}

export async function guestImportReferencePack(
  packId: ReferencePackId,
  profile: Profile | null,
): Promise<{ savedCount: number; skippedDuplicates: number }> {
  const pack = getReferencePackById(packId);
  if (!pack) {
    throw new Error("Reference table pack not found.");
  }

  const [existingWords, dicts] = await Promise.all([
    getCachedWords(),
    getCachedDictionaries(),
  ]);

  const dictTitle = pack.dictionaryTitle;
  let targetDict = dicts.find(
    (d) => d.title.toLowerCase() === dictTitle.toLowerCase(),
  );
  if (!targetDict) {
    targetDict = await guestCreateDictionary(
      {
        title: dictTitle,
        sourceType: "cefr",
        cefrLevel: pack.items[0]?.cefrLevel ?? "B1",
      },
      profile,
    );
  }

  const existingNorms = new Set(existingWords.map((w) => w.normalized_word));
  const nowIso = new Date().toISOString();
  const userId = profile?.id ?? "guest";
  const newBundles: WordBundle[] = [];
  let skippedDuplicates = 0;

  for (const item of pack.items) {
    const norm = normalizeWord(item.word);
    if (!norm || existingNorms.has(norm)) {
      skippedDuplicates += 1;
      continue;
    }
    existingNorms.add(norm);
    const wordId = createUuid();
    const formsNote = item.helperForm ? `${item.helperForm}. ` : "";
    newBundles.push({
      id: wordId,
      user_id: userId,
      is_public: false,
      word: item.word,
      normalized_word: norm,
      lemma: item.lemma || item.word,
      ipa: item.ipa || null,
      part_of_speech: item.partOfSpeech || "noun",
      cefr_level: item.cefrLevel,
      cefr_confidence: 0.92,
      source_type: "cefr",
      unit_id: targetDict.id,
      import_batch_id: null,
      english_definition: item.englishDefinition,
      uzbek_translation: item.uzbekTranslation,
      russian_translation: item.russianTranslation,
      usage_notes: `${formsNote}${item.usageNotes || ""}`.trim() || null,
      common_mistakes: item.commonMistakes || null,
      difficulty_explanation: null,
      ai_metadata: null,
      created_at: nowIso,
      updated_at: nowIso,
      examples: item.exampleSentence
        ? [
            {
              id: createUuid(),
              word_id: wordId,
              user_id: userId,
              english_sentence: item.exampleSentence,
              uzbek_translation: item.exampleUzbek || "",
              russian_translation: item.exampleRussian || "",
              sort_order: 0,
              created_at: nowIso,
            },
          ]
        : [],
      relations: [],
      progress: null,
      unit: null,
    });
  }

  if (newBundles.length > 0) {
    await cacheWordsOffline([...newBundles, ...existingWords]);
    const latestDicts = await getCachedDictionaries();
    await cacheDictionariesOffline(
      latestDicts.map((d) =>
        d.id === targetDict!.id
          ? { ...d, word_count: d.word_count + newBundles.length }
          : d,
      ),
    );
  }

  scheduleGuestWorkspaceSync(profile);
  return { savedCount: newBundles.length, skippedDuplicates };
}

export async function guestDeleteReferencePack(
  packId: ReferencePackId,
  profile: Profile | null,
): Promise<{ deletedWords: number }> {
  const pack = getReferencePackById(packId);
  if (!pack) return { deletedWords: 0 };

  const dicts = await getCachedDictionaries();
  const matchDict = dicts.find(
    (d) => d.title.toLowerCase() === pack.dictionaryTitle.toLowerCase(),
  );
  if (!matchDict) return { deletedWords: 0 };

  const res = await guestDeleteDictionary(matchDict.id, true, profile);
  return { deletedWords: res.deletedWords };
}

export async function guestApplyWordReview(
  word: WordBundle,
  rating: 1 | 2 | 3 | 4,
  profile: Profile | null,
): Promise<WordBundle> {
  const now = new Date();
  const scheduled = await scheduleWordReview(word.progress, word.id, rating, now);
  const updatedBundle: WordBundle = {
    ...word,
    progress: {
      id: word.progress?.id ?? createUuid(),
      user_id: profile?.id ?? word.user_id ?? "guest",
      word_id: word.id,
      created_at: word.progress?.created_at ?? now.toISOString(),
      updated_at: now.toISOString(),
      ...scheduled.nextProgress,
    },
  };
  await upsertCachedWord(updatedBundle);
  scheduleGuestWorkspaceSync(profile);
  return updatedBundle;
}

export async function guestSaveGrammarAttempt(
  input: {
    topicSlug: string;
    cefrLevel: CefrLevelCode;
    correctCount: number;
    totalCount: number;
  },
  profile: Profile | null,
): Promise<GrammarTopicProgress> {
  const existingMap = await getCachedGrammarProgress();
  const prev = existingMap[input.topicSlug];
  const scorePct = Math.min(
    100,
    Math.max(0, Math.round((input.correctCount / Math.max(1, input.totalCount)) * 100)),
  );
  const bestScorePct = Math.max(prev?.bestScorePct ?? 0, scorePct);
  const updated: GrammarTopicProgress = {
    topicSlug: input.topicSlug,
    cefrLevel: input.cefrLevel,
    completed: Boolean(prev?.completed) || bestScorePct >= 60,
    bestScorePct,
    attempts: (prev?.attempts ?? 0) + 1,
    lastPracticedAt: new Date().toISOString(),
  };

  await upsertOfflineGrammarProgress(updated);
  scheduleGuestWorkspaceSync(profile);
  return updated;
}

export async function guestSaveTableProgress(
  input: { packId: string; word: string; known: boolean },
  profile: Profile | null,
) {
  const record = await saveTableStudyProgress(input);
  scheduleGuestWorkspaceSync(profile);
  return record;
}

export async function guestSaveProfilePatch(
  patch: Partial<Profile>,
  currentProfile: Profile,
): Promise<Profile> {
  const updated: Profile = {
    ...currentProfile,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  await cacheProfileOffline(updated);
  scheduleGuestWorkspaceSync(updated);
  return updated;
}

export async function guestCreateWordsBatch(
  rows: Array<{
    word: string;
    lemma?: string;
    ipa?: string | null;
    part_of_speech?: string;
    cefr_level?: CefrLevelCode;
    english_definition: string;
    uzbek_translation: string;
    russian_translation: string;
    usage_notes?: string | null;
    common_mistakes?: string | null;
    examples?: Array<{
      english_sentence: string;
      uzbek_translation?: string;
      russian_translation?: string;
    }>;
  }>,
  options: {
    sourceType?: WordSourceType;
    unitId?: string | null;
    profile: Profile | null;
  },
): Promise<{ savedCount: number; skippedDuplicates: number }> {
  const existing = await getCachedWords();
  const existingNorms = new Set(existing.map((w) => w.normalized_word));
  const nowIso = new Date().toISOString();
  const userId = options.profile?.id ?? "guest";
  const newBundles: WordBundle[] = [];
  let skippedDuplicates = 0;

  for (const r of rows) {
    const clean = r.word.trim();
    const norm = normalizeWord(clean);
    if (!norm || existingNorms.has(norm)) {
      skippedDuplicates += 1;
      continue;
    }
    existingNorms.add(norm);
    const wordId = createUuid();
    newBundles.push({
      id: wordId,
      user_id: userId,
      is_public: false,
      word: clean,
      normalized_word: norm,
      lemma: (r.lemma || clean).trim(),
      ipa: r.ipa ?? null,
      part_of_speech: r.part_of_speech || "noun",
      cefr_level: r.cefr_level || "B1",
      cefr_confidence: 0.9,
      source_type: options.sourceType ?? "user",
      unit_id: options.unitId ?? null,
      import_batch_id: null,
      english_definition: r.english_definition || clean,
      uzbek_translation: r.uzbek_translation || clean,
      russian_translation: r.russian_translation || clean,
      usage_notes: r.usage_notes ?? null,
      common_mistakes: r.common_mistakes ?? null,
      difficulty_explanation: null,
      ai_metadata: null,
      created_at: nowIso,
      updated_at: nowIso,
      examples: (r.examples ?? []).map((ex, idx) => ({
        id: createUuid(),
        word_id: wordId,
        user_id: userId,
        english_sentence: ex.english_sentence,
        uzbek_translation: ex.uzbek_translation ?? "",
        russian_translation: ex.russian_translation ?? "",
        sort_order: idx,
        created_at: nowIso,
      })),
      relations: [],
      progress: null,
      unit: null,
    });
  }

  if (newBundles.length > 0) {
    await cacheWordsOffline([...newBundles, ...existing]);
    if (options.unitId) {
      const dicts = await getCachedDictionaries();
      await cacheDictionariesOffline(
        dicts.map((d) =>
          d.id === options.unitId
            ? { ...d, word_count: d.word_count + newBundles.length }
            : d,
        ),
      );
    }
  }

  scheduleGuestWorkspaceSync(options.profile);
  return { savedCount: newBundles.length, skippedDuplicates };
}
