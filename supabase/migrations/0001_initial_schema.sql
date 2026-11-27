-- MEMORYA Initial Schema Migration
-- Normalized vocabulary, spaced repetition, study analytics, and strict Row Level Security

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. Reference Table: CEFR Levels
-- =============================================================================
CREATE TABLE public.cefr_levels (
  code TEXT PRIMARY KEY CHECK (code IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  sort_order SMALLINT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_uz TEXT NOT NULL,
  name_ru TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_uz TEXT NOT NULL,
  description_ru TEXT NOT NULL,
  target_vocabulary_size INTEGER NOT NULL CHECK (target_vocabulary_size > 0)
);

-- =============================================================================
-- 2. User Profiles (1:1 with auth.users)
-- =============================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  daily_new_word_goal INTEGER NOT NULL DEFAULT 50 CHECK (daily_new_word_goal BETWEEN 5 AND 250),
  interface_language TEXT NOT NULL DEFAULT 'uz' CHECK (interface_language IN ('uz', 'en', 'ru')),
  translation_languages TEXT[] NOT NULL DEFAULT ARRAY['uz', 'ru'],
  default_cefr_level TEXT NOT NULL DEFAULT 'B1' REFERENCES public.cefr_levels(code),
  reminder_enabled BOOLEAN NOT NULL DEFAULT false,
  reminder_time TEXT NOT NULL DEFAULT '20:00' CHECK (reminder_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  review_order TEXT NOT NULL DEFAULT 'due_first' CHECK (review_order IN ('due_first', 'hard_first', 'random')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- 3. Curriculum / Book Units
-- =============================================================================
CREATE TABLE public.units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('cefr', 'essential_4000', 'user', 'gemini')),
  book_number INTEGER NULL CHECK (book_number IS NULL OR book_number BETWEEN 1 AND 12),
  unit_number INTEGER NULL CHECK (unit_number IS NULL OR unit_number > 0),
  title TEXT NOT NULL,
  cefr_level TEXT NULL REFERENCES public.cefr_levels(code),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_units_user_source ON public.units (user_id, source_type, book_number, unit_number);

-- =============================================================================
-- 4. CSV Import Batches
-- =============================================================================
CREATE TABLE public.import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('cefr', 'essential_4000', 'user', 'gemini')),
  total_rows INTEGER NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  inserted_rows INTEGER NOT NULL DEFAULT 0 CHECK (inserted_rows >= 0),
  skipped_duplicates INTEGER NOT NULL DEFAULT 0 CHECK (skipped_duplicates >= 0),
  error_rows INTEGER NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('processing', 'completed', 'failed')),
  error_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_import_batches_user_created ON public.import_batches (user_id, created_at DESC);

