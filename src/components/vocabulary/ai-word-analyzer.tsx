"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckSquare,
  CloudOff,
  Film,
  Layers,
  Loader2,
  Sparkles,
  Square,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GuestAiNotice } from "@/components/ui/guest-ai-notice";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { PronunciationControls, SpeakButton } from "@/components/ui/speak-button";
import {
  detectAnalyzerIntent,
  extractRequestedCountFromPrompt,
  parseMovieWordsList,
  type AnalyzerInputMode,
} from "@/lib/ai/intent";
import {
  getOfflineAiDrafts,
  removeOfflineAiDraft,
  saveOfflineAiDraft,
  type AiDraftItem,
} from "@/lib/offline/db";
import type { AiBatchEntry, GeminiWordAnalysis } from "@/lib/validation/schemas";
import type {
  CefrLevelCode,
  InterfaceLanguage,
  SourceDictionary,
  WordBundle,
} from "@/types/database";

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
const PRESET_COUNTS = [10, 25, 50, 100] as const;

const PROMPT_SUGGESTIONS: Record<InterfaceLanguage, readonly string[]> = {
  uz: [
    "Menga 100 ta A1 level kundalik lug'at qo'shib ber",
    "30 ta B1 kundalik fe'l va frazalar tayyorlab ber",
    "25 ta B2 biznes va ish bo'yicha so'zlar",
    "20 ta C1 akademik va IELTS so'zlar",
  ],
  ru: [
    "Подбери 100 базовых слов уровня A1 с переводом",
    "30 полезных глаголов и фраз уровня B1",
    "25 бизнес-слов уровня B2 для работы",
    "20 академических слов C1 для IELTS",
  ],
  en: [
    "Give me 100 everyday A1 words with Uzbek and Russian translations",
    "30 practical B1 daily verbs and phrases",
    "25 B2 business and workplace vocabulary words",
    "20 C1 academic and IELTS words",
  ],
};

const ANALYZER_COPY: Record<
  InterfaceLanguage,
  {
    emptyMovieError: string;
    chunkTranslating: (idx: number, total: number) => string;
    movieError: string;
    packStageProgress: (idx: number, total: number, done: number, goal: number) => string;
    packPreparing: (goal: number) => string;
    packPartialError: (err: string | undefined, count: number) => string;
    packCreateError: string;
    autoSavedSummary: (saved: number, skipped: number) => string;
    allSkippedSummary: (skipped: number) => string;
    networkError: string;
    saveSelectedError: string;
    selectedSavedSummary: (saved: number, skipped: number) => string;
    serverSaveNetworkError: string;
    sourceDictLabel: string;
    sourceDictDefault: string;
    detectedTerms: (n: number) => string;
    offlineDraftsLabel: string;
    viewExisting: string;
    batchResultsCount: (n: number) => string;
    batchAutoSavedHint: string;
    batchManualHint: string;
    clearSelection: string;
    selectAll: string;
    savedBadge: string;
    existsBadge: string;
    openCard: string;
    wordPhraseLabel: string;
    englishDefLabel: string;
    cefrCalibration: string;
    saveError: string;
    wordSavedToast: (word: string) => string;
    saveTimeoutToast: string;
  }
