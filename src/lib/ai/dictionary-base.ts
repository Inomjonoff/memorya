import type { SupabaseClient } from "@supabase/supabase-js";
import type { PromptCriteria } from "@/lib/ai/intent";
import { normalizeWord } from "@/lib/utils";
import type {
  AiBatchEntry,
  GeminiWordAnalysis,
} from "@/lib/validation/schemas";
import type { CefrLevelCode } from "@/types/database";

export interface DictionaryBaseExample {
  englishSentence: string;
  uzbekTranslation: string;
  russianTranslation: string;
}

export interface DictionaryBaseSense {
  partOfSpeech: string;
  cefrLevel: CefrLevelCode;
  englishDefinition: string;
  uzbekTranslation: string;
  russianTranslation: string;
  exampleSentence: string;
}

export interface DictionaryBaseRow {
  id: string;
  normalized_word: string;
  word: string;
  lemma: string;
  ipa: string | null;
  part_of_speech: string;
  cefr_level: CefrLevelCode;
  cefr_confidence: number | null;
  cefr_confidence_reason: string | null;
  english_definition: string;
  uzbek_translation: string;
  russian_translation: string;
  usage_notes: string | null;
  common_mistakes: string | null;
  difficulty_explanation: string | null;
  examples: DictionaryBaseExample[];
  synonyms: string[];
  antonyms: string[];
  word_family: string[];
  collocations: string[];
  additional_senses: DictionaryBaseSense[];
  topic_tags: string[];
  source_origin: "emir_ai" | "curated" | "user_library";
  model_used: string | null;
  hit_count: number;
}

function normalizeExampleList(raw: unknown): DictionaryBaseExample[] {
  if (!Array.isArray(raw)) return [];
  const clean: DictionaryBaseExample[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const englishSentence = String(obj.englishSentence ?? obj.english_sentence ?? "").trim();
    const uzbekTranslation = String(obj.uzbekTranslation ?? obj.uzbek_translation ?? "").trim();
    const russianTranslation = String(obj.russianTranslation ?? obj.russian_translation ?? "").trim();
    if (englishSentence) {
      clean.push({ englishSentence, uzbekTranslation, russianTranslation });
    }
  }
  return clean;
}

function normalizeSensesList(raw: unknown): DictionaryBaseSense[] {
  if (!Array.isArray(raw)) return [];
  const clean: DictionaryBaseSense[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const partOfSpeech = String(obj.partOfSpeech ?? "").trim();
    const englishDefinition = String(obj.englishDefinition ?? "").trim();
    const uzbekTranslation = String(obj.uzbekTranslation ?? "").trim();
    const russianTranslation = String(obj.russianTranslation ?? "").trim();
    const exampleSentence = String(obj.exampleSentence ?? "").trim();
    const cefr = String(obj.cefrLevel ?? "B1").toUpperCase() as CefrLevelCode;
    if (partOfSpeech && englishDefinition && uzbekTranslation && russianTranslation) {
      clean.push({
        partOfSpeech,
        cefrLevel: ["A1", "A2", "B1", "B2", "C1", "C2"].includes(cefr) ? cefr : "B1",
        englishDefinition,
        uzbekTranslation,
        russianTranslation,
        exampleSentence: exampleSentence || englishDefinition,
      });
    }
  }
  return clean;
}

