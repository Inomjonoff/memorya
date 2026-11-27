import Papa from "papaparse";
import { csvWordRowSchema } from "@/lib/validation/schemas";
import type { CefrLevelCode, WordBundle, WordSourceType } from "@/types/database";

export interface ParsedCsvResult {
  validRows: Array<{
    rowNumber: number;
    data: ReturnType<typeof csvWordRowSchema.parse>;
  }>;
  errors: Array<{
    row: number;
    word?: string;
    reason: string;
  }>;
  totalRows: number;
}

const VALID_CEFR = new Set<CefrLevelCode>(["A1", "A2", "B1", "B2", "C1", "C2"]);
const VALID_SOURCES = new Set<WordSourceType>(["cefr", "essential_4000", "user", "gemini"]);

function pickColumn(row: Record<string, unknown>, candidates: string[]): string {
  for (const key of Object.keys(row)) {
    const normalized = key.trim().toLowerCase().replace(/[\s\-]+/g, "_");
    if (candidates.includes(normalized)) {
      const value = row[key];
      if (typeof value === "string") return value.trim();
      if (typeof value === "number") return String(value);
    }
  }
  return "";
}

function parseOptionalInt(value: string): number | null {
  if (!value) return null;
  const num = Number.parseInt(value, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function parseVocabularyCsv(
  csvText: string,
  defaultSource: WordSourceType = "cefr",
  defaultCefr: CefrLevelCode = "B1",
): ParsedCsvResult {
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
  });

  const validRows: ParsedCsvResult["validRows"] = [];
  const errors: ParsedCsvResult["errors"] = [];

  parsed.data.forEach((rawRow, index) => {
    const rowNumber = index + 2; // 1-indexed header + row
    const word = pickColumn(rawRow, ["word", "term", "english", "vocabulary"]);
    const pos = pickColumn(rawRow, ["part_of_speech", "pos", "speech_part", "type"]) || "noun";
    const cefrRaw = pickColumn(rawRow, ["cefr_level", "cefr", "level"]).toUpperCase();
    const cefr = VALID_CEFR.has(cefrRaw as CefrLevelCode)
      ? (cefrRaw as CefrLevelCode)
      : defaultCefr;
    const sourceRaw = pickColumn(rawRow, ["source_type", "source"]).toLowerCase();
    const source = VALID_SOURCES.has(sourceRaw as WordSourceType)
      ? (sourceRaw as WordSourceType)
      : defaultSource;

    const mapped = {
      word,
      part_of_speech: pos,
      cefr_level: cefr,
      english_definition: pickColumn(rawRow, [
        "english_definition",
        "definition",
        "meaning",
        "english_meaning",
      ]),
      uzbek_translation: pickColumn(rawRow, [
        "uzbek_translation",
        "uzbek",
        "uz",
        "tarjima_uz",
      ]),
      russian_translation: pickColumn(rawRow, [
        "russian_translation",
        "russian",
        "ru",
        "perevod_ru",
      ]),
      ipa: pickColumn(rawRow, ["ipa", "pronunciation", "transcription"]),
      example_en: pickColumn(rawRow, ["example_en", "example", "example_sentence", "sentence"]),
      example_uz: pickColumn(rawRow, ["example_uz", "example_uzbek"]),
      example_ru: pickColumn(rawRow, ["example_ru", "example_russian"]),
      source_type: source,
      book_number: parseOptionalInt(pickColumn(rawRow, ["book_number", "book"])),
      unit_number: parseOptionalInt(pickColumn(rawRow, ["unit_number", "unit"])),
      unit_title: pickColumn(rawRow, ["unit_title", "topic"]),
    };

    const validated = csvWordRowSchema.safeParse(mapped);
    if (!validated.success) {
      errors.push({
        row: rowNumber,
        word: word || undefined,
        reason: validated.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
      });
      return;
    }

    validRows.push({
      rowNumber,
      data: validated.data,
    });
  });

  return {
    validRows,
    errors,
    totalRows: parsed.data.length,
  };
}

export function serializeVocabularyToCsv(words: WordBundle[]): string {
  const rows = words.map((item) => ({
    word: item.word,
    lemma: item.lemma,
    ipa: item.ipa ?? "",
    part_of_speech: item.part_of_speech,
    cefr_level: item.cefr_level,
    source_type: item.source_type,
    english_definition: item.english_definition,
    uzbek_translation: item.uzbek_translation,
    russian_translation: item.russian_translation,
    status: item.progress?.status ?? "new",
    reps: item.progress?.reps ?? 0,
    next_review_at: item.progress?.next_review_at ?? "",
    example_en: item.examples[0]?.english_sentence ?? "",
    example_uz: item.examples[0]?.uzbek_translation ?? "",
    example_ru: item.examples[0]?.russian_translation ?? "",
  }));

  return Papa.unparse(rows);
}

export const CSV_TEMPLATE_SAMPLE = [
  "word,part_of_speech,cefr_level,english_definition,uzbek_translation,russian_translation,ipa,example_en,example_uz,example_ru,source_type,book_number,unit_number,unit_title",
  `"resilient","adjective","B2","Able to recover quickly from setbacks or difficulty.","bardoshli, matonatli","стойкий, жизнестойкий","/rɪˈzɪl.jənt/","Local communities proved resilient after the storm.","Bo'rondan keyin mahalliy jamoalar matonatli ekanini ko'rsatdi.","Местные сообщества проявили стойкость после бури.","cefr","","",""`,
  '"allocate","verb","C1","To distribute resources or duties for a specific purpose.","ajratmoq, taqsimlamoq","распределять, выделять","/ˈæl.ə.keɪt/","We should allocate two hours daily to spaced repetition.","Biz har kuni takrorlash uchun ikki soat ajratishimiz kerak.","Нам стоит выделять два часа в день на интервальное повторение.","essential_4000","1","1","Planning"',
].join("\n");
