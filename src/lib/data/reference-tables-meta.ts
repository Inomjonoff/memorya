import type { ReferencePackId, ReferenceTablePack } from "@/lib/data/reference-tables";

export interface ReferenceTablePackMeta {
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
  itemCount: number;
}

export const REFERENCE_TABLE_META: ReferenceTablePackMeta[] = [
  {
    id: "countable-uncountable",
    dictionaryTitle: "Countable & Uncountable Nouns",
    cefrBand: "A1–C2",
    titleUz: "Sanaladigan va Sanalmaydigan otlar",
    titleEn: "Countable & Uncountable Nouns",
    titleRu: "Исчисляемые и неисчисляемые существительные",
    subtitleUz:
      "Sanalmaydigan otlarga -s qo'shilmaydi; sanash uchun 'a piece of / a loaf of' kabi o'lchov iboralari ishlatiladi.",
    subtitleEn:
      "Uncountable nouns take singular verbs, never use a/an directly, and use partitives to count.",
    subtitleRu:
      "Неисчисляемые существительные не имеют множественного числа и считаются через счётные фразы.",
    helperColumnUz: "Holati · O'lchov shakli",
    helperColumnEn: "Status · Partitive",
    helperColumnRu: "Тип · Мера",
    itemCount: 425,
  },
  {
    id: "irregular-plurals",
    dictionaryTitle: "Irregular Plural Nouns",
    cefrBand: "A1–C2",
    titleUz: "Noto'g'ri ko'plik otlar (Irregular Plurals)",
    titleEn: "Irregular Plural Nouns",
    titleRu: "Исключения множественного числа",
    subtitleUz:
      "-s qo'shilmasdan o'zakdan o'zgaradigan yoki birlik/ko'plik shakli bir xil qoladigan ingliz otlari.",
    subtitleEn:
      "Nouns forming plurals via vowel changes, unchanging forms, or classical Latin/Greek endings.",
    subtitleRu:
      "Существительные с особыми формами множественного числа и заимствованными окончаниями.",
    helperColumnUz: "Birlik → Ko'plik",
    helperColumnEn: "Singular → Plural",
    helperColumnRu: "Ед. → Мн. число",
    itemCount: 148,
  },
  {
    id: "irregular-verbs",
    dictionaryTitle: "Irregular Verbs Mastery",
    cefrBand: "A1–C2",
    titleUz: "Noto'g'ri fe'llar (V1 · V2 · V3)",
    titleEn: "Irregular Verbs (V1 · V2 · V3)",
    titleRu: "Неправильные глаголы (3 формы)",
    subtitleUz:
      "Present Perfect, Past Simple va Passive Voice zamonlari uchun barcha muhim noto'g'ri fe'llar.",
    subtitleEn:
      "Essential irregular verbs grouped cleanly with Past Simple (V2) and Past Participle (V3).",
    subtitleRu:
      "Основные неправильные глаголы с формами Past Simple и Past Participle.",
    helperColumnUz: "V1 → V2 → V3",
    helperColumnEn: "V1 → V2 → V3",
    helperColumnRu: "V1 → V2 → V3",
    itemCount: 213,
  },
  {
    id: "confusing-pairs",
    dictionaryTitle: "Confusing Word Pairs",
    cefrBand: "A2–C2",
    titleUz: "Chalkashtiriladigan so'z juftliklari",
    titleEn: "Confusing Word Pairs",
    titleRu: "Часто путаемые пары слов",
    subtitleUz:
      "Ma'nosi yoki yozilishi o'xshash, lekin grammatik vazifasi tubdan farq qiladigan so'z juftliklari.",
    subtitleEn:
      "Pairs learners frequently mix up in exams and speaking (affect vs effect, borrow vs lend, raise vs rise).",
    subtitleRu:
      "Пары слов с близким звучанием или переводом, требующие точного выбора.",
    helperColumnUz: "Farqi / Jufti",
    helperColumnEn: "Contrast Pair",
    helperColumnRu: "Отличие / Пара",
    itemCount: 128,
  },
  {
    id: "dependent-prepositions",
    dictionaryTitle: "Dependent Prepositions",
    cefrBand: "A1–C2",
    titleUz: "Predlogli fe'l va sifatlar (Dependent Prepositions)",
    titleEn: "Dependent Prepositions",
    titleRu: "Устойчивые предлоги с глаголами и прилагательными",
    subtitleUz:
      "IELTS va akademik yozuvda eng ko'p xato qilinadigan doimiy predlogli birikmalar.",
    subtitleEn:
      "Fixed verb, adjective, and noun + preposition partnerships that cannot be translated word-for-word.",
    subtitleRu:
      "Глаголы и прилагательные с фиксированными предлогами, требующие точного запоминания.",
    helperColumnUz: "Predlogli qolip",
    helperColumnEn: "Preposition Pattern",
    helperColumnRu: "Предложная модель",
    itemCount: 258,
  },
  {
    id: "phrasal-verbs",
    dictionaryTitle: "Essential Phrasal Verbs",
    cefrBand: "A2–C2",
    titleUz: "Frazali fe'llar (Phrasal Verbs)",
    titleEn: "Essential Phrasal Verbs",
    titleRu: "Фразовые глаголы",
    subtitleUz:
      "Jonli muloqot, filmlar va IELTS Speaking uchun eng ko'p ishlatiladigan ajraladigan va ajralmaydigan frazali fe'llar.",
    subtitleEn:
      "High-frequency separable and inseparable phrasal verbs used in natural speech and exams.",
    subtitleRu:
      "Самые важные разделяемые и неразделяемые фразовые глаголы для живой речи и экзаменов.",
    helperColumnUz: "Ajralish xususiyati",
    helperColumnEn: "Separability",
    helperColumnRu: "Разделяемость",
    itemCount: 75,
  },
  {
    id: "collocations",
    dictionaryTitle: "Natural English Collocations",
    cefrBand: "A2–C2",
    titleUz: "Tabiiy birikmalar (Collocations)",
    titleEn: "Natural English Collocations",
    titleRu: "Устойчивые словосочетания (Коллокации)",
    subtitleUz:
      "So'zlarni ona tilida so'zlashuvchilar kabi tabiiy juftlash (make a decision, heavy rain, take a break).",
    subtitleEn:
      "High-value verb+noun and adjective+noun combinations for fluent IELTS/business English.",
    subtitleRu:
      "Естественные сочетания слов для беглой речи и высоких баллов на экзаменах.",
    helperColumnUz: "Birikma turi",
    helperColumnEn: "Pattern Type",
    helperColumnRu: "Модель",
    itemCount: 117,
  },
  {
    id: "word-families",
    dictionaryTitle: "Academic & Everyday Word Families",
    cefrBand: "A2–C2",
    titleUz: "So'z oilalari (Word Families)",
    titleEn: "Word Families & Derivatives",
    titleRu: "Словообразование (Семьи слов)",
    subtitleUz:
      "Bitta o'zakdan ot, fe'l, sifat va ravish yasab so'z boyligini 4 barobar oshirish jadvali.",
    subtitleEn:
      "Expand one root word across noun, verb, adjective, and adverb forms for reading and writing fluency.",
    subtitleRu:
      "Образование существительных, глаголов, прилагательных и наречий от одного корня.",
    helperColumnUz: "O'zak shakllari",
    helperColumnEn: "Derived Forms",
    helperColumnRu: "Родственные формы",
    itemCount: 46,
  },
];

export function getReferencePackMetaById(
  id: string,
): ReferenceTablePackMeta | undefined {
  return REFERENCE_TABLE_META.find((pack) => pack.id === id);
}

let cachedPacksPromise: Promise<ReferenceTablePack[]> | null = null;

export async function loadReferenceTablePacks(): Promise<ReferenceTablePack[]> {
  if (!cachedPacksPromise) {
    cachedPacksPromise = import("@/lib/data/reference-tables-data.json").then(
      (mod) => mod.default as ReferenceTablePack[],
    );
  }
  return cachedPacksPromise;
}

export async function loadReferencePackById(
  id: string,
): Promise<ReferenceTablePack | undefined> {
  const packs = await loadReferenceTablePacks();
  return packs.find((pack) => pack.id === id);
}
