"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  CefrLevelCode,
  GrammarTopicProgress,
  Profile,
  SourceDictionary,
  WordBundle,
} from "@/types/database";

export type PendingMutation =
  | {
      clientEventId: string;
      kind: "review";
      createdAt: string;
      attempts: number;
      lastError?: string;
      payload: {
        wordId: string;
        rating: 1 | 2 | 3 | 4;
        mode: "learn" | "review" | "quiz";
        sessionId?: string | null;
        clientEventId: string;
        reviewedAt: string;
        studyMinutesDelta?: number;
      };
    }
  | {
      clientEventId: string;
      kind: "quiz";
      createdAt: string;
      attempts: number;
      lastError?: string;
      payload: {
        clientQuizId: string;
        quizFormat: string;
        durationSeconds: number;
        completedAt: string;
        answers: Array<{
          wordId: string;
          word: string;
          questionPrompt: string;
          userAnswer: string;
          correctAnswer: string;
          isCorrect: boolean;
          explanation: string;
        }>;
      };
    }
  | {
      clientEventId: string;
      kind: "session";
      createdAt: string;
      attempts: number;
      lastError?: string;
      payload: {
        clientSessionId: string;
        sessionType: "learn" | "review" | "quiz";
        cefrFilter?: string | null;
        targetCount: number;
        completedCount: number;
        correctCount: number;
        incorrectCount: number;
        status: "in_progress" | "paused" | "completed";
        wordIds: string[];
        currentIndex: number;
      };
    }
  | {
      clientEventId: string;
      kind: "grammar";
      createdAt: string;
      attempts: number;
      lastError?: string;
      payload: {
        clientEventId: string;
        topicSlug: string;
        cefrLevel: CefrLevelCode;
        correctCount: number;
        totalCount: number;
      };
    };

export interface AiDraftItem {
  id: string;
  term: string;
  savedAt: string;
}

export interface TableStudyProgressRecord {
  key: string;
  packId: string;
  word: string;
  known: boolean;
  studiedAt: string;
}

export interface OfflineCacheSummary {
  wordsCount: number;
  dictionariesCount: number;
  grammarTopicsCached: number;
  grammarCompletedCount: number;
  pendingCount: number;
}

interface MemoryaDbSchema extends DBSchema {
  words: {
    key: string;
    value: WordBundle;
    indexes: {
      "by-cefr": string;
      "by-source": string;
      "by-normalized": string;
    };
  };
  dictionaries: {
    key: string;
    value: SourceDictionary;
  };
  grammar_progress: {
    key: string;
    value: GrammarTopicProgress;
  };
  profile: {
    key: string;
    value: Profile;
  };
  pending_mutations: {
    key: string;
    value: PendingMutation;
    indexes: {
      "by-created": string;
    };
  };
  ai_drafts: {
    key: string;
    value: AiDraftItem;
  };
  table_progress: {
    key: string;
    value: TableStudyProgressRecord;
    indexes: {
      "by-pack": string;
    };
  };
  meta: {
    key: string;
    value: {
      key: string;
      value: string | number | null;
    };
  };
}

const DB_NAME = "memorya-offline-v1";
const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase<MemoryaDbSchema>> | null = null;

export function getOfflineDb(): Promise<IDBPDatabase<MemoryaDbSchema>> | null {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return null;
  }

  if (!dbPromise) {
    dbPromise = openDB<MemoryaDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("words")) {
          const wordStore = db.createObjectStore("words", { keyPath: "id" });
          wordStore.createIndex("by-cefr", "cefr_level");
          wordStore.createIndex("by-source", "source_type");
          wordStore.createIndex("by-normalized", "normalized_word");
        }
        if (!db.objectStoreNames.contains("dictionaries")) {
          db.createObjectStore("dictionaries", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("grammar_progress")) {
          db.createObjectStore("grammar_progress", { keyPath: "topicSlug" });
        }
        if (!db.objectStoreNames.contains("profile")) {
          db.createObjectStore("profile", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("pending_mutations")) {
          const mutationStore = db.createObjectStore("pending_mutations", {
            keyPath: "clientEventId",
          });
          mutationStore.createIndex("by-created", "createdAt");
        }
        if (!db.objectStoreNames.contains("ai_drafts")) {
          db.createObjectStore("ai_drafts", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("table_progress")) {
          const tableStore = db.createObjectStore("table_progress", { keyPath: "key" });
          tableStore.createIndex("by-pack", "packId");
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }

  return dbPromise;
}

export async function cacheWordsOffline(words: WordBundle[]): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const tx = db.transaction(["words", "meta"], "readwrite");
  const wordsStore = tx.objectStore("words");
  await wordsStore.clear();
  for (const word of words) {
    void wordsStore.put(word);
  }
  void tx.objectStore("meta").put({
    key: "lastCachedAt",
    value: new Date().toISOString(),
  });
  await tx.done;
}

export async function upsertCachedWord(word: WordBundle): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.put("words", word);
}