function hydrateRow(raw: Record<string, unknown>): DictionaryBaseRow {
  return {
    id: String(raw.id),
    normalized_word: String(raw.normalized_word),
    word: String(raw.word),
    lemma: String(raw.lemma),
    ipa: raw.ipa ? String(raw.ipa) : null,
    part_of_speech: String(raw.part_of_speech || "noun"),
    cefr_level: String(raw.cefr_level || "B1") as CefrLevelCode,
    cefr_confidence:
      typeof raw.cefr_confidence === "number" ? raw.cefr_confidence : null,
    cefr_confidence_reason: raw.cefr_confidence_reason
      ? String(raw.cefr_confidence_reason)
      : null,
    english_definition: String(raw.english_definition || ""),
    uzbek_translation: String(raw.uzbek_translation || ""),
    russian_translation: String(raw.russian_translation || ""),
    usage_notes: raw.usage_notes ? String(raw.usage_notes) : null,
    common_mistakes: raw.common_mistakes ? String(raw.common_mistakes) : null,
    difficulty_explanation: raw.difficulty_explanation
      ? String(raw.difficulty_explanation)
      : null,
    examples: normalizeExampleList(raw.examples),
    synonyms: Array.isArray(raw.synonyms) ? raw.synonyms.map(String) : [],
    antonyms: Array.isArray(raw.antonyms) ? raw.antonyms.map(String) : [],
    word_family: Array.isArray(raw.word_family) ? raw.word_family.map(String) : [],
    collocations: Array.isArray(raw.collocations) ? raw.collocations.map(String) : [],
    additional_senses: normalizeSensesList(raw.additional_senses),
    topic_tags: Array.isArray(raw.topic_tags)
      ? raw.topic_tags.map((t) => String(t).toLowerCase())
      : [],
    source_origin:
      raw.source_origin === "curated" || raw.source_origin === "user_library"
        ? raw.source_origin
        : "emir_ai",
    model_used: raw.model_used ? String(raw.model_used) : null,
    hit_count: typeof raw.hit_count === "number" ? raw.hit_count : 1,
  };
}

export function toAiBatchEntry(row: DictionaryBaseRow): AiBatchEntry {
  const firstExample = row.examples[0];
  return {
    word: row.word,
    lemma: row.lemma || normalizeWord(row.word),
    ipa: row.ipa ?? "",
    partOfSpeech: row.part_of_speech,
    cefrLevel: row.cefr_level,
    englishDefinition: row.english_definition,
    uzbekTranslation: row.uzbek_translation,
    russianTranslation: row.russian_translation,
    exampleSentence: firstExample?.englishSentence ?? "",
    exampleUzbek: firstExample?.uzbekTranslation ?? "",
    exampleRussian: firstExample?.russianTranslation ?? "",
  };
}

export function toGeminiWordAnalysis(row: DictionaryBaseRow): GeminiWordAnalysis {
  return {
    originalWord: row.word,
    normalizedWord: row.normalized_word || normalizeWord(row.word),
    lemma: row.lemma || normalizeWord(row.word),
    ipa: row.ipa ?? "",
    partOfSpeech: row.part_of_speech,
    cefrLevel: row.cefr_level,
    cefrConfidence: row.cefr_confidence ?? 0.9,
    cefrConfidenceReason:
      row.cefr_confidence_reason ||
      `Verified shared dictionary entry (${row.cefr_level}).`,
    englishDefinition: row.english_definition,
    uzbekTranslation: row.uzbek_translation,
    russianTranslation: row.russian_translation,
    examples: row.examples.slice(0, 4),
    wordFamily: row.word_family.slice(0, 12),
    synonyms: row.synonyms.slice(0, 10),
    antonyms: row.antonyms.slice(0, 10),
    commonCollocations: row.collocations.slice(0, 10),
    relatedVocabulary: [],
    commonMistakes:
      row.common_mistakes ||
      "Check context and part of speech when using this word in sentences.",
    usageNotes:
      row.usage_notes ||
      `Commonly used at ${row.cefr_level} level as a ${row.part_of_speech}.`,
    difficultyExplanation:
      row.difficulty_explanation ||
      `Classified around CEFR ${row.cefr_level} based on frequency and meaning nuance.`,
    additionalSenses: row.additional_senses.slice(0, 4),
  };
}

async function incrementBaseHits(
  supabase: SupabaseClient,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  try {
    await supabase.rpc("increment_dictionary_base_hits", { p_ids: ids });
  } catch {
    // Non-critical telemetry increment
  }
}

export async function findDictionaryBaseEntryForTerm(
  supabase: SupabaseClient,
  rawTerm: string,
): Promise<{ analysis: GeminiWordAnalysis; baseId: string } | null> {
  const norm = normalizeWord(rawTerm);
  if (!norm) return null;

  try {
    const { data, error } = await supabase
      .from("dictionary_base")
      .select("*")
      .eq("normalized_word", norm)
      .order("hit_count", { ascending: false })
      .limit(5);

    if (error || !data || data.length === 0) {
      return null;
    }

    const hydrated = data.map((row) => hydrateRow(row as Record<string, unknown>));
    // Deep analysis preview requires at least one complete example sentence;
    // incomplete rows fall through to EmirAI once and get enriched in dictionary_base.
    const richest = hydrated.find(
      (row) =>
        row.examples.length >= 1 &&
        row.english_definition.length >= 2 &&
        row.uzbek_translation.length >= 1 &&
        row.russian_translation.length >= 1,
    );

    if (!richest) return null;

    await incrementBaseHits(supabase, [richest.id]);
    return {
      analysis: toGeminiWordAnalysis(richest),
      baseId: richest.id,
    };
  } catch {
    return null;
  }
}

