"use client";

import React from "react";
import { Languages } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InterfaceLanguage } from "@/types/database";

const LANGUAGES: Array<{ code: InterfaceLanguage; short: string; name: string }> = [
  { code: "uz", short: "UZ", name: "O'zbekcha" },
  { code: "en", short: "EN", name: "English" },
  { code: "ru", short: "RU", name: "Русский" },
];

export function InterfaceLanguageSwitch({
  value,
  onChange,
  variant = "segmented",
  label = "Interface language",
  className,
}: {
  value: InterfaceLanguage;
  onChange: (lang: InterfaceLanguage) => void;
  variant?: "segmented" | "cycle";
  label?: string;
  className?: string;
}) {
  if (variant === "cycle") {
    const currentIdx = LANGUAGES.findIndex((l) => l.code === value);
    const nextLang = LANGUAGES[(currentIdx + 1) % LANGUAGES.length] ?? LANGUAGES[0]!;
    const current = LANGUAGES[currentIdx] ?? LANGUAGES[0]!;

    return (
      <button
        type="button"
        onClick={() => onChange(nextLang.code)}
        aria-label={`${label}: ${current.name}`}
        title={`${label}: ${current.name} → ${nextLang.name}`}
        className={cn(
          "inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-mono font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] cursor-pointer shadow-2xs",
          className,
        )}
      >
        <Languages className="h-3.5 w-3.5 text-indigo-600" />
        <span>{current.short}</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "grid grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1",
        className,
      )}
    >
      {LANGUAGES.map((lang) => {
        const active = value === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            aria-pressed={active}
            title={lang.name}
            onClick={() => onChange(lang.code)}
            className={cn(
              "min-h-8 rounded-lg px-2 py-1 text-xs font-mono font-semibold transition-all cursor-pointer",
              active
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            {lang.short}
          </button>
        );
      })}
    </div>
  );
}
