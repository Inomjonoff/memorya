"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  Globe,
  Hash,
  HelpCircle,
  Keyboard,
  Languages,
  Layers,
  Link2,
  ListChecks,
  Play,
  RotateCcw,
  SlidersHorizontal,
  TextCursorInput,
  Trophy,
  XCircle,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { SpeakButton } from "@/components/ui/speak-button";
import { guestApplyWordReview } from "@/lib/auth/guest-client";
import { enqueueOfflineMutation } from "@/lib/offline/db";
import { resolveClientWords } from "@/lib/offline/hydration";
import {
  checkQuizAnswer,
  generateQuizQuestions,
  type QuizQuestion,
} from "@/lib/quiz/generator";
import { prefetchSmartSpeech } from "@/lib/tts/client";
import { createUuid } from "@/lib/utils";
import type {
  CefrLevelCode,
  InterfaceLanguage,
  QuizAnswerDetail,
  QuizFormat,
  WordBundle,
  WordExample,
} from "@/types/database";

const ALL_FORMATS: QuizFormat[] = [
  "en_to_uz",
  "en_to_ru",
  "translation_to_en",
  "multiple_choice",
  "fill_missing_word",
  "type_english",
  "match_definitions",
  "context_completion",
];

const FORMAT_ICONS: Record<
  QuizFormat,
  React.ComponentType<{ className?: string }>
> = {
  en_to_uz: Languages,
  en_to_ru: Globe,
  translation_to_en: ArrowLeftRight,
  multiple_choice: ListChecks,
  fill_missing_word: TextCursorInput,
  type_english: Keyboard,
  match_definitions: Link2,
  context_completion: FileText,
};

const QUESTION_COUNT_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50] as const;

const ENGLISH_PROMPT_FORMATS = new Set<QuizFormat>([
  "en_to_uz",
  "en_to_ru",
  "multiple_choice",
  "match_definitions",
]);

const VIKTORINA_COPY: Record<
  InterfaceLanguage,
  {
    streakLabel: (n: number) => string;
    correctBadge: string;
    wrongBadge: string;
    typePlaceholder: string;
    checkAnswerBtn: string;
    nextQuestionBtn: string;
    finishQuizBtn: string;
    playAgainBtn: string;
    newQuizBtn: string;
    bestStreakLabel: string;
    timeLabel: string;
    correctCountLabel: string;
    yourAnswerLabel: string;
    correctAnswerLabel: string;
    shortcutHint: string;
    setupDesc: string;
    scopeLabel: string;
    questionsLabel: string;
    questionPrefix: string;
    noMatchError: string;
  }
