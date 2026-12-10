"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { GUEST_INACTIVITY_MS } from "@/lib/auth/guest";
import {
  buildClientGuestSnapshot,
  type ClientGuestSnapshot,
  guestSaveProfilePatch,
  hasPendingGuestMigration,
  hydrateIndexedDbFromGuestSnapshot,
  markGuestMigrationPending,
  syncGuestWorkspaceNow,
} from "@/lib/auth/guest-client";
import { getDictionary, type Dictionary } from "@/lib/i18n/messages";
import {
  cacheProfileOffline,
  clearOfflineWorkspace,
  getCachedWords,
  getSyncMeta,
  setSyncMeta,
} from "@/lib/offline/db";
import {
  getSyncStatusSnapshot,
  refreshOfflineSnapshot,
  syncPendingMutations,
  type SyncResult,
  type SyncStatusSnapshot,
} from "@/lib/offline/sync";
import type { InterfaceLanguage, Profile } from "@/types/database";

const UI_LANG_STORAGE_KEY = "memorya_ui_lang";

interface AppContextValue {
  profile: Profile | null;
  setProfile: React.Dispatch<React.SetStateAction<Profile | null>>;
  language: InterfaceLanguage;
  setLanguage: (lang: InterfaceLanguage) => void;
  dict: Dictionary;
  isOnline: boolean;
  isGuest: boolean;
  syncStatus: SyncStatusSnapshot;
  triggerSync: () => Promise<SyncResult>;
  refreshCache: () => Promise<void>;
  guestMigratedNotice: string | null;
  dismissGuestMigratedNotice: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

function getServerOnlineSnapshot() {
  return true;
}

export function AppProvider({
  initialProfile,
  isGuest = false,
  initialGuestSnapshot = null,
  children,
}: {
  initialProfile: Profile | null;
  isGuest?: boolean;
  initialGuestSnapshot?: ClientGuestSnapshot | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [language, setLanguageState] = useState<InterfaceLanguage>(
    initialProfile?.interface_language ?? "uz",
  );
  const [guestMigratedNotice, setGuestMigratedNotice] = useState<string | null>(null);
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatusSnapshot>({
    pendingCount: 0,
    lastSyncedAt: null,
    lastError: null,
    isSyncing: false,
  });

  const refreshSyncBadge = useCallback(async () => {
    const snap = await getSyncStatusSnapshot();
    setSyncStatus(snap);
  }, []);

  const triggerSync = useCallback(async (): Promise<SyncResult> => {
    if (isGuest) {
      setSyncStatus((prev) => ({ ...prev, isSyncing: true }));
      const ok = await syncGuestWorkspaceNow(profile);
      await setSyncMeta("lastSyncedAt", ok ? new Date().toISOString() : null);
      await refreshSyncBadge();
      return { syncedCount: ok ? 1 : 0, failedCount: 0, errorMessage: null };
    }
    setSyncStatus((prev) => ({ ...prev, isSyncing: true }));
    const result = await syncPendingMutations();
    if (result.syncedCount > 0) {
      await refreshOfflineSnapshot();
    }
    await refreshSyncBadge();
    return result;
  }, [isGuest, profile, refreshSyncBadge]);

  const refreshCache = useCallback(async () => {
    if (isGuest) {
      await syncGuestWorkspaceNow(profile);
      await refreshSyncBadge();
      return;
    }
    await refreshOfflineSnapshot(true);
    await refreshSyncBadge();
  }, [isGuest, profile, refreshSyncBadge]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    if (isGuest) {
      void (async () => {
        const lastActive = await getSyncMeta("guestLastActiveAt");
        if (
          typeof lastActive === "number" &&
          Date.now() - lastActive > GUEST_INACTIVITY_MS
        ) {
          await clearOfflineWorkspace();
          markGuestMigrationPending(false);
          await fetch("/api/guest/state", { method: "DELETE" }).catch(() => undefined);
          router.replace("/login?expired=guest");
          return;
        }

        await setSyncMeta("guestLastActiveAt", Date.now());
        markGuestMigrationPending(true);

        const cachedWords = await getCachedWords();
        if (cachedWords.length === 0 && initialGuestSnapshot) {
          await hydrateIndexedDbFromGuestSnapshot(initialGuestSnapshot);
        } else if (cachedWords.length > 0 && navigator.onLine) {
          await syncGuestWorkspaceNow(initialProfile);
        }
        await refreshSyncBadge();
      })();

      const handleGuestOnline = () => {
        void syncGuestWorkspaceNow(initialProfile).then(() => refreshSyncBadge());
      };
      window.addEventListener("online", handleGuestOnline);
      return () => {
        window.removeEventListener("online", handleGuestOnline);
      };
    }

    const handleOnline = () => {
      void triggerSync();
    };

    window.addEventListener("online", handleOnline);

    void (async () => {
      await refreshSyncBadge();
      if (navigator.onLine) {
        if (hasPendingGuestMigration()) {
          const guestSnap = await buildClientGuestSnapshot(initialProfile);
          const migrateRes = await fetch("/api/guest/migrate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              guestSnap
                ? {
                  dictionaries: guestSnap.dictionaries,
                  words: guestSnap.words,
                  grammarProgress: guestSnap.grammarProgress,
                }
                : {},
            ),
          }).catch(() => null);

          if (migrateRes && migrateRes.ok) {
            const payload = (await migrateRes.json()) as {
              migratedWords?: number;
              migratedDictionaries?: number;
            };
            markGuestMigrationPending(false);
            await clearOfflineWorkspace();
            const count = payload.migratedWords ?? 0;
            setGuestMigratedNotice(
              count > 0
                ? `${count} words from your guest session were saved to your account.`
                : "Your guest session was connected to your account.",
            );
            router.refresh();
          }
        }

        const snap = await getSyncStatusSnapshot();
        if (snap.pendingCount > 0) {
          await syncPendingMutations();
          await refreshOfflineSnapshot(false);
          await refreshSyncBadge();
          return;
        }

        const lastSyncedMs = snap.lastSyncedAt ? Date.parse(snap.lastSyncedAt) : 0;
        const isSnapshotFresh =
          Number.isFinite(lastSyncedMs) && Date.now() - lastSyncedMs < 5 * 60 * 1000;
        if (!isSnapshotFresh) {
          const scheduleIdle =
            typeof window.requestIdleCallback === "function"
              ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 5000 })
              : (cb: () => void) => window.setTimeout(cb, 4000);
          scheduleIdle(() => {
            void refreshOfflineSnapshot(false).then(() => refreshSyncBadge());
          });
        }
      }
    })();

    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [initialGuestSnapshot, initialProfile, isGuest, refreshSyncBadge, router, triggerSync]);

  useEffect(() => {
    document.documentElement.lang = language;
    if (typeof document !== "undefined") {
      document.cookie = `memorya_ui_lang=${language}; path=/; max-age=31536000; samesite=lax`;
    }
  }, [language]);

  const setLanguage = useCallback(
    (lang: InterfaceLanguage) => {
      setLanguageState(lang);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(UI_LANG_STORAGE_KEY, lang);
        } catch {
          // Ignore storage errors in restricted browsing modes
        }
      }

      setProfile((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, interface_language: lang };
        void cacheProfileOffline(updated);
        return updated;
      });

      if (profile) {
        if (isGuest) {
          void guestSaveProfilePatch({ interface_language: lang }, profile);
        } else if (typeof navigator === "undefined" || navigator.onLine) {
          void fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ interface_language: lang }),
          }).catch(() => undefined);
        }
      }
    },
    [isGuest, profile],
  );

  const dict = useMemo(() => getDictionary(language), [language]);
  const dismissGuestMigratedNotice = useCallback(
    () => setGuestMigratedNotice(null),
    [],
  );

  const contextValue = useMemo<AppContextValue>(
    () => ({
      profile,
      setProfile,
      language,
      setLanguage,
      dict,
      isOnline,
      isGuest,
      syncStatus,
      triggerSync,
      refreshCache,
      guestMigratedNotice,
      dismissGuestMigratedNotice,
    }),
    [
      profile,
      language,
      setLanguage,
      dict,
      isOnline,
      isGuest,
      syncStatus,
      triggerSync,
      refreshCache,
      guestMigratedNotice,
      dismissGuestMigratedNotice,
    ],
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider");
  }
  return ctx;
}
