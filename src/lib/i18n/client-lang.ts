"use client";

import { useState, useSyncExternalStore } from "react";
import type { InterfaceLanguage } from "@/types/database";

export const UI_LANG_STORAGE_KEY = "memorya_ui_lang";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getStoredLangSnapshot(): InterfaceLanguage {
  if (typeof window === "undefined") return "uz";
  try {
    const saved = window.localStorage.getItem(UI_LANG_STORAGE_KEY);
    if (saved === "en" || saved === "ru" || saved === "uz") return saved;
  } catch {
    // Ignore storage access errors in restricted modes
  }
  return "uz";
}

function getServerLangSnapshot(): InterfaceLanguage {
  return "uz";
}

export function usePublicInterfaceLanguage() {
  const storedLanguage = useSyncExternalStore(
    subscribeStorage,
    getStoredLangSnapshot,
    getServerLangSnapshot,
  );
  const [selectedLanguage, setSelectedLanguage] = useState<InterfaceLanguage | null>(
    null,
  );
  const language = selectedLanguage ?? storedLanguage;

  function setPublicLanguage(nextLang: InterfaceLanguage) {
    setSelectedLanguage(nextLang);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(UI_LANG_STORAGE_KEY, nextLang);
      } catch {
        // Ignore storage write errors
      }
      document.documentElement.lang = nextLang;
    }
  }

  return {
    language,
    selectedLanguage,
    setPublicLanguage,
  };
}
