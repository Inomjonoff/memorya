import type { CefrLevelCode } from "@/types/database";

export interface StarterWordSeed {
  word: string;
  lemma: string;
  ipa: string;
  part_of_speech: string;
  cefr_level: CefrLevelCode;
  cefr_confidence: number;
  english_definition: string;
  uzbek_translation: string;
  russian_translation: string;
  usage_notes: string;
  common_mistakes: string;
  difficulty_explanation: string;
  examples: Array<{
    english_sentence: string;
    uzbek_translation: string;
    russian_translation: string;
  }>;
  synonyms: string[];
  collocations: string[];
}

// Curated original open-source CEFR sample entries (A1-C2) for optional starter import.
export const OPEN_CEFR_STARTER_WORDS: StarterWordSeed[] = [
  {
    word: "routine",
    lemma: "routine",
    ipa: "/ruːˈtiːn/",
    part_of_speech: "noun",
    cefr_level: "A1",
    cefr_confidence: 0.96,
    english_definition: "A regular sequence of actions followed every day.",
    uzbek_translation: "kundalik tartib, odatiy rejim",
    russian_translation: "распорядок дня, рутина",
    usage_notes: "Often used with 'daily' or 'morning' in everyday conversation.",
    common_mistakes: "Do not confuse with 'road' or 'route' (/ruːt/).",
    difficulty_explanation: "A1 foundational noun with clear daily-life context.",
    examples: [
      {
        english_sentence: "My morning routine includes twenty minutes of reading.",
        uzbek_translation: "Mening ertalabki tartibim yigirma daqiqa o'qishni o'z ichiga oladi.",
        russian_translation: "Мой утренний распорядок включает двадцать минут чтения.",
      },
    ],
    synonyms: ["habit", "schedule"],
    collocations: ["daily routine", "break the routine"],
  },
  {
    word: "borrow",
    lemma: "borrow",
    ipa: "/ˈbɒr.oʊ/",
    part_of_speech: "verb",
    cefr_level: "A2",
    cefr_confidence: 0.95,
    english_definition: "To take and use something from someone with the intention of returning it.",
    uzbek_translation: "qarzga olmoq, vaqtincha olmoq",
    russian_translation: "брать взаймы, одалживать (у кого-то)",
    usage_notes: "Use 'borrow from someone', never 'borrow to someone'.",
    common_mistakes: "Learners often confuse 'borrow' (receive temporarily) with 'lend' (give temporarily).",
    difficulty_explanation: "A2 core verb with a high-frequency directionality trap.",
    examples: [
      {
        english_sentence: "May I borrow your dictionary for the afternoon?",
        uzbek_translation: "Tushdan keyin lug'atingizni vaqtincha olsam bo'ladimi?",
        russian_translation: "Можно мне взять твой словарь на вторую половину дня?",
      },
    ],
    synonyms: ["take on loan"],
    collocations: ["borrow money", "borrow a book"],
  },
  {
    word: "consistent",
    lemma: "consistent",
    ipa: "/kənˈsɪs.tənt/",
    part_of_speech: "adjective",
    cefr_level: "B1",
    cefr_confidence: 0.93,
    english_definition: "Acting or done in the same reliable way over time.",
    uzbek_translation: "izchil, barqaror, doimiy",
    russian_translation: "последовательный, стабильный",
    usage_notes: "Commonly paired with 'with' when comparing facts or behavior.",
    common_mistakes: "Avoid spelling it 'consistant' with an 'a'.",
    difficulty_explanation: "B1 academic and habit-building adjective.",
    examples: [
      {
        english_sentence: "Consistent daily practice matters more than cramming once a week.",
        uzbek_translation: "Haftada bir marta shoshilib o'qishdan ko'ra har kungi izchil mashq muhimroq.",
        russian_translation: "Регулярная ежедневная практика важнее зубрёжки раз в неделю.",
      },
    ],
    synonyms: ["steady", "reliable"],
    collocations: ["consistent effort", "consistent with"],
  },
  {
    word: "resilient",
    lemma: "resilient",
    ipa: "/rɪˈzɪl.jənt/",
    part_of_speech: "adjective",
    cefr_level: "B2",
    cefr_confidence: 0.91,
    english_definition: "Able to recover quickly and adapt effectively after difficulty or setbacks.",
    uzbek_translation: "bardoshli, matonatli, tez tiklanuvchi",
    russian_translation: "стойкий, жизнестойкий, упругий",
    usage_notes: "Applies to people, economies, ecosystems, and software systems.",
    common_mistakes: "Remember the single 'l' and '-ient' ending.",
    difficulty_explanation: "B2 abstract descriptive adjective common in essays and news.",
    examples: [
      {
        english_sentence: "Resilient learners treat mistakes as diagnostic feedback rather than failure.",
        uzbek_translation: "Matonatli o'rganuvchilar xatolarni mag'lubiyat emas, foydali signal deb biladi.",
        russian_translation: "Стойкие ученики воспринимают ошибки как обратную связь, а не поражение.",
      },
    ],
    synonyms: ["adaptable", "tough", "hardy"],
    collocations: ["resilient mindset", "economically resilient"],
  },
  {
    word: "articulate",
    lemma: "articulate",
    ipa: "/ɑːrˈtɪk.jə.lət/",
    part_of_speech: "adjective",
    cefr_level: "C1",
    cefr_confidence: 0.89,
    english_definition: "Able to express complex ideas fluently, clearly, and persuasively.",
    uzbek_translation: "fikrini aniq va ravon ifodalovchi",
    russian_translation: "красноречивый, чётко формулирующий мысли",
    usage_notes: "Pronounced /-lət/ as an adjective and /-leɪt/ as a verb.",
    common_mistakes: "Stress falls on the second syllable: ar-TIC-u-late.",
    difficulty_explanation: "C1 dual-POS word whose pronunciation shifts between adjective and verb.",
    examples: [
      {
        english_sentence: "She gave an articulate summary of the research findings.",
        uzbek_translation: "U tadqiqot natijalarining aniq va ravon xulosasini taqdim etdi.",
        russian_translation: "Она представила чёткое и убедительное резюме результатов исследования.",
      },
    ],
    synonyms: ["eloquent", "fluent", "lucid"],
    collocations: ["articulate speaker", "articulate a vision"],
  },
  {
    word: "ubiquitous",
    lemma: "ubiquitous",
    ipa: "/juːˈbɪk.wɪ.təs/",
    part_of_speech: "adjective",
    cefr_level: "C2",
    cefr_confidence: 0.94,
    english_definition: "Seeming to be present everywhere at the same time.",
    uzbek_translation: "hamma joyda mavjud, keng tarqalgan",
    russian_translation: "вездесущий, встречающийся повсеместно",
    usage_notes: "Formal register; starts with a /j/ consonant sound, so use 'a ubiquitous', not 'an ubiquitous'.",
    common_mistakes: "Using 'an' before 'ubiquitous' because of the letter 'u'.",
    difficulty_explanation: "C2 formal academic adjective with a deceptive indefinite-article rule.",
    examples: [
      {
        english_sentence: "Smartphones have become ubiquitous tools for language study.",
        uzbek_translation: "Smartfonlar til o'rganish uchun hamma joyda uchraydigan vositaga aylandi.",
        russian_translation: "Смартфоны стали повсеместным инструментом для изучения языков.",
      },
    ],
    synonyms: ["omnipresent", "pervasive"],
    collocations: ["become ubiquitous", "ubiquitous presence"],
  },
];
