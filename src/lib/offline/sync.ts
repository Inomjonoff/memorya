"use client";

import {
  cacheDictionariesOffline,
  cacheGrammarProgressOffline,
  cacheProfileOffline,
  cacheWordsOffline,
  getPendingMutations,
  getSyncMeta,
  removePendingMutation,
  setSyncMeta,
  updatePendingMutationError,
  type PendingMutation,
} from "@/lib/offline/db";
import type {
  GrammarTopicProgress,
  Profile,
  SourceDictionary,
  WordBundle,
} from "@/types/database";

export interface SyncStatusSnapshot {
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  isSyncing: boolean;
}

let activeSyncPromise: Promise<SyncResult> | null = null;

export interface SyncResult {
  syncedCount: number;
  failedCount: number;
  errorMessage: string | null;
}

const OFFLINE_PREWARM_ROUTES = [
  "/dashboard",
  "/vocabulary",
  "/learn",
  "/review",
  "/quiz",
  "/grammar",
  "/settings",
];

export async function syncPendingMutations(): Promise<SyncResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { syncedCount: 0, failedCount: 0, errorMessage: "Offline" };
  }

  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const queue = await getPendingMutations();
    if (queue.length === 0) {
      return { syncedCount: 0, failedCount: 0, errorMessage: null };
    }

    const reviews = queue
      .filter((m): m is Extract<PendingMutation, { kind: "review" }> => m.kind === "review")
      .map((m) => m.payload);
    const quizzes = queue
      .filter((m): m is Extract<PendingMutation, { kind: "quiz" }> => m.kind === "quiz")
      .map((m) => m.payload);
    const sessions = queue
      .filter((m): m is Extract<PendingMutation, { kind: "session" }> => m.kind === "session")
      .map((m) => m.payload);
    const grammarAttempts = queue
      .filter((m): m is Extract<PendingMutation, { kind: "grammar" }> => m.kind === "grammar")
      .map((m) => m.payload);

    try {
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviews, quizzes, sessions, grammarAttempts }),
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as { error?: string } | null;
        const msg = errPayload?.error || `Sync failed with HTTP ${response.status}`;
        for (const item of queue) {
          await updatePendingMutationError(item.clientEventId, msg);
        }
        await setSyncMeta("lastSyncError", msg);
        return { syncedCount: 0, failedCount: queue.length, errorMessage: msg };
      }

      const result = (await response.json()) as {
        acknowledgedIds?: string[];
        failedIds?: Array<{ id: string; reason: string }>;
      };

      const acked = new Set(result.acknowledgedIds ?? []);
      const failedMap = new Map(
        (result.failedIds ?? []).map((entry) => [entry.id, entry.reason]),
      );

      let syncedCount = 0;
      let failedCount = 0;

      for (const item of queue) {
        const key =
          item.kind === "review"
            ? item.payload.clientEventId
            : item.kind === "quiz"
              ? item.payload.clientQuizId
              : item.kind === "session"
                ? item.payload.clientSessionId
                : item.payload.clientEventId;

        if (acked.has(key) || !failedMap.has(key)) {
          await removePendingMutation(item.clientEventId);
          syncedCount += 1;
        } else {
          await updatePendingMutationError(
            item.clientEventId,
            failedMap.get(key) ?? "Synchronization rejected item",
          );
          failedCount += 1;
        }
      }

      const nowIso = new Date().toISOString();
      await setSyncMeta("lastSyncedAt", nowIso);
      await setSyncMeta(
        "lastSyncError",
        failedCount > 0 ? `${failedCount} change(s) failed to sync` : null,
      );

      return {
        syncedCount,
        failedCount,
        errorMessage: failedCount > 0 ? `${failedCount} change(s) failed to sync` : null,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Network error during sync";
      await setSyncMeta("lastSyncError", msg);
      return { syncedCount: 0, failedCount: queue.length, errorMessage: msg };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

export async function refreshOfflineSnapshot(prewarmShell = false): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return false;
  }

  try {
    const [vocabRes, profileRes, grammarRes, dictRes] = await Promise.all([
      fetch("/api/vocabulary?limit=1000", { cache: "no-store" }),
      fetch("/api/profile", { cache: "no-store" }),
      fetch("/api/grammar", { cache: "no-store" }),
      fetch("/api/dictionaries", { cache: "no-store" }),
    ]);

    if (vocabRes.ok) {
      const data = (await vocabRes.json()) as { words?: WordBundle[] };
      if (Array.isArray(data.words)) {
        await cacheWordsOffline(data.words);
      }
    }

    if (profileRes.ok) {
      const profileData = (await profileRes.json()) as { profile?: Profile };
      if (profileData.profile) {
        await cacheProfileOffline(profileData.profile);
      }
    }

    if (grammarRes.ok) {
      const grammarData = (await grammarRes.json()) as {
        progress?: Record<string, GrammarTopicProgress>;
      };
      if (grammarData.progress) {
        await cacheGrammarProgressOffline(grammarData.progress);
      }
    }

    if (dictRes.ok) {
      const dictData = (await dictRes.json()) as {
        dictionaries?: SourceDictionary[];
      };
      if (Array.isArray(dictData.dictionaries)) {
        await cacheDictionariesOffline(dictData.dictionaries);
      }
    }

    if (prewarmShell && typeof window !== "undefined") {
      await Promise.allSettled(
        OFFLINE_PREWARM_ROUTES.map((route) =>
          fetch(route, { credentials: "same-origin" }).catch(() => undefined),
        ),
      );
    }

    await setSyncMeta("lastSyncedAt", new Date().toISOString());
    return true;
  } catch {
    return false;
  }
}

export async function getSyncStatusSnapshot(): Promise<SyncStatusSnapshot> {
  const [queue, lastSyncedRaw, lastErrRaw] = await Promise.all([
    getPendingMutations(),
    getSyncMeta("lastSyncedAt"),
    getSyncMeta("lastSyncError"),
  ]);

  return {
    pendingCount: queue.length,
    lastSyncedAt: typeof lastSyncedRaw === "string" ? lastSyncedRaw : null,
    lastError: typeof lastErrRaw === "string" ? lastErrRaw : null,
    isSyncing: activeSyncPromise !== null,
  };
}
