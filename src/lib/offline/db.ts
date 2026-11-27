"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Profile, WordBundle } from "@/types/database";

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
    };

export interface AiDraftItem {
  id: string;
  term: string;
  savedAt: string;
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
  meta: {
    key: string;
    value: {
      key: string;
      value: string | number | null;
    };
  };
}

const DB_NAME = "memorya-offline-v1";
const DB_VERSION = 1;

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
  await tx.objectStore("words").clear();
  for (const word of words) {
    await tx.objectStore("words").put(word);
  }
  await tx.objectStore("meta").put({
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
