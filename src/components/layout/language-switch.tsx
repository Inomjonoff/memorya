"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InterfaceLanguage } from "@/types/database";

const LANGUAGES: Array<{ code: InterfaceLanguage; short: string; name: string }> = [
  { code: "uz", short: "UZ", name: "O'zbekcha" },
  { code: "en", short: "EN", name: "English" },
  { code: "ru", short: "RU", name: "Русский" },
];

export function FlagIcon({
  code,
  className,
}: {
  code: InterfaceLanguage;
  className?: string;
}) {
  const baseClass = cn(
    "h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-slate-900/10",
    className,
  );

  if (code === "uz") {
    return (
      <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
        <rect width="24" height="5" y="0" fill="#0099B5" />
        <rect width="24" height="0.7" y="5" fill="#CE1126" />
        <rect width="24" height="4.6" y="5.7" fill="#FFFFFF" />
        <rect width="24" height="0.7" y="10.3" fill="#CE1126" />
        <rect width="24" height="5" y="11" fill="#1EB53A" />
        <circle cx="4.2" cy="2.5" r="1.45" fill="#FFFFFF" />
        <circle cx="4.75" cy="2.5" r="1.2" fill="#0099B5" />
        <circle cx="7.4" cy="1.8" r="0.35" fill="#FFFFFF" />
        <circle cx="8.6" cy="1.8" r="0.35" fill="#FFFFFF" />
        <circle cx="7.4" cy="3.1" r="0.35" fill="#FFFFFF" />
        <circle cx="8.6" cy="3.1" r="0.35" fill="#FFFFFF" />
        <circle cx="9.8" cy="3.1" r="0.35" fill="#FFFFFF" />
      </svg>
    );
  }

  if (code === "en") {
    return (
      <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
        <rect width="24" height="16" fill="#012169" />
        <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
        <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.6" />
        <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="4.8" />
        <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="2.8" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
      <rect width="24" height="5.34" y="0" fill="#FFFFFF" />
      <rect width="24" height="5.34" y="5.33" fill="#0039A6" />
      <rect width="24" height="5.34" y="10.66" fill="#D52B1E" />
    </svg>
  );
}

export function InterfaceLanguageSwitch({
  value,
  onChange,
  variant = "segmented",
  label = "Interface language",
  className,
}: {
  value: InterfaceLanguage;
  onChange: (lang: InterfaceLanguage) => void;
  variant?: "segmented" | "cycle" | "dropdown";
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (variant === "dropdown") {
    const current = LANGUAGES.find((l) => l.code === value) ?? LANGUAGES[0]!;

    return (
      <div ref={containerRef} className={cn("relative", className)}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`${label}: ${current.name}`}
          title={`${label}: ${current.name}`}
          className="inline-flex h-9 lg:h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer shadow-2xs"
        >
          <FlagIcon code={current.code} />
          <span className="font-mono tracking-tight">{current.short}</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-slate-400 transition-transform",
              open && "rotate-180",
            )}
          />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label={label}
            className="absolute right-0 mt-1.5 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-xl z-50"
          >
            {LANGUAGES.map((lang) => {
              const active = lang.code === value;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(lang.code);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors cursor-pointer",
                    active
                      ? "bg-indigo-50 text-indigo-700 font-semibold"
                      : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium",
                  )}
                >
                  <FlagIcon code={lang.code} />
                  <span className="truncate">{lang.name}</span>
                  {active && (
                    <Check className="h-3.5 w-3.5 text-indigo-600 ml-auto shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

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
          "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-mono font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] cursor-pointer shadow-2xs",
          className,
        )}
      >
        <FlagIcon code={current.code} />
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
              "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-xs font-mono font-semibold transition-all cursor-pointer",
              active
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-900",
            )}
          >
            <FlagIcon code={lang.code} className="h-3 w-4" />
            <span>{lang.short}</span>
          </button>
        );
      })}
    </div>
  );
}
