"use client";

import type { TtsAccent, TtsRate } from "@/lib/validation/schemas";

export type TtsPlayState = "idle" | "loading" | "playing" | "error";

export type TtsProviderLabel =
  | "gemini"
  | "edge-neural"
  | "dictionary"
  | "browser-fallback";

export interface SpeakSmartOptions {
  text: string;
  accent?: TtsAccent;
  rate?: TtsRate;
  onStateChange?: (state: TtsPlayState, provider?: TtsProviderLabel) => void;
}

const TTS_CACHE_NAME = "memorya-tts-v1";
const MAX_MEMORY_CACHE = 80;
const CLIENT_TTS_TIMEOUT_MS = 3_200;

interface CachedAudio {
  blob: Blob;
  provider: TtsProviderLabel;
}

const memoryCache = new Map<string, CachedAudio>();
const inFlightFetches = new Map<string, Promise<CachedAudio | null>>();

let currentAbort: AbortController | null = null;
let currentAudio: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let currentNotifier: ((state: TtsPlayState, provider?: TtsProviderLabel) => void) | null =
  null;
let playbackGeneration = 0;

function normalizeSpeechText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function buildCacheKey(text: string, accent: TtsAccent, rate: TtsRate): string {
  return `${accent}:${rate}:${text.toLowerCase()}`;
}

function buildVirtualCacheUrl(accent: TtsAccent, rate: TtsRate, text: string): string {
  return `https://memorya-tts.local/v1/${accent}/${rate}/${encodeURIComponent(text.toLowerCase())}`;
}

function normalizeProviderHeader(value: string | null): TtsProviderLabel {
  if (value === "gemini" || value === "edge-neural" || value === "dictionary") {
    return value;
  }
  return "edge-neural";
}

function rememberInMemory(key: string, entry: CachedAudio): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_MEMORY_CACHE) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, entry);
}

async function readCachedAudio(
  key: string,
  accent: TtsAccent,
  rate: TtsRate,
  text: string,
): Promise<CachedAudio | null> {
  const mem = memoryCache.get(key);
  if (mem) return mem;

  if (typeof window === "undefined" || !("caches" in window)) {
    return null;
  }

  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    const hit = await cache.match(buildVirtualCacheUrl(accent, rate, text));
    if (!hit) return null;
    const blob = await hit.blob();
    if (!blob || blob.size === 0) return null;
    const provider = normalizeProviderHeader(hit.headers.get("X-TTS-Provider"));
    const entry: CachedAudio = { blob, provider };
    rememberInMemory(key, entry);
    return entry;
  } catch {
    return null;
  }
}

async function writeCachedAudio(
  key: string,
  accent: TtsAccent,
  rate: TtsRate,
  text: string,
  entry: CachedAudio,
): Promise<void> {
  rememberInMemory(key, entry);

  if (typeof window === "undefined" || !("caches" in window)) {
    return;
  }

  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    const response = new Response(entry.blob, {
      headers: {
        "Content-Type": entry.blob.type || "audio/mpeg",
        "X-TTS-Provider": entry.provider,
      },
    });
    await cache.put(buildVirtualCacheUrl(accent, rate, text), response);
  } catch {
    // Ignore storage quota errors in Private Browsing or low-storage Safari mode
  }
}

function pickPreferredBrowserVoice(
  voices: SpeechSynthesisVoice[],
  accent: TtsAccent,
): SpeechSynthesisVoice | undefined {
  const targetLang = accent === "gb" ? "en-gb" : "en-us";
  const matching = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(targetLang),
  );
  const pool =
    matching.length > 0
      ? matching
      : voices.filter((v) => v.lang.toLowerCase().startsWith("en"));

  if (pool.length === 0) return undefined;

  const qualityKeywords = [
    "natural",
    "neural",
    "online",
    "enhanced",
    "premium",
    "google",
    "samantha",
    "daniel",
    "aria",
    "libby",
    "siri",
  ];

  const ranked = [...pool].sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();
    const aScore = qualityKeywords.some((k) => aName.includes(k)) ? 1 : 0;
    const bScore = qualityKeywords.some((k) => bName.includes(k)) ? 1 : 0;
    return bScore - aScore;
  });

  return ranked[0];
}