export async function findDictionaryBaseEntriesForTerms(
  supabase: SupabaseClient,
  terms: string[],
): Promise<{
  entries: AiBatchEntry[];
  missingTerms: string[];
  hitIds: string[];
}> {
  if (terms.length === 0) {
    return { entries: [], missingTerms: [], hitIds: [] };
  }

  const norms = Array.from(new Set(terms.map((t) => normalizeWord(t)).filter(Boolean)));
  if (norms.length === 0) {
    return { entries: [], missingTerms: terms, hitIds: [] };
  }

  try {
    const { data, error } = await supabase
      .from("dictionary_base")
      .select("*")
      .in("normalized_word", norms)
      .order("hit_count", { ascending: false });

    if (error || !data) {
      return { entries: [], missingTerms: terms, hitIds: [] };
    }

    const byNorm = new Map<string, DictionaryBaseRow>();
    for (const raw of data) {
      const row = hydrateRow(raw as Record<string, unknown>);
      const existing = byNorm.get(row.normalized_word);
      if (!existing || row.examples.length > existing.examples.length) {
        byNorm.set(row.normalized_word, row);
      }
    }

    const entries: AiBatchEntry[] = [];
    const missingTerms: string[] = [];
    const hitIds: string[] = [];

    for (const term of terms) {
      const match = byNorm.get(normalizeWord(term));
      if (match) {
        entries.push(toAiBatchEntry(match));
        hitIds.push(match.id);
      } else {
        missingTerms.push(term);
      }
    }

    await incrementBaseHits(supabase, hitIds);
    return { entries, missingTerms, hitIds };
  } catch {
    return { entries: [], missingTerms: terms, hitIds: [] };
  }
}

function scoreTopicRelevance(row: DictionaryBaseRow, topicKeywords: string[]): number {
  if (topicKeywords.length === 0) return 1;
  const tagSet = new Set(row.topic_tags);
  const haystack = `${row.word} ${row.english_definition} ${row.usage_notes ?? ""}`.toLowerCase();

  let score = 0;
  for (const kw of topicKeywords) {
    if (tagSet.has(kw)) {
      score += 3;
    } else if (haystack.includes(kw)) {
      score += 1;
    }
  }
  return score;
}

/**
 * Filters shared dictionary base candidates against the user's existing vocabulary
 * and prompt criteria. Only non-duplicate words are returned.
 */
