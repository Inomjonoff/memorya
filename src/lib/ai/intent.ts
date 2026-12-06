export type AnalyzerInputMode = "single" | "prompt" | "movie_words";

const PROMPT_CUE_REGEX =
  /\b(lug'at|lugat|so'z|soz|qo'shib|qoshib|qilib|tayyorla|chiqarib|ro'yxat|royxat|daraja|level|cefr|words|vocabulary|vocab|generate|create|give me|add|pack|list|idioms|phrasal verbs|список|слов|уровня|добавь|подбери)\b/i;

const LEVEL_CUE_REGEX = /\b(a1|a2|b1|b2|c1|c2|ielts|toefl)\b/i;

export interface PromptCriteria {
  count: number;
  cefrLevel: "A1" | "A2" | "B1" | "B2" | "C1" | "C2" | null;
  partOfSpeech: string | null;
  topicKeywords: string[];
  isGeneralQuery: boolean;
}

const GENERIC_PROMPT_STOPWORDS = new Set([
  "the", "and", "for", "with", "about", "from", "into", "word", "words", "vocab",
  "vocabulary", "list", "pack", "level", "cefr", "give", "generate", "create", "add",
  "make", "prepare", "common", "useful", "basic", "essential", "english", "new",
  "top", "most", "some", "please", "help", "menga", "manga", "uchun", "bilan",
  "bo'yicha", "boyicha", "oid", "haqida", "lug'at", "lugat", "lug'atlar", "lugatlar",
  "so'z", "soz", "so'zlar", "sozlar", "so'zlari", "sozlari", "qo'shib", "qoshib",
  "qosh", "ber", "bering", "qilib", "tayyorla", "tayyorlab", "chiqarib", "ro'yxat",
  "royxat", "daraja", "darajali", "darajada", "kerak", "ingliz", "inglizcha", "yangi",
  "eng", "muhim", "asosiy", "для", "про", "слово", "слова", "слов", "словаря",
  "словарь", "список", "уровень", "уровня", "добавь", "создай", "подбери", "дай",
  "мне", "нужны", "английский", "английские", "самые", "нужные", "новые",
  "a1", "a2", "b1", "b2", "c1", "c2",
]);