-- =============================================================================
-- 5. Vocabulary Words (Separated from user learning progress)
-- =============================================================================
CREATE TABLE public.words (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_public BOOLEAN NOT NULL DEFAULT false,
  word TEXT NOT NULL,
  normalized_word TEXT NOT NULL,
  lemma TEXT NOT NULL,
  ipa TEXT NULL,
  part_of_speech TEXT NOT NULL DEFAULT 'noun',
  cefr_level TEXT NOT NULL REFERENCES public.cefr_levels(code),
  cefr_confidence NUMERIC(3, 2) NULL CHECK (cefr_confidence IS NULL OR (cefr_confidence >= 0 AND cefr_confidence <= 1)),
  source_type TEXT NOT NULL CHECK (source_type IN ('cefr', 'essential_4000', 'user', 'gemini')),
  unit_id UUID NULL REFERENCES public.units(id) ON DELETE SET NULL,
  import_batch_id UUID NULL REFERENCES public.import_batches(id) ON DELETE SET NULL,
  english_definition TEXT NOT NULL,
  uzbek_translation TEXT NOT NULL,
  russian_translation TEXT NOT NULL,
  usage_notes TEXT NULL,
  common_mistakes TEXT NULL,
  difficulty_explanation TEXT NULL,
  ai_metadata JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT words_public_or_owned CHECK (
    (is_public = true AND user_id IS NULL) OR (user_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX idx_words_user_unique
  ON public.words (user_id, normalized_word, part_of_speech)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX idx_words_public_unique
  ON public.words (normalized_word, part_of_speech)
  WHERE user_id IS NULL;

CREATE INDEX idx_words_user_cefr_source ON public.words (user_id, cefr_level, source_type);
CREATE INDEX idx_words_normalized ON public.words (normalized_word);
CREATE INDEX idx_words_unit ON public.words (unit_id) WHERE unit_id IS NOT NULL;

-- =============================================================================
-- 6. Word Example Sentences
-- =============================================================================
CREATE TABLE public.word_examples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  word_id UUID NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  english_sentence TEXT NOT NULL,
  uzbek_translation TEXT NOT NULL DEFAULT '',
  russian_translation TEXT NOT NULL DEFAULT '',
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_word_examples_word ON public.word_examples (word_id, sort_order);

-- =============================================================================
-- 7. Word Relations (Synonyms, Antonyms, Word Family, Collocations, Related)
-- =============================================================================
CREATE TABLE public.word_relations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  word_id UUID NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK (
    relation_type IN ('synonym', 'antonym', 'word_family', 'collocation', 'related')
  ),
  related_term TEXT NOT NULL,
  related_word_id UUID NULL REFERENCES public.words(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (word_id, relation_type, related_term)
);

CREATE INDEX idx_word_relations_word ON public.word_relations (word_id, relation_type);

-- =============================================================================
-- 8. User Word Progress (FSRS Spaced Repetition State)
-- =============================================================================
CREATE TABLE public.user_word_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  word_id UUID NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'learning', 'reviewing', 'mastered')),
  fsrs_state SMALLINT NOT NULL DEFAULT 0 CHECK (fsrs_state IN (0, 1, 2, 3)),
  stability DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (stability >= 0),
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (difficulty >= 0),
  elapsed_days INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_days >= 0),
  scheduled_days INTEGER NOT NULL DEFAULT 0 CHECK (scheduled_days >= 0),
  learning_steps INTEGER NOT NULL DEFAULT 0 CHECK (learning_steps >= 0),
  reps INTEGER NOT NULL DEFAULT 0 CHECK (reps >= 0),
  lapses INTEGER NOT NULL DEFAULT 0 CHECK (lapses >= 0),
  ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5 CHECK (ease_factor >= 1.3),
  interval_days INTEGER NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  incorrect_count INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
  last_reviewed_at TIMESTAMPTZ NULL,
  next_review_at TIMESTAMPTZ NULL,
  learned_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, word_id)
);

CREATE INDEX idx_progress_user_due ON public.user_word_progress (user_id, next_review_at)
  WHERE next_review_at IS NOT NULL;
CREATE INDEX idx_progress_user_status ON public.user_word_progress (user_id, status);
CREATE INDEX idx_progress_user_weak ON public.user_word_progress (user_id, lapses DESC, incorrect_count DESC);

-- =============================================================================
-- 9. Study Sessions (Pause / Resume & Offline Idempotency)
-- =============================================================================
CREATE TABLE public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_session_id UUID NOT NULL DEFAULT gen_random_uuid(),
  session_type TEXT NOT NULL CHECK (session_type IN ('learn', 'review', 'quiz')),
  cefr_filter TEXT NULL REFERENCES public.cefr_levels(code),
  target_count INTEGER NOT NULL DEFAULT 50 CHECK (target_count > 0),
  completed_count INTEGER NOT NULL DEFAULT 0 CHECK (completed_count >= 0),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  incorrect_count INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'paused', 'completed')),
  word_ids UUID[] NOT NULL DEFAULT '{}',
  current_index INTEGER NOT NULL DEFAULT 0 CHECK (current_index >= 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_session_id)
);

CREATE INDEX idx_study_sessions_user_active ON public.study_sessions (user_id, session_type, status, started_at DESC);