export function filterAndPickFromBaseRows(
  rows: DictionaryBaseRow[],
  criteria: PromptCriteria,
  excludedNormWords: Set<string>,
): {
  entries: AiBatchEntry[];
  hitIds: string[];
} {
  const candidates: Array<{ row: DictionaryBaseRow; score: number }> = [];
  const seenNorm = new Set<string>();

  for (const row of rows) {
    const norm = normalizeWord(row.normalized_word || row.word);
    if (!norm || excludedNormWords.has(norm) || seenNorm.has(norm)) continue;

    if (criteria.cefrLevel && row.cefr_level !== criteria.cefrLevel) continue;
    if (
      criteria.partOfSpeech &&
      row.part_of_speech.toLowerCase() !== criteria.partOfSpeech.toLowerCase()
    ) {
      continue;
    }

    const topicScore = criteria.isGeneralQuery
      ? 1
      : scoreTopicRelevance(row, criteria.topicKeywords);

    if (topicScore <= 0) continue;

    seenNorm.add(norm);
    candidates.push({
      row,
      score: topicScore * 100 + (row.examples.length > 0 ? 10 : 0) + row.hit_count,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates.slice(0, criteria.count);

  return {
    entries: chosen.map((item) => toAiBatchEntry(item.row)),
    hitIds: chosen.map((item) => item.row.id),
  };
}

export async function findDictionaryBaseCandidatesForPrompt(
  supabase: SupabaseClient,
  criteria: PromptCriteria,
  excludedNormWords: Set<string>,
): Promise<{
  entries: AiBatchEntry[];
  hitIds: string[];
}> {
  try {
    let query = supabase
      .from("dictionary_base")
      .select("*")
      .order("hit_count", { ascending: false })
      .limit(450);

    if (criteria.cefrLevel) {
      query = query.eq("cefr_level", criteria.cefrLevel);
    }
    if (criteria.partOfSpeech) {
      query = query.eq("part_of_speech", criteria.partOfSpeech);
    }

    const { data, error } = await query;
    if (error || !data || data.length === 0) {
      return { entries: [], hitIds: [] };
    }

    const hydrated = data.map((row) => hydrateRow(row as Record<string, unknown>));
    const result = filterAndPickFromBaseRows(hydrated, criteria, excludedNormWords);
    await incrementBaseHits(supabase, result.hitIds);
    return result;
  } catch {
    return { entries: [], hitIds: [] };
  }
}

export async function contributeAnalysisToDictionaryBase(
  supabase: SupabaseClient,
  analysis: GeminiWordAnalysis,
  modelUsed: string,
  topicTags: string[] = [],
): Promise<void> {
  try {
    const payload = [
      {
        word: analysis.originalWord.trim(),
        normalized_word: normalizeWord(analysis.originalWord),
        lemma: normalizeWord(analysis.lemma || analysis.originalWord),
        ipa: analysis.ipa.trim(),
        part_of_speech: analysis.partOfSpeech.trim().toLowerCase(),
        cefr_level: analysis.cefrLevel,
        cefr_confidence: analysis.cefrConfidence,
        cefr_confidence_reason: analysis.cefrConfidenceReason,
        english_definition: analysis.englishDefinition.trim(),
        uzbek_translation: analysis.uzbekTranslation.trim(),
        russian_translation: analysis.russianTranslation.trim(),
        usage_notes: analysis.usageNotes.trim(),
        common_mistakes: analysis.commonMistakes.trim(),
        difficulty_explanation: analysis.difficultyExplanation.trim(),
        examples: analysis.examples,
        synonyms: analysis.synonyms,
        antonyms: analysis.antonyms,
        word_family: analysis.wordFamily,
        collocations: analysis.commonCollocations,
        additional_senses: analysis.additionalSenses,
        topic_tags: topicTags,
        source_origin: "emir_ai",
        model_used: modelUsed,
      },
    ];

    await supabase.rpc("upsert_dictionary_base_entries", { p_entries: payload });
  } catch {
    // Non-blocking background dictionary contribution
  }
}

export async function contributeBatchToDictionaryBase(
  supabase: SupabaseClient,
  entries: AiBatchEntry[],
  modelUsed: string,
  topicTags: string[] = [],
  sourceOrigin: "emir_ai" | "curated" | "user_library" = "emir_ai",
): Promise<void> {
  if (entries.length === 0) return;

  try {
    const payload = entries.map((entry) => ({
      word: entry.word.trim(),
      normalized_word: normalizeWord(entry.word),
      lemma: normalizeWord(entry.lemma || entry.word),
      ipa: entry.ipa?.trim() || "",
      part_of_speech: entry.partOfSpeech.trim().toLowerCase() || "noun",
      cefr_level: entry.cefrLevel,
      english_definition: entry.englishDefinition.trim(),
      uzbek_translation: entry.uzbekTranslation.trim(),
      russian_translation: entry.russianTranslation.trim(),
      examples: entry.exampleSentence?.trim()
        ? [
            {
              englishSentence: entry.exampleSentence.trim(),
              uzbekTranslation: entry.exampleUzbek?.trim() ?? "",
              russianTranslation: entry.exampleRussian?.trim() ?? "",
            },
          ]
        : [],
      topic_tags: topicTags,
      source_origin: sourceOrigin,
      model_used: modelUsed,
    }));

    await supabase.rpc("upsert_dictionary_base_entries", { p_entries: payload });
  } catch {
    // Non-blocking background dictionary contribution
  }
}
