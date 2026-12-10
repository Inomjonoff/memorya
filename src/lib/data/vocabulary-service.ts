import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getReferencePackById } from "@/lib/data/reference-tables";
import { computeWeaknessScore, isWordDue, scheduleWordReview } from "@/lib/srs/fsrs";
import { resolveAuthDisplayName } from "@/lib/supabase/auth-helpers";
import { normalizeWord, toIsoDateKey } from "@/lib/utils";
import type {
  CefrLevelCode,
  DailyStat,
  DashboardSummary,
  InterfaceLanguage,
  LearningStatus,
  Profile,
  QuizResult,
  ReviewLog,
  SourceDictionary,
  Unit,
  UserWordProgress,
  WordBundle,
  WordExample,
  WordRecord,
  WordRelation,
  WordSourceType,
} from "@/types/database";
import type {
  QuizSubmissionInput,
  ReviewSubmissionInput,
  SessionUpsertInput,
  WordInput,
  WordUpdateInput,
} from "@/lib/data/service-types";

const CEFR_ORDER: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export async function ensureUserProfile(
  supabase: SupabaseClient,
  user: User,
  preferredLanguage?: InterfaceLanguage,
): Promise<Profile> {
  const { data: existing, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch profile: ${error.message}`);
  }

  if (existing) {
    return existing as Profile;
  }

  const fallbackName = resolveAuthDisplayName({
    email: user.email,
    userMetadata: user.user_metadata as Record<string, unknown> | undefined,
  });

  const { data: created, error: insertErr } = await supabase
    .from("profiles")
    .insert({
      id: user.id,
      display_name: fallbackName,
      daily_new_word_goal: 50,
      interface_language: preferredLanguage ?? "uz",
      translation_languages: ["uz", "ru"],
      default_cefr_level: "B1",
    })
    .select("*")
    .single();

  if (insertErr || !created) {
    throw new Error(`Failed to initialize user profile: ${insertErr?.message ?? "unknown"}`);
  }

  return created as Profile;
}

const IN_CHUNK_SIZE = 200;

async function fetchByIdChunks<T>(
  ids: string[],
  fetcher: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  if (ids.length === 0) return [];
  if (ids.length <= IN_CHUNK_SIZE) {
    const res = await fetcher(ids);
    if (res.error) throw new Error(res.error.message);
    return res.data ?? [];
  }

  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + IN_CHUNK_SIZE));
  }
  const results = await Promise.all(chunks.map((chunk) => fetcher(chunk)));
  const merged: T[] = [];
  for (const res of results) {
    if (res.error) throw new Error(res.error.message);
    if (res.data) merged.push(...res.data);
  }
  return merged;
}

export async function listUserWords(
  supabase: SupabaseClient,
  userId: string,
  filters?: {
    search?: string;
    cefr?: CefrLevelCode | "all";
    source?: WordSourceType | "all";
    status?: LearningStatus | "all";
    limit?: number;
    includeExamples?: boolean;
    includeRelations?: boolean;
    includeUnits?: boolean;
  },
): Promise<WordBundle[]> {
  let query = supabase
    .from("words")
    .select("*")
    .or(`user_id.eq.${userId},and(is_public.eq.true,user_id.is.null)`)
    .order("created_at", { ascending: false });

  if (filters?.cefr && filters.cefr !== "all") {
    query = query.eq("cefr_level", filters.cefr);
  }
  if (filters?.source && filters.source !== "all") {
    query = query.eq("source_type", filters.source);
  }
  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const [wordsRes, progressRes] = await Promise.all([
    query,
    supabase.from("user_word_progress").select("*").eq("user_id", userId),
  ]);

  if (wordsRes.error) {
    throw new Error(`Failed to load vocabulary: ${wordsRes.error.message}`);
  }
  if (progressRes.error) {
    throw new Error(progressRes.error.message);
  }

  const words = (wordsRes.data ?? []) as WordRecord[];
  if (words.length === 0) return [];

  const includeExamples = filters?.includeExamples ?? true;
  const includeRelations = filters?.includeRelations ?? true;
  const includeUnits = filters?.includeUnits ?? true;

  let examplesData: WordExample[] = [];
  let relationsData: WordRelation[] = [];
  let unitsData: Unit[] = [];

  if (includeExamples || includeRelations || includeUnits) {
    const wordIds = words.map((w) => w.id);
    const unitIds = includeUnits
      ? Array.from(
          new Set(words.map((w) => w.unit_id).filter((id): id is string => Boolean(id))),
        )
      : [];

    [examplesData, relationsData, unitsData] = await Promise.all([
      includeExamples
        ? fetchByIdChunks<WordExample>(wordIds, (chunk) =>
            supabase
              .from("word_examples")
              .select("*")
              .in("word_id", chunk)
              .order("sort_order", { ascending: true }),
          )
        : Promise.resolve<WordExample[]>([]),
      includeRelations
        ? fetchByIdChunks<WordRelation>(wordIds, (chunk) =>
            supabase.from("word_relations").select("*").in("word_id", chunk),
          )
        : Promise.resolve<WordRelation[]>([]),
      includeUnits
        ? fetchByIdChunks<Unit>(unitIds, (chunk) =>
            supabase.from("units").select("*").in("id", chunk),
          )
        : Promise.resolve<Unit[]>([]),
    ]);
  }

  const examplesByWord = new Map<string, WordExample[]>();
  for (const ex of examplesData) {
    const arr = examplesByWord.get(ex.word_id) ?? [];
    arr.push(ex);
    examplesByWord.set(ex.word_id, arr);
  }

  const relationsByWord = new Map<string, WordRelation[]>();
  for (const rel of relationsData) {
    const arr = relationsByWord.get(rel.word_id) ?? [];
    arr.push(rel);
    relationsByWord.set(rel.word_id, arr);
  }

  const progressByWord = new Map<string, UserWordProgress>();
  for (const prog of (progressRes.data ?? []) as UserWordProgress[]) {
    progressByWord.set(prog.word_id, prog);
  }

  const unitById = new Map<string, Unit>();
  for (const u of unitsData) {
    unitById.set(u.id, u);
  }

  let bundles: WordBundle[] = words.map((word) => ({
    ...word,
    examples: examplesByWord.get(word.id) ?? [],
    relations: relationsByWord.get(word.id) ?? [],
    progress: progressByWord.get(word.id) ?? null,
    unit: word.unit_id ? (unitById.get(word.unit_id) ?? null) : null,
  }));

  if (filters?.status && filters.status !== "all") {
    bundles = bundles.filter((b) => (b.progress?.status ?? "new") === filters.status);
  }

  if (filters?.search?.trim()) {
    const needle = filters.search.trim().toLowerCase();
    bundles = bundles.filter(
      (b) =>
        b.word.toLowerCase().includes(needle) ||
        b.lemma.toLowerCase().includes(needle) ||
        b.uzbek_translation.toLowerCase().includes(needle) ||
        b.russian_translation.toLowerCase().includes(needle) ||
        b.english_definition.toLowerCase().includes(needle),
    );
  }

  return bundles;
}

/**
 * Lightweight summary fetch for Dashboard & Analytics: skips examples, relations, and units.
 */
async function listUserWordSummaries(
  supabase: SupabaseClient,
  userId: string,
): Promise<WordBundle[]> {
  const [wordsRes, progressRes] = await Promise.all([
    supabase
      .from("words")
      .select(
        "id, user_id, is_public, word, normalized_word, lemma, ipa, part_of_speech, cefr_level, cefr_confidence, source_type, unit_id, import_batch_id, english_definition, uzbek_translation, russian_translation, created_at, updated_at",
      )
      .or(`user_id.eq.${userId},and(is_public.eq.true,user_id.is.null)`)
      .order("created_at", { ascending: false }),
    supabase.from("user_word_progress").select("*").eq("user_id", userId),
  ]);

  if (wordsRes.error) {
    throw new Error(`Failed to load dashboard vocabulary: ${wordsRes.error.message}`);
  }
  if (progressRes.error) {
    throw new Error(progressRes.error.message);
  }

  const progressByWord = new Map<string, UserWordProgress>();
  for (const prog of (progressRes.data ?? []) as UserWordProgress[]) {
    progressByWord.set(prog.word_id, prog);
  }

  return (wordsRes.data ?? []).map((row) => ({
    ...(row as WordRecord),
    usage_notes: null,
    common_mistakes: null,
    difficulty_explanation: null,
    ai_metadata: null,
    examples: [],
    relations: [],
    progress: progressByWord.get(String(row.id)) ?? null,
    unit: null,
  }));
}

export async function getWordBundleById(
  supabase: SupabaseClient,
  userId: string,
  wordId: string,
): Promise<{ word: WordBundle; reviewHistory: ReviewLog[] } | null> {
  const { data: word, error } = await supabase
    .from("words")
    .select("*")
    .eq("id", wordId)
    .or(`user_id.eq.${userId},and(is_public.eq.true,user_id.is.null)`)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!word) return null;

  const [examplesRes, relationsRes, progressRes, logsRes, unitRes] = await Promise.all([
    supabase
      .from("word_examples")
      .select("*")
      .eq("word_id", wordId)
      .order("sort_order", { ascending: true }),
    supabase.from("word_relations").select("*").eq("word_id", wordId),
    supabase
      .from("user_word_progress")
      .select("*")
      .eq("user_id", userId)
      .eq("word_id", wordId)
      .maybeSingle(),
    supabase
      .from("review_logs")
      .select("*")
      .eq("user_id", userId)
      .eq("word_id", wordId)
      .order("reviewed_at", { ascending: false })
      .limit(20),
    word.unit_id
      ? supabase.from("units").select("*").eq("id", word.unit_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (examplesRes.error) throw new Error(examplesRes.error.message);
  if (relationsRes.error) throw new Error(relationsRes.error.message);
  if (progressRes.error) throw new Error(progressRes.error.message);
  if (logsRes.error) throw new Error(logsRes.error.message);
  if (unitRes.error) throw new Error(unitRes.error.message);

  return {
    word: {
      ...(word as WordRecord),
      examples: (examplesRes.data ?? []) as WordExample[],
      relations: (relationsRes.data ?? []) as WordRelation[],
      progress: (progressRes.data as UserWordProgress | null) ?? null,
      unit: (unitRes.data as Unit | null) ?? null,
    },
    reviewHistory: (logsRes.data ?? []) as ReviewLog[],
  };
}

async function resolveOwnedUnitId(
  supabase: SupabaseClient,
  userId: string,
  unitId: string | null | undefined,
): Promise<string | null> {
  if (!unitId) return null;
  const { data } = await supabase
    .from("units")
    .select("id")
    .eq("id", unitId)
    .eq("user_id", userId)
    .maybeSingle();

  return data?.id ? String(data.id) : null;
}

async function resolveOrCreateUnit(
  supabase: SupabaseClient,
  userId: string,
  params: {
    source_type: WordSourceType;
    book_number?: number | null;
    unit_number?: number | null;
    unit_title?: string | null;
    cefr_level?: CefrLevelCode;
  },
): Promise<string | null> {
  if (!params.book_number && !params.unit_number && !params.unit_title?.trim()) {
    return null;
  }

  let query = supabase
    .from("units")
    .select("id")
    .eq("user_id", userId)
    .eq("source_type", params.source_type);

  if (params.book_number != null) {
    query = query.eq("book_number", params.book_number);
  } else {
    query = query.is("book_number", null);
  }

  if (params.unit_number != null) {
    query = query.eq("unit_number", params.unit_number);
  } else {
    query = query.is("unit_number", null);
  }

  if (params.book_number == null && params.unit_number == null && params.unit_title?.trim()) {
    query = query.ilike("title", params.unit_title.trim());
  }

  const { data: existing } = await query.maybeSingle();
  if (existing?.id) return existing.id;

  const title =
    params.unit_title?.trim() ||
    [
      params.book_number ? `Book ${params.book_number}` : null,
      params.unit_number ? `Unit ${params.unit_number}` : null,
    ]
      .filter(Boolean)
      .join(" · ") ||
    "General Unit";

  const { data: created, error } = await supabase
    .from("units")
    .insert({
      user_id: userId,
      source_type: params.source_type,
      book_number: params.book_number ?? null,
      unit_number: params.unit_number ?? null,
      title,
      cefr_level: params.cefr_level ?? null,
    })
    .select("id")
    .single();

  if (error || !created) {
    throw new Error(`Failed to resolve unit: ${error?.message ?? "unknown"}`);
  }
  return created.id;
}

export async function findDuplicateWord(
  supabase: SupabaseClient,
  userId: string,
  wordText: string,
  partOfSpeech: string,
): Promise<WordRecord | null> {
  const normalized = normalizeWord(wordText);
  const pos = partOfSpeech.trim().toLowerCase();

  const { data } = await supabase
    .from("words")
    .select("*")
    .eq("user_id", userId)
    .eq("normalized_word", normalized)
    .eq("part_of_speech", pos)
    .maybeSingle();

  return (data as WordRecord | null) ?? null;
}

export async function createWordForUser(
  supabase: SupabaseClient,
  userId: string,
  input: WordInput,
  importBatchId?: string | null,
): Promise<WordBundle> {
  const normalized = normalizeWord(input.word);
  const pos = input.part_of_speech.trim().toLowerCase();

  const duplicate = await findDuplicateWord(supabase, userId, input.word, pos);
  if (duplicate) {
    throw new DuplicateWordError(
      `"${input.word}" (${pos}) already exists in your vocabulary.`,
      duplicate.id,
    );
  }

  const explicitUnitId = await resolveOwnedUnitId(supabase, userId, input.unit_id);
  const unitId =
    explicitUnitId ??
    (await resolveOrCreateUnit(supabase, userId, {
      source_type: input.source_type,
      book_number: input.book_number ?? null,
      unit_number: input.unit_number ?? null,
      unit_title: input.unit_title ?? null,
      cefr_level: input.cefr_level,
    }));

  const { data: createdWord, error: wordErr } = await supabase
    .from("words")
    .insert({
      user_id: userId,
      is_public: false,
      word: input.word.trim(),
      normalized_word: normalized,
      lemma: normalizeWord(input.lemma || input.word),
      ipa: input.ipa?.trim() || null,
      part_of_speech: pos,
      cefr_level: input.cefr_level,
      cefr_confidence: input.cefr_confidence ?? null,
      source_type: input.source_type,
      unit_id: unitId,
      import_batch_id: importBatchId ?? null,
      english_definition: input.english_definition.trim(),
      uzbek_translation: input.uzbek_translation.trim(),
      russian_translation: input.russian_translation.trim(),
      usage_notes: input.usage_notes?.trim() || null,
      common_mistakes: input.common_mistakes?.trim() || null,
      difficulty_explanation: input.difficulty_explanation?.trim() || null,
      ai_metadata: input.ai_metadata ?? null,
    })
    .select("*")
    .single();

  if (wordErr || !createdWord) {
    if (wordErr?.code === "23505") {
      throw new DuplicateWordError(
        `"${input.word}" (${pos}) already exists in your vocabulary.`,
      );
    }
    throw new Error(`Failed to save word: ${wordErr?.message ?? "unknown"}`);
  }

  let examples: WordExample[] = [];
  if (input.examples.length > 0) {
    const exampleRows = input.examples.map((ex, index) => ({
      word_id: createdWord.id,
      user_id: userId,
      english_sentence: ex.english_sentence.trim(),
      uzbek_translation: ex.uzbek_translation.trim(),
      russian_translation: ex.russian_translation.trim(),
      sort_order: index,
    }));
    const { data: exData, error: exErr } = await supabase
      .from("word_examples")
      .insert(exampleRows)
      .select("*");
    if (exErr) throw new Error(`Failed to save examples: ${exErr.message}`);
    examples = (exData ?? []) as WordExample[];
  }

  let relations: WordRelation[] = [];
  if (input.relations.length > 0) {
    const dedupMap = new Map<string, { relation_type: string; related_term: string }>();
    for (const rel of input.relations) {
      const term = rel.related_term.trim();
      if (!term) continue;
      dedupMap.set(`${rel.relation_type}:${term.toLowerCase()}`, {
        relation_type: rel.relation_type,
        related_term: term,
      });
    }
    const relRows = Array.from(dedupMap.values()).map((rel) => ({
      word_id: createdWord.id,
      user_id: userId,
      relation_type: rel.relation_type,
      related_term: rel.related_term,
    }));
    if (relRows.length > 0) {
      const { data: relData, error: relErr } = await supabase
        .from("word_relations")
        .insert(relRows)
        .select("*");
      if (relErr) throw new Error(`Failed to save relations: ${relErr.message}`);
      relations = (relData ?? []) as WordRelation[];
    }
  }

  const { data: progressData, error: progErr } = await supabase
    .from("user_word_progress")
    .insert({
      user_id: userId,
      word_id: createdWord.id,
      status: "new",
    })
    .select("*")
    .single();

  if (progErr) throw new Error(`Failed to initialize word progress: ${progErr.message}`);

  return {
    ...(createdWord as WordRecord),
    examples,
    relations,
    progress: (progressData as UserWordProgress) ?? null,
    unit: null,
  };
}

export async function updateWordForUser(
  supabase: SupabaseClient,
  userId: string,
  wordId: string,
  input: WordUpdateInput,
): Promise<WordBundle> {
  const patch: Record<string, unknown> = {};
  if (input.word !== undefined) {
    patch.word = input.word.trim();
    patch.normalized_word = normalizeWord(input.word);
  }
  if (input.lemma !== undefined) patch.lemma = normalizeWord(input.lemma);
  if (input.ipa !== undefined) patch.ipa = input.ipa?.trim() || null;
  if (input.part_of_speech !== undefined)
    patch.part_of_speech = input.part_of_speech.trim().toLowerCase();
  if (input.cefr_level !== undefined) patch.cefr_level = input.cefr_level;
  if (input.cefr_confidence !== undefined) patch.cefr_confidence = input.cefr_confidence;
  if (input.source_type !== undefined) patch.source_type = input.source_type;
  if (input.unit_id !== undefined) {
    patch.unit_id = await resolveOwnedUnitId(supabase, userId, input.unit_id);
  }
  if (input.english_definition !== undefined)
    patch.english_definition = input.english_definition.trim();
  if (input.uzbek_translation !== undefined)
    patch.uzbek_translation = input.uzbek_translation.trim();
  if (input.russian_translation !== undefined)
    patch.russian_translation = input.russian_translation.trim();
  if (input.usage_notes !== undefined) patch.usage_notes = input.usage_notes?.trim() || null;
  if (input.common_mistakes !== undefined)
    patch.common_mistakes = input.common_mistakes?.trim() || null;
  if (input.difficulty_explanation !== undefined)
    patch.difficulty_explanation = input.difficulty_explanation?.trim() || null;

  if (Object.keys(patch).length > 0) {
    const { data, error } = await supabase
      .from("words")
      .update(patch)
      .eq("id", wordId)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();
    if (error) {
      if (error.code === "23505") {
        throw new DuplicateWordError("Another entry with that word and part of speech already exists.");
      }
      throw new Error(error.message);
    }
    if (!data) throw new Error("Word not found or not editable.");
  }

  if (input.examples) {
    await supabase
      .from("word_examples")
      .delete()
      .eq("word_id", wordId)
      .eq("user_id", userId);
    if (input.examples.length > 0) {
      await supabase.from("word_examples").insert(
        input.examples.map((ex, idx) => ({
          word_id: wordId,
          user_id: userId,
          english_sentence: ex.english_sentence.trim(),
          uzbek_translation: ex.uzbek_translation.trim(),
          russian_translation: ex.russian_translation.trim(),
          sort_order: idx,
        })),
      );
    }
  }

  if (input.relations) {
    await supabase
      .from("word_relations")
      .delete()
      .eq("word_id", wordId)
      .eq("user_id", userId);
    if (input.relations.length > 0) {
      await supabase.from("word_relations").insert(
        input.relations.map((rel) => ({
          word_id: wordId,
          user_id: userId,
          relation_type: rel.relation_type,
          related_term: rel.related_term.trim(),
        })),
      );
    }
  }

  const updated = await getWordBundleById(supabase, userId, wordId);
  if (!updated) throw new Error("Word not found after update.");
  return updated.word;
}

export async function deleteWordForUser(
  supabase: SupabaseClient,
  userId: string,
  wordId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("words")
    .delete()
    .eq("id", wordId)
    .eq("user_id", userId)
    .select("id");

  if (error) throw new Error(error.message);
  return Array.isArray(data) && data.length > 0;
}

export async function incrementDailyStats(
  supabase: SupabaseClient,
  userId: string,
  statDate: string,
  deltas: {
    newWords?: number;
    reviews?: number;
    quizzes?: number;
    correct?: number;
    incorrect?: number;
    studyMinutes?: number;
  },
): Promise<void> {
  const { data: existing } = await supabase
    .from("daily_stats")
    .select("*")
    .eq("user_id", userId)
    .eq("stat_date", statDate)
    .maybeSingle();

  const current = existing as DailyStat | null;
  await supabase.from("daily_stats").upsert(
    {
      user_id: userId,
      stat_date: statDate,
      new_words_learned: (current?.new_words_learned ?? 0) + (deltas.newWords ?? 0),
      reviews_completed: (current?.reviews_completed ?? 0) + (deltas.reviews ?? 0),
      quizzes_completed: (current?.quizzes_completed ?? 0) + (deltas.quizzes ?? 0),
      correct_answers: (current?.correct_answers ?? 0) + (deltas.correct ?? 0),
      incorrect_answers: (current?.incorrect_answers ?? 0) + (deltas.incorrect ?? 0),
      study_minutes: (current?.study_minutes ?? 0) + (deltas.studyMinutes ?? 0),
    },
    { onConflict: "user_id,stat_date" },
  );
}

export async function applyReviewMutation(
  supabase: SupabaseClient,
  userId: string,
  payload: ReviewSubmissionInput,
): Promise<{ duplicate: boolean; progress: UserWordProgress }> {
  // Run idempotency check and progress lookup in parallel
  const [logRes, progressRes] = await Promise.all([
    supabase
      .from("review_logs")
      .select("id")
      .eq("user_id", userId)
      .eq("client_event_id", payload.clientEventId)
      .maybeSingle(),
    supabase
      .from("user_word_progress")
      .select("*")
      .eq("user_id", userId)
      .eq("word_id", payload.wordId)
      .maybeSingle(),
  ]);

  const existingLog = logRes.data;
  const existingProgress = progressRes.data;

  if (existingLog && existingProgress) {
    return { duplicate: true, progress: existingProgress as UserWordProgress };
  }

  const now = payload.reviewedAt ? new Date(payload.reviewedAt) : new Date();
  const prevProgress = (existingProgress as UserWordProgress | null) ?? null;
  const wasUnlearned = !prevProgress || prevProgress.status === "new";

  const scheduled = await scheduleWordReview(
    prevProgress,
    payload.wordId,
    payload.rating,
    now,
  );

  const { data: upsertedProgress, error: upsertErr } = await supabase
    .from("user_word_progress")
    .upsert(
      {
        user_id: userId,
        word_id: payload.wordId,
        ...scheduled.nextProgress,
      },
      { onConflict: "user_id,word_id" },
    )
    .select("*")
    .single();

  if (upsertErr || !upsertedProgress) {
    throw new Error(`Failed to update progress: ${upsertErr?.message ?? "unknown"}`);
  }

  const [logInsertRes] = await Promise.all([
    supabase.from("review_logs").insert({
      user_id: userId,
      word_id: payload.wordId,
      session_id: payload.sessionId ?? null,
      client_event_id: payload.clientEventId,
      rating: payload.rating,
      mode: payload.mode,
      was_correct: scheduled.wasCorrect,
      previous_interval: scheduled.previousIntervalDays,
      new_interval: scheduled.newIntervalDays,
      stability_after: scheduled.nextProgress.stability,
      difficulty_after: scheduled.nextProgress.difficulty,
      reviewed_at: now.toISOString(),
    }),
    incrementDailyStats(supabase, userId, toIsoDateKey(now), {
      newWords: wasUnlearned && payload.mode === "learn" ? 1 : wasUnlearned ? 1 : 0,
      reviews: payload.mode === "review" ? 1 : 0,
      correct: scheduled.wasCorrect ? 1 : 0,
      incorrect: scheduled.wasCorrect ? 0 : 1,
      studyMinutes: payload.studyMinutesDelta ?? 0,
    }),
  ]);

  const { error: logErr } = logInsertRes;
  if (logErr && logErr.code !== "23505") {
    throw new Error(`Failed to write review log: ${logErr.message}`);
  }

  return {
    duplicate: false,
    progress: upsertedProgress as UserWordProgress,
  };
}

function deterministicUuidFromSeed(seed: string): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const hex =
    ((h1 >>> 0).toString(16).padStart(8, "0") +
      (h2 >>> 0).toString(16).padStart(8, "0") +
      ((h1 ^ h2) >>> 0).toString(16).padStart(8, "0") +
      ((h1 + h2) >>> 0).toString(16).padStart(8, "0")).slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function applyQuizSubmission(
  supabase: SupabaseClient,
  userId: string,
  payload: QuizSubmissionInput,
): Promise<{ duplicate: boolean; quizResult: QuizResult }> {
  const { data: existingQuiz } = await supabase
    .from("quiz_results")
    .select("*")
    .eq("user_id", userId)
    .eq("client_quiz_id", payload.clientQuizId)
    .maybeSingle();

  if (existingQuiz) {
    return { duplicate: true, quizResult: existingQuiz as QuizResult };
  }

  const completedAt = payload.completedAt ? new Date(payload.completedAt) : new Date();
  const totalQuestions = payload.answers.length;
  const correctAnswers = payload.answers.filter((a) => a.isCorrect).length;
  const accuracyPct = Number(((correctAnswers / totalQuestions) * 100).toFixed(2));

  const { data: createdQuiz, error: quizErr } = await supabase
    .from("quiz_results")
    .insert({
      user_id: userId,
      client_quiz_id: payload.clientQuizId,
      quiz_format: payload.quizFormat,
      total_questions: totalQuestions,
      correct_answers: correctAnswers,
      accuracy_pct: accuracyPct,
      duration_seconds: payload.durationSeconds,
      answers_detail: payload.answers,
      completed_at: completedAt.toISOString(),
    })
    .select("*")
    .single();

  if (quizErr || !createdQuiz) {
    throw new Error(`Failed to store quiz results: ${quizErr?.message ?? "unknown"}`);
  }

  // Schedule each quizzed word via FSRS (Good=3 for correct, Again=1 for mistake)
  for (let i = 0; i < payload.answers.length; i += 1) {
    const answer = payload.answers[i];
    if (!answer) continue;
    const subEventId = deterministicUuidFromSeed(`${payload.clientQuizId}:${answer.wordId}:${i}`);
    await applyReviewMutation(supabase, userId, {
      wordId: answer.wordId,
      rating: answer.isCorrect ? 3 : 1,
      mode: "quiz",
      clientEventId: subEventId,
      reviewedAt: completedAt.toISOString(),
      studyMinutesDelta: 0,
    });
  }

  await incrementDailyStats(supabase, userId, toIsoDateKey(completedAt), {
    quizzes: 1,
    studyMinutes: Math.max(1, Math.round(payload.durationSeconds / 60)),
  });

  return {
    duplicate: false,
    quizResult: createdQuiz as QuizResult,
  };
}

export async function upsertStudySession(
  supabase: SupabaseClient,
  userId: string,
  payload: SessionUpsertInput,
) {
  const { data, error } = await supabase
    .from("study_sessions")
    .upsert(
      {
        user_id: userId,
        client_session_id: payload.clientSessionId,
        session_type: payload.sessionType,
        cefr_filter: payload.cefrFilter ?? null,
        target_count: payload.targetCount,
        completed_count: payload.completedCount,
        correct_count: payload.correctCount,
        incorrect_count: payload.incorrectCount,
        status: payload.status,
        word_ids: payload.wordIds,
        current_index: payload.currentIndex,
        ended_at: payload.status === "completed" ? new Date().toISOString() : null,
      },
      { onConflict: "user_id,client_session_id" },
    )
    .select("*")
    .single();

  if (error) throw new Error(`Failed to save study session: ${error.message}`);
  return data;
}

export function computeStreakDays(stats: DailyStat[], todayDate: Date = new Date()): number {
  const activeDates = new Set(
    stats
      .filter(
        (s) =>
          s.new_words_learned > 0 ||
          s.reviews_completed > 0 ||
          s.quizzes_completed > 0,
      )
      .map((s) => s.stat_date),
  );

  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date(todayDate);
  const todayKey = toIsoDateKey(cursor);

  // Allow streak to continue if user hasn't studied yet today, as long as yesterday was active
  if (!activeDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDates.has(toIsoDateKey(cursor))) {
      return 0;
    }
  }

  while (activeDates.has(toIsoDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export async function getDashboardAndAnalytics(
  supabase: SupabaseClient,
  userId: string,
  profile: Profile,
): Promise<{
  dashboard: DashboardSummary;
  analytics: {
    dailyStats: DailyStat[];
    quizResults: QuizResult[];
    recentLogs: ReviewLog[];
    totalMastered: number;
    totalBeingLearned: number;
    awaitingReview: number;
    quizAccuracyPct: number;
    totalCorrect: number;
    totalIncorrect: number;
    weakestGroups: Array<{ group: string; avgWeakness: number; wordCount: number }>;
  };
}> {
  const [words, dailyStatsRes, recentLogsRes, quizRes] = await Promise.all([
    listUserWordSummaries(supabase, userId),
    supabase
      .from("daily_stats")
      .select("*")
      .eq("user_id", userId)
      .order("stat_date", { ascending: true })
      .limit(90),
    supabase
      .from("review_logs")
      .select("*")
      .eq("user_id", userId)
      .order("reviewed_at", { ascending: false })
      .limit(40),
    supabase
      .from("quiz_results")
      .select("*")
      .eq("user_id", userId)
      .order("completed_at", { ascending: false })
      .limit(30),
  ]);

  if (dailyStatsRes.error) throw new Error(dailyStatsRes.error.message);
  if (recentLogsRes.error) throw new Error(recentLogsRes.error.message);
  if (quizRes.error) throw new Error(quizRes.error.message);

  const dailyStats = (dailyStatsRes.data ?? []) as DailyStat[];
  const recentLogs = (recentLogsRes.data ?? []) as ReviewLog[];
  const quizResults = (quizRes.data ?? []) as QuizResult[];

  const now = new Date();
  const todayKey = toIsoDateKey(now);
  const todayStat = dailyStats.find((s) => s.stat_date === todayKey);

  const wordMap = new Map(words.map((w) => [w.id, w]));

  let learnedWords = 0;
  let learningWords = 0;
  let totalMastered = 0;
  let dueReviewCount = 0;

  const cefrBuckets = new Map<
    CefrLevelCode,
    { level: CefrLevelCode; total: number; learned: number; mastered: number }
  >(
    CEFR_ORDER.map((level) => [
      level,
      { level, total: 0, learned: 0, mastered: 0 },
    ]),
  );

  for (const w of words) {
    const bucket = cefrBuckets.get(w.cefr_level);
    const status = w.progress?.status ?? "new";
    if (bucket) bucket.total += 1;

    if (status !== "new") {
      learnedWords += 1;
      if (bucket) bucket.learned += 1;
    }
    if (status === "learning" || status === "reviewing") {
      learningWords += 1;
    }
    if (status === "mastered") {
      totalMastered += 1;
      if (bucket) bucket.mastered += 1;
    }
    if (isWordDue(w.progress, now)) {
      dueReviewCount += 1;
    }
  }

  const weakWords = [...words]
    .filter((w) => computeWeaknessScore(w.progress) > 0)
    .sort((a, b) => computeWeaknessScore(b.progress) - computeWeaknessScore(a.progress))
    .slice(0, 6);

  // Last 7 days activity
  const statsByDate = new Map(dailyStats.map((s) => [s.stat_date, s]));
  const weeklyActivity: DashboardSummary["weeklyActivity"] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    const dateKey = toIsoDateKey(d);
    const stat = statsByDate.get(dateKey);
    weeklyActivity.push({
      date: dateKey,
      label: new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(d),
      newWords: stat?.new_words_learned ?? 0,
      reviews: stat?.reviews_completed ?? 0,
    });
  }

  const totalCorrect = dailyStats.reduce((sum, s) => sum + s.correct_answers, 0);
  const totalIncorrect = dailyStats.reduce((sum, s) => sum + s.incorrect_answers, 0);
  const quizAccuracyPct =
    quizResults.length > 0
      ? Number(
          (
            quizResults.reduce((sum, q) => sum + Number(q.accuracy_pct), 0) /
            quizResults.length
          ).toFixed(1),
        )
      : 0;

  // Weakest CEFR + POS groups
  const groupAcc = new Map<string, { sum: number; count: number }>();
  for (const w of words) {
    const score = computeWeaknessScore(w.progress);
    if (score <= 0) continue;
    const key = `${w.cefr_level} · ${w.part_of_speech}`;
    const entry = groupAcc.get(key) ?? { sum: 0, count: 0 };
    entry.sum += score;
    entry.count += 1;
    groupAcc.set(key, entry);
  }
  const weakestGroups = Array.from(groupAcc.entries())
    .map(([group, val]) => ({
      group,
      avgWeakness: Number((val.sum / val.count).toFixed(2)),
      wordCount: val.count,
    }))
    .sort((a, b) => b.avgWeakness - a.avgWeakness)
    .slice(0, 6);

  return {
    dashboard: {
      profile,
      totalWords: words.length,
      learnedWords,
      learningWords,
      dueReviewCount,
      streakDays: computeStreakDays(dailyStats, now),
      todayNewWords: todayStat?.new_words_learned ?? 0,
      todayReviews: todayStat?.reviews_completed ?? 0,
      dailyTarget: profile.daily_new_word_goal,
      weeklyActivity,
      cefrProgress: CEFR_ORDER.map((l) => cefrBuckets.get(l)!),
      recentLogs: recentLogs.slice(0, 8).map((log) => ({
        id: log.id,
        wordId: log.word_id,
        word: wordMap.get(log.word_id)?.word ?? "Word",
        rating: log.rating,
        mode: log.mode,
        wasCorrect: log.was_correct,
        reviewedAt: log.reviewed_at,
      })),
      weakWords,
    },
    analytics: {
      dailyStats,
      quizResults,
      recentLogs,
      totalMastered,
      totalBeingLearned: learningWords,
      awaitingReview: dueReviewCount,
      quizAccuracyPct,
      totalCorrect,
      totalIncorrect,
      weakestGroups,
    },
  };
}

export class DuplicateWordError extends Error {
  existingWordId?: string;
  constructor(message: string, existingWordId?: string) {
    super(message);
    this.name = "DuplicateWordError";
    this.existingWordId = existingWordId;
  }
}

export async function createWordsBatchForUser(
  supabase: SupabaseClient,
  userId: string,
  entries: Array<{
    word: string;
    lemma: string;
    ipa?: string | null;
    partOfSpeech: string;
    cefrLevel: CefrLevelCode;
    englishDefinition: string;
    uzbekTranslation: string;
    russianTranslation: string;
    usageNotes?: string | null;
    commonMistakes?: string | null;
    exampleSentence?: string;
    exampleUzbek?: string;
    exampleRussian?: string;
  }>,
  options?: {
    sourceType?: WordSourceType;
    unitId?: string | null;
    unitTitle?: string | null;
    modelUsed?: string;
  },
): Promise<{
  savedWords: WordBundle[];
  skippedDuplicates: Array<{ word: string; existingWordId?: string }>;
}> {
  const sourceType = options?.sourceType ?? "gemini";
  const explicitUnitId = await resolveOwnedUnitId(supabase, userId, options?.unitId);
  const unitId =
    explicitUnitId ??
    (options?.unitTitle?.trim()
      ? await resolveOrCreateUnit(supabase, userId, {
          source_type: sourceType,
          unit_title: options.unitTitle.trim(),
        })
      : null);

  const unitRecord = unitId
    ? ((
        await supabase
          .from("units")
          .select("*")
          .eq("id", unitId)
          .maybeSingle()
      ).data as Unit | null)
    : null;

  const { data: existingRows, error: existingErr } = await supabase
    .from("words")
    .select("id, normalized_word, part_of_speech")
    .eq("user_id", userId);

  if (existingErr) {
    throw new Error(`Failed to check existing vocabulary: ${existingErr.message}`);
  }

  const existingByKey = new Map<string, string>();
  const existingByNormalized = new Map<string, string>();
  for (const row of existingRows ?? []) {
    const norm = String(row.normalized_word);
    const pos = String(row.part_of_speech).toLowerCase();
    const id = String(row.id);
    existingByKey.set(`${norm}::${pos}`, id);
    if (!existingByNormalized.has(norm)) {
      existingByNormalized.set(norm, id);
    }
  }

  const skippedDuplicates: Array<{ word: string; existingWordId?: string }> = [];
  const prepared: Array<{
    wordRow: Record<string, unknown>;
    example?: {
      english_sentence: string;
      uzbek_translation: string;
      russian_translation: string;
    };
  }> = [];

  for (const entry of entries) {
    const cleanWord = entry.word.trim();
    const norm = normalizeWord(cleanWord);
    const pos = entry.partOfSpeech.trim().toLowerCase() || "noun";
    if (!norm) continue;

    const dupId =
      existingByKey.get(`${norm}::${pos}`) ?? existingByNormalized.get(norm);
    if (dupId) {
      skippedDuplicates.push({ word: cleanWord, existingWordId: dupId });
      continue;
    }

    existingByKey.set(`${norm}::${pos}`, "pending");
    existingByNormalized.set(norm, "pending");

    prepared.push({
      wordRow: {
        user_id: userId,
        is_public: false,
        word: cleanWord,
        normalized_word: norm,
        lemma: normalizeWord(entry.lemma || cleanWord),
        ipa: entry.ipa?.trim() || null,
        part_of_speech: pos,
        cefr_level: entry.cefrLevel,
        source_type: sourceType,
        unit_id: unitId,
        english_definition: entry.englishDefinition.trim(),
        uzbek_translation: entry.uzbekTranslation.trim(),
        russian_translation: entry.russianTranslation.trim(),
        usage_notes: entry.usageNotes?.trim() || null,
        common_mistakes: entry.commonMistakes?.trim() || null,
        ai_metadata: options?.modelUsed
          ? {
              model: options.modelUsed,
              analyzedAt: new Date().toISOString(),
            }
          : null,
      },
      example: entry.exampleSentence?.trim()
        ? {
            english_sentence: entry.exampleSentence.trim(),
            uzbek_translation: entry.exampleUzbek?.trim() ?? "",
            russian_translation: entry.exampleRussian?.trim() ?? "",
          }
        : undefined,
    });
  }

  if (prepared.length === 0) {
    return { savedWords: [], skippedDuplicates };
  }

  const BATCH_CHUNK = 150;
  const typedWords: WordRecord[] = [];
  const exampleMap = new Map<string, WordExample[]>();
  const progressMap = new Map<string, UserWordProgress>();

  for (let start = 0; start < prepared.length; start += BATCH_CHUNK) {
    const slice = prepared.slice(start, start + BATCH_CHUNK);
    const { data: insertedWords, error: insertErr } = await supabase
      .from("words")
      .insert(slice.map((p) => p.wordRow))
      .select("*");

    if (insertErr || !insertedWords) {
      throw new Error(`Failed to batch save words: ${insertErr?.message ?? "unknown"}`);
    }

    const chunkTyped = insertedWords as WordRecord[];
    typedWords.push(...chunkTyped);

    const exampleRows: Array<Record<string, unknown>> = [];
    const progressRows: Array<Record<string, unknown>> = [];

    chunkTyped.forEach((created, index) => {
      progressRows.push({
        user_id: userId,
        word_id: created.id,
        status: "new",
      });

      const ex = slice[index]?.example;
      if (ex) {
        exampleRows.push({
          word_id: created.id,
          user_id: userId,
          english_sentence: ex.english_sentence,
          uzbek_translation: ex.uzbek_translation,
          russian_translation: ex.russian_translation,
          sort_order: 0,
        });
      }
    });

    const [examplesRes, progressRes] = await Promise.all([
      exampleRows.length > 0
        ? supabase.from("word_examples").insert(exampleRows).select("*")
        : Promise.resolve({ data: [], error: null }),
      supabase.from("user_word_progress").insert(progressRows).select("*"),
    ]);

    if (examplesRes.error) {
      throw new Error(`Failed to save batch examples: ${examplesRes.error.message}`);
    }
    if (progressRes.error) {
      throw new Error(`Failed to initialize batch progress: ${progressRes.error.message}`);
    }

    for (const row of (examplesRes.data ?? []) as WordExample[]) {
      const list = exampleMap.get(row.word_id) ?? [];
      list.push(row);
      exampleMap.set(row.word_id, list);
    }

    for (const row of (progressRes.data ?? []) as UserWordProgress[]) {
      progressMap.set(row.word_id, row);
    }
  }

  const savedWords: WordBundle[] = typedWords.map((word) => ({
    ...word,
    examples: exampleMap.get(word.id) ?? [],
    relations: [],
    progress: progressMap.get(word.id) ?? null,
    unit: unitRecord,
  }));

  return { savedWords, skippedDuplicates };
}

export async function listUserDictionaries(
  supabase: SupabaseClient,
  userId: string,
  preloadedUnitIds?: Array<string | null>,
  preloadedUnits?: Unit[],
): Promise<SourceDictionary[]> {
  let units: Unit[];
  if (preloadedUnits) {
    units = preloadedUnits;
  } else {
    const unitsQuery = supabase
      .from("units")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (preloadedUnitIds) {
      const unitsRes = await unitsQuery;
      if (unitsRes.error) {
        throw new Error(`Failed to load source dictionaries: ${unitsRes.error.message}`);
      }
      units = (unitsRes.data ?? []) as Unit[];
    } else {
      const [unitsRes, wordsRes] = await Promise.all([
        unitsQuery,
        supabase
          .from("words")
          .select("unit_id")
          .eq("user_id", userId)
          .not("unit_id", "is", null),
      ]);
      if (unitsRes.error) {
        throw new Error(`Failed to load source dictionaries: ${unitsRes.error.message}`);
      }
      if (wordsRes.error) {
        throw new Error(`Failed to count dictionary words: ${wordsRes.error.message}`);
      }
      units = (unitsRes.data ?? []) as Unit[];
      preloadedUnitIds = (wordsRes.data ?? []).map((row) =>
        row.unit_id ? String(row.unit_id) : null,
      );
    }
  }

  const counts = new Map<string, number>();
  for (const unitId of preloadedUnitIds ?? []) {
    if (!unitId) continue;
    counts.set(unitId, (counts.get(unitId) ?? 0) + 1);
  }

  return units.map((unit) => ({
    id: unit.id,
    user_id: unit.user_id,
    source_type: unit.source_type,
    book_number: unit.book_number,
    unit_number: unit.unit_number,
    title: unit.title,
    cefr_level: unit.cefr_level,
    word_count: counts.get(unit.id) ?? 0,
    created_at: unit.created_at,
  }));
}

export async function createUserDictionary(
  supabase: SupabaseClient,
  userId: string,
  input: {
    title: string;
    sourceType: WordSourceType;
    cefrLevel?: CefrLevelCode | null;
  },
): Promise<SourceDictionary> {
  const cleanTitle = input.title.trim();

  const { data: existing, error: existingErr } = await supabase
    .from("units")
    .select("*")
    .eq("user_id", userId)
    .ilike("title", cleanTitle)
    .is("book_number", null)
    .is("unit_number", null)
    .maybeSingle();

  if (existingErr) {
    throw new Error(`Failed to check existing dictionaries: ${existingErr.message}`);
  }

  if (existing) {
    const { count } = await supabase
      .from("words")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("unit_id", existing.id);

    const typed = existing as Unit;
    return {
      ...typed,
      word_count: count ?? 0,
    };
  }

  const { data: created, error } = await supabase
    .from("units")
    .insert({
      user_id: userId,
      source_type: input.sourceType,
      book_number: null,
      unit_number: null,
      title: cleanTitle,
      cefr_level: input.cefrLevel ?? null,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(`Failed to create dictionary: ${error?.message ?? "unknown"}`);
  }

  const typed = created as Unit;
  return {
    ...typed,
    word_count: 0,
  };
}

export async function deleteUserDictionary(
  supabase: SupabaseClient,
  userId: string,
  dictionaryId: string,
  deleteWords: boolean,
): Promise<{ deletedWordsCount: number; deletedDictionary: boolean }> {
  const { data: owned, error: findErr } = await supabase
    .from("units")
    .select("id")
    .eq("id", dictionaryId)
    .eq("user_id", userId)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Failed to inspect dictionary: ${findErr.message}`);
  }
  if (!owned) {
    return { deletedWordsCount: 0, deletedDictionary: false };
  }

  let deletedWordsCount = 0;
  if (deleteWords) {
    const { data: deletedWords, error: delWordsErr } = await supabase
      .from("words")
      .delete()
      .eq("user_id", userId)
      .eq("unit_id", dictionaryId)
      .select("id");

    if (delWordsErr) {
      throw new Error(`Failed to delete dictionary words: ${delWordsErr.message}`);
    }
    deletedWordsCount = deletedWords?.length ?? 0;
  } else {
    const { error: detachErr } = await supabase
      .from("words")
      .update({ unit_id: null })
      .eq("user_id", userId)
      .eq("unit_id", dictionaryId);

    if (detachErr) {
      throw new Error(`Failed to detach dictionary words: ${detachErr.message}`);
    }
  }

  const { error: delUnitErr } = await supabase
    .from("units")
    .delete()
    .eq("id", dictionaryId)
    .eq("user_id", userId);

  if (delUnitErr) {
    throw new Error(`Failed to delete dictionary: ${delUnitErr.message}`);
  }

  return { deletedWordsCount, deletedDictionary: true };
}