-- =============================================================================
-- 10. Review Logs (Audit & Analytics History)
-- =============================================================================
CREATE TABLE public.review_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  word_id UUID NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  session_id UUID NULL REFERENCES public.study_sessions(id) ON DELETE SET NULL,
  client_event_id UUID NOT NULL DEFAULT gen_random_uuid(),
  rating SMALLINT NOT NULL CHECK (rating IN (1, 2, 3, 4)),
  mode TEXT NOT NULL DEFAULT 'review' CHECK (mode IN ('learn', 'review', 'quiz')),
  was_correct BOOLEAN NOT NULL,
  previous_interval INTEGER NOT NULL DEFAULT 0 CHECK (previous_interval >= 0),
  new_interval INTEGER NOT NULL DEFAULT 0 CHECK (new_interval >= 0),
  stability_after DOUBLE PRECISION NULL,
  difficulty_after DOUBLE PRECISION NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_event_id)
);

CREATE INDEX idx_review_logs_user_date ON public.review_logs (user_id, reviewed_at DESC);
CREATE INDEX idx_review_logs_word ON public.review_logs (word_id, reviewed_at DESC);

-- =============================================================================
-- 11. Quiz Results
-- =============================================================================
CREATE TABLE public.quiz_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NULL REFERENCES public.study_sessions(id) ON DELETE SET NULL,
  client_quiz_id UUID NOT NULL DEFAULT gen_random_uuid(),
  quiz_format TEXT NOT NULL CHECK (
    quiz_format IN (
      'en_to_uz',
      'en_to_ru',
      'translation_to_en',
      'multiple_choice',
      'fill_missing_word',
      'type_english',
      'match_definitions',
      'context_completion'
    )
  ),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  correct_answers INTEGER NOT NULL CHECK (correct_answers >= 0),
  accuracy_pct NUMERIC(5, 2) NOT NULL CHECK (accuracy_pct >= 0 AND accuracy_pct <= 100),
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  answers_detail JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_quiz_id)
);

CREATE INDEX idx_quiz_results_user_date ON public.quiz_results (user_id, completed_at DESC);

-- =============================================================================
-- 12. Daily Stats (Aggregated Learning Activity & Streaks)
-- =============================================================================
CREATE TABLE public.daily_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stat_date DATE NOT NULL,
  new_words_learned INTEGER NOT NULL DEFAULT 0 CHECK (new_words_learned >= 0),
  reviews_completed INTEGER NOT NULL DEFAULT 0 CHECK (reviews_completed >= 0),
  quizzes_completed INTEGER NOT NULL DEFAULT 0 CHECK (quizzes_completed >= 0),
  correct_answers INTEGER NOT NULL DEFAULT 0 CHECK (correct_answers >= 0),
  incorrect_answers INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_answers >= 0),
  study_minutes INTEGER NOT NULL DEFAULT 0 CHECK (study_minutes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, stat_date)
);

CREATE INDEX idx_daily_stats_user_date ON public.daily_stats (user_id, stat_date DESC);

-- =============================================================================
-- 13. AI Recommendations
-- =============================================================================
CREATE TABLE public.ai_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  suggested_word TEXT NOT NULL,
  normalized_word TEXT NOT NULL,
  cefr_level TEXT NOT NULL REFERENCES public.cefr_levels(code),
  part_of_speech TEXT NOT NULL DEFAULT 'noun',
  uzbek_translation TEXT NOT NULL,
  russian_translation TEXT NOT NULL,
  short_definition TEXT NOT NULL,
  reason TEXT NOT NULL,
  related_known_words TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'saved_for_later')),
  accepted_word_id UUID NULL REFERENCES public.words(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, normalized_word)
);

CREATE INDEX idx_ai_recommendations_user_status ON public.ai_recommendations (user_id, status, created_at DESC);

-- =============================================================================
-- Triggers: updated_at and profile provisioning
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_words_updated_at
  BEFORE UPDATE ON public.words
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_progress_updated_at
  BEFORE UPDATE ON public.user_word_progress
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_study_sessions_updated_at
  BEFORE UPDATE ON public.study_sessions
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_daily_stats_updated_at
  BEFORE UPDATE ON public.daily_stats
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_ai_recommendations_updated_at
  BEFORE UPDATE ON public.ai_recommendations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', split_part(COALESCE(NEW.email, ''), '@', 1), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- Row Level Security (Strict per-user isolation)
-- =============================================================================
ALTER TABLE public.cefr_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_word_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;

