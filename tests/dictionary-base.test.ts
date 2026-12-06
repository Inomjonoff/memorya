import { describe, expect, it } from "vitest";
import {
  filterAndPickFromBaseRows,
  toAiBatchEntry,
  toGeminiWordAnalysis,
  type DictionaryBaseRow,
} from "../src/lib/ai/dictionary-base";
import { extractPromptCriteria } from "../src/lib/ai/intent";

function makeBaseRow(
  id: string,
  word: string,
  cefrLevel: DictionaryBaseRow["cefr_level"],
  pos = "noun",
  topicTags: string[] = [],
  hitCount = 1,
): DictionaryBaseRow {
  return {
    id,
    normalized_word: word.toLowerCase(),
    word,
    lemma: word.toLowerCase(),
    ipa: `/${word.toLowerCase()}/`,
    part_of_speech: pos,
    cefr_level: cefrLevel,
    cefr_confidence: 0.9,
    cefr_confidence_reason: "Shared dictionary entry",
    english_definition: `Definition of ${word}`,
    uzbek_translation: `${word} uz`,
    russian_translation: `${word} ru`,
    usage_notes: null,
    common_mistakes: null,
    difficulty_explanation: null,
    examples: [
      {
        englishSentence: `We use ${word} in daily conversation.`,
        uzbekTranslation: `Biz ${word} so'zini ishlatamiz.`,
        russianTranslation: `Мы используем слово ${word}.`,
      },
    ],
    synonyms: ["sample"],
    antonyms: [],
    word_family: [],
    collocations: [],
    additional_senses: [],
    topic_tags: topicTags,
    source_origin: "emir_ai",
    model_used: "gemini-3.5-flash-lite",
    hit_count: hitCount,
  };
}

describe("Shared Dictionary Base criteria & matching", () => {
  it("extracts count, CEFR, POS, and multilingual topic tags cleanly", () => {
    const biz = extractPromptCriteria(
      "Menga 30 ta B1 biznes va ish bo'yicha fe'llar qo'shib ber",
    );
    expect(biz.count).toBe(30);
    expect(biz.cefrLevel).toBe("B1");
    expect(biz.partOfSpeech).toBe("verb");
    expect(biz.topicKeywords).toEqual(expect.arrayContaining(["business", "work"]));
    expect(biz.isGeneralQuery).toBe(false);

    const general = extractPromptCriteria("Menga 50 ta A1 level lug'at qo'shib ber");
    expect(general.count).toBe(50);
    expect(general.cefrLevel).toBe("A1");
    expect(general.partOfSpeech).toBeNull();
    expect(general.isGeneralQuery).toBe(true);
  });

  it("picks only words missing from user's library and signals EmirAI when all base words overlap", () => {
    const basePool: DictionaryBaseRow[] = [
      makeBaseRow("1", "apple", "A1", "noun", ["food"], 5),
      makeBaseRow("2", "house", "A1", "noun", ["daily"], 4),
      makeBaseRow("3", "water", "A1", "noun", ["daily"], 3),
    ];

    const generalA1 = extractPromptCriteria("3 ta A1 lug'at");

    // User already owns "apple" and "water" -> returns only "house"
    const partial = filterAndPickFromBaseRows(
      basePool,
      generalA1,
      new Set(["apple", "water"]),
    );
    expect(partial.entries.map((e) => e.word)).toEqual(["house"]);
    expect(partial.hitIds).toEqual(["2"]);

    // User already owns all 3 -> returns empty so caller falls back to EmirAI
    const allOwned = filterAndPickFromBaseRows(
      basePool,
      generalA1,
      new Set(["apple", "house", "water"]),
    );
    expect(allOwned.entries).toEqual([]);
  });

  it("never pulls unrelated words when a specific topic is requested", () => {
    const basePool: DictionaryBaseRow[] = [
      makeBaseRow("1", "apple", "A1", "noun", ["food"], 10),
      makeBaseRow("2", "goalkeeper", "B1", "noun", ["football", "sport"], 2),
    ];

    const footballQuery = extractPromptCriteria("10 ta futbol so'zlari");
    const match = filterAndPickFromBaseRows(basePool, footballQuery, new Set());
    expect(match.entries.map((e) => e.word)).toEqual(["goalkeeper"]);
  });

  it("converts base rows cleanly into AiBatchEntry and GeminiWordAnalysis", () => {
    const row = makeBaseRow("9", "resilient", "B2", "adjective", ["character"], 7);
    const batch = toAiBatchEntry(row);
    expect(batch.word).toBe("resilient");
    expect(batch.exampleSentence).toContain("resilient");

    const preview = toGeminiWordAnalysis(row);
    expect(preview.originalWord).toBe("resilient");
    expect(preview.synonyms).toEqual(["sample"]);
    expect(preview.examples.length).toBe(1);
  });
});
