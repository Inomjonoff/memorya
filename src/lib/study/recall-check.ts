export type RecallMatchStatus = "empty" | "exact" | "close" | "miss";

export interface RecallEvaluation {
  status: RecallMatchStatus;
  scorePct: number;
  matchedTarget: string;
  matchedLang: "uz" | "ru" | "en" | null;
  normalizedGuess: string;
}

/**
 * Normalizes Uzbek/English/Russian text for fair meaning comparison:
 * standardizes Uzbek apostrophes (o‘/o'/g‘/g'), removes parenthetical notes and
 * punctuation, lowercases, and collapses whitespace.
 */
export function normalizeRecallText(input: string): string {
  return input
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[‘’`ʻʼ´]/g, "'")
    .replace(/['-]/g, (ch) => (ch === "'" ? "'" : " "))
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitCandidatePhrases(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const parts = trimmed
    .split(/[,;/|]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return [trimmed];
  return [trimmed, ...parts];
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const aChar = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = aChar === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j]! + 1,
        curr[j - 1]! + 1,
        prev[j - 1]! + cost,
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[b.length]!;
}

function scoreSimilarity(guessNorm: string, targetNorm: string): number {
  if (!guessNorm || !targetNorm) return 0;
  if (guessNorm === targetNorm) return 100;

  // Check without apostrophes too (e.g., "oqimoq" vs "o'qimoq")
  const guessNoApos = guessNorm.replace(/'/g, "");
  const targetNoApos = targetNorm.replace(/'/g, "");
  if (guessNoApos === targetNoApos) return 97;

  const dist = levenshteinDistance(guessNoApos, targetNoApos);
  const maxLen = Math.max(guessNoApos.length, targetNoApos.length);
  const charPct = Math.round(((maxLen - dist) / Math.max(1, maxLen)) * 100);

  const guessWords = guessNoApos.split(" ").filter(Boolean);
  const targetWords = targetNoApos.split(" ").filter(Boolean);
  let tokenPct = 0;
  if (guessWords.length > 0 && targetWords.length > 0) {
    const targetSet = new Set(targetWords);
    let matches = 0;
    for (const w of guessWords) {
      if (targetSet.has(w)) matches += 1;
    }
    if (matches > 0) {
      // Reward matching core words against multi-word glosses
      tokenPct = Math.round(
        (matches / Math.max(guessWords.length, targetWords.length)) * 90,
      );
      if (
        guessWords.every((w) => targetSet.has(w)) &&
        guessWords.length >= 1 &&
        targetWords.length <= 3
      ) {
        tokenPct = Math.max(tokenPct, 82);
      }
    }
  }

  return Math.max(0, Math.min(99, Math.max(charPct, tokenPct)));
}

/**
 * Evaluates a learner's recalled meaning against Uzbek, Russian, and optional English definitions.
 */
export function evaluateRecallGuess(
  guess: string,
  targets: {
    uzbek: string;
    russian: string;
    english?: string;
  },
): RecallEvaluation {
  const normalizedGuess = normalizeRecallText(guess);
  if (!normalizedGuess) {
    return {
      status: "empty",
      scorePct: 0,
      matchedTarget: targets.uzbek || targets.russian || targets.english || "",
      matchedLang: null,
      normalizedGuess: "",
    };
  }

  const candidateGroups: Array<{ lang: "uz" | "ru" | "en"; raw: string }> = [
    { lang: "uz", raw: targets.uzbek },
    { lang: "ru", raw: targets.russian },
    ...(targets.english ? [{ lang: "en" as const, raw: targets.english }] : []),
  ];

  let bestScore = -1;
  let bestTarget = targets.uzbek || targets.russian || targets.english || "";
  let bestLang: "uz" | "ru" | "en" | null = targets.uzbek ? "uz" : "ru";

  for (const group of candidateGroups) {
    for (const candidate of splitCandidatePhrases(group.raw)) {
      const candidateNorm = normalizeRecallText(candidate);
      if (!candidateNorm) continue;
      const score = scoreSimilarity(normalizedGuess, candidateNorm);
      if (score > bestScore) {
        bestScore = score;
        bestTarget = candidate;
        bestLang = group.lang;
      }
    }
  }

  const finalScore = Math.max(0, bestScore);
  const status: RecallMatchStatus =
    finalScore >= 92 ? "exact" : finalScore >= 60 ? "close" : "miss";

  return {
    status,
    scorePct: finalScore,
    matchedTarget: bestTarget,
    matchedLang: bestLang,
    normalizedGuess,
  };
}