> = {
  uz: {
    emptyMovieError:
      "Kamida bitta inglizcha so'z yoki ibora kiriting (vergul yoki yangi qatordan ajrating).",
    chunkTranslating: (idx, total) => `${idx}/${total}-qism tarjima qilinmoqda...`,
    movieError: "So'zlarni tarjima qilishda xatolik yuz berdi.",
    packStageProgress: (idx, total, done, goal) =>
      `${idx}/${total}-bosqich tayyorlanmoqda (${done}/${goal})...`,
    packPreparing: (goal) => `${goal} ta so'z tayyorlanmoqda...`,
    packPartialError: (err, count) =>
      `${err || "Keyingi qismda xatolik"} (birinchi ${count} ta so'z olindi).`,
    packCreateError: "So'zlar to'plamini yaratib bo'lmadi.",
    autoSavedSummary: (saved, skipped) =>
      `${saved} ta yangi so'z tarjimalari bilan bazaga qo'shildi${skipped > 0 ? ` (${skipped} ta avvaldan bor so'z o'tkazib yuborildi)` : ""}.`,
    allSkippedSummary: (skipped) =>
      `Kiritilgan ${skipped} ta so'zning barchasi lug'atingizda allaqachon mavjud.`,
    networkError: "Tarmoq xatosi. Internet aloqasini tekshirib qayta urining.",
    saveSelectedError: "Tanlangan so'zlarni saqlashda xatolik.",
    selectedSavedSummary: (saved, skipped) =>
      `${saved} ta so'z lug'atingizga qo'shildi${skipped > 0 ? ` (${skipped} ta dublikat o'tkazib yuborildi)` : ""}.`,
    serverSaveNetworkError: "Serverga saqlashda tarmoq xatosi yuz berdi.",
    sourceDictLabel: "Manba lug'at (ixtiyoriy):",
    sourceDictDefault: "— Umumiy lug'at / avtomatik —",
    detectedTerms: (n) => `${n} ta so'z / ibora aniqlandi`,
    offlineDraftsLabel: "Oflayn saqlangan so'zlar (tahlilga tayyor):",
    viewExisting: "Mavjud so'zni ochish →",
    batchResultsCount: (n) => `${n} ta natija`,
    batchAutoSavedHint:
      "Barcha yangi so'zlar tarjimalari va misollari bilan lug'atingizga saqlandi.",
    batchManualHint: "Saqlamoqchi bo'lgan so'zlaringizni belgilab, tasdiqlang.",
    clearSelection: "Tanlovni bekor qilish",
    selectAll: "Barchasini tanlash",
    savedBadge: "Saqlandi",
    existsBadge: "Mavjud",
    openCard: "Kartochkani ochish →",
    wordPhraseLabel: "So'z yoki ibora",
    englishDefLabel: "Inglizcha ta'rif",
    cefrCalibration: "CEFR izohi",
    saveError: "So'zni saqlab bo'lmadi.",
    wordSavedToast: (word) => `"${word}" lug'atingizga qo'shildi!`,
    saveTimeoutToast: "Serverga saqlashda tarmoq xatosi yuz berdi.",
  },
  ru: {
    emptyMovieError:
      "Введите хотя бы одно английское слово или фразу (через запятую или с новой строки).",
    chunkTranslating: (idx, total) => `Переводится часть ${idx} из ${total}...`,
    movieError: "Не удалось перевести список слов.",
    packStageProgress: (idx, total, done, goal) =>
      `Этап ${idx}/${total}: подготовлено ${done} из ${goal}...`,
    packPreparing: (goal) => `Подготовка ${goal} слов...`,
    packPartialError: (err, count) =>
      `${err || "Ошибка в следующей части"} (получены первые ${count} слов).`,
    packCreateError: "Не удалось создать набор слов.",
    autoSavedSummary: (saved, skipped) =>
      `Добавлено ${saved} новых слов с переводами${skipped > 0 ? ` (пропущено ${skipped} уже существующих)` : ""}.`,
    allSkippedSummary: (skipped) =>
      `Все ${skipped} введённых слов уже есть в вашем словаре.`,
    networkError: "Ошибка сети. Проверьте подключение и попробуйте снова.",
    saveSelectedError: "Не удалось сохранить выбранные слова.",
    selectedSavedSummary: (saved, skipped) =>
      `В словарь добавлено ${saved} слов${skipped > 0 ? ` (дубликатов пропущено: ${skipped})` : ""}.`,
    serverSaveNetworkError: "Ошибка сети при сохранении на сервер.",
    sourceDictLabel: "Словарь-источник (необязательно):",
    sourceDictDefault: "— Общий словарь / автоматически —",
    detectedTerms: (n) => `Обнаружено слов / фраз: ${n}`,
    offlineDraftsLabel: "Сохранённые офлайн-запросы (готовы к анализу):",
    viewExisting: "Открыть существующее слово →",
    batchResultsCount: (n) => `Результатов: ${n}`,
    batchAutoSavedHint:
      "Все новые слова с переводами и примерами сохранены в ваш словарь.",
    batchManualHint: "Отметьте нужные слова и подтвердите сохранение.",
    clearSelection: "Снять выбор",
    selectAll: "Выбрать все",
    savedBadge: "Сохранено",
    existsBadge: "Есть в базе",
    openCard: "Открыть карточку →",
    wordPhraseLabel: "Слово или фраза",
    englishDefLabel: "Английское определение",
    cefrCalibration: "Обоснование CEFR",
    saveError: "Не удалось сохранить слово.",
    wordSavedToast: (word) => `«${word}» добавлено в ваш словарь!`,
    saveTimeoutToast: "Ошибка сети при сохранении.",
  },
  en: {
    emptyMovieError:
      "Enter at least one English word or phrase (separated by commas or new lines).",
    chunkTranslating: (idx, total) => `Translating part ${idx} of ${total}...`,
    movieError: "Failed to translate word list.",
    packStageProgress: (idx, total, done, goal) =>
      `Generating batch ${idx}/${total} (${done}/${goal} ready)...`,
    packPreparing: (goal) => `Preparing ${goal} words...`,
    packPartialError: (err, count) =>
      `${err || "Error in follow-up batch"} (kept first ${count} words).`,
    packCreateError: "Could not generate vocabulary pack.",
    autoSavedSummary: (saved, skipped) =>
      `Added ${saved} new words with translations${skipped > 0 ? ` (${skipped} already in library skipped)` : ""}.`,
    allSkippedSummary: (skipped) =>
      `All ${skipped} entered terms are already in your vocabulary.`,
    networkError: "Network error. Check your internet connection and retry.",
    saveSelectedError: "Failed to save selected words.",
    selectedSavedSummary: (saved, skipped) =>
      `Added ${saved} words to your library${skipped > 0 ? ` (${skipped} duplicates skipped)` : ""}.`,
    serverSaveNetworkError: "Network error while saving to server.",
    sourceDictLabel: "Source dictionary (optional):",
    sourceDictDefault: "— General library / auto —",
    detectedTerms: (n) => `${n} terms / phrases detected`,
    offlineDraftsLabel: "Saved offline entries ready to analyze:",
    viewExisting: "View existing entry →",
    batchResultsCount: (n) => `${n} results`,
    batchAutoSavedHint:
      "All new words were saved to your library with translations and examples.",
    batchManualHint: "Select the words you want to keep and approve to save.",
    clearSelection: "Clear selection",
    selectAll: "Select all",
    savedBadge: "Saved",
    existsBadge: "Exists",
    openCard: "Open card →",
    wordPhraseLabel: "Word / Phrase",
    englishDefLabel: "English Definition",
    cefrCalibration: "CEFR calibration",
    saveError: "Could not save analyzed word.",
    wordSavedToast: (word) => `"${word}" saved to your vocabulary!`,
    saveTimeoutToast: "Failed to save word to server.",
  },
};

interface BatchResultEntry extends AiBatchEntry {
  alreadyExists?: boolean;
  savedWordId?: string;
}

export function AiWordAnalyzer({
  dictionaries = [],
  onWordSaved,
  onWordsSaved,
}: {
  dictionaries?: SourceDictionary[];
  onWordSaved: (word: WordBundle) => void;
  onWordsSaved?: (words: WordBundle[]) => void;
}) {
  const { dict, language, isOnline, isGuest } = useAppContext();
  const ui = ANALYZER_COPY[language];
  const suggestions = PROMPT_SUGGESTIONS[language];
  const [mode, setMode] = useState<AnalyzerInputMode>("single");
  const [targetUnitId, setTargetUnitId] = useState<string>("");

  // Single-word deep lookup state
  const [term, setTerm] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<AiDraftItem[]>([]);
  const [preview, setPreview] = useState<GeminiWordAnalysis | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [singleCacheHit, setSingleCacheHit] = useState(false);
  const [duplicateWordId, setDuplicateWordId] = useState<string | null>(null);

  // Batch prompt & movie watchlist capture state
  const [promptText, setPromptText] = useState("");
  const [requestedCount, setRequestedCount] = useState<number>(30);
  const [movieText, setMovieText] = useState("");
  const [movieTag, setMovieTag] = useState("");
  const [autoSave, setAutoSave] = useState(true);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [batchEntries, setBatchEntries] = useState<BatchResultEntry[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [savingSelected, setSavingSelected] = useState(false);
  const [batchSummary, setBatchSummary] = useState<{
    savedCount: number;
    skippedCount: number;
    cacheHitsCount: number;
    aiGeneratedCount: number;
    model: string;
  } | null>(null);

  // Shared status messages
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const detectedMovieTerms = useMemo(
    () => parseMovieWordsList(movieText, 60),
    [movieText],
  );

  useEffect(() => {
    void getOfflineAiDrafts().then(setDrafts);
  }, []);

  async function runBatchGeneration(
    targetMode: "prompt" | "movie_words",
    rawInput: string,
    overrideCount?: number,
  ) {
    const cleanInput = rawInput.trim();
    if (!cleanInput) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setPreview(null);
    setBatchSummary(null);
    setBatchEntries([]);
    setSelectedIndices(new Set());

    if (!isOnline) {
      setErrorMsg(dict.status.offlineAiNotice);
      return;
    }

    setBatchBusy(true);

    try {
      const accumulatedEntries: BatchResultEntry[] = [];
      const accumulatedSaved: WordBundle[] = [];
      let totalSkipped = 0;
      let totalCacheHits = 0;
      let totalAiGenerated = 0;
      let latestModel = "EmirAI";

      if (targetMode === "movie_words") {
        const terms = parseMovieWordsList(cleanInput, 60);
        if (terms.length === 0) {
          setErrorMsg(ui.emptyMovieError);
          return;
        }

        const chunks: string[][] = [];
        for (let i = 0; i < terms.length; i += 30) {
          chunks.push(terms.slice(i, i + 30));
        }

        for (let i = 0; i < chunks.length; i += 1) {
          if (chunks.length > 1) {
            setBatchProgress(ui.chunkTranslating(i + 1, chunks.length));
          } else {
            setBatchProgress(null);
          }

          const res = await fetch("/api/ai/generate-pack", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "movie_words",
              input: chunks[i]!.join("\n"),
              autoSave,
              unitId: targetUnitId || null,
              unitTitle: targetUnitId
                ? null
                : movieTag.trim() || "Movie & Media Notes",
            }),
          });

          const payload = (await res.json()) as {
            entries?: BatchResultEntry[];
            savedWords?: WordBundle[];
            skippedDuplicates?: Array<{ word: string; existingWordId?: string }>;
            cacheHitsCount?: number;
            aiGeneratedCount?: number;
            model?: string;
            error?: string;
          };

          if (!res.ok) {
            setErrorMsg(payload.error || ui.movieError);
            return;
          }

          if (payload.model) latestModel = payload.model;
          totalCacheHits += payload.cacheHitsCount ?? 0;
          totalAiGenerated += payload.aiGeneratedCount ?? 0;
          const savedMap = new Map(
            (payload.savedWords ?? []).map((w) => [w.word.toLowerCase(), w.id]),
          );

          for (const entry of payload.entries ?? []) {
            accumulatedEntries.push({
              ...entry,
              savedWordId: savedMap.get(entry.word.trim().toLowerCase()),
            });
          }

          if (payload.savedWords && payload.savedWords.length > 0) {
            accumulatedSaved.push(...payload.savedWords);
            onWordsSaved?.(payload.savedWords);
          }
          totalSkipped += payload.skippedDuplicates?.length ?? 0;
        }
      } else {
        const goalCount = Math.min(
          Math.max(
            overrideCount ??
              requestedCount ??
              extractRequestedCountFromPrompt(cleanInput, 25),
            1,
          ),
          100,
        );

        const batchCounts: number[] = [];
        let remaining = goalCount;
        while (remaining > 0) {
          const step = Math.min(remaining, 50);
          batchCounts.push(step);
          remaining -= step;
        }

        const excludeSoFar: string[] = [];

        for (let i = 0; i < batchCounts.length; i += 1) {
          const chunkTarget = batchCounts[i]!;
          setBatchProgress(
            batchCounts.length > 1
              ? ui.packStageProgress(
                  i + 1,
                  batchCounts.length,
                  accumulatedEntries.length,
                  goalCount,
                )
              : ui.packPreparing(goalCount),
          );

          const res = await fetch("/api/ai/generate-pack", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "prompt",
              input: cleanInput,
              requestedCount: chunkTarget,
              autoSave,
              unitId: targetUnitId || null,
              excludeWords: excludeSoFar,
            }),
          });

          const payload = (await res.json()) as {
            entries?: BatchResultEntry[];
            savedWords?: WordBundle[];
            skippedDuplicates?: Array<{ word: string; existingWordId?: string }>;
            cacheHitsCount?: number;
            aiGeneratedCount?: number;
            model?: string;
            error?: string;
          };

          if (!res.ok) {
            if (accumulatedEntries.length > 0) {
              setErrorMsg(ui.packPartialError(payload.error, accumulatedEntries.length));
              break;
            }
            setErrorMsg(payload.error || ui.packCreateError);
            return;
          }

          if (payload.model) latestModel = payload.model;
          totalCacheHits += payload.cacheHitsCount ?? 0;
          totalAiGenerated += payload.aiGeneratedCount ?? 0;
          const savedMap = new Map(
            (payload.savedWords ?? []).map((w) => [w.word.toLowerCase(), w.id]),
          );

          for (const entry of payload.entries ?? []) {
            excludeSoFar.push(entry.word);
            accumulatedEntries.push({
              ...entry,
              savedWordId: savedMap.get(entry.word.trim().toLowerCase()),
            });
          }

          if (payload.savedWords && payload.savedWords.length > 0) {
            accumulatedSaved.push(...payload.savedWords);
            onWordsSaved?.(payload.savedWords);
          }
          totalSkipped += payload.skippedDuplicates?.length ?? 0;

          setBatchEntries([...accumulatedEntries]);
        }
      }

      setBatchEntries(accumulatedEntries);

      if (!autoSave) {
        const selectable = new Set<number>();
        accumulatedEntries.forEach((entry, idx) => {
          if (!entry.alreadyExists) selectable.add(idx);
        });
        setSelectedIndices(selectable);
      }

      setBatchSummary({
        savedCount: accumulatedSaved.length,
        skippedCount: totalSkipped,
        cacheHitsCount: totalCacheHits,
        aiGeneratedCount: totalAiGenerated,
        model: latestModel,
      });

      if (autoSave) {
        if (accumulatedSaved.length > 0) {
          setSuccessMsg(ui.autoSavedSummary(accumulatedSaved.length, totalSkipped));
          if (targetMode === "movie_words") {
            setMovieText("");
          }
        } else if (totalSkipped > 0) {
          setSuccessMsg(ui.allSkippedSummary(totalSkipped));
        }
      }
    } catch {
      setErrorMsg(ui.networkError);
    } finally {
      setBatchBusy(false);
      setBatchProgress(null);
    }
  }

  async function handleSaveSelectedBatch() {
    const picked = batchEntries.filter(
      (entry, idx) => selectedIndices.has(idx) && !entry.savedWordId,
    );
    if (picked.length === 0) return;

    setSavingSelected(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/vocabulary/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: picked,
          sourceType: "gemini",
          unitId: targetUnitId || null,
          unitTitle: targetUnitId
            ? null
            : mode === "movie_words"
              ? movieTag.trim() || "Movie & Media Notes"
              : null,
        }),
      });

      const payload = (await res.json()) as {
        savedWords?: WordBundle[];
        skippedDuplicates?: Array<{ word: string }>;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(payload.error || ui.saveSelectedError);
        return;
      }

      const savedList = payload.savedWords ?? [];
      if (savedList.length > 0) {
        onWordsSaved?.(savedList);
        const savedMap = new Map(savedList.map((w) => [w.word.toLowerCase(), w.id]));
        setBatchEntries((prev) =>
          prev.map((entry) => ({
            ...entry,
            savedWordId:
              entry.savedWordId ?? savedMap.get(entry.word.trim().toLowerCase()),
          })),
        );
      }

      const skippedCount = payload.skippedDuplicates?.length ?? 0;
      setSuccessMsg(ui.selectedSavedSummary(savedList.length, skippedCount));
      setSelectedIndices(new Set());
    } catch {
      setErrorMsg(ui.serverSaveNetworkError);
    } finally {
      setSavingSelected(false);
    }
  }

  async function handleAnalyze(e?: React.FormEvent, overrideTerm?: string) {
    if (e) e.preventDefault();
    const targetTerm = (overrideTerm ?? term).trim();
    if (!targetTerm) return;

    // Auto-route natural prompts ("manga 100 ta a1 level lug'at qoshib ber") or multi-word movie lists!
    const intent = detectAnalyzerIntent(targetTerm);
    if (intent.mode === "prompt") {
      const count = intent.requestedCount ?? 25;
      setMode("prompt");
      setPromptText(targetTerm);
      setRequestedCount(count);
      await runBatchGeneration("prompt", targetTerm, count);
      return;
    }
    if (intent.mode === "movie_words") {
      setMode("movie_words");
      setMovieText(targetTerm);
      await runBatchGeneration("movie_words", targetTerm);
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setBatchSummary(null);
    setBatchEntries([]);

    if (!isOnline) {
      await saveOfflineAiDraft(targetTerm);
      setDrafts(await getOfflineAiDrafts());
      setErrorMsg(dict.status.offlineAiNotice);
      return;
    }

    setAnalyzing(true);
    setPreview(null);
    setDuplicateWordId(null);

    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: targetTerm }),
      });

      const payload = (await res.json()) as {
        analysis?: GeminiWordAnalysis;
        model?: string;
        cacheHit?: boolean;
        duplicateWordId?: string | null;
        error?: string;
      };

      if (!res.ok || !payload.analysis) {
        setErrorMsg(payload.error || "AI analysis failed.");
        return;
      }

      setPreview(payload.analysis);
      setModelUsed(payload.model ?? null);
      setSingleCacheHit(Boolean(payload.cacheHit));
      setDuplicateWordId(payload.duplicateWordId ?? null);

      await removeOfflineAiDraft(targetTerm.toLowerCase());
      setDrafts(await getOfflineAiDrafts());
    } catch {
      await saveOfflineAiDraft(targetTerm);
      setDrafts(await getOfflineAiDrafts());
      setErrorMsg("Network error. Your word has been saved in local drafts.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleApproveAndSave() {
    if (!preview) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const cleanWord = preview.originalWord.trim().slice(0, 120);
      const cleanLemma = preview.lemma.trim().slice(0, 120) || cleanWord;
      const cleanPos = preview.partOfSpeech.trim().slice(0, 60) || "word";
      const cleanUz = preview.uzbekTranslation.trim().slice(0, 400);
      const cleanRu = preview.russianTranslation.trim().slice(0, 400);
      const cleanDef = preview.englishDefinition.trim().slice(0, 1000);

      const cleanExamples = preview.examples
        .map((ex) => ({
          english_sentence: ex.englishSentence.trim().slice(0, 500),
          uzbek_translation: ex.uzbekTranslation.trim().slice(0, 500),
          russian_translation: ex.russianTranslation.trim().slice(0, 500),
        }))
        .filter((ex) => ex.english_sentence.length >= 3);

      const cleanRelations = [
        ...preview.wordFamily.map((t) => ({
          relation_type: "word_family" as const,
          related_term: t.trim().slice(0, 120),
        })),
        ...preview.synonyms.map((t) => ({
          relation_type: "synonym" as const,
          related_term: t.trim().slice(0, 120),
        })),
        ...preview.antonyms.map((t) => ({
          relation_type: "antonym" as const,
          related_term: t.trim().slice(0, 120),
        })),
        ...preview.commonCollocations.map((t) => ({
          relation_type: "collocation" as const,
          related_term: t.trim().slice(0, 120),
        })),
        ...preview.relatedVocabulary.map((t) => ({
          relation_type: "related" as const,
          related_term: t.trim().slice(0, 120),
        })),
      ].filter((r) => r.related_term.length >= 1);

      const res = await fetch("/api/vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: cleanWord,
          lemma: cleanLemma,
          ipa: preview.ipa.trim().slice(0, 120),
          part_of_speech: cleanPos,
          cefr_level: preview.cefrLevel,
          cefr_confidence: preview.cefrConfidence,
          source_type: "gemini",
          unit_id: targetUnitId || null,
          english_definition:
            cleanDef.length >= 2 ? cleanDef : `Meaning of "${cleanWord}".`,
          uzbek_translation: cleanUz || cleanRu || cleanWord,
          russian_translation: cleanRu || cleanUz || cleanWord,
          usage_notes: preview.usageNotes.trim().slice(0, 1500),
          common_mistakes: preview.commonMistakes.trim().slice(0, 1500),
          difficulty_explanation: preview.difficultyExplanation
            .trim()
            .slice(0, 1500),
          ai_metadata: {
            senses: preview.additionalSenses
              .filter(
                (s) =>
                  s.englishDefinition.trim().length >= 2 &&
                  (s.uzbekTranslation.trim() || s.russianTranslation.trim()),
              )
              .slice(0, 4)
              .map((s) => ({
                ...s,
                uzbekTranslation:
                  s.uzbekTranslation.trim() || s.russianTranslation.trim(),
                russianTranslation:
                  s.russianTranslation.trim() || s.uzbekTranslation.trim(),
              })),
            cefrConfidenceReason: preview.cefrConfidenceReason.slice(0, 500),
            model: modelUsed ?? undefined,
            analyzedAt: new Date().toISOString(),
          },
          examples: cleanExamples,
          relations: cleanRelations,
        }),
      });

      const payload = (await res.json()) as {
        word?: WordBundle;
        duplicate?: boolean;
        existingWordId?: string | null;
        error?: string;
      };

      if (!res.ok || !payload.word) {
        if (payload.duplicate && payload.existingWordId) {
          setDuplicateWordId(payload.existingWordId);
        }
        setErrorMsg(payload.error || ui.saveError);
        return;
      }

      onWordSaved(payload.word);
      setSuccessMsg(ui.wordSavedToast(payload.word.word));
      setPreview(null);
      setTerm("");
    } catch {
      setErrorMsg(ui.saveTimeoutToast);
    } finally {
      setSaving(false);
    }
  }

  const unsavedCount = batchEntries.filter((e) => !e.savedWordId).length;

  return (
    <div className="space-y-5">
      {isGuest && <GuestAiNotice featureName="EmirAI Dictionary Studio" />}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            <span>{dict.analyzer.title}</span>
          </CardTitle>
          <CardDescription>{dict.analyzer.subtitle}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* 3-Mode Selector */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("single");
                setErrorMsg(null);
              }}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                mode === "single"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span className="truncate">{dict.analyzer.modeSingle}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("prompt");
                setErrorMsg(null);
              }}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                mode === "prompt"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span className="truncate">{dict.analyzer.modePrompt}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("movie_words");
                setErrorMsg(null);
              }}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                mode === "movie_words"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Film className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span className="truncate">{dict.analyzer.modeMovie}</span>
            </button>
          </div>

          {dictionaries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="text-xs font-medium text-slate-600">
                {ui.sourceDictLabel}
              </span>
              <Select
                aria-label={ui.sourceDictLabel}
                value={targetUnitId}
                onChange={(e) => setTargetUnitId(e.target.value)}
                className="sm:max-w-xs h-9 text-xs"
              >
                <option value="">{ui.sourceDictDefault}</option>
                {dictionaries.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.word_count})
                  </option>
                ))}
              </Select>
            </div>
          )}

          {!isOnline && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
              <CloudOff className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{dict.status.offlineAiNotice}</span>
            </div>
          )}

          {/* MODE 1: Single Word Deep Analysis (with auto-routing if prompt/list is entered) */}
          {mode === "single" && (
            <form
              onSubmit={(e) => void handleAnalyze(e)}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <div className="flex-1">
                <Input
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder={dict.analyzer.inputPlaceholder}
                  aria-label={dict.analyzer.inputLabel}
                />
              </div>
              <Button
                type="submit"
                variant="accent"
                disabled={analyzing || batchBusy || !term.trim()}
                className="sm:w-auto"
              >
                {analyzing || batchBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{dict.analyzer.analyzing}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>{dict.analyzer.analyzeBtn}</span>
                  </>
                )}
              </Button>
            </form>
          )}

          {/* MODE 2: AI Prompt Batch Generator (1-100 words) */}
          {mode === "prompt" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runBatchGeneration("prompt", promptText, requestedCount);
              }}
              className="space-y-3"
            >
              <Textarea
                rows={2}
                value={promptText}
                onChange={(e) => {
                  const next = e.target.value;
                  setPromptText(next);
                  const detected = extractRequestedCountFromPrompt(next, 0);
                  if (detected >= 1) setRequestedCount(detected);
                }}
                placeholder={dict.analyzer.promptPlaceholder}
              />

              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setPromptText(suggestion);
                      setRequestedCount(
                        extractRequestedCountFromPrompt(suggestion, 30),
                      );
                    }}
                    className="min-h-9 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 hover:border-teal-500/50 hover:text-slate-900 cursor-pointer"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    {dict.analyzer.targetCountLabel}:
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                    {PRESET_COUNTS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setRequestedCount(cnt)}
                        className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          requestedCount === cnt
                            ? "bg-indigo-600 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex min-h-10 items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSave}
                    onChange={(e) => setAutoSave(e.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  <span>{dict.analyzer.autoSaveLabel}</span>
                </label>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="accent"
                  disabled={batchBusy || !promptText.trim()}
                >
                  {batchBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{batchProgress || dict.analyzer.analyzing}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {dict.analyzer.generatePackBtn} ({requestedCount})
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}

          {/* MODE 3: Movie / Media Word Capture (bulk translate + save to DB) */}
          {mode === "movie_words" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runBatchGeneration("movie_words", movieText);
              }}
              className="space-y-3"
            >
              <Textarea
                rows={4}
                value={movieText}
                onChange={(e) => setMovieText(e.target.value)}
                placeholder={dict.analyzer.moviePlaceholder}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">
                    {dict.analyzer.movieTagLabel}
                  </label>
                  <Input
                    value={movieTag}
                    onChange={(e) => setMovieTag(e.target.value)}
                    placeholder={dict.analyzer.movieTagPlaceholder}
                  />
                </div>

                <div className="flex flex-col justify-end gap-2">
                  <label className="inline-flex min-h-11 items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSave}
                      onChange={(e) => setAutoSave(e.target.checked)}
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <span>{dict.analyzer.autoSaveLabel}</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Badge variant="neutral" className="font-mono">
                  {ui.detectedTerms(detectedMovieTerms.length)}
                </Badge>

                <Button
                  type="submit"
                  variant="accent"
                  disabled={batchBusy || detectedMovieTerms.length === 0}
                >
                  {batchBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{batchProgress || dict.analyzer.analyzing}</span>
                    </>
                  ) : (
                    <>
                      <Film className="h-4 w-4" />
                      <span>
                        {dict.analyzer.translateMovieBtn} ({detectedMovieTerms.length})
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}

          {mode === "single" && drafts.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-medium text-slate-600">
                {ui.offlineDraftsLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {drafts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setTerm(d.term);
                      if (isOnline) void handleAnalyze(undefined, d.term);
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-900 hover:bg-indigo-50 cursor-pointer"
                  >
                    <span>{d.term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {duplicateWordId && (
                  <Link
                    href={`/vocabulary/${duplicateWordId}`}
                    className="inline-block font-semibold underline"
                  >
                    {ui.viewExisting}
                  </Link>
                )}
              </div>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
              <Check className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Batch Generated / Movie-Captured Results List */}
      {batchEntries.length > 0 && (
        <Card className="border-indigo-600/35">
          <CardHeader className="border-b border-slate-100 bg-indigo-50 rounded-t-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="teal">
                    {ui.batchResultsCount(batchEntries.length)}
                    {batchSummary ? " · Dictionary Base / EmirAI" : ""}
                  </Badge>
                  {batchSummary && batchSummary.cacheHitsCount > 0 && (
                    <Badge variant="sage">
                      {language === "uz"
                        ? `${batchSummary.cacheHitsCount} bazadan (0 token) · ${batchSummary.aiGeneratedCount} EmirAI`
                        : language === "ru"
                          ? `${batchSummary.cacheHitsCount} из базы (0 токенов) · ${batchSummary.aiGeneratedCount} EmirAI`
                          : `${batchSummary.cacheHitsCount} from Base (0 tokens) · ${batchSummary.aiGeneratedCount} EmirAI`}
                    </Badge>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  {autoSave ? ui.batchAutoSavedHint : ui.batchManualHint}
                </p>
              </div>

              {unsavedCount > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (selectedIndices.size === unsavedCount) {
                        setSelectedIndices(new Set());
                      } else {
                        const all = new Set<number>();
                        batchEntries.forEach((e, idx) => {
                          if (!e.savedWordId && !e.alreadyExists) all.add(idx);
                        });
                        setSelectedIndices(all);
                      }
                    }}
                  >
                    {selectedIndices.size > 0 ? ui.clearSelection : ui.selectAll}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={savingSelected || selectedIndices.size === 0}
                    onClick={() => void handleSaveSelectedBatch()}
                  >
                    <Check className="h-4 w-4" />
                    <span>
                      {savingSelected
                        ? dict.common.loading
                        : `${dict.analyzer.approveSelectedBtn} (${selectedIndices.size})`}
                    </span>
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-5 grid gap-3 md:grid-cols-2">
            {batchEntries.map((entry, idx) => {
              const isSaved = Boolean(entry.savedWordId);
              const isSelected = selectedIndices.has(idx);

              return (
                <div
                  key={`${entry.word}-${idx}`}
                  className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                    isSaved
                      ? "border-emerald-200 bg-emerald-50"
                      : isSelected
                        ? "border-indigo-600/45 bg-indigo-50"
                        : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isSaved && !entry.alreadyExists && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIndices((prev) => {
                                const next = new Set(prev);
                                if (next.has(idx)) next.delete(idx);
                                else next.add(idx);
                                return next;
                              });
                            }}
                            aria-label={`Select ${entry.word}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 text-slate-500" />
                            )}
                          </button>
                        )}
                        <h3 className="font-serif text-lg font-semibold text-slate-900">
                          {entry.word}
                        </h3>
                        <CefrBadge level={entry.cefrLevel} />
                        <Badge variant="neutral">{entry.partOfSpeech}</Badge>
                        {isSaved && (
                          <Badge variant="teal">{ui.savedBadge}</Badge>
                        )}
                        {entry.alreadyExists && !isSaved && (
                          <Badge variant="ochre">{ui.existsBadge}</Badge>
                        )}
                      </div>
                      {entry.ipa && (
                        <p className="mt-0.5 font-mono text-xs text-slate-600">
                          {entry.ipa}
                        </p>
                      )}
                    </div>

                    <SpeakButton text={entry.word} variant="ghost" compact />
                  </div>

                  <p className="text-xs leading-relaxed text-slate-900">
                    {entry.englishDefinition}
                  </p>

                  <div className="grid gap-1.5 rounded-lg bg-slate-50 border border-slate-100 p-2.5 text-xs">
                    <p className="font-medium text-indigo-700">
                      UZ: {entry.uzbekTranslation}
                    </p>
                    <p className="text-slate-600">RU: {entry.russianTranslation}</p>
                  </div>

                  {entry.exampleSentence && (
                    <div className="flex items-start justify-between gap-2 text-xs text-slate-600">
                      <div className="space-y-0.5">
                        <p className="italic text-slate-900">
                          &ldquo;{entry.exampleSentence}&rdquo;
                        </p>
                        {entry.exampleUzbek && (
                          <p className="text-[11px] text-indigo-700">
                            {entry.exampleUzbek}
                          </p>
                        )}
                      </div>
                      <SpeakButton
                        text={entry.exampleSentence}
                        variant="ghost"
                        compact
                        ariaLabel={`Pronounce example for ${entry.word}`}
                      />
                    </div>
                  )}

                  {entry.savedWordId && (
                    <div className="pt-1 text-right">
                      <Link
                        href={`/vocabulary/${entry.savedWordId}`}
                        className="text-xs font-medium text-teal-700 hover:underline"
                      >
                        {ui.openCard}
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Preview & Approval Screen for Single-Word Deep Analysis */}
      {preview && (
        <Card className="border-indigo-600/40">
          <CardHeader className="border-b border-slate-100 bg-indigo-50 rounded-t-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge variant="teal">{dict.analyzer.previewTitle}</Badge>
                <p className="mt-1.5 text-xs text-slate-600">
                  {dict.analyzer.previewNotice}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {singleCacheHit && (
                  <Badge variant="sage">
                    {language === "uz"
                      ? "Tayyor bazadan (0 token)"
                      : language === "ru"
                        ? "Из общей базы (0 токенов)"
                        : "Dictionary Base (0 tokens)"}
                  </Badge>
                )}
                <CefrBadge level={preview.cefrLevel} />
                <Badge variant="neutral" className="font-mono">
                  {dict.analyzer.confidence}: {Math.round(preview.cefrConfidence * 100)}%
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-5">
            {duplicateWordId && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 flex items-center justify-between gap-2">
                <span>{dict.vocabulary.duplicateFound}</span>
                <Link
                  href={`/vocabulary/${duplicateWordId}`}
                  className="font-semibold underline"
                >
                  {ui.viewExisting}
                </Link>
              </div>
            )}

            {/* Editable Core Header */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">{ui.wordPhraseLabel}</label>
                <div className="space-y-1.5">
                  <Input
                    value={preview.originalWord}
                    onChange={(e) =>
                      setPreview({ ...preview, originalWord: e.target.value })
                    }
                  />
                  {preview.originalWord.trim() ? (
                    <PronunciationControls text={preview.originalWord} />
                  ) : null}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Lemma</label>
                <Input
                  value={preview.lemma}
                  onChange={(e) => setPreview({ ...preview, lemma: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">IPA</label>
                <Input
                  value={preview.ipa}
                  onChange={(e) => setPreview({ ...preview, ipa: e.target.value })}
                  className="font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">POS</label>
                  <Input
                    value={preview.partOfSpeech}
                    onChange={(e) =>
                      setPreview({ ...preview, partOfSpeech: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600">CEFR</label>
                  <Select
                    value={preview.cefrLevel}
                    onChange={(e) =>
                      setPreview({
                        ...preview,
                        cefrLevel: e.target.value as CefrLevelCode,
                      })
                    }
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            {/* Definitions & Translations */}
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1 md:col-span-3">
                <label className="text-xs font-medium text-slate-600">
                  {ui.englishDefLabel}
                </label>
                <Textarea
                  value={preview.englishDefinition}
                  onChange={(e) =>
                    setPreview({ ...preview, englishDefinition: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.common.uzbek}
                </label>
                <Input
                  value={preview.uzbekTranslation}
                  onChange={(e) =>
                    setPreview({ ...preview, uzbekTranslation: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.common.russian}
                </label>
                <Input
                  value={preview.russianTranslation}
                  onChange={(e) =>
                    setPreview({ ...preview, russianTranslation: e.target.value })
                  }
                />
              </div>
            </div>

            {/* 3 Bilingual/Trilingual Example Sentences */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                {dict.analyzer.examples}
              </h4>
              <div className="space-y-2.5">
                {preview.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-slate-900">
                        {idx + 1}. {ex.englishSentence}
                      </p>
                      <SpeakButton
                        text={ex.englishSentence}
                        variant="ghost"
                        compact
                        ariaLabel={`Pronounce example ${idx + 1}`}
                      />
                    </div>
                    <p className="text-xs text-indigo-700">UZ: {ex.uzbekTranslation}</p>
                    <p className="text-xs text-slate-600">RU: {ex.russianTranslation}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Lexical Relations */}
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { label: dict.analyzer.wordFamily, items: preview.wordFamily },
                { label: dict.analyzer.synonyms, items: preview.synonyms },
                { label: dict.analyzer.antonyms, items: preview.antonyms },
                { label: dict.analyzer.collocations, items: preview.commonCollocations },
                { label: dict.analyzer.related, items: preview.relatedVocabulary },
              ].map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-600">{group.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.length === 0 ? (
                      <span className="text-xs text-slate-500">—</span>
                    ) : (
                      group.items.map((item) => (
                        <Badge key={item} variant="neutral">
                          {item}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Usage Notes, Common Mistakes, Difficulty & Confidence */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  {dict.analyzer.commonMistakes}
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  {preview.commonMistakes}
                </p>
                <p className="text-xs leading-relaxed text-slate-600 pt-1">
                  {preview.usageNotes}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  {dict.analyzer.difficultyNote}
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  {preview.difficultyExplanation}
                </p>
                <p className="text-[11px] text-teal-800 pt-1">
                  {ui.cefrCalibration}: {preview.cefrConfidenceReason}
                </p>
              </div>
            </div>

            {/* Additional Senses */}
            {preview.additionalSenses.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  {dict.analyzer.additionalSenses}
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {preview.additionalSenses.map((sense, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{sense.partOfSpeech}</Badge>
                        <CefrBadge level={sense.cefrLevel} />
                      </div>
                      <p className="font-medium text-slate-900">
                        {sense.englishDefinition}
                      </p>
                      <p className="text-indigo-700">UZ: {sense.uzbekTranslation}</p>
                      <p className="text-slate-600">RU: {sense.russianTranslation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPreview(null)}
              >
                {dict.common.cancel}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={saving}
                onClick={() => void handleApproveAndSave()}
              >
                <Check className="h-4 w-4" />
                <span>
                  {saving ? dict.common.loading : dict.common.approveAndSave}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