export async function deleteCachedWord(wordId: string): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.delete("words", wordId);
}

export async function getCachedWords(): Promise<WordBundle[]> {
  const db = await getOfflineDb();
  if (!db) return [];
  return db.getAll("words");
}

export async function cacheDictionariesOffline(
  dictionaries: SourceDictionary[],
): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const tx = db.transaction("dictionaries", "readwrite");
  await tx.store.clear();
  for (const dict of dictionaries) {
    void tx.store.put(dict);
  }
  await tx.done;
}

export async function getCachedDictionaries(): Promise<SourceDictionary[]> {
  const db = await getOfflineDb();
  if (!db) return [];
  return db.getAll("dictionaries");
}

export async function cacheGrammarProgressOffline(
  progressMap: Record<string, GrammarTopicProgress>,
): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const existingRows = await db.getAll("grammar_progress");
  const merged = new Map<string, GrammarTopicProgress>();
  for (const row of existingRows) {
    merged.set(row.topicSlug, row);
  }
  for (const [slug, serverItem] of Object.entries(progressMap)) {
    const localItem = merged.get(slug);
    if (!localItem) {
      merged.set(slug, serverItem);
    } else {
      merged.set(slug, {
        ...serverItem,
        completed: serverItem.completed || localItem.completed,
        bestScorePct: Math.max(serverItem.bestScorePct, localItem.bestScorePct),
        attempts: Math.max(serverItem.attempts, localItem.attempts),
      });
    }
  }
  const tx = db.transaction("grammar_progress", "readwrite");
  await tx.store.clear();
  for (const item of merged.values()) {
    void tx.store.put(item);
  }
  await tx.done;
}

export async function upsertOfflineGrammarProgress(
  item: GrammarTopicProgress,
): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const existing = await db.get("grammar_progress", item.topicSlug);
  const next: GrammarTopicProgress = existing
    ? {
        ...item,
        completed: item.completed || existing.completed,
        bestScorePct: Math.max(item.bestScorePct, existing.bestScorePct),
        attempts: Math.max(item.attempts, existing.attempts),
      }
    : item;
  await db.put("grammar_progress", next);
}

export async function getCachedGrammarProgress(): Promise<
  Record<string, GrammarTopicProgress>
> {
  const db = await getOfflineDb();
  if (!db) return {};
  const all = await db.getAll("grammar_progress");
  const map: Record<string, GrammarTopicProgress> = {};
  for (const item of all) {
    map[item.topicSlug] = item;
  }
  return map;
}

export async function cacheProfileOffline(profile: Profile): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.put("profile", profile);
}

export async function getCachedProfile(): Promise<Profile | null> {
  const db = await getOfflineDb();
  if (!db) return null;
  const profiles = await db.getAll("profile");
  return profiles[0] ?? null;
}

export async function enqueueOfflineMutation(mutation: PendingMutation): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.put("pending_mutations", mutation);
}

export async function getPendingMutations(): Promise<PendingMutation[]> {
  const db = await getOfflineDb();
  if (!db) return [];
  return db.getAllFromIndex("pending_mutations", "by-created");
}

export async function getPendingMutationsCount(): Promise<number> {
  const db = await getOfflineDb();
  if (!db) return 0;
  return db.count("pending_mutations");
}

export async function removePendingMutation(clientEventId: string): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.delete("pending_mutations", clientEventId);
}