> = {
  uz: {
    streakLabel: (n) => `${n}x seriya`,
    correctBadge: "To'g'ri!",
    wrongBadge: "Xato",
    typePlaceholder: "Inglizcha so'zni yozing...",
    checkAnswerBtn: "Tekshirish",
    nextQuestionBtn: "Keyingi savol",
    finishQuizBtn: "Natijani ko'rish",
    playAgainBtn: "Yana o'ynash",
    newQuizBtn: "Yangi test",
    bestStreakLabel: "Eng uzun seriya",
    timeLabel: "Vaqt",
    correctCountLabel: "To'g'ri javob",
    yourAnswerLabel: "Sizning javobingiz",
    correctAnswerLabel: "To'g'ri javob",
    shortcutHint: "1–4 yoki A–D tugmalari bilan belgilang · Enter — keyingi savol",
    setupDesc: "8 ta faol eslash formatidan birini tanlang.",
    scopeLabel: "So'zlar doirasi",
    questionsLabel: "Savollar soni",
    questionPrefix: "Savol",
    noMatchError: "Tanlangan filtr bo'yicha lug'atingizda so'z topilmadi.",
  },
  ru: {
    streakLabel: (n) => `Серия ${n}x`,
    correctBadge: "Верно!",
    wrongBadge: "Ошибка",
    typePlaceholder: "Введите английское слово...",
    checkAnswerBtn: "Проверить",
    nextQuestionBtn: "Следующий вопрос",
    finishQuizBtn: "Показать результат",
    playAgainBtn: "Сыграть ещё раз",
    newQuizBtn: "Новый тест",
    bestStreakLabel: "Лучшая серия",
    timeLabel: "Время",
    correctCountLabel: "Правильных",
    yourAnswerLabel: "Ваш ответ",
    correctAnswerLabel: "Правильный ответ",
    shortcutHint: "Клавиши 1–4 или A–D для выбора · Enter — дальше",
    setupDesc: "Выберите один из 8 интерактивных форматов викторины.",
    scopeLabel: "Область слов",
    questionsLabel: "Вопросов",
    questionPrefix: "Вопрос",
    noMatchError: "По выбранным фильтрам слова не найдены.",
  },
  en: {
    streakLabel: (n) => `${n}x streak`,
    correctBadge: "Correct!",
    wrongBadge: "Incorrect",
    typePlaceholder: "Type the English word...",
    checkAnswerBtn: "Check answer",
    nextQuestionBtn: "Next question",
    finishQuizBtn: "View results",
    playAgainBtn: "Play again",
    newQuizBtn: "New Quiz",
    bestStreakLabel: "Best streak",
    timeLabel: "Time",
    correctCountLabel: "Correct",
    yourAnswerLabel: "Your answer",
    correctAnswerLabel: "Correct answer",
    shortcutHint: "Press 1–4 or A–D to answer · Enter to continue",
    setupDesc: "Choose one of the 8 active-recall formats below.",
    scopeLabel: "Scope",
    questionsLabel: "Questions",
    questionPrefix: "Question",
    noMatchError: "No vocabulary matches your current quiz filter.",
  },
};

