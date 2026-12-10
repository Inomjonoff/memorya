import { normalizeWord } from "@/lib/utils";
import type {
  AiBatchEntry,
  GeminiWordAnalysis,
} from "@/lib/validation/schemas";
import type { CefrLevelCode } from "@/types/database";

const VALID_CEFR_SET = new Set<CefrLevelCode>([
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
]);

/**
 * Strips ```json fences or surrounding commentary from an AI text payload
 * so JSON.parse succeeds even when a model wraps JSON in prose.
 */
export function extractJsonText(raw: string): string {
  let trimmed = raw.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    trimmed = fenceMatch[1].trim();
  }
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    return trimmed;
  }

  const firstObj = trimmed.indexOf("{");
  const lastObj = trimmed.lastIndexOf("}");
  if (firstObj !== -1 && lastObj > firstObj) {
    return trimmed.slice(firstObj, lastObj + 1);
  }

  const firstArr = trimmed.indexOf("[");
  const lastArr = trimmed.lastIndexOf("]");
  if (firstArr !== -1 && lastArr > firstArr) {
    return trimmed.slice(firstArr, lastArr + 1);
  }

  return trimmed;
}

/**
 * Coerces noisy CEFR strings such as "b1+", "A2/B1", or "intermediate"
 * into one of the six canonical CEFR codes.
 */
export function normalizeCefrLevel(
  raw: unknown,
  fallback: CefrLevelCode = "B1",
): CefrLevelCode {
  if (typeof raw !== "string") return fallback;
  const upper = raw.toUpperCase();
  const match = /\b(A1|A2|B1|B2|C1|C2)\b/.exec(upper) ?? /(A1|A2|B1|B2|C1|C2)/.exec(upper);
  if (match?.[1] && VALID_CEFR_SET.has(match[1] as CefrLevelCode)) {
    return match[1] as CefrLevelCode;
  }
  return fallback;
}

function clampString(value: unknown, maxLen: number, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() : cleaned;
}

function normalizeStringArray(
  value: unknown,
  maxItems: number,
  maxItemLen: number,
): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const str = clampString(item, maxItemLen);
    if (!str) continue;
    const key = str.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(str);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Normalizes a raw AI single-word analysis payload so missing optional fields,
 * extra whitespace, overlong explanations, or fewer than 3 examples never break validation.
 */
