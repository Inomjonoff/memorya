export type AnalyzerInputMode = "single" | "prompt" | "movie_words";

const PROMPT_CUE_REGEX =
  /\b(lug'at|lugat|so'z|soz|qo'shib|qoshib|qilib|tayyorla|chiqarib|ro'yxat|royxat|daraja|level|cefr|words|vocabulary|vocab|generate|create|give me|add|pack|list|idioms|phrasal verbs|список|слов|уровня|добавь|подбери)\b/i;

const LEVEL_CUE_REGEX = /\b(a1|a2|b1|b2|c1|c2|ielts|toefl)\b/i;

/**
 * Extracts a clamped word count (1..100) from prompts like "manga 100 ta a1 level lug'at qoshib ber".
 */
export function extractRequestedCountFromPrompt(prompt: string, fallback = 20): number {
  const match = /\b(\d{1,3})\b/.exec(prompt);
  if (!match?.[1]) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, 100);
}

/**
 * Splits pasted movie/series vocabulary notes into distinct clean English words or short phrases.
 * Supports newlines, commas, semicolons, pipes, numbered lists ("1. bleak"), and bullets ("- take a toll").
 */
export function parseMovieWordsList(rawInput: string, maxTerms = 60): string[] {
  const cleanedLines = rawInput
    .replace(/\r\n/g, "\n")
    .split(/[\n,;•|]+/g)
    .map((segment) =>
      segment
        .replace(/^\s*(?:\d{1,3}[.):\-]\s*|[-*–—]\s+)/, "")
        // Strip inline quick note/translation after " - " or " — " or ":" if user jotted something next to it
        .replace(/\s+(?:—|–|-|:)\s+.*$/, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((item) => item.length >= 2 && item.length <= 100 && /[a-zA-Z]/.test(item));

  const seen = new Set<string>();
  const unique: string[] = [];

  for (const term of cleanedLines) {
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(term);
    if (unique.length >= maxTerms) break;
  }

  return unique;
}

/**
 * Automatically distinguishes single-word deep lookup vs AI batch prompt vs pasted movie watchlist.
 */
export function detectAnalyzerIntent(rawInput: string): {
  mode: AnalyzerInputMode;
  requestedCount?: number;
  parsedTerms?: string[];
} {
  const trimmed = rawInput.trim();
  if (!trimmed) return { mode: "single" };

  if (/[\n,;•|]/.test(trimmed)) {
    const terms = parseMovieWordsList(trimmed);
    if (terms.length >= 2) {
      return { mode: "movie_words", parsedTerms: terms };
    }
  }

  const wordTokens = trimmed.split(/\s+/).filter(Boolean);
  const hasCountNumber = /\b\d{1,3}\b/.test(trimmed);
  if (
    PROMPT_CUE_REGEX.test(trimmed) ||
    (hasCountNumber && (wordTokens.length >= 3 || LEVEL_CUE_REGEX.test(trimmed)))
  ) {
    return {
      mode: "prompt",
      requestedCount: extractRequestedCountFromPrompt(trimmed, 20),
    };
  }

  if (wordTokens.length >= 7) {
    return {
      mode: "prompt",
      requestedCount: extractRequestedCountFromPrompt(trimmed, 20),
    };
  }

  return { mode: "single" };
}
