-- Shared Dictionary Base ("Tayyor lug'atlar bazasi")
-- Aggregates AI-generated and curated vocabulary across users to avoid redundant EmirAI token spend.

CREATE TABLE IF NOT EXISTS public.dictionary_base (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  normalized_word TEXT NOT NULL,
  word TEXT NOT NULL,
  lemma TEXT NOT NULL,
  ipa TEXT NULL,
  part_of_speech TEXT NOT NULL DEFAULT 'noun',
  cefr_level TEXT NOT NULL REFERENCES public.cefr_levels(code),
  cefr_confidence NUMERIC(3, 2) NULL CHECK (cefr_confidence IS NULL OR (cefr_confidence >= 0 AND cefr_confidence <= 1)),
  cefr_confidence_reason TEXT NULL,
  english_definition TEXT NOT NULL,
  uzbek_translation TEXT NOT NULL,
  russian_translation TEXT NOT NULL,
  usage_notes TEXT NULL,
  common_mistakes TEXT NULL,
  difficulty_explanation TEXT NULL,
  examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  synonyms TEXT[] NOT NULL DEFAULT '{}',
  antonyms TEXT[] NOT NULL DEFAULT '{}',
  word_family TEXT[] NOT NULL DEFAULT '{}',
  collocations TEXT[] NOT NULL DEFAULT '{}',
  additional_senses JSONB NOT NULL DEFAULT '[]'::jsonb,
  topic_tags TEXT[] NOT NULL DEFAULT '{}',
  source_origin TEXT NOT NULL DEFAULT 'emir_ai' CHECK (source_origin IN ('emir_ai', 'curated', 'user_library')),
  model_used TEXT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1 CHECK (hit_count >= 0),
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (normalized_word, part_of_speech)
);

CREATE INDEX IF NOT EXISTS idx_dictionary_base_norm
  ON public.dictionary_base (normalized_word);

CREATE INDEX IF NOT EXISTS idx_dictionary_base_lemma
  ON public.dictionary_base (lemma);

CREATE INDEX IF NOT EXISTS idx_dictionary_base_cefr_pos
  ON public.dictionary_base (cefr_level, part_of_speech, hit_count DESC);

CREATE INDEX IF NOT EXISTS idx_dictionary_base_topic_tags
  ON public.dictionary_base USING GIN (topic_tags);

CREATE INDEX IF NOT EXISTS idx_dictionary_base_created_by
  ON public.dictionary_base (created_by)
  WHERE created_by IS NOT NULL;