export function QuizClient({ initialWords }: { initialWords: WordBundle[] }) {
  const { dict, language, isOnline, isGuest, profile, triggerSync } =
    useAppContext();
  const copy = VIKTORINA_COPY[language];

  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [format, setFormat] = useState<QuizFormat>("en_to_uz");
  const [cefr, setCefr] = useState<CefrLevelCode | "all">("all");
  const [scope, setScope] = useState<"all" | "learned" | "weak">("all");
  const [questionCount, setQuestionCount] = useState(10);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answeredDetails, setAnsweredDetails] = useState<QuizAnswerDetail[]>(
    [],
  );
  const [currentSelection, setCurrentSelection] = useState<string | null>(null);
  const [typedInput, setTypedInput] = useState("");
  const [currentLocked, setCurrentLocked] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [durationSeconds, setDurationSeconds] = useState<number>(0);
  const [submittedResults, setSubmittedResults] = useState<
    QuizAnswerDetail[] | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    let active = true;
    void resolveClientWords(initialWords, isOnline, isGuest).then((resolved) => {
      if (active) setWords(resolved);
    });
    return () => {
      active = false;
    };
  }, [initialWords, isOnline, isGuest]);

  const currentQuestion = questions[currentIndex] ?? null;

  useEffect(() => {
    if (
      questions.length === 0 ||
      submittedResults ||
      !ENGLISH_PROMPT_FORMATS.has(format)
    ) {
      return;
    }
    const upcoming = questions
      .slice(currentIndex, currentIndex + 3)
      .map((q) => q.word)
      .filter(Boolean);
    if (upcoming.length > 0) {
      prefetchSmartSpeech(upcoming);
    }
  }, [questions, currentIndex, submittedResults, format]);

  async function handleStartQuiz() {
    setErrorMsg(null);
    setSubmittedResults(null);
    setAnsweredDetails([]);
    setCurrentIndex(0);
    setCurrentSelection(null);
    setTypedInput("");
    setCurrentLocked(false);
    setStreak(0);
    setBestStreak(0);
    setDurationSeconds(0);

    let pool = words;
    if (cefr !== "all") {
      pool = pool.filter((w) => w.cefr_level === cefr);
    }
    if (scope === "learned") {
      const learned = pool.filter((w) => w.progress && w.progress.status !== "new");
      if (learned.length > 0) pool = learned;
    } else if (scope === "weak") {
      const weak = pool.filter(
        (w) => (w.progress?.lapses ?? 0) > 0 || (w.progress?.incorrect_count ?? 0) > 0,
      );
      if (weak.length > 0) pool = weak;
    }

    if (pool.length === 0) {
      setErrorMsg(copy.noMatchError);
      return;
    }

    if (
      (format === "fill_missing_word" || format === "context_completion") &&
      !isGuest &&
      isOnline
    ) {
      const missingIds = pool
        .slice(0, 30)
        .filter((w) => w.examples.length === 0)
        .map((w) => w.id);
      if (missingIds.length > 0) {
        setStarting(true);
        try {
          const res = await fetch("/api/vocabulary/examples", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ wordIds: missingIds }),
          });
          if (res.ok) {
            const payload = (await res.json()) as {
              examplesByWordId?: Record<string, WordExample[]>;
            };
            const map = payload.examplesByWordId;
            if (map && Object.keys(map).length > 0) {
              pool = pool.map((w) => {
                const fetched = map[w.id];
                return fetched && fetched.length > 0
                  ? { ...w, examples: fetched }
                  : w;
              });
              setWords((prev) =>
                prev.map((w) => {
                  const fetched = map[w.id];
                  return fetched && fetched.length > 0
                    ? { ...w, examples: fetched }
                    : w;
                }),
              );
            }
          }
        } catch {
          // Proceed cleanly using definitions fallback
        } finally {
          setStarting(false);
        }
      }
    }

    const generated = generateQuizQuestions(pool, format, questionCount);
    setQuestions(generated);
    setStartedAt(Date.now());
  }

  const persistQuizInBackground = useCallback(
    (evaluated: QuizAnswerDetail[], elapsedSec: number) => {
      const clientQuizId = createUuid();
      const completedAt = new Date().toISOString();
      const payload = {
        clientQuizId,
        quizFormat: format,
        durationSeconds: elapsedSec,
        completedAt,
        answers: evaluated,
      };

      void (async () => {
        if (isGuest) {
          const updatedMap = new Map<string, WordBundle>();
          for (const ans of evaluated) {
            const current =
              updatedMap.get(ans.wordId) ??
              words.find((w) => w.id === ans.wordId);
            if (current) {
              const updated = await guestApplyWordReview(
                current,
                ans.isCorrect ? 3 : 1,
                profile,
              );
              updatedMap.set(ans.wordId, updated);
            }
          }
          if (updatedMap.size > 0) {
            setWords((prev) => prev.map((w) => updatedMap.get(w.id) ?? w));
          }
          return;
        }

        let synced = false;
        if (isOnline) {
          try {
            const res = await fetch("/api/quiz/submit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            if (res.ok) synced = true;
          } catch {
            synced = false;
          }
        }

        if (!synced) {
          await enqueueOfflineMutation({
            clientEventId: clientQuizId,
            kind: "quiz",
            createdAt: completedAt,
            attempts: 0,
            payload,
          });
          if (isOnline) void triggerSync();
        }
      })();
    },
    [format, isGuest, isOnline, profile, triggerSync, words],
  );

  const lockAnswer = useCallback(
    (rawAnswer: string) => {
      if (!currentQuestion || currentLocked) return;
      const trimmed = rawAnswer.trim();
      if (!trimmed && (!currentQuestion.options || currentQuestion.options.length === 0)) {
        return;
      }
      const isCorrect = checkQuizAnswer(trimmed, currentQuestion.correctAnswer);
      const detail: QuizAnswerDetail = {
        wordId: currentQuestion.wordId,
        word: currentQuestion.word,
        questionPrompt: currentQuestion.prompt,
        userAnswer: trimmed || "—",
        correctAnswer: currentQuestion.correctAnswer,
        isCorrect,
        explanation: currentQuestion.explanation,
      };

      const nextStreak = isCorrect ? streak + 1 : 0;
      setCurrentSelection(trimmed);
      setCurrentLocked(true);
      setStreak(nextStreak);
      setBestStreak((prev) => Math.max(prev, nextStreak));
      setAnsweredDetails((prev) => [...prev, detail]);
    },
    [currentQuestion, currentLocked, streak],
  );

  const handleNextQuestion = useCallback(() => {
    if (!currentLocked) return;
    if (currentIndex + 1 >= questions.length) {
      const elapsedSec = Math.max(
        1,
        Math.round((Date.now() - startedAt) / 1000),
      );
      setDurationSeconds(elapsedSec);
      setSubmittedResults(answeredDetails);
      persistQuizInBackground(answeredDetails, elapsedSec);
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setCurrentSelection(null);
    setTypedInput("");
    setCurrentLocked(false);
  }, [
    currentLocked,
    currentIndex,
    questions.length,
    startedAt,
    answeredDetails,
    persistQuizInBackground,
  ]);

  useEffect(() => {
    if (questions.length === 0 || submittedResults || !currentQuestion) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (currentLocked) {
        if (e.key === "Enter") {
          e.preventDefault();
          handleNextQuestion();
        }
        return;
      }

      if (isInput) return;

      const options = currentQuestion.options;
      if (!options || options.length === 0) return;

      const key = e.key.toLowerCase();
      const indexByKey: Record<string, number> = {
        "1": 0,
        "2": 1,
        "3": 2,
        "4": 3,
        a: 0,
        b: 1,
        c: 2,
        d: 3,
      };
      const pickedIdx = indexByKey[key];
      if (pickedIdx !== undefined && options[pickedIdx]) {
        e.preventDefault();
        lockAnswer(options[pickedIdx]!);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    questions.length,
    submittedResults,
    currentQuestion,
    currentLocked,
    handleNextQuestion,
    lockAnswer,
  ]);

  const correctTotal =
    submittedResults?.filter((r) => r.isCorrect).length ?? 0;
  const liveCorrect = answeredDetails.filter((d) => d.isCorrect).length;
  const currentDetail = currentLocked
    ? answeredDetails[answeredDetails.length - 1] ?? null
    : null;
  const showSpeakButton =
    currentQuestion !== null && ENGLISH_PROMPT_FORMATS.has(format);

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-slate-900">
          {dict.quiz.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{dict.quiz.subtitle}</p>
      </div>

      {/* Quiz Setup */}
      {questions.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-indigo-600" />
              <span>{dict.quiz.startQuiz}</span>
            </CardTitle>
            <CardDescription>{copy.setupDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {words.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center space-y-3">
                <p className="text-sm text-slate-600">{dict.common.empty}</p>
                <Button asChild variant="accent">
                  <Link href="/vocabulary?tab=analyze">{dict.vocabulary.analyzeAi}</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {ALL_FORMATS.map((fmt) => {
                    const FmtIcon = FORMAT_ICONS[fmt];
                    const selected = format === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setFormat(fmt)}
                        className={`flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                          selected
                            ? "border-indigo-300 bg-indigo-50 text-indigo-800 shadow-2xs font-semibold"
                            : "border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <FmtIcon className="h-4 w-4" />
                        </span>
                        <span className="truncate">{dict.quiz.formats[fmt]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{dict.vocabulary.filterLevel}</span>
                    </label>
                    <Select
                      value={cefr}
                      onChange={(e) => setCefr(e.target.value as CefrLevelCode | "all")}
                    >
                      <option value="all">{dict.common.all}</option>
                      {(["A1", "A2", "B1", "B2", "C1", "C2"] as CefrLevelCode[]).map(
                        (lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ),
                      )}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Layers className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{copy.scopeLabel}</span>
                    </label>
                    <Select
                      value={scope}
                      onChange={(e) =>
                        setScope(e.target.value as "all" | "learned" | "weak")
                      }
                    >
                      <option value="all">{dict.common.all}</option>
                      <option value="learned">{dict.dashboard.learnedWords}</option>
                      <option value="weak">{dict.dashboard.weakWords}</option>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Hash className="h-3.5 w-3.5 text-indigo-600" />
                    <span>{copy.questionsLabel} (10 – 50)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUESTION_COUNT_OPTIONS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setQuestionCount(cnt)}
                        className={`min-h-10 min-w-11 rounded-xl border px-3 font-mono text-xs font-semibold transition-all cursor-pointer ${
                          questionCount === cnt
                            ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50"
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-600 font-medium">{errorMsg}</p>
                )}

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={starting}
                  className="w-full sm:w-auto"
                  onClick={() => void handleStartQuiz()}
                >
                  <Play className="h-4 w-4" />
                  <span>{starting ? dict.common.loading : dict.quiz.startQuiz}</span>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Active Viktorina Mode (One Question at a Time) */}
      {questions.length > 0 && !submittedResults && currentQuestion && (
        <div className="space-y-4">
          {/* HUD Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="teal">{dict.quiz.formats[format]}</Badge>
              <Badge variant="neutral" className="font-mono">
                {currentIndex + 1} / {questions.length}
              </Badge>
              <Badge variant="sage" className="font-mono">
                ✓ {liveCorrect}
              </Badge>
              {streak >= 2 && (
                <Badge variant="ochre" className="font-mono">
                  <Flame className="h-3.5 w-3.5" />
                  {copy.streakLabel(streak)}
                </Badge>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setQuestions([])}
            >
              {dict.common.cancel}
            </Button>
          </div>

          {/* Segmented Progress Pills */}
          <div className="flex gap-1.5">
            {questions.map((q, idx) => {
              const past = answeredDetails[idx];
              const isCurrent = idx === currentIndex;
              let color = "bg-slate-200";
              if (past) {
                color = past.isCorrect ? "bg-emerald-700" : "bg-rose-600";
              } else if (isCurrent) {
                color = "bg-indigo-600";
              }
              return (
                <div
                  key={q.id}
                  className={`h-2 flex-1 rounded-full transition-colors ${color}`}
                />
              );
            })}
          </div>

          <Card className="border-slate-300">
            <CardContent className="p-6 sm:p-8 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <span className="font-mono text-xs uppercase tracking-wider text-slate-500">
                    {copy.questionPrefix} {currentIndex + 1} / {questions.length}
                  </span>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 leading-snug">
                    {currentQuestion.prompt}
                  </h2>
                  {currentQuestion.helperText && (
                    <p className="text-xs text-slate-600">
                      {currentQuestion.helperText}
                    </p>
                  )}
                </div>
                {showSpeakButton && (
                  <SpeakButton
                    text={currentQuestion.word}
                    variant="pill"
                    ariaLabel={`Pronounce ${currentQuestion.word}`}
                  />
                )}
              </div>

              {currentQuestion.options && currentQuestion.options.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const isPicked = currentSelection === opt;
                    const isRight = checkQuizAnswer(
                      opt,
                      currentQuestion.correctAnswer,
                    );

                    let tileClass =
                      "border-slate-300 bg-white text-slate-900 hover:border-indigo-600 hover:bg-slate-50";
                    if (currentLocked) {
                      if (isRight) {
                        tileClass =
                          "border-emerald-700 bg-emerald-50 text-emerald-700 font-semibold";
                      } else if (isPicked) {
                        tileClass =
                          "border-rose-600 bg-rose-50 text-rose-700";
                      } else {
                        tileClass =
                          "border-slate-100 bg-slate-50 text-slate-500 opacity-75";
                      }
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={currentLocked}
                        onClick={() => lockAnswer(opt)}
                        className={`flex min-h-14 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-all ${
                          currentLocked ? "cursor-default" : "cursor-pointer"
                        } ${tileClass}`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-current/15 bg-white/70 font-mono text-xs font-semibold">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span>{opt}</span>
                        </span>
                        {currentLocked && isRight && (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                        )}
                        {currentLocked && isPicked && !isRight && (
                          <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Input
                    value={typedInput}
                    disabled={currentLocked}
                    onChange={(e) => setTypedInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (!currentLocked) {
                          lockAnswer(typedInput);
                        } else {
                          handleNextQuestion();
                        }
                      }
                    }}
                    placeholder={copy.typePlaceholder}
                    autoComplete="off"
                    autoCapitalize="none"
                  />
                  {!currentLocked && (
                    <Button
                      type="button"
                      variant="primary"
                      disabled={!typedInput.trim()}
                      onClick={() => lockAnswer(typedInput)}
                      className="shrink-0"
                    >
                      <Check className="h-4 w-4" />
                      <span>{copy.checkAnswerBtn}</span>
                    </Button>
                  )}
                </div>
              )}

              {currentLocked && currentDetail && (
                <div className="space-y-3 pt-1">
                  <div
                    className={`rounded-2xl border p-4 space-y-1.5 ${
                      currentDetail.isCorrect
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                        {currentDetail.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <XCircle className="h-4 w-4" />
                        )}
                        {currentDetail.isCorrect
                          ? copy.correctBadge
                          : copy.wrongBadge}
                      </span>
                      {!currentDetail.isCorrect && (
                        <span className="text-xs">
                          {copy.correctAnswerLabel}:{" "}
                          <strong className="font-semibold">
                            {currentDetail.correctAnswer}
                          </strong>
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed opacity-90">
                      {currentDetail.explanation}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="accent"
                    size="lg"
                    className="w-full"
                    onClick={handleNextQuestion}
                  >
                    <span>
                      {currentIndex + 1 >= questions.length
                        ? copy.finishQuizBtn
                        : copy.nextQuestionBtn}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              )}

              <p className="text-[11px] text-slate-500 text-center">
                {copy.shortcutHint}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Viktorina Summary & Detailed Review */}
      {submittedResults && (
        <div className="space-y-4">
          <Card className="border-indigo-600/40 bg-indigo-50">
            <CardContent className="p-6 space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shrink-0">
                    <Trophy className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-indigo-700">
                      {dict.quiz.score}
                    </p>
                    <p className="font-serif text-3xl font-semibold text-slate-900">
                      {correctTotal} / {submittedResults.length} (
                      {Math.round((correctTotal / submittedResults.length) * 100)}
                      %)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="accent"
                    onClick={() => void handleStartQuiz()}
                  >
                    <Play className="h-4 w-4" />
                    <span>{copy.playAgainBtn}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setQuestions([]);
                      setSubmittedResults(null);
                    }}
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{copy.newQuizBtn}</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="flex items-center gap-1 text-[11px] text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{copy.correctCountLabel}</span>
                  </p>
                  <p className="mt-1 font-mono text-lg font-semibold text-emerald-700">
                    {correctTotal}/{submittedResults.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Flame className="h-3.5 w-3.5 text-amber-500" />
                    <span>{copy.bestStreakLabel}</span>
                  </p>
                  <p className="mt-1 font-mono text-lg font-semibold text-amber-700">
                    {bestStreak}x
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    <span>{copy.timeLabel}</span>
                  </p>
                  <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
                    {durationSeconds}s
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {submittedResults.map((res, i) => (
              <Card key={i}>
                <CardContent className="p-4 sm:p-5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-serif text-lg font-semibold text-slate-900">
                      {i + 1}. {res.word}
                    </p>
                    {res.isCorrect ? (
                      <Badge variant="sage">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {copy.correctBadge}
                      </Badge>
                    ) : (
                      <Badge variant="crimson">
                        <XCircle className="h-3.5 w-3.5" />
                        {copy.wrongBadge}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    {copy.yourAnswerLabel}:{" "}
                    <span className="font-medium text-slate-900">
                      {res.userAnswer}
                    </span>
                    {!res.isCorrect && (
                      <>
                        {" "}
                        · {copy.correctAnswerLabel}:{" "}
                        <span className="font-semibold text-emerald-700">
                          {res.correctAnswer}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {dict.quiz.explanation}:
                    </span>{" "}
                    {res.explanation}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
