import { GoogleGenAI, Modality } from "@google/genai";
import { MsEdgeTTS, OUTPUT_FORMAT, ProsodyOptions } from "msedge-tts";
import type { TtsAccent, TtsEngine, TtsRate } from "@/lib/validation/schemas";

export type TtsProvider = "gemini" | "edge-neural" | "dictionary";

export interface SynthesizeSpeechInput {
  text: string;
  accent: TtsAccent;
  rate: TtsRate;
  engine?: TtsEngine;
  allowGemini?: boolean;
}

export interface SynthesizedSpeechResult {
  buffer: Buffer;
  contentType: string;
  provider: TtsProvider;
}

export class TtsUnavailableError extends Error {
  constructor(message = "All neural speech engines are temporarily unavailable.") {
    super(message);
    this.name = "TtsUnavailableError";
  }
}

const DEFAULT_GEMINI_TTS_MODEL = "gemini-2.5-flash-preview-tts";
const GEMINI_TIMEOUT_MS = 5_000;
const EDGE_TIMEOUT_MS = 4_000;
const DICTIONARY_TIMEOUT_MS = 2_500;
const MAX_DICTIONARY_AUDIO_BYTES = 2 * 1024 * 1024;
const MAX_SERVER_TTS_CACHE = 300;
const MAX_CACHED_AUDIO_BYTES = 512 * 1024;

const serverTtsCache = new Map<string, SynthesizedSpeechResult>();

function rememberServerTts(key: string, result: SynthesizedSpeechResult): void {
  if (result.buffer.byteLength > MAX_CACHED_AUDIO_BYTES) return;
  if (serverTtsCache.has(key)) {
    serverTtsCache.delete(key);
  } else if (serverTtsCache.size >= MAX_SERVER_TTS_CACHE) {
    const oldestKey = serverTtsCache.keys().next().value;
    if (oldestKey) serverTtsCache.delete(oldestKey);
  }
  serverTtsCache.set(key, result);
}

const EDGE_VOICES: Record<TtsAccent, string> = {
  us: "en-US-AriaNeural",
  gb: "en-GB-SoniaNeural",
};

const GEMINI_VOICES: Record<TtsAccent, string> = {
  us: "Kore",
  gb: "Fenrir",
};

const ALLOWED_DICTIONARY_HOSTS = new Set([
  "api.dictionaryapi.dev",
  "ssl.gstatic.com",
]);

function hasGeminiApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "your-gemini-api-key");
}

function getGeminiTtsModels(): string[] {
  const configured = process.env.GEMINI_TTS_MODEL?.trim();
  const candidates = [configured, DEFAULT_GEMINI_TTS_MODEL].filter(
    (m): m is string => Boolean(m),
  );
  return Array.from(new Set(candidates));
}

export function normalizeTtsText(text: string): string {
  return text.trim().replace(/\s+/g, " ").replace(/’/g, "'");
}

