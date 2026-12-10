"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  GraduationCap,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Table2,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { PronunciationControls, SpeakButton } from "@/components/ui/speak-button";
import { prefetchSmartSpeech } from "@/lib/tts/client";
import { evaluateRecallGuess } from "@/lib/study/recall-check";
import {
  guestApplyWordReview,
  guestCreateWord,
  guestSaveTableProgress,
} from "@/lib/auth/guest-client";
import type {
  ReferencePackId,
  ReferenceTableItem,
  ReferenceTablePack,
} from "@/lib/data/reference-tables";
import {
  getReferencePackMetaById,
  loadReferenceTablePacks,
  REFERENCE_TABLE_META,
  type ReferenceTablePackMeta,
} from "@/lib/data/reference-tables-meta";
import {
  buildTableProgressKey,
  enqueueOfflineMutation,
  getTableStudyProgress,
  saveTableStudyProgress,
  upsertCachedWord,
  type TableStudyProgressRecord,
} from "@/lib/offline/db";
import {
  resolveClientDictionaries,
  resolveClientWords,
} from "@/lib/offline/hydration";
import { scheduleWordReview } from "@/lib/srs/fsrs";
import { createUuid, normalizeWord } from "@/lib/utils";
import type {
  CefrLevelCode,
  InterfaceLanguage,
  SourceDictionary,
  StudySession,
  WordBundle,
  WordExample,
} from "@/types/database";

type StudySourceMode = "vocabulary" | "tables";

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

function RecallComparisonBanner({
  guess,
  uzbek,
  russian,
  english,
  language,
}: {
  guess: string;
  uzbek: string;
  russian: string;
  english?: string;
  language: InterfaceLanguage;
}) {
  const result = evaluateRecallGuess(guess, { uzbek, russian, english });
  if (result.status === "empty") return null;

  const palette =
    result.status === "exact"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : result.status === "close"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-rose-200 bg-rose-50 text-rose-700";

  const badgeLabel =
    result.status === "exact"
      ? language === "uz"
        ? "To'g'ri!"
        : language === "ru"
          ? "Верно!"
          : "Exact match!"
      : result.status === "close"
        ? language === "uz"
          ? "Yaqin!"
          : language === "ru"
            ? "Близко!"
            : "Close!"
        : language === "uz"
          ? "Farqli"
          : language === "ru"
            ? "Отличается"
            : "Different";

  const yourAnswerLabel =
    language === "uz"
      ? "Siz yozdingiz"
      : language === "ru"
        ? "Ваш ответ"
        : "Your answer";
  const actualLabel =
    language === "uz"
      ? "Asl ma'no"
      : language === "ru"
        ? "Точный перевод"
        : "Actual meaning";

  return (
    <div className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${palette}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">
          {yourAnswerLabel}: <span className="font-mono">&ldquo;{guess.trim()}&rdquo;</span>
        </span>
        <span className="inline-flex items-center rounded-full bg-white/80 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
          {badgeLabel} · {result.scorePct}%
        </span>
      </div>
      {result.matchedTarget && (
        <p className="opacity-90">
          <span className="font-semibold">{actualLabel}: </span>
          {result.matchedTarget}
        </p>
      )}
    </div>
  );
}

