"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { getDictionary, type Dictionary } from "@/lib/i18n/messages";
import { cacheProfileOffline } from "@/lib/offline/db";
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
  syncStatus: SyncStatusSnapshot;
  triggerSync: () => Promise<SyncResult>;
  refreshCache: () => Promise<void>;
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
  children,
}: {
  initialProfile: Profile | null;
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [language, setLanguageState] = useState<InterfaceLanguage>(
    initialProfile?.interface_language ?? "uz",
  );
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
    setSyncStatus((prev) => ({ ...prev, isSyncing: true }));
    const result = await syncPendingMutations();
    if (result.syncedCount > 0) {
      await refreshOfflineSnapshot();
    }
    await refreshSyncBadge();
    return result;
  }, [refreshSyncBadge]);

  const refreshCache = useCallback(async () => {
    await refreshOfflineSnapshot(true);
    await refreshSyncBadge();
  }, [refreshSyncBadge]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handleOnline = () => {
      void triggerSync();
    };

    window.addEventListener("online", handleOnline);

    void (async () => {
      await refreshSyncBadge();
      if (navigator.onLine) {
        const snap = await getSyncStatusSnapshot();
        if (snap.pendingCount > 0) {
          await syncPendingMutations();
        }
        let shouldPrewarm = false;
        try {
          if (window.sessionStorage.getItem("memorya_shell_prewarmed_v4") !== "1") {
            shouldPrewarm = true;
            window.sessionStorage.setItem("memorya_shell_prewarmed_v4", "1");
          }
        } catch {
          shouldPrewarm = true;
        }
        await refreshOfflineSnapshot(shouldPrewarm);
        await refreshSyncBadge();
      }
    })();

    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [refreshSyncBadge, triggerSync]);

  useEffect(() => {
    document.documentElement.lang = language;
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

      if (profile && (typeof navigator === "undefined" || navigator.onLine)) {
        void fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interface_language: lang }),
        }).catch(() => undefined);
      }
    },
    [profile],
  );

  const dict = getDictionary(language);

  return (
    <AppContext.Provider
      value={{
        profile,
        setProfile,
        language,
        setLanguage,
        dict,
        isOnline,
        syncStatus,
        triggerSync,
        refreshCache,
      }}
    >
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