-- Reference CEFR levels: readable by authenticated users (and anon for login/onboarding display)
CREATE POLICY "cefr_levels_select" ON public.cefr_levels
  FOR SELECT TO authenticated, anon
  USING (true);

-- Profiles
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = id);

-- Units
CREATE POLICY "units_select_visible" ON public.units
  FOR SELECT TO authenticated
  USING (user_id IS NULL OR (select auth.uid()) = user_id);

CREATE POLICY "units_insert_own" ON public.units
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "units_update_own" ON public.units
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "units_delete_own" ON public.units
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Import Batches
CREATE POLICY "import_batches_select_own" ON public.import_batches
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "import_batches_insert_own" ON public.import_batches
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "import_batches_update_own" ON public.import_batches
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "import_batches_delete_own" ON public.import_batches
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Words
CREATE POLICY "words_select_visible" ON public.words
  FOR SELECT TO authenticated
  USING ((is_public = true AND user_id IS NULL) OR (select auth.uid()) = user_id);

CREATE POLICY "words_insert_own" ON public.words
  FOR INSERT TO authenticated
  WITH CHECK (is_public = false AND (select auth.uid()) = user_id);

CREATE POLICY "words_update_own" ON public.words
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (is_public = false AND (select auth.uid()) = user_id);

CREATE POLICY "words_delete_own" ON public.words
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Word Examples
CREATE POLICY "word_examples_select_visible" ON public.word_examples
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR (
      user_id IS NULL AND EXISTS (
        SELECT 1 FROM public.words w
        WHERE w.id = word_id AND w.is_public = true AND w.user_id IS NULL
      )
    )
  );

CREATE POLICY "word_examples_insert_own" ON public.word_examples
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.words w
      WHERE w.id = word_id AND w.user_id = (select auth.uid())
    )
  );

CREATE POLICY "word_examples_update_own" ON public.word_examples
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "word_examples_delete_own" ON public.word_examples
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Word Relations
CREATE POLICY "word_relations_select_visible" ON public.word_relations
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR (
      user_id IS NULL AND EXISTS (
        SELECT 1 FROM public.words w
        WHERE w.id = word_id AND w.is_public = true AND w.user_id IS NULL
      )
    )
  );

CREATE POLICY "word_relations_insert_own" ON public.word_relations
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.words w
      WHERE w.id = word_id AND w.user_id = (select auth.uid())
    )
  );

CREATE POLICY "word_relations_update_own" ON public.word_relations
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "word_relations_delete_own" ON public.word_relations
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- User Word Progress
CREATE POLICY "progress_select_own" ON public.user_word_progress
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "progress_insert_own" ON public.user_word_progress
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "progress_update_own" ON public.user_word_progress
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "progress_delete_own" ON public.user_word_progress
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Study Sessions
CREATE POLICY "study_sessions_select_own" ON public.study_sessions
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "study_sessions_insert_own" ON public.study_sessions
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "study_sessions_update_own" ON public.study_sessions
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "study_sessions_delete_own" ON public.study_sessions
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Review Logs
CREATE POLICY "review_logs_select_own" ON public.review_logs
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "review_logs_insert_own" ON public.review_logs
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "review_logs_update_own" ON public.review_logs
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "review_logs_delete_own" ON public.review_logs
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Quiz Results
CREATE POLICY "quiz_results_select_own" ON public.quiz_results
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "quiz_results_insert_own" ON public.quiz_results
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "quiz_results_update_own" ON public.quiz_results
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "quiz_results_delete_own" ON public.quiz_results
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Daily Stats
CREATE POLICY "daily_stats_select_own" ON public.daily_stats
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "daily_stats_insert_own" ON public.daily_stats
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "daily_stats_update_own" ON public.daily_stats
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "daily_stats_delete_own" ON public.daily_stats
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- AI Recommendations
CREATE POLICY "ai_recommendations_select_own" ON public.ai_recommendations
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "ai_recommendations_insert_own" ON public.ai_recommendations
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "ai_recommendations_update_own" ON public.ai_recommendations
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "ai_recommendations_delete_own" ON public.ai_recommendations
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);