export function LearnClient({
  initialWords,
  initialDictionaries = [],
  initialSessions,
  dailyTarget,
  todayNewWords,
}: {
  initialWords: WordBundle[];
  initialDictionaries?: SourceDictionary[];
  initialSessions: StudySession[];
  dailyTarget: number;
  todayNewWords: number;
}) {
  const searchParams = useSearchParams();
  const initialTableParam = searchParams.get("table");
  const initialDictParam = searchParams.get("dict");

  const validInitialPack = initialTableParam
    ? getReferencePackMetaById(initialTableParam)
    : undefined;

  const { dict, language, isOnline, isGuest, profile, triggerSync } =
    useAppContext();

  const [studyMode, setStudyMode] = useState<StudySourceMode>(() =>
    validInitialPack ? "tables" : "vocabulary",
  );
  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [dictionaries, setDictionaries] =
    useState<SourceDictionary[]>(initialDictionaries);

  // Vocabulary study controls
  const [dictionaryFilter, setDictionaryFilter] = useState<string>(() =>
    initialDictParam || "all",
  );
  const [batchSize, setBatchSize] = useState<number>(Math.min(15, dailyTarget));
  const [cefrFilter, setCefrFilter] = useState<CefrLevelCode | "all">("all");
  const [sessionId, setSessionId] = useState<string>(createUuid());
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [recallGuess, setRecallGuess] = useState("");
  const [completedInSession, setCompletedInSession] = useState(0);
  const [correctInSession, setCorrectInSession] = useState(0);
  const [pausedSession, setPausedSession] = useState<StudySession | null>(
    initialSessions.find((s) => s.status === "paused" || s.status === "in_progress") ?? null,
  );
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);

  // Reference Table study controls
  const [loadedPacks, setLoadedPacks] = useState<ReferenceTablePack[] | null>(
    null,
  );
  const [selectedPackId, setSelectedPackId] = useState<ReferencePackId>(() =>
    validInitialPack ? validInitialPack.id : REFERENCE_TABLE_META[0]!.id,
  );
  const [tableCefrFilter, setTableCefrFilter] = useState<CefrLevelCode | "all">("all");
  const [tableScope, setTableScope] = useState<"unstudied" | "all">("unstudied");
  const [tableBatchSize, setTableBatchSize] = useState<number>(15);
  const [tableProgressMap, setTableProgressMap] = useState<
    Record<string, TableStudyProgressRecord>
  >({});
  const [tableQueue, setTableQueue] = useState<ReferenceTableItem[]>([]);
  const [tableIndex, setTableIndex] = useState(0);
  const [tableActive, setTableActive] = useState(false);
  const [tableDone, setTableDone] = useState(false);
  const [tableRevealed, setTableRevealed] = useState(false);
  const [tableGuess, setTableGuess] = useState("");
  const [tableStudiedCount, setTableStudiedCount] = useState(0);
  const [tableKnownCount, setTableKnownCount] = useState(0);
  const [savingTableWord, setSavingTableWord] = useState(false);
  const [tableSaveToast, setTableSaveToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void resolveClientWords(initialWords, isOnline, isGuest).then((resolved) => {
      if (active) setWords(resolved);
    });
    void resolveClientDictionaries(initialDictionaries, isOnline, isGuest).then(
      (resolved) => {
        if (active) setDictionaries(resolved);
      },
    );
    void getTableStudyProgress().then((map) => {
      if (active) setTableProgressMap(map);
    });
    return () => {
      active = false;
    };
  }, [initialWords, initialDictionaries, isOnline, isGuest]);

  useEffect(() => {
    if (studyMode !== "tables" || loadedPacks !== null) return;
    let active = true;
    void loadReferenceTablePacks().then((packs) => {
      if (active) setLoadedPacks(packs);
    });
    return () => {
      active = false;
    };
  }, [studyMode, loadedPacks]);

  const unstudiedPool = useMemo(() => {
    return words.filter((w) => {
      const status = w.progress?.status ?? "new";
      if (status !== "new") return false;
      if (cefrFilter !== "all" && w.cefr_level !== cefrFilter) return false;
      if (dictionaryFilter !== "all" && w.unit_id !== dictionaryFilter) {
        return false;
      }
      return true;
    });
  }, [words, cefrFilter, dictionaryFilter]);

  const wordById = useMemo(() => {
    const map = new Map<string, WordBundle>();
    for (const w of words) {
      map.set(w.id, w);
    }
    return map;
  }, [words]);

  const currentWord = useMemo(() => {
    const id = queueIds[index];
    return id ? (wordById.get(id) ?? null) : null;
  }, [queueIds, index, wordById]);

  useEffect(() => {
    if (!sessionActive || queueIds.length === 0) return;
    const upcomingTexts = queueIds
      .slice(index, index + 3)
      .map((id) => wordById.get(id)?.word ?? "")
      .filter(Boolean);
    if (upcomingTexts.length > 0) {
      prefetchSmartSpeech(upcomingTexts);
    }
  }, [sessionActive, queueIds, index, wordById]);

  useEffect(() => {
    if (!tableActive || tableQueue.length === 0) return;
    const upcomingTexts = tableQueue
      .slice(tableIndex, tableIndex + 3)
      .map((item) => item.word)
      .filter(Boolean);
    if (upcomingTexts.length > 0) {
      prefetchSmartSpeech(upcomingTexts);
    }
  }, [tableActive, tableQueue, tableIndex]);

  const activePackMeta = useMemo(
    () =>
      getReferencePackMetaById(selectedPackId) ?? REFERENCE_TABLE_META[0]!,
    [selectedPackId],
  );

  const activePack = useMemo(
    () => loadedPacks?.find((pack) => pack.id === selectedPackId) ?? null,
    [loadedPacks, selectedPackId],
  );

  const packStudiedStats = useMemo(() => {
    const stats = new Map<ReferencePackId, { known: number; total: number }>();
    for (const meta of REFERENCE_TABLE_META) {
      const fullPack = loadedPacks?.find((p) => p.id === meta.id);
      if (!fullPack) {
        stats.set(meta.id, { known: 0, total: meta.itemCount });
        continue;
      }
      let known = 0;
      for (const item of fullPack.items) {
        const rec = tableProgressMap[buildTableProgressKey(fullPack.id, item.word)];
        if (rec?.known) known += 1;
      }
      stats.set(meta.id, { known, total: meta.itemCount });
    }
    return stats;
  }, [loadedPacks, tableProgressMap]);

  const tablePool = useMemo(() => {
    if (!activePack) return [];
    return activePack.items.filter((item) => {
      if (tableCefrFilter !== "all" && item.cefrLevel !== tableCefrFilter) {
        return false;
      }
      if (tableScope === "unstudied") {
        const rec =
          tableProgressMap[buildTableProgressKey(activePack.id, item.word)];
        if (rec?.known) return false;
      }
      return true;
    });
  }, [activePack, tableCefrFilter, tableScope, tableProgressMap]);

  const currentTableItem = tableQueue[tableIndex] ?? null;

  const existingWordNorms = useMemo(
    () => new Set(words.map((w) => w.normalized_word)),
    [words],
  );

  function hydrateSessionExamples(targetIds: string[]) {
    if (isGuest || !isOnline || targetIds.length === 0) return;
    const missingIds = targetIds
      .filter((id) => {
        const w = wordById.get(id);
        return w && w.examples.length === 0;
      })
      .slice(0, 60);
    if (missingIds.length === 0) return;

    void (async () => {
      try {
        const res = await fetch("/api/vocabulary/examples", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wordIds: missingIds }),
        });
        if (!res.ok) return;
        const payload = (await res.json()) as {
          examplesByWordId?: Record<string, WordExample[]>;
        };
        const map = payload.examplesByWordId;
        if (!map || Object.keys(map).length === 0) return;
        setWords((prev) =>
          prev.map((w) => {
            const fetched = map[w.id];
            return fetched && fetched.length > 0 ? { ...w, examples: fetched } : w;
          }),
        );
      } catch {
        // Examples stay gracefully optional if fetch fails
      }
    })();
  }

  function startNewSession() {
    const chosen = unstudiedPool.slice(0, batchSize).map((w) => w.id);
    if (chosen.length === 0) return;
    const newId = createUuid();
    setSessionId(newId);
    setQueueIds(chosen);
    setIndex(0);
    setCompletedInSession(0);
    setCorrectInSession(0);
    setRevealed(false);
    setRecallGuess("");
    setSessionDone(false);
    setSessionActive(true);
    hydrateSessionExamples(chosen);
  }

  function resumePausedSession() {
    if (!pausedSession) return;
    setSessionId(pausedSession.client_session_id);
    setQueueIds(pausedSession.word_ids);
    setIndex(
      Math.min(
        pausedSession.current_index,
        Math.max(0, pausedSession.word_ids.length - 1),
      ),
    );
    setCompletedInSession(pausedSession.completed_count);
    setCorrectInSession(pausedSession.correct_count);
    setRevealed(false);
    setRecallGuess("");
    setSessionDone(false);
    setSessionActive(true);
    hydrateSessionExamples(pausedSession.word_ids);
    setPausedSession(null);
  }

  async function persistSessionCheckpoint(
    status: "in_progress" | "paused" | "completed",
    nextIndex: number,
    nextCompleted: number,
    nextCorrect: number,
  ) {
    if (isGuest) return;
    const payload = {
      clientSessionId: sessionId,
      sessionType: "learn" as const,
      cefrFilter: cefrFilter === "all" ? null : cefrFilter,
      targetCount: queueIds.length || batchSize,
      completedCount: nextCompleted,
      correctCount: nextCorrect,
      incorrectCount: Math.max(0, nextCompleted - nextCorrect),
      status,
      wordIds: queueIds,
      currentIndex: nextIndex,
    };

    if (isOnline) {
      try {
        await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        return;
      } catch {
        // Fallback to offline queue
      }
    }

    await enqueueOfflineMutation({
      clientEventId: createUuid(),
      kind: "session",
      createdAt: new Date().toISOString(),
      attempts: 0,
      payload,
    });
  }

  async function handlePause() {
    await persistSessionCheckpoint(
      "paused",
      index,
      completedInSession,
      correctInSession,
    );
    setSessionActive(false);
    setPausedSession({
      id: sessionId,
      user_id: "",
      client_session_id: sessionId,
      session_type: "learn",
      cefr_filter: cefrFilter === "all" ? null : cefrFilter,
      target_count: queueIds.length,
      completed_count: completedInSession,
      correct_count: correctInSession,
      incorrect_count: completedInSession - correctInSession,
      status: "paused",
      word_ids: queueIds,
      current_index: index,
      started_at: new Date().toISOString(),
      ended_at: null,
      updated_at: new Date().toISOString(),
    });
  }

  function handleWordDecision(known: boolean) {
    if (!currentWord || !sessionActive) return;
    const wordSnapshot = currentWord;
    const rating: 2 | 3 = known ? 3 : 2;
    const nextCompleted = completedInSession + 1;
    const nextCorrect = correctInSession + (known ? 1 : 0);
    const nextIdx = index + 1;
    const finished = nextIdx >= queueIds.length;

    // Advance card immediately (0ms perceived transition)
    setCompletedInSession(nextCompleted);
    setCorrectInSession(nextCorrect);
    setRevealed(false);
    setRecallGuess("");
    if (finished) {
      setSessionActive(false);
      setSessionDone(true);
    } else {
      setIndex(nextIdx);
    }

    // Persist review, local cache, and periodic session checkpoint in the background
    void (async () => {
      if (isGuest) {
        const updatedBundle = await guestApplyWordReview(
          wordSnapshot,
          rating,
          profile,
        );
        setWords((prev) =>
          prev.map((w) => (w.id === wordSnapshot.id ? updatedBundle : w)),
        );
        return;
      }

      const clientEventId = createUuid();
      const now = new Date();
      const scheduled = await scheduleWordReview(
        wordSnapshot.progress,
        wordSnapshot.id,
        rating,
        now,
      );

      const updatedBundle: WordBundle = {
        ...wordSnapshot,
        progress: {
          id: wordSnapshot.progress?.id ?? createUuid(),
          user_id: wordSnapshot.progress?.user_id ?? "",
          word_id: wordSnapshot.id,
          created_at: wordSnapshot.progress?.created_at ?? now.toISOString(),
          updated_at: now.toISOString(),
          ...scheduled.nextProgress,
        },
      };

      setWords((prev) =>
        prev.map((w) => (w.id === wordSnapshot.id ? updatedBundle : w)),
      );
      await upsertCachedWord(updatedBundle);

      const reviewPayload = {
        wordId: wordSnapshot.id,
        rating,
        mode: "learn" as const,
        clientEventId,
        reviewedAt: now.toISOString(),
        studyMinutesDelta: 0,
      };

      let sentOnline = false;
      if (isOnline) {
        try {
          const res = await fetch("/api/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(reviewPayload),
          });
          if (res.ok) sentOnline = true;
        } catch {
          sentOnline = false;
        }
      }

      if (!sentOnline) {
        await enqueueOfflineMutation({
          clientEventId,
          kind: "review",
          createdAt: now.toISOString(),
          attempts: 0,
          payload: reviewPayload,
        });
        if (isOnline) void triggerSync();
      }

      if (finished || nextCompleted % 5 === 0) {
        await persistSessionCheckpoint(
          finished ? "completed" : "in_progress",
          nextIdx,
          nextCompleted,
          nextCorrect,
        );
      }
    })();
  }

  function startTableSession() {
    const chosen = tablePool.slice(0, tableBatchSize);
    if (chosen.length === 0) return;
    setTableQueue(chosen);
    setTableIndex(0);
    setTableRevealed(false);
    setTableGuess("");
    setTableStudiedCount(0);
    setTableKnownCount(0);
    setTableDone(false);
    setTableSaveToast(null);
    setTableActive(true);
  }

  function handleTableDecision(known: boolean) {
    if (!currentTableItem) return;
    const itemSnapshot = currentTableItem;
    const packId = activePackMeta.id;
    const nextIdx = tableIndex + 1;

    setTableStudiedCount((c) => c + 1);
    if (known) setTableKnownCount((c) => c + 1);
    setTableRevealed(false);
    setTableGuess("");
    setTableSaveToast(null);

    if (nextIdx >= tableQueue.length) {
      setTableActive(false);
      setTableDone(true);
    } else {
      setTableIndex(nextIdx);
    }

    void (async () => {
      const record = isGuest
        ? await guestSaveTableProgress(
            { packId, word: itemSnapshot.word, known },
            profile,
          )
        : await saveTableStudyProgress({
            packId,
            word: itemSnapshot.word,
            known,
          });
      setTableProgressMap((prev) => ({ ...prev, [record.key]: record }));
    })();
  }

  async function handleSaveTableWordToLibrary(item: ReferenceTableItem) {
    if (savingTableWord) return;
    if (existingWordNorms.has(normalizeWord(item.word))) {
      setTableSaveToast(
        language === "uz"
          ? "Bu so'z allaqachon shaxsiy lug'atingizda bor."
          : language === "ru"
            ? "Это слово уже есть в вашем словаре."
            : "Already in your personal vocabulary.",
      );
      return;
    }

    setSavingTableWord(true);
    setTableSaveToast(null);
    try {
      const notes = `${item.helperForm ? `${item.helperForm}. ` : ""}${item.usageNotes}`.trim();
      if (isGuest) {
        const created = await guestCreateWord(
          {
            word: item.word,
            lemma: item.lemma,
            ipa: item.ipa,
            part_of_speech: item.partOfSpeech,
            cefr_level: item.cefrLevel,
            source_type: "cefr",
            english_definition: item.englishDefinition,
            uzbek_translation: item.uzbekTranslation,
            russian_translation: item.russianTranslation,
            usage_notes: notes,
            common_mistakes: item.commonMistakes,
            examples: item.exampleSentence
              ? [
                {
                  english_sentence: item.exampleSentence,
                  uzbek_translation: item.exampleUzbek,
                  russian_translation: item.exampleRussian,
                },
              ]
              : [],
          },
          profile,
        );
        setWords((prev) => [created, ...prev]);
        setTableSaveToast(
          language === "uz"
            ? `"${item.word}" shaxsiy lug'atingizga qo'shildi.`
            : language === "ru"
              ? `«${item.word}» добавлено в словарь.`
              : `Saved "${item.word}" to your library.`,
        );
      } else {
        const res = await fetch("/api/vocabulary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            word: item.word,
            lemma: item.lemma,
            ipa: item.ipa,
            part_of_speech: item.partOfSpeech,
            cefr_level: item.cefrLevel,
            source_type: "cefr",
            english_definition: item.englishDefinition,
            uzbek_translation: item.uzbekTranslation,
            russian_translation: item.russianTranslation,
            usage_notes: notes,
            common_mistakes: item.commonMistakes,
            examples: item.exampleSentence
              ? [
                {
                  english_sentence: item.exampleSentence,
                  uzbek_translation: item.exampleUzbek,
                  russian_translation: item.exampleRussian,
                },
              ]
              : [],
            relations: [],
          }),
        });
        if (res.ok) {
          const payload = (await res.json()) as { word?: WordBundle };
          if (payload.word) {
            setWords((prev) => [payload.word!, ...prev]);
            await upsertCachedWord(payload.word);
          }
          setTableSaveToast(
            language === "uz"
              ? `"${item.word}" shaxsiy lug'atingizga qo'shildi.`
              : language === "ru"
                ? `«${item.word}» добавлено в словарь.`
                : `Saved "${item.word}" to your library.`,
          );
        }
      }
    } finally {
      setSavingTableWord(false);
    }
  }

  const getPackTitle = (pack: ReferenceTablePackMeta) =>
    language === "uz"
      ? pack.titleUz
      : language === "ru"
        ? pack.titleRu
        : pack.titleEn;

  const helperColumnLabel =
    language === "uz"
      ? activePackMeta.helperColumnUz
      : language === "ru"
        ? activePackMeta.helperColumnRu
        : activePackMeta.helperColumnEn;

  const labels =
    language === "uz"
      ? {
        vocabTab: "Shaxsiy lug'at",
        tablesTab: "Tayyor jadvallar (8 to'plam)",
        sourceDictLabel: "Manba lug'at",
        allDicts: "Barcha so'zlar",
        tableScopeLabel: "Qaysi so'zlar",
        scopeUnstudied: "Faqat o'rganilmaganlar",
        scopeAll: "Barchasi (qayta ko'rish)",
        tableStudiedStat: (k: number, t: number) => `${k} / ${t} o'rganildi`,
        saveWordBtn: "Lug'atimga qo'shish",
        savedWordBadge: "Lug'atingizda",
        commonTrap: "Ko'p uchraydigan xato",
        usageNote: "Ishlatilish qoidasi",
        startTableBtn: "Jadval mashqini boshlash",
        emptyTablePool: "Tanlangan filtr bo'yicha o'rganilmagan so'z qolmadi.",
        showAllBtn: "Barchasini qayta ko'rish",
      }
      : language === "ru"
        ? {
          vocabTab: "Личный словарь",
          tablesTab: "Таблицы (8 наборов)",
          sourceDictLabel: "Словарь-источник",
          allDicts: "Все слова",
          tableScopeLabel: "Режим отбора",
          scopeUnstudied: "Только неизученные",
          scopeAll: "Все подряд (повтор)",
          tableStudiedStat: (k: number, t: number) => `Изучено: ${k} / ${t}`,
          saveWordBtn: "В мой словарь",
          savedWordBadge: "В словаре",
          commonTrap: "Частая ошибка",
          usageNote: "Примечание",
          startTableBtn: "Начать урок по таблице",
          emptyTablePool: "В этом фильтре не осталось неизученных элементов.",
          showAllBtn: "Повторить все",
        }
        : {
          vocabTab: "My Vocabulary",
          tablesTab: "Reference Tables (8 packs)",
          sourceDictLabel: "Source dictionary",
          allDicts: "All words",
          tableScopeLabel: "Selection",
          scopeUnstudied: "Unstudied only",
          scopeAll: "All items (review)",
          tableStudiedStat: (k: number, t: number) => `${k} / ${t} studied`,
          saveWordBtn: "Save to Library",
          savedWordBadge: "In library",
          commonTrap: "Common mistake trap",
          usageNote: "Usage note",
          startTableBtn: "Start Table Session",
          emptyTablePool: "No unstudied items left in this filter.",
          showAllBtn: "Review all items",
        };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-slate-900">
            {dict.learn.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {dict.learn.subtitle} · {todayNewWords}/{dailyTarget}
          </p>
        </div>

        {/* Source Switcher: My Vocabulary vs Reference Tables */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setStudyMode("vocabulary");
              setTableActive(false);
            }}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${studyMode === "vocabulary"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <BookOpen className="h-4 w-4 text-indigo-600" />
            <span>{labels.vocabTab}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStudyMode("tables");
              setSessionActive(false);
            }}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${studyMode === "tables"
              ? "bg-white text-indigo-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
              }`}
          >
            <Table2 className="h-4 w-4 text-indigo-600" />
            <span>{labels.tablesTab}</span>
          </button>
        </div>
      </div>

      {/* MODE 1: PERSONAL VOCABULARY & SOURCE DICTIONARIES */}
      {studyMode === "vocabulary" && (
        <>
          {!sessionActive &&
            pausedSession &&
            pausedSession.word_ids.length > pausedSession.current_index && (
              <Card className="border-indigo-600/40 bg-indigo-50/50">
                <CardContent className="p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-slate-900">
                      {dict.learn.resumeSession}
                    </p>
                    <p className="text-xs text-indigo-700">
                      {pausedSession.current_index} / {pausedSession.word_ids.length}
                    </p>
                  </div>
                  <Button type="button" variant="accent" onClick={resumePausedSession}>
                    <Play className="h-4 w-4" />
                    <span>{dict.learn.resumeSession}</span>
                  </Button>
                </CardContent>
              </Card>
            )}

          {!sessionActive && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-indigo-600" />
                  <span>{unstudiedPool.length} new words ready</span>
                </CardTitle>
                <CardDescription>
                  Pick a batch size, CEFR level, or specific Source Dictionary.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {sessionDone && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    <span>
                      {dict.learn.sessionComplete} ({completedInSession} ·{" "}
                      {correctInSession} ✓)
                    </span>
                  </div>
                )}

                {unstudiedPool.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center space-y-3">
                    <p className="text-sm text-slate-600">{dict.learn.noNewWords}</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {dictionaryFilter !== "all" && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setDictionaryFilter("all")}
                        >
                          {labels.allDicts}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="accent"
                        onClick={() => setStudyMode("tables")}
                      >
                        <Table2 className="h-4 w-4" />
                        <span>{labels.tablesTab}</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">
                        {labels.sourceDictLabel}
                      </label>
                      <Select
                        value={dictionaryFilter}
                        onChange={(e) => setDictionaryFilter(e.target.value)}
                      >
                        <option value="all">{labels.allDicts}</option>
                        {dictionaries.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title} ({d.word_count})
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-500">
                        {language === "uz"
                          ? "So'zlar soni"
                          : language === "ru"
                            ? "Размер блока"
                            : "Batch size"}
                      </label>
                      <Select
                        value={String(batchSize)}
                        onChange={(e) => setBatchSize(Number(e.target.value))}
                      >
                        <option value="10">10</option>
                        <option value="15">15</option>
                        <option value="25">25</option>
                        <option value="50">50</option>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600">
                        {dict.vocabulary.filterLevel}
                      </label>
                      <Select
                        value={cefrFilter}
                        onChange={(e) =>
                          setCefrFilter(e.target.value as CefrLevelCode | "all")
                        }
                      >
                        <option value="all">{dict.common.all}</option>
                        {CEFR_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="primary"
                        className="w-full"
                        onClick={startNewSession}
                      >
                        <Play className="h-4 w-4" />
                        <span>{dict.dashboard.startLearning}</span>
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {sessionActive && currentWord && (
            <Card className="overflow-hidden border-slate-300">
              <div className="border-b border-slate-100 bg-slate-50 px-5 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-mono font-semibold text-slate-900">
                    {index + 1} / {queueIds.length}
                  </span>
                  <span>
                    ({Math.round(((index + 1) / queueIds.length) * 100)}%)
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handlePause()}
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>{dict.learn.pauseSession}</span>
                </Button>
              </div>

              <div className="h-1 bg-slate-100">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${((index + 1) / queueIds.length) * 100}%` }}
                />
              </div>

              <CardContent className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-slate-900">
                        {currentWord.word}
                      </h2>
                      <CefrBadge level={currentWord.cefr_level} />
                      <Badge variant="neutral">{currentWord.part_of_speech}</Badge>
                    </div>
                    {currentWord.ipa && (
                      <p className="mt-1 font-mono text-sm text-slate-600">
                        {currentWord.ipa}
                      </p>
                    )}
                  </div>
                  <PronunciationControls text={currentWord.word} />
                </div>

                <p className="text-base text-slate-900 leading-relaxed">
                  {currentWord.english_definition}
                </p>

                {!revealed ? (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <label className="block text-xs font-medium text-slate-600">
                      {dict.learn.practiceRecall}
                    </label>
                    <input
                      type="text"
                      value={recallGuess}
                      onChange={(e) => setRecallGuess(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          setRevealed(true);
                        }
                      }}
                      placeholder="..."
                      className="w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:outline-none focus:border-indigo-600"
                    />
                    <Button
                      type="button"
                      variant="accent"
                      className="w-full"
                      onClick={() => setRevealed(true)}
                    >
                      <Eye className="h-4 w-4" />
                      <span>{dict.learn.revealTranslation}</span>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <RecallComparisonBanner
                      guess={recallGuess}
                      uzbek={currentWord.uzbek_translation}
                      russian={currentWord.russian_translation}
                      english={currentWord.english_definition}
                      language={language}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                          {dict.common.uzbek}
                        </p>
                        <p className="mt-1 text-base font-medium text-slate-900">
                          {currentWord.uzbek_translation}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          {dict.common.russian}
                        </p>
                        <p className="mt-1 text-base font-medium text-slate-900">
                          {currentWord.russian_translation}
                        </p>
                      </div>
                    </div>

                    {currentWord.examples.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          {dict.analyzer.examples}
                        </p>
                        {currentWord.examples.slice(0, 2).map((ex) => (
                          <div
                            key={ex.id}
                            className="rounded-xl border border-slate-200 bg-white p-3 text-sm space-y-1"
                          >
                            <p className="text-slate-900">{ex.english_sentence}</p>
                            {ex.uzbek_translation && (
                              <p className="text-xs text-indigo-700">
                                {ex.uzbek_translation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <Button
                        type="button"
                        variant="warm"
                        size="lg"
                        onClick={() => handleWordDecision(false)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>{dict.learn.stillLearning}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="accent"
                        size="lg"
                        onClick={() => handleWordDecision(true)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{dict.learn.iKnowThis}</span>
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* MODE 2: REFERENCE TABLES LEARNING STUDIO */}
      {studyMode === "tables" && (
        <div className="space-y-4">
          {!tableActive && (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {REFERENCE_TABLE_META.map((pack) => {
                  const selected = pack.id === activePackMeta.id;
                  const stat = packStudiedStats.get(pack.id) ?? {
                    known: 0,
                    total: pack.itemCount,
                  };
                  const pct = Math.round(
                    (stat.known / Math.max(1, stat.total)) * 100,
                  );
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => {
                        setSelectedPackId(pack.id);
                        setTableDone(false);
                      }}
                      className={`flex flex-col justify-between gap-2 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${selected
                        ? "border-indigo-600 bg-indigo-50 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={selected ? "teal" : "neutral"}>
                          {pack.cefrBand}
                        </Badge>
                        <span className="font-mono text-[11px] font-semibold text-slate-600">
                          {stat.known}/{stat.total}
                        </span>
                      </div>
                      <p className="text-sm font-semibold leading-snug text-slate-900">
                        {getPackTitle(pack)}
                      </p>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full bg-indigo-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                    <span>{getPackTitle(activePackMeta)}</span>
                    <Badge variant="teal">
                      {labels.tableStudiedStat(
                        packStudiedStats.get(activePackMeta.id)?.known ?? 0,
                        activePackMeta.itemCount,
                      )}
                    </Badge>
                  </CardTitle>
                  <CardDescription>
                    {language === "uz"
                      ? activePackMeta.subtitleUz
                      : language === "ru"
                        ? activePackMeta.subtitleRu
                        : activePackMeta.subtitleEn}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {tableDone && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 flex items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 shrink-0" />
                      <span>
                        {dict.learn.sessionComplete} ({tableStudiedCount} ·{" "}
                        {tableKnownCount} ✓)
                      </span>
                    </div>
                  )}

                  {!activePack ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
                      <div className="h-14 rounded-xl bg-slate-100" />
                      <div className="h-14 rounded-xl bg-slate-100" />
                      <div className="h-14 rounded-xl bg-slate-100" />
                      <div className="h-10 rounded-xl bg-slate-100" />
                    </div>
                  ) : tablePool.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center space-y-3">
                      <p className="text-sm text-slate-600">
                        {labels.emptyTablePool}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setTableScope("all");
                          setTableCefrFilter("all");
                        }}
                      >
                        {labels.showAllBtn}
                      </Button>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-600">
                          {labels.tableScopeLabel}
                        </label>
                        <Select
                          value={tableScope}
                          onChange={(e) =>
                            setTableScope(e.target.value as "unstudied" | "all")
                          }
                        >
                          <option value="unstudied">
                            {labels.scopeUnstudied} ({tablePool.length})
                          </option>
                          <option value="all">
                            {labels.scopeAll} ({activePackMeta.itemCount})
                          </option>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-600">
                          {dict.vocabulary.filterLevel}
                        </label>
                        <Select
                          value={tableCefrFilter}
                          onChange={(e) =>
                            setTableCefrFilter(
                              e.target.value as CefrLevelCode | "all",
                            )
                          }
                        >
                          <option value="all">{dict.common.all}</option>
                          {CEFR_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-600">
                          Batch
                        </label>
                        <Select
                          value={String(tableBatchSize)}
                          onChange={(e) =>
                            setTableBatchSize(Number(e.target.value))
                          }
                        >
                          <option value="10">10</option>
                          <option value="15">15</option>
                          <option value="25">25</option>
                          <option value="40">40</option>
                        </Select>
                      </div>

                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="primary"
                          className="w-full"
                          onClick={startTableSession}
                        >
                          <Play className="h-4 w-4" />
                          <span>{labels.startTableBtn}</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {tableActive && currentTableItem && (
            <Card className="overflow-hidden border-slate-300">
              <div className="border-b border-slate-100 bg-slate-50 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-medium text-indigo-700">
                    {getPackTitle(activePackMeta)}
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    · {tableIndex + 1} / {tableQueue.length}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setTableActive(false)}
                >
                  {dict.common.back}
                </Button>
              </div>

              <div className="h-1 bg-slate-100">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{
                    width: `${((tableIndex + 1) / tableQueue.length) * 100}%`,
                  }}
                />
              </div>

              <CardContent className="p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-slate-900">
                        {currentTableItem.word}
                      </h2>
                      <CefrBadge level={currentTableItem.cefrLevel} />
                      <Badge variant="teal">{currentTableItem.tableTag}</Badge>
                    </div>
                    {currentTableItem.ipa && (
                      <p className="mt-1 font-mono text-sm text-slate-600">
                        {currentTableItem.ipa} · {currentTableItem.partOfSpeech}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PronunciationControls text={currentTableItem.word} />
                    {existingWordNorms.has(
                      normalizeWord(currentTableItem.word),
                    ) ? (
                      <Badge variant="sage">
                        <Check className="mr-1 h-3 w-3" />
                        {labels.savedWordBadge}
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingTableWord}
                        onClick={() =>
                          void handleSaveTableWordToLibrary(currentTableItem)
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{labels.saveWordBtn}</span>
                      </Button>
                    )}
                  </div>
                </div>

                {tableSaveToast && (
                  <p className="text-xs font-medium text-indigo-700">
                    {tableSaveToast}
                  </p>
                )}

                {currentTableItem.helperForm && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                      {helperColumnLabel}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {currentTableItem.helperForm}
                    </p>
                  </div>
                )}

                <p className="text-base text-slate-900 leading-relaxed">
                  {currentTableItem.englishDefinition}
                </p>

                {!tableRevealed ? (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <label className="block text-xs font-medium text-slate-600">
                      {dict.learn.practiceRecall}
                    </label>
                    <input
                      type="text"
                      value={tableGuess}
                      onChange={(e) => setTableGuess(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          setTableRevealed(true);
                        }
                      }}
                      placeholder="..."
                      className="w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:outline-none focus:border-indigo-600"
                    />
                    <Button
                      type="button"
                      variant="accent"
                      className="w-full"
                      onClick={() => setTableRevealed(true)}
                    >
                      <Eye className="h-4 w-4" />
                      <span>{dict.learn.revealTranslation}</span>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <RecallComparisonBanner
                      guess={tableGuess}
                      uzbek={currentTableItem.uzbekTranslation}
                      russian={currentTableItem.russianTranslation}
                      english={currentTableItem.englishDefinition}
                      language={language}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                          {dict.common.uzbek}
                        </p>
                        <p className="mt-1 text-base font-medium text-slate-900">
                          {currentTableItem.uzbekTranslation}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          {dict.common.russian}
                        </p>
                        <p className="mt-1 text-base font-medium text-slate-900">
                          {currentTableItem.russianTranslation}
                        </p>
                      </div>
                    </div>

                    {currentTableItem.exampleSentence && (
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-slate-900">
                            {currentTableItem.exampleSentence}
                          </p>
                          <SpeakButton
                            text={currentTableItem.exampleSentence}
                            variant="ghost"
                            ariaLabel={
                              language === "uz"
                                ? "Misolni eshitish"
                                : language === "ru"
                                  ? "Прослушать пример"
                                  : "Listen to example"
                            }
                          />
                        </div>
                        {currentTableItem.exampleUzbek && (
                          <p className="text-xs text-indigo-700">
                            {currentTableItem.exampleUzbek}
                          </p>
                        )}
                      </div>
                    )}

                    {(currentTableItem.usageNotes ||
                      currentTableItem.commonMistakes) && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {currentTableItem.usageNotes && (
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                              <p className="font-semibold text-slate-600">
                                {labels.usageNote}
                              </p>
                              <p className="text-slate-900 leading-relaxed">
                                {currentTableItem.usageNotes}
                              </p>
                            </div>
                          )}
                          {currentTableItem.commonMistakes && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs space-y-1 text-amber-700">
                              <p className="font-semibold flex items-center gap-1">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                <span>{labels.commonTrap}</span>
                              </p>
                              <p className="leading-relaxed">
                                {currentTableItem.commonMistakes}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <Button
                        type="button"
                        variant="warm"
                        size="lg"
                        onClick={() => handleTableDecision(false)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>{dict.learn.stillLearning}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="accent"
                        size="lg"
                        onClick={() => handleTableDecision(true)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{dict.learn.iKnowThis}</span>
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