interface MemoryaAndroidBridge {
  speak?: (text: string, accent: string, rate: number) => void;
  stopSpeech?: () => void;
  vibrateTap?: () => void;
  isOnline?: () => boolean;
  startGoogleSignIn?: (startUrl: string) => void;
  flushCookies?: () => void;
  openOfflineStudio?: () => void;
  openCloudWorkspace?: () => void;
  openExternalUrl?: (url: string) => void;
}

declare global {
  interface Window {
    MemoryaAndroid?: MemoryaAndroidBridge;
  }
}

export function isRunningInMemoryaAndroid(): boolean {
  return typeof window !== "undefined" && Boolean(window.MemoryaAndroid?.speak);
}

function speakWithBrowserFallback(
  text: string,
  accent: TtsAccent,
  rate: TtsRate,
  generation: number,
  notify: (state: TtsPlayState, provider?: TtsProviderLabel) => void,
): void {
  if (typeof window !== "undefined" && window.MemoryaAndroid?.speak) {
    try {
      const androidRate = rate === "slow" ? 0.76 : 0.96;
      notify("playing", "browser-fallback");
      window.MemoryaAndroid.speak(text, accent, androidRate);
      setTimeout(() => {
        if (generation === playbackGeneration) {
          currentNotifier = null;
          notify("idle", "browser-fallback");
        }
      }, Math.min(3500, Math.max(900, text.length * 65)));
      return;
    } catch {
      // Fall through to Web Speech API
    }
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    notify("error");
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = accent === "gb" ? "en-GB" : "en-US";
    utterance.rate = rate === "slow" ? 0.78 : 0.96;

    const preferredVoice = pickPreferredBrowserVoice(
      window.speechSynthesis.getVoices(),
      accent,
    );
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => {
      if (generation === playbackGeneration) {
        notify("playing", "browser-fallback");
      }
    };
    utterance.onend = () => {
      if (generation === playbackGeneration) {
        currentNotifier = null;
        notify("idle", "browser-fallback");
      }
    };
    utterance.onerror = () => {
      if (generation === playbackGeneration) {
        currentNotifier = null;
        notify("idle");
      }
    };

    notify("playing", "browser-fallback");
    window.speechSynthesis.speak(utterance);
  } catch {
    notify("error");
  }
}

export function stopSpeaking(): void {
  playbackGeneration += 1;

  if (currentAbort) {
    currentAbort.abort();
    currentAbort = null;
  }

  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }

  if (typeof window !== "undefined") {
    try {
      window.MemoryaAndroid?.stopSpeech?.();
    } catch {
      // Ignore Android bridge stop error
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  if (currentNotifier) {
    const prev = currentNotifier;
    currentNotifier = null;
    prev("idle");
  }
}

async function playAudioBlob(
  entry: CachedAudio,
  generation: number,
  notify: (state: TtsPlayState, provider?: TtsProviderLabel) => void,
): Promise<boolean> {
  if (typeof window === "undefined") return false;

  const url = URL.createObjectURL(entry.blob);
  const audio = new Audio(url);
  audio.preload = "auto";
  currentAudio = audio;
  currentObjectUrl = url;

  const cleanup = () => {
    if (currentAudio === audio) {
      currentAudio = null;
    }
    if (currentObjectUrl === url) {
      URL.revokeObjectURL(url);
      currentObjectUrl = null;
    }
  };

  audio.onended = () => {
    cleanup();
    if (generation === playbackGeneration) {
      currentNotifier = null;
      notify("idle", entry.provider);
    }
  };

  audio.onerror = () => {
    cleanup();
    if (generation === playbackGeneration) {
      currentNotifier = null;
      notify("idle");
    }
  };

  try {
    if (generation !== playbackGeneration) {
      cleanup();
      return true;
    }
    notify("playing", entry.provider);
    await audio.play();
    return true;
  } catch {
    cleanup();
    return false;
  }
}

async function fetchAndCacheTts(
  cacheKey: string,
  accent: TtsAccent,
  rate: TtsRate,
  normalized: string,
  externalAbort?: AbortController,
): Promise<CachedAudio | null> {
  const existing = inFlightFetches.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<CachedAudio | null> => {
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), CLIENT_TTS_TIMEOUT_MS);
    const onExternalAbort = () => timeoutController.abort();
    if (externalAbort) {
      if (externalAbort.signal.aborted) timeoutController.abort();
      else externalAbort.signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: normalized,
          accent,
          rate,
        }),
        signal: timeoutController.signal,
      });

      if (!response.ok) return null;
      const blob = await response.blob();
      if (blob.size === 0) return null;

      const provider = normalizeProviderHeader(
        response.headers.get("X-TTS-Provider"),
      );
      const entry: CachedAudio = { blob, provider };
      await writeCachedAudio(cacheKey, accent, rate, normalized, entry);
      return entry;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      if (externalAbort) {
        externalAbort.signal.removeEventListener("abort", onExternalAbort);
      }
      inFlightFetches.delete(cacheKey);
    }
  })();

  inFlightFetches.set(cacheKey, task);
  return task;
}

