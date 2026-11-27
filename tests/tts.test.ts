import { describe, expect, it } from "vitest";
import {
  escapeForSsmlText,
  extractDictionaryAudioUrls,
  parseSampleRateFromMimeType,
  wrapPcmAsWav,
} from "../src/lib/tts/server";
import { ttsRequestSchema } from "../src/lib/validation/schemas";

describe("TTS schema validation", () => {
  it("accepts valid words, phrases, and punctuation", () => {
    const parsed = ttsRequestSchema.parse({
      text: "Resilient learners adapt well.",
      accent: "gb",
      rate: "slow",
    });
    expect(parsed).toEqual({
      text: "Resilient learners adapt well.",
      accent: "gb",
      rate: "slow",
      engine: "auto",
    });
  });

  it("rejects empty text, overly long text, and SSML tags", () => {
    expect(ttsRequestSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(ttsRequestSchema.safeParse({ text: "a".repeat(301) }).success).toBe(false);
    expect(
      ttsRequestSchema.safeParse({ text: "<speak>hello</speak>" }).success,
    ).toBe(false);
  });
});

describe("TTS audio & helper utilities", () => {
  it("wraps raw 16-bit PCM bytes into a valid 44-byte RIFF/WAVE header", () => {
    const pcm = Uint8Array.from([1, 2, 3, 4, 5, 6]);
    const wav = wrapPcmAsWav(pcm, 24_000, 1, 16);

    expect(wav.byteLength).toBe(44 + pcm.byteLength);
    expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wav.readUInt32LE(4)).toBe(36 + pcm.byteLength);
    expect(wav.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(wav.readUInt32LE(24)).toBe(24_000);
    expect(wav.subarray(36, 40).toString("ascii")).toBe("data");
    expect(wav.readUInt32LE(40)).toBe(pcm.byteLength);
    expect(Buffer.from(wav.subarray(44))).toEqual(Buffer.from(pcm));
  });

  it("does not double-wrap payloads that already contain a RIFF/WAVE header", () => {
    const existingWav = wrapPcmAsWav(Uint8Array.from([9, 8, 7, 6]), 24_000);
    const result = wrapPcmAsWav(existingWav, 24_000);
    expect(result.byteLength).toBe(existingWav.byteLength);
    expect(result.equals(existingWav)).toBe(true);
  });

  it("parses sample rate safely from mime types", () => {
    expect(parseSampleRateFromMimeType("audio/L16;codec=pcm;rate=24000")).toBe(24_000);
    expect(parseSampleRateFromMimeType("audio/l16;rate=16000")).toBe(16_000);
    expect(parseSampleRateFromMimeType("audio/pcm")).toBe(24_000);
  });

  it("escapes special XML characters before building SSML", () => {
    expect(escapeForSsmlText("a & b <c> \"quoted\" it’s")).toBe(
      "a &amp; b &lt;c&gt; &quot;quoted&quot; it&apos;s",
    );
  });

  it("extracts HTTPS dictionary phonetics safely and filters untrusted hosts", () => {
    const extracted = extractDictionaryAudioUrls([
      {
        phonetics: [
          { audio: "https://evil.example.com/resilient-us.mp3" },
          { audio: "//api.dictionaryapi.dev/media/pronunciations/en/resilient-uk.mp3" },
          { audio: "https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3" },
        ],
      },
    ]);

    expect(extracted).toEqual({
      us: "https://api.dictionaryapi.dev/media/pronunciations/en/resilient-us.mp3",
      gb: "https://api.dictionaryapi.dev/media/pronunciations/en/resilient-uk.mp3",
      any: "https://api.dictionaryapi.dev/media/pronunciations/en/resilient-uk.mp3",
    });
  });
});