export function escapeForSsmlText(text: string): string {
  return normalizeTtsText(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function parseSampleRateFromMimeType(mimeType?: string): number {
  if (!mimeType) return 24_000;
  const match = /rate=(\d{4,6})/i.exec(mimeType);
  if (!match?.[1]) return 24_000;
  const rate = Number.parseInt(match[1], 10);
  if (Number.isNaN(rate) || rate < 8_000 || rate > 48_000) {
    return 24_000;
  }
  return rate;
}

function isWavBuffer(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return (
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  );
}

/**
 * Ensures linear PCM bytes from Gemini TTS have a standard 44-byte RIFF/WAVE header
 * so Safari / iOS WebKit <audio> plays them natively without double-wrapping existing WAV payloads.
 */
export function wrapPcmAsWav(
  audioBytes: Uint8Array,
  sampleRate = 24_000,
  channels = 1,
  bitsPerSample = 16,
): Buffer {
  if (isWavBuffer(audioBytes)) {
    return Buffer.from(audioBytes);
  }

  const dataLength = audioBytes.byteLength;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataLength, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // Subchunk1Size (PCM)
  header.writeUInt16LE(1, 20); // AudioFormat (1 = PCM)
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataLength, 40);

  return Buffer.concat([header, Buffer.from(audioBytes)]);
}

function normalizeAllowedAudioUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const normalized = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  try {
    const url = new URL(normalized);
    if (url.protocol !== "https:") return null;
    if (!ALLOWED_DICTIONARY_HOSTS.has(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Safely extracts HTTPS pronunciation URLs from Free Dictionary API JSON entries.
 */
export function extractDictionaryAudioUrls(payload: unknown): {
  us?: string;
  gb?: string;
  any?: string;
} {
  if (!Array.isArray(payload)) return {};

  let us: string | undefined;
  let gb: string | undefined;
  let any: string | undefined;

  for (const entry of payload) {
    if (!entry || typeof entry !== "object") continue;
    const phonetics = (entry as { phonetics?: unknown }).phonetics;
    if (!Array.isArray(phonetics)) continue;

    for (const item of phonetics) {
      if (!item || typeof item !== "object") continue;
      const safeUrl = normalizeAllowedAudioUrl((item as { audio?: unknown }).audio);
      if (!safeUrl) continue;

      if (!any) any = safeUrl;
      const lower = safeUrl.toLowerCase();
      if (!us && (/[-_]us\.(mp3|ogg|wav)/.test(lower) || lower.includes("-us-"))) {
        us = safeUrl;
      } else if (
        !gb &&
        (/[-_](uk|gb)\.(mp3|ogg|wav)/.test(lower) || lower.includes("-uk-"))
      ) {
        gb = safeUrl;
      }
    }
  }

  return { us, gb, any };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function synthesizeWithGeminiTts(params: {
  text: string;
  accent: TtsAccent;
  rate: TtsRate;
}): Promise<SynthesizedSpeechResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your-gemini-api-key") {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });
  const models = getGeminiTtsModels();
  const cleanText = normalizeTtsText(params.text);
  const dialectLabel = params.accent === "gb" ? "British English" : "American English";
  const paceDirective =
    params.rate === "slow"
      ? "clearly and slightly slowly for a language learner"
      : "clearly and naturally";

  const prompt = `Read this ${dialectLabel} word or sentence ${paceDirective}, outputting spoken pronunciation only:\n${cleanText}`;

  let lastError: unknown;
  for (const model of models) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              languageCode: params.accent === "gb" ? "en-GB" : "en-US",
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: GEMINI_VOICES[params.accent],
                },
              },
            },
          },
        }),
        GEMINI_TIMEOUT_MS,
        `Gemini TTS (${model})`,
      );

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find(
        (part) => part.inlineData?.data && part.inlineData.mimeType?.startsWith("audio/"),
      );

      if (!audioPart?.inlineData?.data) {
        throw new Error("Gemini TTS response contained no audio payload.");
      }

      const rawBytes = Buffer.from(audioPart.inlineData.data, "base64");
      if (rawBytes.byteLength === 0) {
        throw new Error("Gemini TTS returned an empty audio buffer.");
      }

      const mimeType = (audioPart.inlineData.mimeType ?? "").toLowerCase();
      if (mimeType.includes("mpeg") || mimeType.includes("mp3")) {
        return {
          buffer: rawBytes,
          contentType: "audio/mpeg",
          provider: "gemini",
        };
      }

      const wavBuffer = wrapPcmAsWav(rawBytes, parseSampleRateFromMimeType(mimeType));
      return {
        buffer: wavBuffer,
        contentType: "audio/wav",
        provider: "gemini",
      };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini TTS models failed.");
}

export async function synthesizeWithEdgeTts(params: {
  text: string;
  accent: TtsAccent;
  rate: TtsRate;
}): Promise<SynthesizedSpeechResult> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 2_500,
    synthesisTimeoutMs: 3_500,
  });

  try {
    await withTimeout(
      tts.setMetadata(
        EDGE_VOICES[params.accent],
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
      ),
      EDGE_TIMEOUT_MS,
      "Edge TTS metadata",
    );

    const prosody = new ProsodyOptions();
    if (params.rate === "slow") {
      prosody.rate = "-24%";
    }

    const safeInput = escapeForSsmlText(params.text);
    const { audioStream } = tts.toStream(safeInput, prosody);

    const buffer = await withTimeout(
      (async () => {
        const chunks: Buffer[] = [];
        for await (const chunk of audioStream) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        return Buffer.concat(chunks);
      })(),
      EDGE_TIMEOUT_MS,
      "Edge TTS stream",
    );

    if (buffer.byteLength < 128) {
      throw new Error("Edge TTS returned an unexpectedly small audio stream.");
    }

    return {
      buffer,
      contentType: "audio/mpeg",
      provider: "edge-neural",
    };
  } finally {
    tts.close();
  }
}

