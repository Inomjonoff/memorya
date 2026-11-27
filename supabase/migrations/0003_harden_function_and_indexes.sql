-- MEMORYA Security & Foreign-Key Index Hardening
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Covering indexes for foreign keys flagged by Supabase performance advisor
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_accepted_word ON public.ai_recommendations (accepted_word_id);
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_cefr ON public.ai_recommendations (cefr_level);
CREATE INDEX IF NOT EXISTS idx_profiles_default_cefr ON public.profiles (default_cefr_level);
CREATE INDEX IF NOT EXISTS idx_quiz_results_session ON public.quiz_results (session_id);
CREATE INDEX IF NOT EXISTS idx_review_logs_session ON public.review_logs (session_id);
CREATE INDEX IF NOT EXISTS idx_study_sessions_cefr ON public.study_sessions (cefr_filter);
CREATE INDEX IF NOT EXISTS idx_units_cefr ON public.units (cefr_level);
CREATE INDEX IF NOT EXISTS idx_progress_word ON public.user_word_progress (word_id);
CREATE INDEX IF NOT EXISTS idx_word_examples_user ON public.word_examples (user_id);
CREATE INDEX IF NOT EXISTS idx_word_relations_related_word ON public.word_relations (related_word_id);
CREATE INDEX IF NOT EXISTS idx_word_relations_user ON public.word_relations (user_id);
CREATE INDEX IF NOT EXISTS idx_words_cefr ON public.words (cefr_level);
CREATE INDEX IF NOT EXISTS idx_words_import_batch ON public.words (import_batch_id);