export function normalizeRawWordAnalysis(
  raw: unknown,
  fallbackTerm: string,
): GeminiWordAnalysis {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const fallbackClean = clampString(fallbackTerm, 120) || "word";
  const originalWord = clampString(obj.originalWord, 120, fallbackClean);
  const normalizedWord =
    clampString(obj.normalizedWord, 120) || normalizeWord(originalWord) || normalizeWord(fallbackClean);
  const lemma = clampString(obj.lemma, 120, originalWord);
  const ipa = clampString(obj.ipa, 120, "");
  const partOfSpeech = clampString(obj.partOfSpeech, 60, "word");
  const cefrLevel = normalizeCefrLevel(obj.cefrLevel, "B1");

  const rawConf =
    typeof obj.cefrConfidence === "number"
      ? obj.cefrConfidence
      : typeof obj.cefrConfidence === "string"
        ? Number.parseFloat(obj.cefrConfidence)
        : 0.8;
  const cefrConfidence = Number.isFinite(rawConf)
    ? Math.max(0, Math.min(1, rawConf > 1 ? rawConf / 100 : rawConf))
    : 0.8;

  const englishDefinition = clampString(
    obj.englishDefinition,
    800,
    `English usage and meaning of "${originalWord}".`,
  );
  const uzbekTranslation = clampString(
    obj.uzbekTranslation,
    300,
    originalWord,
  );
  const russianTranslation = clampString(
    obj.russianTranslation,
    300,
    originalWord,
  );

  const cefrConfidenceReason = clampString(
    obj.cefrConfidenceReason,
    500,
    `Estimated around ${cefrLevel} based on usage frequency.`,
  );
  const ensureMinLen = (val: string, fallback: string, minLen = 3): string =>
    val.length >= minLen ? val : fallback;

  const commonMistakes = ensureMinLen(
    clampString(obj.commonMistakes, 1000, ""),
    `Check spelling and natural prepositions with "${originalWord}".`,
  );
  const usageNotes = ensureMinLen(
    clampString(obj.usageNotes, 1000, ""),
    `Commonly used in ${partOfSpeech} contexts at the ${cefrLevel} level.`,
  );
  const difficultyExplanation = ensureMinLen(
    clampString(obj.difficultyExplanation, 1000, ""),
    `Classified at ${cefrLevel} level based on frequency and nuance.`,
  );

  const safeExUz = ensureMinLen(uzbekTranslation, `Ma'nosi: ${originalWord}`, 2);
  const safeExRu = ensureMinLen(russianTranslation, `Значение: ${originalWord}`, 2);

  const rawExamples = Array.isArray(obj.examples) ? obj.examples : [];
  const examples: GeminiWordAnalysis["examples"] = [];
  for (const ex of rawExamples) {
    if (!ex || typeof ex !== "object") continue;
    const exObj = ex as Record<string, unknown>;
    const englishSentence = clampString(exObj.englishSentence, 400);
    if (englishSentence.length < 3) continue;
    examples.push({
      englishSentence,
      uzbekTranslation: ensureMinLen(
        clampString(exObj.uzbekTranslation, 400, ""),
        safeExUz,
        2,
      ),
      russianTranslation: ensureMinLen(
        clampString(exObj.russianTranslation, 400, ""),
        safeExRu,
        2,
      ),
    });
    if (examples.length >= 3) break;
  }

  const fallbackTemplates: GeminiWordAnalysis["examples"] = [
    {
      englishSentence: `Try using "${originalWord}" in your own sentence today.`,
      uzbekTranslation: `Bugun "${originalWord}" (${safeExUz}) so'zini o'z gapingizda ishlatib ko'ring.`,
      russianTranslation: `Попробуйте использовать «${originalWord}» (${safeExRu}) в своём предложении сегодня.`,
    },
    {
      englishSentence: `Many learners practice "${originalWord}" through short dialogues.`,
      uzbekTranslation: `Ko'plab o'rganuvchilar "${originalWord}" (${safeExUz}) so'zini qisqa suhbatlarda mashq qilishadi.`,
      russianTranslation: `Многие изучающие отрабатывают слово «${originalWord}» (${safeExRu}) в коротких диалогах.`,
    },
    {
      englishSentence: `Remember the meaning of "${originalWord}" when reading English articles.`,
      uzbekTranslation: `Inglizcha maqolalar o'qiganda "${originalWord}" (${safeExUz}) ma'nosini eslab qoling.`,
      russianTranslation: `Вспоминайте значение «${originalWord}» (${safeExRu}) при чтении английских статей.`,
    },
  ];

  let padIdx = 0;
  while (examples.length < 3 && padIdx < fallbackTemplates.length) {
    examples.push(fallbackTemplates[padIdx]!);
    padIdx += 1;
  }

  const rawSenses = Array.isArray(obj.additionalSenses)
    ? obj.additionalSenses
    : [];
  const additionalSenses: GeminiWordAnalysis["additionalSenses"] = [];
  for (const s of rawSenses) {
    if (!s || typeof s !== "object") continue;
    const sObj = s as Record<string, unknown>;
    const def = clampString(sObj.englishDefinition, 500);
    const uz = clampString(sObj.uzbekTranslation, 300);
    const ru = clampString(sObj.russianTranslation, 300);
    if (!def || (!uz && !ru)) continue;
    additionalSenses.push({
      partOfSpeech: clampString(sObj.partOfSpeech, 60, partOfSpeech),
      cefrLevel: normalizeCefrLevel(sObj.cefrLevel, cefrLevel),
      englishDefinition: def,
      uzbekTranslation: uz || ru,
      russianTranslation: ru || uz,
      exampleSentence: clampString(sObj.exampleSentence, 400) || undefined,
    });
    if (additionalSenses.length >= 4) break;
  }

  return {
    originalWord,
    normalizedWord,
    lemma,
    ipa,
    partOfSpeech,
    cefrLevel,
    cefrConfidence,
    cefrConfidenceReason,
    englishDefinition,
    uzbekTranslation,
    russianTranslation,
    examples,
    wordFamily: normalizeStringArray(obj.wordFamily, 12, 80),
    synonyms: normalizeStringArray(obj.synonyms, 10, 80),
    antonyms: normalizeStringArray(obj.antonyms, 10, 80),
    commonCollocations: normalizeStringArray(obj.commonCollocations, 10, 100),
    relatedVocabulary: normalizeStringArray(obj.relatedVocabulary, 10, 80),
    commonMistakes,
    usageNotes,
    difficultyExplanation,
    additionalSenses,
  };
}

