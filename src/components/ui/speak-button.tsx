"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Volume2 } from "lucide-react";
import {
  speakSmart,
  stopSpeaking,
  type TtsPlayState,
  type TtsProviderLabel,
} from "@/lib/tts/client";
import type { TtsAccent, TtsRate } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";

interface SpeakButtonProps {
  text: string;
  accent?: TtsAccent;
  rate?: TtsRate;
  label?: string;
  compact?: boolean;
  variant?: "pill" | "icon" | "ghost";
  className?: string;
  ariaLabel?: string;
}

/**
 * Accessible (>= 44px on touch targets) pronunciation button powered by Smart Neural TTS.
 */
export const SpeakButton = React.memo(function SpeakButton({
  text,
  accent = "us",
  rate = "normal",
  label,
  compact = false,
  variant = label ? "pill" : "icon",
  className,
  ariaLabel,
}: SpeakButtonProps) {
  const [playState, setPlayState] = useState<TtsPlayState>("idle");
  const isActiveRef = useRef(false);

  useEffect(() => {
    return () => {
      if (isActiveRef.current) {
        isActiveRef.current = false;
        stopSpeaking();
      }
    };
  }, []);

  function handleToggle() {
    if (playState === "loading" || playState === "playing") {
      isActiveRef.current = false;
      stopSpeaking();
      setPlayState("idle");
      return;
    }

    isActiveRef.current = true;
    void speakSmart({
      text,
      accent,
      rate,
      onStateChange: (nextState) => {
        isActiveRef.current = nextState === "loading" || nextState === "playing";
        setPlayState(nextState);
      },
    });
  }

  const isBusy = playState === "loading";
  const isPlaying = playState === "playing";
  const effectiveLabel =
    ariaLabel ||
    (label ? `${label}: ${text}` : `Pronounce ${text} (${accent.toUpperCase()})`);

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={effectiveLabel}
      aria-pressed={isPlaying}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 cursor-pointer",
        variant === "ghost"
          ? compact
            ? "h-10 w-10 border-transparent bg-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            : "h-11 w-11 border-transparent bg-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          : variant === "icon"
            ? compact
              ? "h-10 w-10 border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300 hover:text-indigo-600"
              : "h-11 w-11 border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300 hover:text-indigo-600"
            : "min-h-11 border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800 hover:border-indigo-300 hover:text-indigo-600",
        isPlaying && "border-indigo-200 bg-indigo-50 text-indigo-700",
        className,
      )}
    >
      {isBusy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Volume2 className={cn("h-4 w-4", isPlaying && "animate-pulse")} />
      )}
      {label ? <span>{label}</span> : null}
    </button>
  );
});

interface PronunciationControlsProps {
  text: string;
  className?: string;
}

function formatProviderBadge(provider: TtsProviderLabel | null): string | null {
  switch (provider) {
    case "gemini":
      return "EmirAI HD";
    case "edge-neural":
      return "Neural";
    case "dictionary":
      return "Studio";
    case "browser-fallback":
      return "Offline";
    default:
      return null;
  }
}

/**
 * Compact multi-accent & slow-articulation control bar for learning & detail cards.
 */
export const PronunciationControls = React.memo(function PronunciationControls({
  text,
  className,
}: PronunciationControlsProps) {
  const [activeKey, setActiveKey] = useState<"us" | "gb" | "slow" | null>(null);
  const [playState, setPlayState] = useState<TtsPlayState>("idle");
  const [lastProvider, setLastProvider] = useState<TtsProviderLabel | null>(null);
  const isActiveRef = useRef(false);

  useEffect(() => {
    return () => {
      if (isActiveRef.current) {
        isActiveRef.current = false;
        stopSpeaking();
      }
    };
  }, []);

  function trigger(key: "us" | "gb" | "slow", accent: TtsAccent, rate: TtsRate) {
    if (activeKey === key && (playState === "loading" || playState === "playing")) {
      isActiveRef.current = false;
      stopSpeaking();
      setActiveKey(null);
      setPlayState("idle");
      return;
    }

    isActiveRef.current = true;
    setActiveKey(key);
    void speakSmart({
      text,
      accent,
      rate,
      onStateChange: (nextState, provider) => {
        isActiveRef.current = nextState === "loading" || nextState === "playing";
        setPlayState(nextState);
        if (provider) {
          setLastProvider(provider);
        }
        if (nextState === "idle" || nextState === "error") {
          setActiveKey(null);
        }
      },
    });
  }

  const badge = formatProviderBadge(lastProvider);

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      <div
        role="group"
        aria-label={`Pronunciation options for ${text}`}
        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5"
      >
        <button
          type="button"
          onClick={() => trigger("us", "us", "normal")}
          aria-label={`Pronounce ${text} (US English)`}
          aria-pressed={activeKey === "us" && playState === "playing"}
          className={cn(
            "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer",
            activeKey === "us" && (playState === "playing" || playState === "loading")
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-700 hover:bg-white hover:text-indigo-600",
          )}
        >
          {activeKey === "us" && playState === "loading" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Volume2
              className={cn(
                "h-3.5 w-3.5",
                activeKey === "us" && playState === "playing" && "animate-pulse",
              )}
            />
          )}
          <span>US</span>
        </button>

        <button
          type="button"
          onClick={() => trigger("gb", "gb", "normal")}
          aria-label={`Pronounce ${text} (UK English)`}
          aria-pressed={activeKey === "gb" && playState === "playing"}
          className={cn(
            "inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer",
            activeKey === "gb" && (playState === "playing" || playState === "loading")
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-white hover:text-indigo-600",
          )}
        >
          {activeKey === "gb" && playState === "loading" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <span>UK</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => trigger("slow", "us", "slow")}
          aria-label={`Pronounce ${text} slowly`}
          aria-pressed={activeKey === "slow" && playState === "playing"}
          className={cn(
            "inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-medium font-mono transition-colors cursor-pointer",
            activeKey === "slow" && (playState === "playing" || playState === "loading")
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-white hover:text-indigo-600",
          )}
        >
          {activeKey === "slow" && playState === "loading" ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <span>0.8x</span>
          )}
        </button>
      </div>

      {badge ? (
        <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
          {badge}
        </span>
      ) : null}
    </div>
  );
});