DROP TRIGGER IF EXISTS set_dictionary_base_updated_at ON public.dictionary_base;
CREATE TRIGGER set_dictionary_base_updated_at
  BEFORE UPDATE ON public.dictionary_base
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.dictionary_base ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dictionary_base_select_authenticated" ON public.dictionary_base;
CREATE POLICY "dictionary_base_select_authenticated"
  ON public.dictionary_base
  FOR SELECT TO authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.upsert_dictionary_base_entries(p_entries JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row JSONB;
  v_word TEXT;
  v_norm TEXT;
  v_pos TEXT;
  v_cefr TEXT;
  v_def TEXT;
  v_uz TEXT;
  v_ru TEXT;
  v_tags TEXT[];
  v_examples JSONB;
  v_senses JSONB;
  v_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to contribute to dictionary base';
  END IF;

  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RETURN 0;
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_entries)
  LOOP
    v_word := trim(COALESCE(v_row ->> 'word', ''));
    v_norm := lower(regexp_replace(trim(COALESCE(v_row ->> 'normalized_word', v_word)), '\s+', ' ', 'g'));
    v_pos := lower(COALESCE(NULLIF(trim(v_row ->> 'part_of_speech'), ''), 'noun'));
    v_cefr := upper(COALESCE(NULLIF(trim(v_row ->> 'cefr_level'), ''), 'B1'));
    v_def := trim(COALESCE(v_row ->> 'english_definition', ''));
    v_uz := trim(COALESCE(v_row ->> 'uzbek_translation', ''));
    v_ru := trim(COALESCE(v_row ->> 'russian_translation', ''));

    IF v_word = '' OR v_norm = '' OR v_def = '' OR v_uz = '' OR v_ru = '' THEN
      CONTINUE;
    END IF;

    IF v_cefr NOT IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2') THEN
      v_cefr := 'B1';
    END IF;

    v_tags := ARRAY(
      SELECT DISTINCT lower(trim(x))
      FROM jsonb_array_elements_text(COALESCE(v_row -> 'topic_tags', '[]'::jsonb)) AS x
      WHERE trim(x) <> ''
    );

    v_examples := CASE
      WHEN jsonb_typeof(v_row -> 'examples') = 'array' THEN v_row -> 'examples'
      ELSE '[]'::jsonb
    END;

    v_senses := CASE
      WHEN jsonb_typeof(v_row -> 'additional_senses') = 'array' THEN v_row -> 'additional_senses'
      ELSE '[]'::jsonb
    END;

    INSERT INTO public.dictionary_base (
      normalized_word,
      word,
      lemma,
      ipa,
      part_of_speech,
      cefr_level,
      cefr_confidence,
      cefr_confidence_reason,
      english_definition,
      uzbek_translation,
      russian_translation,
      usage_notes,
      common_mistakes,
      difficulty_explanation,
      examples,
      synonyms,
      antonyms,
      word_family,
      collocations,
      additional_senses,
      topic_tags,
      source_origin,
      model_used,
      hit_count,
      created_by
    )
    VALUES (
      v_norm,
      v_word,
      lower(COALESCE(NULLIF(trim(v_row ->> 'lemma'), ''), v_norm)),
      NULLIF(trim(v_row ->> 'ipa'), ''),
      v_pos,
      v_cefr,
      CASE
        WHEN (v_row ->> 'cefr_confidence') ~ '^[0-9]+(\.[0-9]+)?$'
        THEN LEAST(1.0, GREATEST(0.0, (v_row ->> 'cefr_confidence')::NUMERIC(3, 2)))
        ELSE NULL
      END,
      NULLIF(trim(v_row ->> 'cefr_confidence_reason'), ''),
      v_def,
      v_uz,
      v_ru,
      NULLIF(trim(v_row ->> 'usage_notes'), ''),
      NULLIF(trim(v_row ->> 'common_mistakes'), ''),
      NULLIF(trim(v_row ->> 'difficulty_explanation'), ''),
      v_examples,
      ARRAY(SELECT DISTINCT trim(x) FROM jsonb_array_elements_text(COALESCE(v_row -> 'synonyms', '[]'::jsonb)) AS x WHERE trim(x) <> ''),
      ARRAY(SELECT DISTINCT trim(x) FROM jsonb_array_elements_text(COALESCE(v_row -> 'antonyms', '[]'::jsonb)) AS x WHERE trim(x) <> ''),
      ARRAY(SELECT DISTINCT trim(x) FROM jsonb_array_elements_text(COALESCE(v_row -> 'word_family', '[]'::jsonb)) AS x WHERE trim(x) <> ''),
      ARRAY(SELECT DISTINCT trim(x) FROM jsonb_array_elements_text(COALESCE(v_row -> 'collocations', '[]'::jsonb)) AS x WHERE trim(x) <> ''),
      v_senses,
      COALESCE(v_tags, '{}'),
      CASE
        WHEN (v_row ->> 'source_origin') IN ('emir_ai', 'curated', 'user_library')
        THEN (v_row ->> 'source_origin')
        ELSE 'emir_ai'
      END,
      NULLIF(trim(v_row ->> 'model_used'), ''),
      1,
      v_uid
    )
    ON CONFLICT (normalized_word, part_of_speech) DO UPDATE SET
      ipa = COALESCE(NULLIF(public.dictionary_base.ipa, ''), EXCLUDED.ipa),
      usage_notes = COALESCE(NULLIF(public.dictionary_base.usage_notes, ''), EXCLUDED.usage_notes),
      common_mistakes = COALESCE(NULLIF(public.dictionary_base.common_mistakes, ''), EXCLUDED.common_mistakes),
      difficulty_explanation = COALESCE(NULLIF(public.dictionary_base.difficulty_explanation, ''), EXCLUDED.difficulty_explanation),
      cefr_confidence = COALESCE(public.dictionary_base.cefr_confidence, EXCLUDED.cefr_confidence),
      cefr_confidence_reason = COALESCE(NULLIF(public.dictionary_base.cefr_confidence_reason, ''), EXCLUDED.cefr_confidence_reason),
      examples = CASE
        WHEN jsonb_array_length(EXCLUDED.examples) > jsonb_array_length(public.dictionary_base.examples)
        THEN EXCLUDED.examples
        ELSE public.dictionary_base.examples
      END,
      additional_senses = CASE
        WHEN jsonb_array_length(EXCLUDED.additional_senses) > jsonb_array_length(public.dictionary_base.additional_senses)
        THEN EXCLUDED.additional_senses
        ELSE public.dictionary_base.additional_senses
      END,
      synonyms = CASE WHEN cardinality(EXCLUDED.synonyms) > cardinality(public.dictionary_base.synonyms) THEN EXCLUDED.synonyms ELSE public.dictionary_base.synonyms END,
      antonyms = CASE WHEN cardinality(EXCLUDED.antonyms) > cardinality(public.dictionary_base.antonyms) THEN EXCLUDED.antonyms ELSE public.dictionary_base.antonyms END,
      word_family = CASE WHEN cardinality(EXCLUDED.word_family) > cardinality(public.dictionary_base.word_family) THEN EXCLUDED.word_family ELSE public.dictionary_base.word_family END,
      collocations = CASE WHEN cardinality(EXCLUDED.collocations) > cardinality(public.dictionary_base.collocations) THEN EXCLUDED.collocations ELSE public.dictionary_base.collocations END,
      topic_tags = ARRAY(
        SELECT DISTINCT tag_item
        FROM unnest(COALESCE(public.dictionary_base.topic_tags, '{}') || COALESCE(EXCLUDED.topic_tags, '{}')) AS tag_item
        WHERE trim(tag_item) <> ''
      ),
      hit_count = public.dictionary_base.hit_count + 1;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_dictionary_base_entries(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_dictionary_base_entries(JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.increment_dictionary_base_hits(p_ids UUID[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN;
  END IF;

  UPDATE public.dictionary_base
  SET hit_count = hit_count + 1
  WHERE id = ANY(p_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.increment_dictionary_base_hits(UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_dictionary_base_hits(UUID[]) TO authenticated;

-- Backfill shared dictionary_base from existing clean vocabulary entries
INSERT INTO public.dictionary_base (
  normalized_word,
  word,
  lemma,
  ipa,
  part_of_speech,
  cefr_level,
  cefr_confidence,
  cefr_confidence_reason,
  english_definition,
  uzbek_translation,
  russian_translation,
  usage_notes,
  common_mistakes,
  difficulty_explanation,
  examples,
  synonyms,
  antonyms,
  word_family,
  collocations,
  additional_senses,
  topic_tags,
  source_origin,
  model_used,
  hit_count
)
SELECT DISTINCT ON (lower(regexp_replace(trim(w.normalized_word), '\s+', ' ', 'g')), lower(w.part_of_speech))
  lower(regexp_replace(trim(w.normalized_word), '\s+', ' ', 'g')) AS normalized_word,
  trim(w.word) AS word,
  lower(trim(w.lemma)) AS lemma,
  NULLIF(trim(w.ipa), '') AS ipa,
  lower(w.part_of_speech) AS part_of_speech,
  w.cefr_level,
  w.cefr_confidence,
  w.ai_metadata ->> 'cefrConfidenceReason' AS cefr_confidence_reason,
  trim(w.english_definition) AS english_definition,
  trim(w.uzbek_translation) AS uzbek_translation,
  trim(w.russian_translation) AS russian_translation,
  w.usage_notes,
  w.common_mistakes,
  w.difficulty_explanation,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'englishSentence', ex.english_sentence,
          'uzbekTranslation', ex.uzbek_translation,
          'russianTranslation', ex.russian_translation
        )
        ORDER BY ex.sort_order ASC
      )
      FROM public.word_examples ex
      WHERE ex.word_id = w.id
    ),
    '[]'::jsonb
  ) AS examples,
  COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT rel.related_term)
      FROM public.word_relations rel
      WHERE rel.word_id = w.id AND rel.relation_type = 'synonym'
    ),
    '{}'
  ) AS synonyms,
  COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT rel.related_term)
      FROM public.word_relations rel
      WHERE rel.word_id = w.id AND rel.relation_type = 'antonym'
    ),
    '{}'
  ) AS antonyms,
  COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT rel.related_term)
      FROM public.word_relations rel
      WHERE rel.word_id = w.id AND rel.relation_type = 'word_family'
    ),
    '{}'
  ) AS word_family,
  COALESCE(
    (
      SELECT ARRAY_AGG(DISTINCT rel.related_term)
      FROM public.word_relations rel
      WHERE rel.word_id = w.id AND rel.relation_type = 'collocation'
    ),
    '{}'
  ) AS collocations,
  COALESCE(w.ai_metadata -> 'senses', '[]'::jsonb) AS additional_senses,
  CASE
    WHEN u.title IS NOT NULL AND trim(u.title) <> ''
    THEN ARRAY(
      SELECT DISTINCT lower(tok)
      FROM regexp_split_to_table(u.title, '[^a-zA-Z0-9]+') AS tok
      WHERE length(tok) >= 3
    )
    ELSE '{}'::text[]
  END AS topic_tags,
  CASE
    WHEN w.source_type = 'gemini' THEN 'emir_ai'
    WHEN w.source_type IN ('cefr', 'essential_4000') THEN 'curated'
    ELSE 'user_library'
  END AS source_origin,
  w.ai_metadata ->> 'model' AS model_used,
  1 AS hit_count
FROM public.words w
LEFT JOIN public.units u ON u.id = w.unit_id
WHERE trim(w.word) <> ''
  AND trim(w.english_definition) <> ''
  AND trim(w.uzbek_translation) <> ''
  AND trim(w.russian_translation) <> ''
ORDER BY
  lower(regexp_replace(trim(w.normalized_word), '\s+', ' ', 'g')),
  lower(w.part_of_speech),
  CASE WHEN w.source_type = 'gemini' THEN 0 ELSE 1 END,
  w.created_at ASC
ON CONFLICT (normalized_word, part_of_speech) DO NOTHING;
