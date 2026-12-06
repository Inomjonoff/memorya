import { z } from "zod";

export const cefrLevelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
export const wordSourceSchema = z.enum(["cefr", "essential_4000", "user", "gemini"]);
export const learningStatusSchema = z.enum(["new", "learning", "reviewing", "mastered"]);
export const interfaceLanguageSchema = z.enum(["uz", "en", "ru"]);
export const reviewOrderSchema = z.enum(["due_first", "hard_first", "random"]);

export const quizFormatSchema = z.enum([
  "en_to_uz",
  "en_to_ru",
  "translation_to_en",
  "multiple_choice",
  "fill_missing_word",
  "type_english",
  "match_definitions",
  "context_completion",
]);

export const wordExampleInputSchema = z.object({
  english_sentence: z.string().trim().min(3).max(500),
  uzbek_translation: z.string().trim().max(500).default(""),
  russian_translation: z.string().trim().max(500).default(""),
});

export const wordRelationInputSchema = z.object({
  relation_type: z.enum(["synonym", "antonym", "word_family", "collocation", "related"]),
  related_term: z.string().trim().min(1).max(120),
});

export const wordInputSchema = z.object({
  word: z.string().trim().min(1).max(120),
  lemma: z.string().trim().min(1).max(120).optional(),
  ipa: z.string().trim().max(120).nullable().optional(),
  part_of_speech: z.string().trim().min(1).max(60).default("noun"),
  cefr_level: cefrLevelSchema.default("B1"),
  cefr_confidence: z.number().min(0).max(1).nullable().optional(),
  source_type: wordSourceSchema.default("user"),
  unit_id: z.string().uuid().nullable().optional(),
  book_number: z.number().int().min(1).max(12).nullable().optional(),
  unit_number: z.number().int().min(1).max(100).nullable().optional(),
  unit_title: z.string().trim().max(160).nullable().optional(),
  english_definition: z.string().trim().min(2).max(1000),
  uzbek_translation: z.string().trim().min(1).max(400),
  russian_translation: z.string().trim().min(1).max(400),
  usage_notes: z.string().trim().max(1500).nullable().optional(),
  common_mistakes: z.string().trim().max(1500).nullable().optional(),
  difficulty_explanation: z.string().trim().max(1500).nullable().optional(),
  ai_metadata: z
    .object({
      senses: z
        .array(
          z.object({
            partOfSpeech: z.string().trim().min(1).max(60),
            cefrLevel: cefrLevelSchema,
            englishDefinition: z.string().trim().min(2).max(600),
            uzbekTranslation: z.string().trim().min(1).max(300),
            russianTranslation: z.string().trim().min(1).max(300),
            exampleSentence: z.string().trim().max(400).optional(),
          }),
        )
        .optional(),
      cefrConfidenceReason: z.string().trim().max(500).optional(),
      model: z.string().trim().max(100).optional(),
      analyzedAt: z.string().trim().max(60).optional(),
    })
    .nullable()
    .optional(),
  examples: z.array(wordExampleInputSchema).max(10).default([]),
  relations: z.array(wordRelationInputSchema).max(40).default([]),
});

export const wordUpdateSchema = wordInputSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one field must be provided for update." },
);