/**
 * Sanitizes batch AI vocabulary arrays: skips malformed rows individually
 * instead of failing the whole batch, coerces CEFR codes, and caps lengths.
 */
export function normalizeRawBatchEntries(raw: unknown): { entries: AiBatchEntry[] } {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { entries?: unknown }).entries)
      ? (raw as { entries: unknown[] }).entries
      : [];

  const entries: AiBatchEntry[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const word = clampString(obj.word, 120);
    if (!word) continue;

    const normKey = normalizeWord(word);
    if (!normKey || seen.has(normKey)) continue;

    const englishDefinition = clampString(
      obj.englishDefinition,
      600,
      `Meaning and usage of "${word}".`,
    );
    const uzbekTranslation = clampString(obj.uzbekTranslation, 300);
    const russianTranslation = clampString(obj.russianTranslation, 300);
    if (!uzbekTranslation && !russianTranslation) continue;

    seen.add(normKey);
    entries.push({
      word,
      lemma: clampString(obj.lemma, 120, word),
      ipa: clampString(obj.ipa, 120, ""),
      partOfSpeech: clampString(obj.partOfSpeech, 60, "word"),
      cefrLevel: normalizeCefrLevel(obj.cefrLevel, "B1"),
      englishDefinition,
      uzbekTranslation: uzbekTranslation || russianTranslation,
      russianTranslation: russianTranslation || uzbekTranslation,
      exampleSentence: clampString(obj.exampleSentence, 400, ""),
      exampleUzbek: clampString(obj.exampleUzbek, 400, ""),
      exampleRussian: clampString(obj.exampleRussian, 400, ""),
    });

    if (entries.length >= 50) break;
  }

  return { entries };
}

/**
 * Sanitizes recommendation payloads and strips malformed items safely.
 */
export function normalizeRawRecommendations(raw: unknown): {
  recommendations: Array<{
    suggestedWord: string;
    partOfSpeech: string;
    cefrLevel: CefrLevelCode;
    uzbekTranslation: string;
    russianTranslation: string;
    shortDefinition: string;
    reason: string;
    relatedKnownWords: string[];
  }>;
} {
  const list =
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as { recommendations?: unknown }).recommendations)
      ? (raw as { recommendations: unknown[] }).recommendations
      : Array.isArray(raw)
        ? raw
        : [];

  const recommendations: Array<{
    suggestedWord: string;
    partOfSpeech: string;
    cefrLevel: CefrLevelCode;
    uzbekTranslation: string;
    russianTranslation: string;
    shortDefinition: string;
    reason: string;
    relatedKnownWords: string[];
  }> = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const suggestedWord = clampString(obj.suggestedWord, 100);
    if (!suggestedWord) continue;
    const uz = clampString(obj.uzbekTranslation, 300);
    const ru = clampString(obj.russianTranslation, 300);
    if (!uz && !ru) continue;

    const related = normalizeStringArray(obj.relatedKnownWords, 6, 80);
    recommendations.push({
      suggestedWord,
      partOfSpeech: clampString(obj.partOfSpeech, 50, "word"),
      cefrLevel: normalizeCefrLevel(obj.cefrLevel, "B1"),
      uzbekTranslation: uz || ru,
      russianTranslation: ru || uz,
      shortDefinition: clampString(
        obj.shortDefinition,
        500,
        `Related English term: ${suggestedWord}.`,
      ),
      reason: clampString(
        obj.reason,
        500,
        "Recommended to expand your active vocabulary.",
      ),
      relatedKnownWords: related.length > 0 ? related : [suggestedWord],
    });
    if (recommendations.length >= 12) break;
  }

  return { recommendations };
}
