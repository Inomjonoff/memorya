import rawReferencePacks from "@/lib/data/reference-tables-data.json";
import type { CefrLevelCode } from "@/types/database";

export type ReferencePackId =
  | "countable-uncountable"
  | "irregular-plurals"
  | "irregular-verbs"
  | "confusing-pairs"
  | "dependent-prepositions"
  | "phrasal-verbs"
  | "collocations"
  | "word-families";

export interface ReferenceTableItem {
  word: string;
  lemma: string;
  ipa: string;
  partOfSpeech: string;
  cefrLevel: CefrLevelCode;
  tableTag: string;
  helperForm: string;
  englishDefinition: string;
  uzbekTranslation: string;
  russianTranslation: string;
  usageNotes: string;
  commonMistakes: string;
  exampleSentence: string;
  exampleUzbek: string;
  exampleRussian: string;
}

export interface ReferenceTablePack {
  id: ReferencePackId;
  dictionaryTitle: string;
  cefrBand: string;
  titleUz: string;
  titleEn: string;
  titleRu: string;
  subtitleUz: string;
  subtitleEn: string;
  subtitleRu: string;
  helperColumnUz: string;
  helperColumnEn: string;
  helperColumnRu: string;
  items: ReferenceTableItem[];
}

export const REFERENCE_TABLE_PACKS: ReferenceTablePack[] =
  rawReferencePacks as ReferenceTablePack[];

export function getReferencePackById(id: string): ReferenceTablePack | undefined {
  return REFERENCE_TABLE_PACKS.find((pack) => pack.id === id);
}