export const analyzeWordRequestSchema = z.object({
  term: z
    .string()
    .trim()
    .min(1, "Enter an English word or phrase.")
    .max(100, "Entry must be 100 characters or fewer.")
    .regex(/^[\p{L}\p{N}\s'’\-.,!?/]+$/u, "Contains unsupported control characters."),
});

export const geminiWordExampleSchema = z.object({
  englishSentence: z.string().trim().min(3).max(400),
  uzbekTranslation: z.string().trim().min(2).max(400),
  russianTranslation: z.string().trim().min(2).max(400),
});

export const geminiWordSenseSchema = z.object({
  partOfSpeech: z.string().trim().min(1).max(60),
  cefrLevel: cefrLevelSchema,
  englishDefinition: z.string().trim().min(2).max(500),
  uzbekTranslation: z.string().trim().min(1).max(300),
  russianTranslation: z.string().trim().min(1).max(300),
  exampleSentence: z.string().trim().max(400).optional(),
});

export const geminiWordAnalysisSchema = z.object({
  originalWord: z.string().trim().min(1).max(120),
  normalizedWord: z.string().trim().min(1).max(120),
  lemma: z.string().trim().min(1).max(120),
  ipa: z.string().trim().max(120),
  partOfSpeech: z.string().trim().min(1).max(60),
  cefrLevel: cefrLevelSchema,
  cefrConfidence: z.number().min(0).max(1),
  cefrConfidenceReason: z.string().trim().min(5).max(500),
  englishDefinition: z.string().trim().min(3).max(800),
  uzbekTranslation: z.string().trim().min(1).max(300),
  russianTranslation: z.string().trim().min(1).max(300),
  examples: z.array(geminiWordExampleSchema).min(3).max(3),
  wordFamily: z.array(z.string().trim().min(1).max(80)).max(12),
  synonyms: z.array(z.string().trim().min(1).max(80)).max(10),
  antonyms: z.array(z.string().trim().min(1).max(80)).max(10),
  commonCollocations: z.array(z.string().trim().min(1).max(100)).max(10),
  relatedVocabulary: z.array(z.string().trim().min(1).max(80)).max(10),
  commonMistakes: z.string().trim().min(3).max(1000),
  usageNotes: z.string().trim().min(3).max(1000),
  difficultyExplanation: z.string().trim().min(3).max(1000),
  additionalSenses: z.array(geminiWordSenseSchema).max(4),
});

export type GeminiWordAnalysis = z.infer<typeof geminiWordAnalysisSchema>;

export const geminiRecommendationItemSchema = z.object({
  suggestedWord: z.string().trim().min(1).max(100),
  partOfSpeech: z.string().trim().min(1).max(50),
  cefrLevel: cefrLevelSchema,
  uzbekTranslation: z.string().trim().min(1).max(300),
  russianTranslation: z.string().trim().min(1).max(300),
  shortDefinition: z.string().trim().min(3).max(500),
  reason: z.string().trim().min(5).max(500),
  relatedKnownWords: z.array(z.string().trim().min(1).max(80)).min(1).max(6),
});

export const geminiRecommendationsResponseSchema = z.object({
  recommendations: z.array(geminiRecommendationItemSchema).min(1).max(12),
});

export const recommendationActionSchema = z.object({
  action: z.enum(["accept", "reject", "save_for_later"]),
});

export const reviewRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const reviewSubmissionSchema = z.object({
  wordId: z.string().uuid(),
  rating: reviewRatingSchema,
  mode: z.enum(["learn", "review", "quiz"]).default("review"),
  sessionId: z.string().uuid().nullable().optional(),
  clientEventId: z.string().uuid(),
  reviewedAt: z.string().datetime().optional(),
  studyMinutesDelta: z.number().int().min(0).max(60).optional(),
});

export const sessionUpsertSchema = z.object({
  clientSessionId: z.string().uuid(),
  sessionType: z.enum(["learn", "review", "quiz"]),
  cefrFilter: cefrLevelSchema.nullable().optional(),
  targetCount: z.number().int().min(1).max(250).default(50),
  completedCount: z.number().int().min(0).max(500).default(0),
  correctCount: z.number().int().min(0).max(500).default(0),
  incorrectCount: z.number().int().min(0).max(500).default(0),
  status: z.enum(["in_progress", "paused", "completed"]).default("in_progress"),
  wordIds: z.array(z.string().uuid()).max(250).default([]),
  currentIndex: z.number().int().min(0).max(500).default(0),
});

export const quizAnswerDetailSchema = z.object({
  wordId: z.string().uuid(),
  word: z.string().trim().min(1),
  questionPrompt: z.string().trim().min(1),
  userAnswer: z.string().trim().max(400),
  correctAnswer: z.string().trim().min(1),
  isCorrect: z.boolean(),
  explanation: z.string().trim().max(600),
});

export const quizSubmissionSchema = z.object({
  clientQuizId: z.string().uuid(),
  quizFormat: quizFormatSchema,
  durationSeconds: z.number().int().min(0).max(7200).default(0),
  answers: z.array(quizAnswerDetailSchema).min(1).max(50),
  completedAt: z.string().datetime().optional(),
});

export const profileUpdateSchema = z.object({
  display_name: z.string().trim().max(100).optional(),
  daily_new_word_goal: z.number().int().min(5).max(250).optional(),
  interface_language: interfaceLanguageSchema.optional(),
  translation_languages: z
    .array(z.enum(["uz", "ru"]))
    .min(1)
    .max(2)
    .optional(),
  default_cefr_level: cefrLevelSchema.optional(),
  reminder_enabled: z.boolean().optional(),
  reminder_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time format (HH:MM)")
    .optional(),
  review_order: reviewOrderSchema.optional(),
});

export const csvWordRowSchema = z.object({
  word: z.string().trim().min(1).max(120),
  part_of_speech: z.string().trim().min(1).max(60).default("noun"),
  cefr_level: cefrLevelSchema.default("B1"),
  english_definition: z.string().trim().min(2).max(1000),
  uzbek_translation: z.string().trim().min(1).max(400),
  russian_translation: z.string().trim().min(1).max(400),
  ipa: z.string().trim().max(120).optional().default(""),
  example_en: z.string().trim().max(500).optional().default(""),
  example_uz: z.string().trim().max(500).optional().default(""),
  example_ru: z.string().trim().max(500).optional().default(""),
  source_type: wordSourceSchema.default("cefr"),
  book_number: z.number().int().min(1).max(12).nullable().optional(),
  unit_number: z.number().int().min(1).max(100).nullable().optional(),
  unit_title: z.string().trim().max(160).optional().default(""),
});

export const grammarAttemptSchema = z.object({
  topicSlug: z.string().trim().min(2).max(100),
  cefrLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  correctCount: z.number().int().min(0).max(100),
  totalCount: z.number().int().min(1).max(100),
});

export const syncGrammarAttemptSchema = grammarAttemptSchema.extend({
  clientEventId: z.string().min(8).max(120),
});

export const syncBatchSchema = z.object({
  reviews: z.array(reviewSubmissionSchema).max(200).default([]),
  quizzes: z.array(quizSubmissionSchema).max(50).default([]),
  sessions: z.array(sessionUpsertSchema).max(50).default([]),
  grammarAttempts: z.array(syncGrammarAttemptSchema).max(50).default([]),
});

export const ttsAccentSchema = z.enum(["us", "gb"]);
export const ttsRateSchema = z.enum(["normal", "slow"]);
export const ttsEngineSchema = z.enum(["auto", "gemini", "edge", "dictionary"]);

export const ttsRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Enter text to pronounce.")
    .max(300, "Text must be 300 characters or fewer.")
    .regex(/^[\p{L}\p{N}\s'’\-.,!?:;()"“”/]+$/u, "Unsupported characters in text."),
  accent: ttsAccentSchema.default("us"),
  rate: ttsRateSchema.default("normal"),
  engine: ttsEngineSchema.default("auto"),
});

export type TtsAccent = z.infer<typeof ttsAccentSchema>;
export type TtsRate = z.infer<typeof ttsRateSchema>;
export type TtsEngine = z.infer<typeof ttsEngineSchema>;
export type TtsRequest = z.infer<typeof ttsRequestSchema>;

export const aiBatchEntrySchema = z.object({
  word: z.string().trim().min(1).max(120),
  lemma: z.string().trim().min(1).max(120),
  ipa: z.string().trim().max(120).default(""),
  partOfSpeech: z.string().trim().min(1).max(60),
  cefrLevel: cefrLevelSchema,
  englishDefinition: z.string().trim().min(2).max(600),
  uzbekTranslation: z.string().trim().min(1).max(300),
  russianTranslation: z.string().trim().min(1).max(300),
  exampleSentence: z.string().trim().max(400).default(""),
  exampleUzbek: z.string().trim().max(400).default(""),
  exampleRussian: z.string().trim().max(400).default(""),
});

export type AiBatchEntry = z.infer<typeof aiBatchEntrySchema>;

export const geminiBatchWordsSchema = z.object({
  entries: z.array(aiBatchEntrySchema).min(1).max(50),
});

export const aiBatchModeSchema = z.enum(["prompt", "movie_words"]);

export const aiBatchRequestSchema = z.object({
  mode: aiBatchModeSchema,
  input: z
    .string()
    .trim()
    .min(2, "Enter a prompt or at least one English word.")
    .max(4000, "Input must be 4000 characters or fewer."),
  requestedCount: z.number().int().min(1).max(50).optional(),
  autoSave: z.boolean().default(true),
  unitId: z.string().uuid().nullable().optional(),
  unitTitle: z.string().trim().max(160).nullable().optional(),
  excludeWords: z.array(z.string().trim().max(120)).max(500).default([]),
});

export const vocabularyBatchSaveSchema = z.object({
  entries: z.array(aiBatchEntrySchema).min(1).max(120),
  sourceType: wordSourceSchema.default("gemini"),
  unitId: z.string().uuid().nullable().optional(),
  unitTitle: z.string().trim().max(160).nullable().optional(),
});

export const sourceDictionaryCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Dictionary title must be at least 2 characters.")
    .max(120, "Dictionary title must be 120 characters or fewer."),
  sourceType: wordSourceSchema.default("user"),
  cefrLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).nullable().optional(),
});

export const referencePackImportSchema = z.object({
  packId: z.string().trim().min(2).max(80),
});
