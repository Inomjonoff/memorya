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
let activePrewarmPromise: Promise<void> | null = null;

export interface SyncResult {
  syncedCount: number;
  failedCount: number;
  errorMessage: string | null;
}

const OFFLINE_PREWARM_ROUTES = [
  "/dashboard",
  "/vocabulary",
  "/vocabulary?tab=tables",
  "/grammar",
  "/grammar/a1-present-simple-habits",
  "/learn",
  "/review",
  "/quiz",
  "/statistics",
  "/settings",
  "/recommendations",
  "/analyzer",
  "/instructor",
];

function extractStaticAssetUrlsFromHtml(html: string): string[] {
  const discovered = new Set<string>();
  const pattern = /\/_next\/static\/(?:chunks|css|media)\/[^"'\s<>\\)]+/g;
  let match = pattern.exec(html);
  while (match !== null) {
    discovered.add(match[0]);
    match = pattern.exec(html);
  }
  return Array.from(discovered);
}

async function prewarmRouteShells(extraWordId?: string): Promise<void> {
  if (typeof window === "undefined" || !navigator.onLine) return;
  if (activePrewarmPromise) return activePrewarmPromise;

  activePrewarmPromise = (async () => {
    try {
      const routes = extraWordId
        ? [...OFFLINE_PREWARM_ROUTES, `/vocabulary/${extraWordId}`]
        : OFFLINE_PREWARM_ROUTES;

      // Fetch full HTML documents in small batches (triggers Service Worker HTML + template cache)
      const staticAssetUrls = new Set<string>();
      const routeBatchSize = 3;

      for (let i = 0; i < routes.length; i += routeBatchSize) {
        const routeBatch = routes.slice(i, i + routeBatchSize);
        await Promise.allSettled(
          routeBatch.map(async (route) => {
            const res = await fetch(route, {
              credentials: "same-origin",
              headers: {
                "X-Memorya-Prewarm": "1",
                Accept: "text/html",
              },
            });
            if (res.ok && !res.redirected) {
              const text = await res.text();
              for (const asset of extractStaticAssetUrlsFromHtml(text)) {
                staticAssetUrls.add(asset);
              }
            }
          }),
        );
      }

      // Pre-warm all discovered Next.js JS/CSS/font chunks
      const assetList = Array.from(staticAssetUrls);
      const batchSize = 6;
      for (let i = 0; i < assetList.length; i += batchSize) {
        const chunk = assetList.slice(i, i + batchSize);
        await Promise.allSettled(
          chunk.map((assetUrl) =>
            fetch(assetUrl, { credentials: "same-origin" }).catch(() => undefined),
          ),
        );
      }

      // Pre-warm RSC flight payloads in small batches so <Link> navigation is instant offline
      for (let i = 0; i < routes.length; i += routeBatchSize) {
        const routeBatch = routes.slice(i, i + routeBatchSize);
        await Promise.allSettled(
          routeBatch.map((route) =>
            fetch(route, {
              credentials: "same-origin",
              headers: {
                RSC: "1",
              },
            }).catch(() => undefined),
          ),
        );
      }
    } finally {
      activePrewarmPromise = null;
    }
  })();

  return activePrewarmPromise;
}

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
        const text = await response.text();
        for (const item of queue) {
          await updatePendingMutationError(
            item.clientEventId,
            `HTTP ${response.status}: ${text.slice(0, 120)}`,
          );
        }
        const err = `Sync failed (${response.status})`;
        await setSyncMeta("lastSyncError", err);
        return { syncedCount: 0, failedCount: queue.length, errorMessage: err };
      }

      const data = (await response.json()) as {
        syncedEventIds?: string[];
        failed?: Array<{ id: string; error: string }>;
      };

      const syncedSet = new Set(data.syncedEventIds ?? []);
      const failedMap = new Map(
        (data.failed ?? []).map((item) => [item.id, item.error]),
      );

      let syncedCount = 0;
      let failedCount = 0;

      for (const item of queue) {
        const key =
          item.kind === "review"
            ? item.payload.clientEventId
            : item.kind === "quiz"
              ? item.payload.clientQuizId
              : item.kind === "grammar"
                ? item.payload.clientEventId
                : item.payload.clientSessionId;

        if (syncedSet.has(key)) {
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
      fetch("/api/vocabulary?limit=3000", { cache: "no-store" }),
      fetch("/api/profile", { cache: "no-store" }),
      fetch("/api/grammar", { cache: "no-store" }),
      fetch("/api/dictionaries", { cache: "no-store" }),
    ]);

    let firstWordId: string | undefined;
    const pendingNow = await getPendingMutations();

    if (vocabRes.ok) {
      const data = (await vocabRes.json()) as { words?: WordBundle[] };
      if (Array.isArray(data.words)) {
        if (pendingNow.length === 0) {
          await cacheWordsOffline(data.words);
        }
        firstWordId = data.words[0]?.id;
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

    if (prewarmShell) {
      await prewarmRouteShells(firstWordId);
    }

    await setSyncMeta("lastSyncedAt", new Date().toISOString());
    return true;
  } catch {
    return false;
  }
}

export async function getSyncStatusSnapshot(): Promise<SyncStatusSnapshot> {
  const [pending, lastSyncedAt, lastError] = await Promise.all([
    getPendingMutations(),
    getSyncMeta("lastSyncedAt"),
    getSyncMeta("lastSyncError"),
  ]);

  return {
    pendingCount: pending.length,
    lastSyncedAt: typeof lastSyncedAt === "string" ? lastSyncedAt : null,
    lastError: typeof lastError === "string" ? lastError : null,
    isSyncing: Boolean(activeSyncPromise),
  };
}