const TOPIC_ALIAS_MAP: Array<[RegExp, string[]]> = [
  [/\b(biznes|tadbirkor|ofis|ish|kasb|karyera|business|office|work|career|бизнес|работа|офис|карьера)\b/i, ["business", "work"]],
  [/\b(sayohat|safar|aeroport|mehmonxona|vokzal|travel|trip|airport|hotel|tourism|путешеств|аэропорт|отель|туризм)\b/i, ["travel"]],
  [/\b(ovqat|taom|oshxona|restoran|food|cooking|kitchen|restaurant|meal|еда|кухня|ресторан)\b/i, ["food"]],
  [/\b(tibbiyot|sog'liq|sogliq|kasallik|shifokor|dori|health|medical|medicine|doctor|hospital|здоров|медиц|врач|больниц)\b/i, ["health", "medical"]],
  [/\b(texnologiya|dastur|kompyuter|internet|texnika|technology|tech|software|computer|coding|технолог|компьютер|программ)\b/i, ["technology"]],
  [/\b(sport|futbol|o'yin|oyin|mashq|football|soccer|sport|sports|fitness|спорт|футбол)\b/i, ["sport"]],
  [/\b(oila|do'st|dost|qarindosh|munosabat|family|friend|relationship|семья|друг|отношен)\b/i, ["family"]],
  [/\b(maktab|universitet|talaba|ta'lim|talim|imtihon|school|university|education|study|student|exam|школа|университет|учеба|образован|экзамен)\b/i, ["education"]],
  [/\b(akademik|ilmiy|ielts|toefl|sat|academic|science|research|scientific|академ|науч)\b/i, ["academic"]],
  [/\b(kino|film|serial|musiqa|media|movie|movies|cinema|series|music|кино|фильм|сериал|музык)\b/i, ["media"]],
  [/\b(tabiat|ob-havo|ekologiya|hayvon|nature|weather|environment|climate|animal|animals|природа|погод|эколог|животн)\b/i, ["nature"]],
  [/\b(moliya|pul|bank|iqtisod|finance|financial|money|bank|economy|economics|финанс|деньг|банк|эконом)\b/i, ["finance"]],
  [/\b(his|tuyg'u|tuygu|kayfiyat|emotion|emotions|feeling|feelings|personality|mood|эмоц|чувств|характер)\b/i, ["emotion"]],
  [/\b(kundalik|odatiy|kunlik|hayot|daily|everyday|routine|повседнев|ежеднев|быт)\b/i, ["daily"]],
];

const POS_PATTERNS: Array<[RegExp, string]> = [
  [/\b(phrasal\s+verbs?|frazali\s+fe'l|фразовые\s+глаголы?)\b/i, "phrasal verb"],
  [/\b(idioms?|iboralar?|идиомы?)\b/i, "idiom"],
  [/\b(verbs?|fe'llar?|fellar?|глаголы?)\b/i, "verb"],
  [/\b(nouns?|otlar?|существительн\w*)\b/i, "noun"],
  [/\b(adjectives?|sifatlar?|прилагательн\w*)\b/i, "adjective"],
  [/\b(adverbs?|ravishlar?|наречи\w*)\b/i, "adverb"],
];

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
 * Extracts structured CEFR, POS, count, and topic metadata from a natural prompt
 * so we can match existing words in the shared Dictionary Base before calling EmirAI.
 */
export function extractPromptCriteria(
  prompt: string,
  requestedCount?: number,
): PromptCriteria {
  const count = Math.min(
    Math.max(requestedCount ?? extractRequestedCountFromPrompt(prompt, 20), 1),
    50,
  );

  const cefrMatch = /\b(a1|a2|b1|b2|c1|c2)\b/i.exec(prompt);
  const cefrLevel = cefrMatch?.[1]
    ? (cefrMatch[1].toUpperCase() as PromptCriteria["cefrLevel"])
    : null;

  let partOfSpeech: string | null = null;
  for (const [pattern, pos] of POS_PATTERNS) {
    if (pattern.test(prompt)) {
      partOfSpeech = pos;
      break;
    }
  }

  const tags = new Set<string>();
  for (const [pattern, mappedTags] of TOPIC_ALIAS_MAP) {
    if (pattern.test(prompt)) {
      for (const tag of mappedTags) tags.add(tag);
    }
  }

  // Extract explicit clean Latin topic tokens not covered by boilerplate/stop words
  const posWords = new Set(["noun", "nouns", "verb", "verbs", "adjective", "adjectives", "adverb", "adverbs", "idiom", "idioms", "phrasal", "fellar", "fe'llar", "sifatlar", "otlar", "ravishlar"]);
  const latinTokens = prompt
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .split(/[^a-z0-9']+/g)
    .map((tok) => tok.replace(/^'+|'+$/g, ""))
    .filter((tok) => {
      if (tok.length < 3) return false;
      if (/^\d+$/.test(tok)) return false;
      if (GENERIC_PROMPT_STOPWORDS.has(tok) || posWords.has(tok)) return false;
      return true;
    });

  for (const token of latinTokens) {
    // Only add custom token if it wasn't already represented solely via a recognized UZ/RU alias token
    let coveredByAlias = false;
    for (const [pattern] of TOPIC_ALIAS_MAP) {
      if (pattern.test(token)) {
        coveredByAlias = true;
        break;
      }
    }
    if (!coveredByAlias) {
      tags.add(token);
    }
  }

  const topicKeywords = Array.from(tags).slice(0, 8);
  const isGeneralQuery =
    topicKeywords.length === 0 ||
    (topicKeywords.length === 1 && topicKeywords[0] === "daily");

  return {
    count,
    cefrLevel,
    partOfSpeech,
    topicKeywords,
    isGeneralQuery,
  };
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