export async function deleteWordsBySourceType(
  supabase: SupabaseClient,
  userId: string,
  sourceType: WordSourceType,
): Promise<{ deletedWordsCount: number }> {
  const { data: deletedWords, error } = await supabase
    .from("words")
    .delete()
    .eq("user_id", userId)
    .eq("source_type", sourceType)
    .select("id");

  if (error) {
    throw new Error(`Failed to delete words for source "${sourceType}": ${error.message}`);
  }

  return { deletedWordsCount: deletedWords?.length ?? 0 };
}

export async function importReferencePackForUser(
  supabase: SupabaseClient,
  userId: string,
  packId: string,
): Promise<{
  dictionary: SourceDictionary;
  savedWords: WordBundle[];
  skippedDuplicates: Array<{ word: string; existingWordId?: string }>;
}> {
  const pack = getReferencePackById(packId);
  if (!pack) {
    throw new Error(`Unknown reference pack: ${packId}`);
  }

  const dictionary = await createUserDictionary(supabase, userId, {
    title: pack.dictionaryTitle,
    sourceType: "cefr",
    cefrLevel: pack.items[0]?.cefrLevel ?? null,
  });

  const { savedWords, skippedDuplicates } = await createWordsBatchForUser(
    supabase,
    userId,
    pack.items.map((item) => ({
      word: item.word,
      lemma: item.lemma,
      ipa: item.ipa,
      partOfSpeech: item.partOfSpeech,
      cefrLevel: item.cefrLevel,
      englishDefinition: item.englishDefinition,
      uzbekTranslation: item.uzbekTranslation,
      russianTranslation: item.russianTranslation,
      usageNotes: `${item.tableTag} · ${item.helperForm}. ${item.usageNotes}`,
      commonMistakes: item.commonMistakes,
      exampleSentence: item.exampleSentence,
      exampleUzbek: item.exampleUzbek,
      exampleRussian: item.exampleRussian,
    })),
    {
      sourceType: "cefr",
      unitId: dictionary.id,
      modelUsed: "curated-reference-table",
    },
  );

  return {
    dictionary: {
      ...dictionary,
      word_count: dictionary.word_count + savedWords.length,
    },
    savedWords,
    skippedDuplicates,
  };
}

export async function deleteReferencePackForUser(
  supabase: SupabaseClient,
  userId: string,
  packId: string,
): Promise<{ deletedWordsCount: number; deletedDictionary: boolean }> {
  const pack = getReferencePackById(packId);
  if (!pack) {
    throw new Error(`Unknown reference pack: ${packId}`);
  }

  const { data: existing, error } = await supabase
    .from("units")
    .select("id")
    .eq("user_id", userId)
    .ilike("title", pack.dictionaryTitle)
    .is("book_number", null)
    .is("unit_number", null)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to find reference pack dictionary: ${error.message}`);
  }

  if (!existing?.id) {
    return { deletedWordsCount: 0, deletedDictionary: false };
  }

  return deleteUserDictionary(supabase, userId, String(existing.id), true);
}