export async function synthesizeWithDictionary(params: {
  text: string;
  accent: TtsAccent;
  rate: TtsRate;
}): Promise<SynthesizedSpeechResult> {
  if (params.rate === "slow") {
    throw new Error("Dictionary recordings only support normal speed.");
  }

  const normalized = normalizeTtsText(params.text).toLowerCase();
  if (!/^[a-z]+(?:['-][a-z]+)*$/.test(normalized) || normalized.length > 45) {
    throw new Error("Dictionary audio only supports single English words.");
  }

  const lookupRes = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`,
    {
      signal: AbortSignal.timeout(DICTIONARY_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    },
  );

  if (!lookupRes.ok) {
    throw new Error(`Dictionary lookup returned ${lookupRes.status}`);
  }

  const payload: unknown = await lookupRes.json();
  const urls = extractDictionaryAudioUrls(payload);
  const chosenUrl =
    params.accent === "gb"
      ? (urls.gb ?? urls.us ?? urls.any)
      : (urls.us ?? urls.gb ?? urls.any);

  if (!chosenUrl) {
    throw new Error("No dictionary audio recording found for word.");
  }

  const audioRes = await fetch(chosenUrl, {
    signal: AbortSignal.timeout(DICTIONARY_TIMEOUT_MS),
  });

  if (!audioRes.ok) {
    throw new Error(`Dictionary audio download failed (${audioRes.status})`);
  }

  const contentType = audioRes.headers.get("content-type")?.toLowerCase() ?? "audio/mpeg";
  if (!contentType.startsWith("audio/")) {
    throw new Error("Dictionary endpoint returned non-audio content.");
  }

  const arrayBuffer = await audioRes.arrayBuffer();
  if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_DICTIONARY_AUDIO_BYTES) {
    throw new Error("Dictionary audio payload out of acceptable bounds.");
  }

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: contentType.split(";")[0] || "audio/mpeg",
    provider: "dictionary",
  };
}

/**
 * Orchestrates low-latency multi-engine TTS with in-memory LRU caching:
 * - Explicit engines ("gemini" | "edge" | "dictionary") run directly.
 * - When `engine === "auto"`: runs fast Microsoft Edge Neural voices FIRST,
 *   then studio human recordings from Free Dictionary API for single words,
 *   and falls back to Gemini Native TTS only if both fail (when allowed).
 */
export async function synthesizeSmartSpeech(
  input: SynthesizeSpeechInput,
): Promise<SynthesizedSpeechResult> {
  const { text, accent, rate, engine = "auto", allowGemini = false } = input;
  const normalized = normalizeTtsText(text).toLowerCase();
  const cacheKey = `${engine}:${accent}:${rate}:${normalized}`;

  const cached = serverTtsCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    serverTtsCache.delete(cacheKey);
    serverTtsCache.set(cacheKey, cached);
    return cached;
  }

  const errors: string[] = [];

  if (engine === "gemini") {
    const res = await synthesizeWithGeminiTts({ text, accent, rate });
    rememberServerTts(cacheKey, res);
    return res;
  }
  if (engine === "edge") {
    const res = await synthesizeWithEdgeTts({ text, accent, rate });
    rememberServerTts(cacheKey, res);
    return res;
  }
  if (engine === "dictionary") {
    const res = await synthesizeWithDictionary({ text, accent, rate });
    rememberServerTts(cacheKey, res);
    return res;
  }

  try {
    const res = await synthesizeWithEdgeTts({ text, accent, rate });
    rememberServerTts(cacheKey, res);
    return res;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Edge TTS failed");
  }

  try {
    const res = await synthesizeWithDictionary({ text, accent, rate });
    rememberServerTts(cacheKey, res);
    return res;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Dictionary audio failed");
  }

  if (allowGemini && hasGeminiApiKey()) {
    try {
      const res = await synthesizeWithGeminiTts({ text, accent, rate });
      rememberServerTts(cacheKey, res);
      return res;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "Gemini TTS failed");
    }
  }

  throw new TtsUnavailableError(errors.join(" | "));
}
