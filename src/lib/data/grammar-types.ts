import type { CefrLevelCode, InterfaceLanguage } from "@/types/database";

export interface GrammarExample {
  en: string;
  uz: string;
  ru: string;
  highlight?: string;
}

export interface GrammarMistake {
  wrong: string;
  right: string;
  reasonUz: string;
  reasonEn: string;
  reasonRu: string;
}

export interface GrammarQuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanationUz: string;
  explanationEn: string;
  explanationRu: string;
}

export interface GrammarLesson {
  slug: string;
  cefrLevel: CefrLevelCode;
  moduleOrder: number;
  partNumber: number;
  partTitleUz: string;
  partTitleEn: string;
  partTitleRu: string;
  titleUz: string;
  titleEn: string;
  titleRu: string;
  summaryUz: string;
  summaryEn: string;
  summaryRu: string;
  formula: string;
  explanationUz: string;
  explanationEn: string;
  explanationRu: string;
  examples: GrammarExample[];
  commonMistakes: GrammarMistake[];
  quizQuestions: GrammarQuizQuestion[];
  sourceAttribution: string;
}

export interface GrammarLessonSummary {
  slug: string;
  cefrLevel: CefrLevelCode;
  moduleOrder: number;
  partNumber: number;
  partTitleUz: string;
  partTitleEn: string;
  partTitleRu: string;
  titleUz: string;
  titleEn: string;
  titleRu: string;
  summaryUz: string;
  summaryEn: string;
  summaryRu: string;
  formula: string;
  quizCount: number;
}

export const CEFR_GRAMMAR_LEVELS: CefrLevelCode[] = [
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
];

export const CEFR_LEVEL_GOALS: Record<
  CefrLevelCode,
  Record<InterfaceLanguage, { badge: string; goal: string }>
> = {
  A1: {
    uz: {
      badge: "Boshlang'ich poydevor",
      goal: "Kunlik gaplar, hozirgi va oddiy o'tgan zamon, artikl va modal 'can'.",
    },
    en: {
      badge: "Breakthrough Foundation",
      goal: "Core word order, Present/Past Simple, articles, and basic ability.",
    },
    ru: {
      badge: "Базовый фундамент",
      goal: "Порядок слов, простые времена, базовые артикли и модальность can.",
    },
  },
  A2: {
    uz: {
      badge: "Kundalik muloqot",
      goal: "Sanaladigan/sanalmaydigan otlar, kelajak shakllari, sifat darajalari va Present Perfect.",
    },
    en: {
      badge: "Elementary Fluency",
      goal: "Countable/uncountable quantifiers, future forms, comparatives, and Present Perfect.",
    },
    ru: {
      badge: "Повседневное общение",
      goal: "Исчисляемые/неисчисляемые, формы будущего времени, степени сравнения и Present Perfect.",
    },
  },
  B1: {
    uz: {
      badge: "Mustaqil foydalanuvchi",
      goal: "Shart gaplar (0/1/2), majhul nisbat, o'zlashtirma gap va aniqlovchi ergash gaplar.",
    },
    en: {
      badge: "Threshold Independence",
      goal: "Conditionals (0/1/2), core passive voice, reported speech, and relative clauses.",
    },
    ru: {
      badge: "Пороговый уровень",
      goal: "Условные предложения (0/1/2), пассивный залог, косвенная речь и придаточные.",
    },
  },
  B2: {
    uz: {
      badge: "Erkin muloqot va IELTS",
      goal: "Hikoya zamonlari, 3-/aralash shart gaplar, causative va modal taxminlar.",
    },
    en: {
      badge: "Upper-Intermediate Mastery",
      goal: "Narrative aspect, 3rd & mixed conditionals, causatives, and past modal deduction.",
    },
    ru: {
      badge: "Уверенный уровень (B2)",
      goal: "Нарративные времена, 3-й и смешанный типы условных, каузатив и модальные догадки.",
    },
  },
  C1: {
    uz: {
      badge: "Akademik va professional",
      goal: "Inversiya, cleft gaplar, sifatdosh oborotlari va rasmiy subjunctive.",
    },
    en: {
      badge: "Effective Operational C1",
      goal: "Negative inversion, cleft emphasis, participle clauses, and mandative subjunctive.",
    },
    ru: {
      badge: "Продвинутый академический C1",
      goal: "Инверсия, клефт-конструкции, причастные обороты и официальный subjunctive.",
    },
  },
  C2: {
    uz: {
      badge: "Oliy mahorat (Mastery)",
      goal: "Retorik inversiya, ellips, nominalizatsiya va murakkab stilistik bog'lovchilar.",
    },
    en: {
      badge: "Mastery & Nuance C2",
      goal: "Rhetorical fronting, substitution/ellipsis, nominalisation, and formal subordination.",
    },
    ru: {
      badge: "Свободное владение C2",
      goal: "Риторическое выдвижение, эллипсис, номинализация и сложные союзы.",
    },
  },
};