/**
 * Silently warms memory + Cache Storage for upcoming study/review items.
 * Fetches up to 3 items with max concurrency 2 without disrupting active playback.
 */
export function prefetchSmartSpeech(
  texts: string[],
  accent: TtsAccent = "us",
  rate: TtsRate = "normal",
): void {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (isRunningInMemoryaAndroid()) return;

  const queue: Array<{ cacheKey: string; normalized: string }> = [];
  const seen = new Set<string>();

  for (const raw of texts) {
    const normalized = normalizeSpeechText(raw);
    if (!normalized) continue;
    const cacheKey = buildCacheKey(normalized, accent, rate);
    if (seen.has(cacheKey)) continue;
    seen.add(cacheKey);
    if (memoryCache.has(cacheKey) || inFlightFetches.has(cacheKey)) continue;
    queue.push({ cacheKey, normalized });
    if (queue.length >= 3) break;
  }

  if (queue.length === 0) return;

  let cursor = 0;
  const runWorker = async () => {
    while (cursor < queue.length) {
      const item = queue[cursor];
      cursor += 1;
      if (!item) return;
      const hit = await readCachedAudio(
        item.cacheKey,
        accent,
        rate,
        item.normalized,
      );
      if (hit) continue;
      await fetchAndCacheTts(item.cacheKey, accent, rate, item.normalized);
    }
  };

  const workers = Math.min(2, queue.length);
  for (let i = 0; i < workers; i += 1) {
    void runWorker();
  }
}

/**
 * Plays natural English speech for words or example sentences using:
 * 1) Persistent browser Cache Storage / RAM cache
 * 2) MEMORYA server neural TTS API (/api/tts: Edge Neural / Dictionary / EmirAI fallback)
 * 3) Local Web Speech API fallback when offline, slow, or uncached
 */
export async function speakSmart({
  text,
  accent = "us",
  rate = "normal",
  onStateChange,
}: SpeakSmartOptions): Promise<void> {
  const normalized = normalizeSpeechText(text);
  if (!normalized) return;

  stopSpeaking();

  const generation = playbackGeneration;
  const notify = (state: TtsPlayState, provider?: TtsProviderLabel) => {
    onStateChange?.(state, provider);
  };
  currentNotifier = notify;

  const cacheKey = buildCacheKey(normalized, accent, rate);
  const cached = await readCachedAudio(cacheKey, accent, rate, normalized);
  if (generation !== playbackGeneration) return;

  if (cached) {
    const played = await playAudioBlob(cached, generation, notify);
    if (played || generation !== playbackGeneration) return;
  }

  const isOffline =
    typeof navigator !== "undefined" && navigator.onLine === false;

  if (!isOffline) {
    notify("loading");
    const abort = new AbortController();
    currentAbort = abort;

    try {
      const entry = await fetchAndCacheTts(
        cacheKey,
        accent,
        rate,
        normalized,
        abort,
      );
      if (generation !== playbackGeneration || abort.signal.aborted) return;

      if (entry) {
        const played = await playAudioBlob(entry, generation, notify);
        if (played || generation !== playbackGeneration) return;
      }
    } finally {
      if (currentAbort === abort) {
        currentAbort = null;
      }
    }
  }

  if (generation !== playbackGeneration) return;
  speakWithBrowserFallback(normalized, accent, rate, generation, notify);
}
