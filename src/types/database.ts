export type CefrLevelCode = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type WordSourceType = "cefr" | "essential_4000" | "user" | "gemini";
export type LearningStatus = "new" | "learning" | "reviewing" | "mastered";
export type RelationType = "synonym" | "antonym" | "word_family" | "collocation" | "related";
export type InterfaceLanguage = "uz" | "en" | "ru";
export type ReviewOrder = "due_first" | "hard_first" | "random";
export type StudySessionType = "learn" | "review" | "quiz";
export type StudySessionStatus = "in_progress" | "paused" | "completed";
export type RecommendationStatus = "pending" | "accepted" | "rejected" | "saved_for_later";

export type QuizFormat =
  | "en_to_uz"
  | "en_to_ru"
  | "translation_to_en"
  | "multiple_choice"
  | "fill_missing_word"
  | "type_english"
  | "match_definitions"
  | "context_completion";

export interface CefrLevel {
  code: CefrLevelCode;
  sort_order: number;
  name_en: string;
  name_uz: string;
  name_ru: string;
  description_en: string;
  description_uz: string;
  description_ru: string;
  target_vocabulary_size: number;
}

export interface Profile {
  id: string;
  display_name: string;
  daily_new_word_goal: number;
  interface_language: InterfaceLanguage;
  translation_languages: string[];
  default_cefr_level: CefrLevelCode;
  reminder_enabled: boolean;
  reminder_time: string;
  review_order: ReviewOrder;
  created_at: string;
  updated_at: string;
}

export interface SourceDictionary {
  id: string;
  user_id: string | null;
  source_type: WordSourceType;
  book_number: number | null;
  unit_number: number | null;
  title: string;
  cefr_level: CefrLevelCode | null;
  word_count: number;
  created_at: string;
}

export interface GrammarTopicProgress {
  topicSlug: string;
  cefrLevel: CefrLevelCode;
  completed: boolean;
  bestScorePct: number;
  attempts: number;
  lastPracticedAt: string;
}

export interface Unit {
  id: string;
  user_id: string | null;
  source_type: WordSourceType;
  book_number: number | null;
  unit_number: number | null;
  title: string;
  cefr_level: CefrLevelCode | null;
  created_at: string;
}

export interface WordSense {
  partOfSpeech: string;
  cefrLevel: CefrLevelCode;
  englishDefinition: string;
  uzbekTranslation: string;
  russianTranslation: string;
  exampleSentence?: string;
}

export interface WordAiMetadata {
  senses?: WordSense[];
  cefrConfidenceReason?: string;
  model?: string;
  analyzedAt?: string;
}

export interface WordRecord {
  id: string;
  user_id: string | null;
  is_public: boolean;
  word: string;
  normalized_word: string;
  lemma: string;
  ipa: string | null;
  part_of_speech: string;
  cefr_level: CefrLevelCode;
  cefr_confidence: number | null;
  source_type: WordSourceType;
  unit_id: string | null;
  import_batch_id: string | null;
  english_definition: string;
  uzbek_translation: string;
  russian_translation: string;
  usage_notes: string | null;
  common_mistakes: string | null;
  difficulty_explanation: string | null;
  ai_metadata: WordAiMetadata | null;
  created_at: string;
  updated_at: string;
}

export interface WordExample {
  id: string;
  word_id: string;
  user_id: string | null;
  english_sentence: string;
  uzbek_translation: string;
  russian_translation: string;
  sort_order: number;
  created_at: string;
}

export interface WordRelation {
  id: string;
  word_id: string;
  user_id: string | null;
  relation_type: RelationType;
  related_term: string;
  related_word_id: string | null;
  created_at: string;
}

export interface UserWordProgress {
  id: string;
  user_id: string;
  word_id: string;
  status: LearningStatus;
  fsrs_state: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  ease_factor: number;
  interval_days: number;
  correct_count: number;
  incorrect_count: number;
  last_reviewed_at: string | null;
  next_review_at: string | null;
  learned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  client_session_id: string;
  session_type: StudySessionType;
  cefr_filter: CefrLevelCode | null;
  target_count: number;
  completed_count: number;
  correct_count: number;
  incorrect_count: number;
  status: StudySessionStatus;
  word_ids: string[];
  current_index: number;
  started_at: string;
  ended_at: string | null;
  updated_at: string;
}

export interface ReviewLog {
  id: string;
  user_id: string;
  word_id: string;
  session_id: string | null;
  client_event_id: string;
  rating: 1 | 2 | 3 | 4;
  mode: StudySessionType;
  was_correct: boolean;
  previous_interval: number;
  new_interval: number;
  stability_after: number | null;
  difficulty_after: number | null;
  reviewed_at: string;
}

export interface QuizAnswerDetail {
  wordId: string;
  word: string;
  questionPrompt: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizResult {
  id: string;
  user_id: string;
  session_id: string | null;
  client_quiz_id: string;
  quiz_format: QuizFormat;
  total_questions: number;
  correct_answers: number;
  accuracy_pct: number;
  duration_seconds: number;
  answers_detail: QuizAnswerDetail[];
  completed_at: string;
}

export interface DailyStat {
  id: string;
  user_id: string;
  stat_date: string;
  new_words_learned: number;
  reviews_completed: number;
  quizzes_completed: number;
  correct_answers: number;
  incorrect_answers: number;
  study_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface AiRecommendation {
  id: string;
  user_id: string;
  suggested_word: string;
  normalized_word: string;
  cefr_level: CefrLevelCode;
  part_of_speech: string;
  uzbek_translation: string;
  russian_translation: string;
  short_definition: string;
  reason: string;
  related_known_words: string[];
  status: RecommendationStatus;
  accepted_word_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ImportBatch {
  id: string;
  user_id: string;
  file_name: string;
  source_type: WordSourceType;
  total_rows: number;
  inserted_rows: number;
  skipped_duplicates: number;
  error_rows: number;
  status: "processing" | "completed" | "failed";
  error_summary: Array<{ row: number; word?: string; reason: string }>;
  created_at: string;
}

export interface WordBundle extends WordRecord {
  examples: WordExample[];
  relations: WordRelation[];
  progress: UserWordProgress | null;
  unit?: Unit | null;
}

export interface DashboardSummary {
  profile: Profile;
  totalWords: number;
  learnedWords: number;
  learningWords: number;
  dueReviewCount: number;
  streakDays: number;
  todayNewWords: number;
  todayReviews: number;
  dailyTarget: number;
  weeklyActivity: Array<{
    date: string;
    label: string;
    newWords: number;
    reviews: number;
  }>;
  cefrProgress: Array<{
    level: CefrLevelCode;
    total: number;
    learned: number;
    mastered: number;
  }>;
  recentLogs: Array<{
    id: string;
    wordId: string;
    word: string;
    rating: number;
    mode: StudySessionType;
    wasCorrect: boolean;
    reviewedAt: string;
  }>;
  weakWords: WordBundle[];
}