export async function updatePendingMutationError(
  clientEventId: string,
  errorMessage: string,
): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const existing = await db.get("pending_mutations", clientEventId);
  if (!existing) return;
  await db.put("pending_mutations", {
    ...existing,
    attempts: existing.attempts + 1,
    lastError: errorMessage,
  });
}

export async function saveOfflineAiDraft(term: string): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const trimmed = term.trim();
  if (!trimmed) return;
  await db.put("ai_drafts", {
    id: trimmed.toLowerCase(),
    term: trimmed,
    savedAt: new Date().toISOString(),
  });
}

export async function getOfflineAiDrafts(): Promise<AiDraftItem[]> {
  const db = await getOfflineDb();
  if (!db) return [];
  return db.getAll("ai_drafts");
}

export async function removeOfflineAiDraft(id: string): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.delete("ai_drafts", id);
}

export async function setSyncMeta(key: string, value: string | number | null): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  await db.put("meta", { key, value });
}

export async function getSyncMeta(key: string): Promise<string | number | null> {
  const db = await getOfflineDb();
  if (!db) return null;
  const record = await db.get("meta", key);
  return record?.value ?? null;
}

export async function getOfflineCacheSummary(): Promise<OfflineCacheSummary> {
  const db = await getOfflineDb();
  if (!db) {
    return {
      wordsCount: 0,
      dictionariesCount: 0,
      grammarTopicsCached: 0,
      grammarCompletedCount: 0,
      pendingCount: 0,
    };
  }
  const [wordsCount, dictionariesCount, grammarRows, pendingCount] = await Promise.all([
    db.count("words"),
    db.count("dictionaries"),
    db.getAll("grammar_progress"),
    db.count("pending_mutations"),
  ]);

  return {
    wordsCount,
    dictionariesCount,
    grammarTopicsCached: grammarRows.length,
    grammarCompletedCount: grammarRows.filter((g) => g.completed).length,
    pendingCount,
  };
}

export function buildTableProgressKey(packId: string, word: string): string {
  return `${packId}::${word.trim().toLowerCase()}`;
}

export async function getTableStudyProgress(
  packId?: string,
): Promise<Record<string, TableStudyProgressRecord>> {
  const db = await getOfflineDb();
  if (!db) return {};
  const rows = packId
    ? await db.getAllFromIndex("table_progress", "by-pack", packId)
    : await db.getAll("table_progress");
  const map: Record<string, TableStudyProgressRecord> = {};
  for (const row of rows) {
    map[row.key] = row;
  }
  return map;
}

export async function getAllTableStudyProgressList(): Promise<TableStudyProgressRecord[]> {
  const db = await getOfflineDb();
  if (!db) return [];
  return db.getAll("table_progress");
}

export async function saveTableStudyProgress(input: {
  packId: string;
  word: string;
  known: boolean;
}): Promise<TableStudyProgressRecord> {
  const record: TableStudyProgressRecord = {
    key: buildTableProgressKey(input.packId, input.word),
    packId: input.packId,
    word: input.word,
    known: input.known,
    studiedAt: new Date().toISOString(),
  };
  const db = await getOfflineDb();
  if (db) {
    await db.put("table_progress", record);
  }
  return record;
}

export async function cacheTableProgressOffline(
  records: TableStudyProgressRecord[],
): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const tx = db.transaction("table_progress", "readwrite");
  await tx.store.clear();
  for (const rec of records) {
    void tx.store.put(rec);
  }
  await tx.done;
}

export async function clearOfflineWorkspace(): Promise<void> {
  const db = await getOfflineDb();
  if (!db) return;
  const tx = db.transaction(
    [
      "words",
      "dictionaries",
      "grammar_progress",
      "profile",
      "pending_mutations",
      "ai_drafts",
      "table_progress",
      "meta",
    ],
    "readwrite",
  );
  await Promise.all([
    tx.objectStore("words").clear(),
    tx.objectStore("dictionaries").clear(),
    tx.objectStore("grammar_progress").clear(),
    tx.objectStore("profile").clear(),
    tx.objectStore("pending_mutations").clear(),
    tx.objectStore("ai_drafts").clear(),
    tx.objectStore("table_progress").clear(),
    tx.objectStore("meta").clear(),
  ]);
  await tx.done;
}
