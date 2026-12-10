"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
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
import { SpeakButton } from "@/components/ui/speak-button";
import { guestSaveGrammarAttempt } from "@/lib/auth/guest-client";
import {
  getGrammarLessonBySlug,
  gradeGrammarQuiz,
  GRAMMAR_LESSONS,
} from "@/lib/data/grammar-curriculum";
import type {
  GrammarLesson,
  GrammarQuizQuestion,
} from "@/lib/data/grammar-curriculum";
import {
  enqueueOfflineMutation,
  getCachedGrammarProgress,
  upsertOfflineGrammarProgress,
} from "@/lib/offline/db";
import { createUuid } from "@/lib/utils";
import type {
  GrammarTopicProgress,
  InterfaceLanguage,
} from "@/types/database";

const COPY: Record<
  InterfaceLanguage,
  {
    backToPlan: string;
    formulaLabel: string;
    rulesTitle: string;
    examplesTitle: string;
    mistakesTitle: string;
    wrongLabel: string;
    rightLabel: string;
    quizTitle: string;
    quizSubtitle: string;
    submitQuizBtn: string;
    retakeBtn: string;
    generateEmirAiBtn: string;
    generatingBtn: string;
    scoreBanner: (correct: number, total: number, pct: number) => string;
    passedNote: string;
    retryNote: string;
    bestBadge: (pct: number) => string;
    prevLesson: string;
    nextLesson: string;
    nextQuestionBtn: string;
    finishQuizBtn: string;
    streakLabel: (n: number) => string;
    reviewTitle: string;
  }
> = {
  uz: {
    backToPlan: "Barcha grammatika rejasi",
    formulaLabel: "Formula va qolip",
    rulesTitle: "Mavzu tushuntirishi",
    examplesTitle: "Ovozli misollar",
    mistakesTitle: "Ko'p uchraydigan xatolar",
    wrongLabel: "Xato",
    rightLabel: "To'g'ri",
    quizTitle: "Mavzuni mustahkamlash viktorinasi",
    quizSubtitle:
      "Har bir savolga bittadan javob bering — darhol izoh ko'rasiz; 60%+ natija mavzuni yakunlaydi.",
    submitQuizBtn: "Natijani yakunlash",
    retakeBtn: "Qayta yechish",
    generateEmirAiBtn: "EmirAI bilan yana 5 ta yangi mashq tuzish",
    generatingBtn: "EmirAI mashq tuzmoqda...",
    scoreBanner: (c, t, pct) => `Natija: ${c} / ${t} to'g'ri (${pct}%)`,
    passedNote: "Ajoyib! Mavzu muvaffaqiyatli mustahkamlandi.",
    retryNote: "Qoidalarni yana bir bor ko'rib chiqib, qayta urinib ko'ring.",
    bestBadge: (pct) => `Eng yuqori: ${pct}%`,
    prevLesson: "Oldingi mavzu",
    nextLesson: "Keyingi mavzu",
    nextQuestionBtn: "Keyingi savol",
    finishQuizBtn: "Natijani yakunlash",
    streakLabel: (n) => `${n}x seriya`,
    reviewTitle: "Barcha savollar tahlili",
  },
  en: {
    backToPlan: "All CEFR Grammar Plan",
    formulaLabel: "Core Formula",
    rulesTitle: "Grammar Explanation",
    examplesTitle: "Spoken Examples",
    mistakesTitle: "Common Mistakes to Avoid",
    wrongLabel: "Wrong",
    rightLabel: "Correct",
    quizTitle: "Topic Mastery Quiz",
    quizSubtitle:
      "Answer one question at a time for instant feedback — 60%+ marks this part completed.",
    submitQuizBtn: "Finish & Save Score",
    retakeBtn: "Retake Quiz",
    generateEmirAiBtn: "Generate 5 Extra Drills with EmirAI",
    generatingBtn: "EmirAI is creating drills...",
    scoreBanner: (c, t, pct) => `Score: ${c} / ${t} correct (${pct}%)`,
    passedNote: "Well done! This grammar part is marked mastered.",
    retryNote: "Review the highlighted explanations below and try again.",
    bestBadge: (pct) => `Best: ${pct}%`,
    prevLesson: "Previous Lesson",
    nextLesson: "Next Lesson",
    nextQuestionBtn: "Next question",
    finishQuizBtn: "Finish & See Score",
    streakLabel: (n) => `${n}x streak`,
    reviewTitle: "Question Breakdown",
  },
  ru: {
    backToPlan: "Весь план грамматики CEFR",
    formulaLabel: "Формула и структура",
    rulesTitle: "Объяснение правила",
    examplesTitle: "Озвученные примеры",
    mistakesTitle: "Частые ошибки",
    wrongLabel: "Неверно",
    rightLabel: "Верно",
    quizTitle: "Викторина для закрепления темы",
    quizSubtitle:
      "Отвечайте по одному вопросу с мгновенным разбором — результат 60%+ засчитывает тему.",
    submitQuizBtn: "Завершить и сохранить",
    retakeBtn: "Пройти заново",
    generateEmirAiBtn: "Создать ещё 5 заданий через EmirAI",
    generatingBtn: "EmirAI создаёт задания...",
    scoreBanner: (c, t, pct) => `Результат: ${c} / ${t} верно (${pct}%)`,
    passedNote: "Отлично! Тема успешно закреплена.",
    retryNote: "Изучите пояснения к ошибкам и попробуйте снова.",
    bestBadge: (pct) => `Лучший: ${pct}%`,
    prevLesson: "Предыдущий урок",
    nextLesson: "Следующий урок",
    nextQuestionBtn: "Следующий вопрос",
    finishQuizBtn: "Завершить викторину",
    streakLabel: (n) => `Серия ${n}x`,
    reviewTitle: "Разбор всех вопросов",
  },
};

export function GrammarLessonClient(props: {
  lesson: GrammarLesson;
  initialTopicProgress: GrammarTopicProgress | null;
  prevSlug: string | null;
  prevTitle: string | null;
  nextSlug: string | null;
  nextTitle: string | null;
}) {
  const params = useParams<{ slug?: string }>();
  const routeSlug =
    typeof params?.slug === "string" ? params.slug : props.lesson.slug;
  const activeLesson =
    (routeSlug !== props.lesson.slug
      ? getGrammarLessonBySlug(routeSlug)
      : null) ?? props.lesson;

  const matched = activeLesson.slug === props.lesson.slug;
  const idx = matched
    ? -1
    : GRAMMAR_LESSONS.findIndex((item) => item.slug === activeLesson.slug);
  const prevLesson = idx > 0 ? GRAMMAR_LESSONS[idx - 1]! : null;
  const nextLesson =
    idx >= 0 && idx < GRAMMAR_LESSONS.length - 1
      ? GRAMMAR_LESSONS[idx + 1]!
      : null;

  return (
    <GrammarLessonInner
      key={activeLesson.slug}
      lesson={activeLesson}
      initialTopicProgress={matched ? props.initialTopicProgress : null}
      prevSlug={matched ? props.prevSlug : (prevLesson?.slug ?? null)}
      prevTitle={matched ? props.prevTitle : (prevLesson?.titleEn ?? null)}
      nextSlug={matched ? props.nextSlug : (nextLesson?.slug ?? null)}
      nextTitle={matched ? props.nextTitle : (nextLesson?.titleEn ?? null)}
    />
  );
}

function GrammarLessonInner({
  lesson,
  initialTopicProgress,
  prevSlug,
  prevTitle,
  nextSlug,
  nextTitle,
}: {
  lesson: GrammarLesson;
  initialTopicProgress: GrammarTopicProgress | null;
  prevSlug: string | null;
  prevTitle: string | null;
  nextSlug: string | null;
  nextTitle: string | null;
}) {
  const router = useRouter();
  const { language, isOnline, isGuest, profile, triggerSync } = useAppContext();
  const copy = COPY[language];

  const [topicProgress, setTopicProgress] =
    useState<GrammarTopicProgress | null>(initialTopicProgress);
  const [questions, setQuestions] = useState<GrammarQuizQuestion[]>(
    lesson.quizQuestions,
  );
  const [answers, setAnswers] = useState<Array<number | null>>(() =>
    lesson.quizQuestions.map(() => null),
  );
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [streak, setStreak] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [savingScore, setSavingScore] = useState(false);
  const [savedOfflineNote, setSavedOfflineNote] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAiSet, setIsAiSet] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (isOnline && initialTopicProgress) {
        await upsertOfflineGrammarProgress(initialTopicProgress);
      }
      const cached = await getCachedGrammarProgress();
      const cachedTopic = cached[lesson.slug];
      if (!active || !cachedTopic) return;
      setTopicProgress((prev) => {
        if (!prev) return cachedTopic;
        return {
          ...prev,
          completed: prev.completed || cachedTopic.completed,
          bestScorePct: Math.max(prev.bestScorePct, cachedTopic.bestScorePct),
          attempts: Math.max(prev.attempts, cachedTopic.attempts),
        };
      });
    })();
    return () => {
      active = false;
    };
  }, [initialTopicProgress, isOnline, lesson.slug]);

  const title =
    language === "uz"
      ? lesson.titleUz
      : language === "ru"
        ? lesson.titleRu
        : lesson.titleEn;
  const partTitle =
    language === "uz"
      ? lesson.partTitleUz
      : language === "ru"
        ? lesson.partTitleRu
        : lesson.partTitleEn;
  const summary =
    language === "uz"
      ? lesson.summaryUz
      : language === "ru"
        ? lesson.summaryRu
        : lesson.summaryEn;
  const explanation =
    language === "uz"
      ? lesson.explanationUz
      : language === "ru"
        ? lesson.explanationRu
        : lesson.explanationEn;

  const gradeResult = gradeGrammarQuiz(questions, answers);

  async function saveCompletedScore(nextAnswers: Array<number | null>) {
    const finalGrade = gradeGrammarQuiz(questions, nextAnswers);
    setSubmitted(true);
    setSavingScore(true);
    setSavedOfflineNote(false);

    const bestScorePct = Math.max(
      topicProgress?.bestScorePct ?? 0,
      finalGrade.scorePct,
    );
    const localTopic: GrammarTopicProgress = {
      topicSlug: lesson.slug,
      cefrLevel: lesson.cefrLevel,
      completed: Boolean(topicProgress?.completed) || bestScorePct >= 60,
      bestScorePct,
      attempts: (topicProgress?.attempts ?? 0) + 1,
      lastPracticedAt: new Date().toISOString(),
    };

    setTopicProgress(localTopic);
    await upsertOfflineGrammarProgress(localTopic);

    if (isGuest) {
      try {
        const updated = await guestSaveGrammarAttempt(
          {
            topicSlug: lesson.slug,
            cefrLevel: lesson.cefrLevel,
            correctCount: finalGrade.correctCount,
            totalCount: finalGrade.totalCount,
          },
          profile,
        );
        setTopicProgress(updated);
      } finally {
        setSavingScore(false);
      }
      return;
    }

    const queueOffline = async () => {
      await enqueueOfflineMutation({
        clientEventId: createUuid(),
        kind: "grammar",
        createdAt: new Date().toISOString(),
        attempts: 0,
        payload: {
          clientEventId: createUuid(),
          topicSlug: lesson.slug,
          cefrLevel: lesson.cefrLevel,
          correctCount: finalGrade.correctCount,
          totalCount: finalGrade.totalCount,
        },
      });
      setSavedOfflineNote(true);
    };

    try {
      if (!isOnline) {
        await queueOffline();
        return;
      }

      const res = await fetch("/api/grammar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicSlug: lesson.slug,
          cefrLevel: lesson.cefrLevel,
          correctCount: finalGrade.correctCount,
          totalCount: finalGrade.totalCount,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { updatedTopic?: GrammarTopicProgress };
        if (data.updatedTopic) {
          setTopicProgress(data.updatedTopic);
          await upsertOfflineGrammarProgress(data.updatedTopic);
          void triggerSync();
          router.refresh();
        }
      } else {
        await queueOffline();
      }
    } catch {
      await queueOffline();
    } finally {
      setSavingScore(false);
    }
  }

  function handleSelectGrammarOption(optIdx: number) {
    const q = questions[currentQIdx];
    if (!q || answers[currentQIdx] !== null || submitted) return;
    setAnswers((prev) => prev.map((val, idx) => (idx === currentQIdx ? optIdx : val)));
    setStreak((prev) => (optIdx === q.correctIndex ? prev + 1 : 0));
  }

  function handleNextGrammarQuestion() {
    if (answers[currentQIdx] === null) return;
    if (currentQIdx + 1 >= questions.length) {
      void saveCompletedScore(answers);
      return;
    }
    setCurrentQIdx((prev) => prev + 1);
  }

  function handleRetake() {
    setAnswers(questions.map(() => null));
    setCurrentQIdx(0);
    setStreak(0);
    setSubmitted(false);
  }

  async function handleGenerateExtraDrills() {
    if (isGuest) {
      setAiError(
        language === "uz"
          ? "EmirAI mashq yaratishi uchun bepul hisob oching — joriy natijalaringiz saqlanib qoladi."
          : language === "ru"
            ? "Для генерации упражнений с EmirAI создайте бесплатный аккаунт."
            : "Create a free account to generate extra EmirAI drills.",
      );
      return;
    }
    if (!isOnline) return;
    setAiLoading(true);
    setAiError(null);

    try {
      const res = await fetch("/api/grammar/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicSlug: lesson.slug }),
      });
      const payload = (await res.json()) as {
        questions?: GrammarQuizQuestion[];
        error?: string;
      };

      if (!res.ok || !payload.questions?.length) {
        setAiError(payload.error || "Could not generate extra drills.");
        return;
      }

      setQuestions(payload.questions);
      setAnswers(payload.questions.map(() => null));
      setCurrentQIdx(0);
      setStreak(0);
      setSubmitted(false);
      setIsAiSet(true);
    } catch {
      setAiError("Network error while calling EmirAI.");
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Back Link & Header */}
      <div className="space-y-3">
        <Link
          href="/grammar"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{copy.backToPlan}</span>
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <CefrBadge level={lesson.cefrLevel} />
              <Badge variant="teal">{partTitle}</Badge>
              {topicProgress && (
                <Badge variant={topicProgress.completed ? "sage" : "ochre"}>
                  {copy.bestBadge(topicProgress.bestScorePct)}
                </Badge>
              )}
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
              {title}
            </h1>
            <p className="text-sm text-slate-600">{summary}</p>
          </div>
        </div>
      </div>

      {/* Formula & Rule Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{copy.rulesTitle}</CardTitle>
          <CardDescription>{copy.formulaLabel}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 font-mono text-xs sm:text-sm font-semibold text-indigo-700">
            {lesson.formula}
          </div>

          <p className="text-sm leading-relaxed text-slate-900">{explanation}</p>
          {language !== "en" && (
            <p className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-900">EN: </span>
              {lesson.explanationEn}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Examples & Common Mistakes Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{copy.examplesTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {lesson.examples.map((ex, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-2xl border border-slate-100 bg-slate-50 p-3.5"
              >
                <SpeakButton text={ex.en} className="shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-medium text-slate-900">{ex.en}</p>
                  <p className="text-indigo-700">UZ: {ex.uz}</p>
                  <p className="text-slate-600">RU: {ex.ru}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>{copy.mistakesTitle}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {lesson.commonMistakes.map((m, i) => (
              <div
                key={i}
                className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 space-y-2 text-xs"
              >
                <p className="text-rose-700">
                  <span className="font-semibold">{copy.wrongLabel}: </span>
                  <span className="line-through">{m.wrong}</span>
                </p>
                <p className="text-indigo-700 font-medium">
                  <span className="font-semibold">{copy.rightLabel}: </span>
                  {m.right}
                </p>
                <p className="text-slate-600">
                  {language === "uz"
                    ? m.reasonUz
                    : language === "ru"
                      ? m.reasonRu
                      : m.reasonEn}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Topic Reinforcement Quiz */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-indigo-600" />
                <span>{copy.quizTitle}</span>
                {isAiSet && <Badge variant="teal">EmirAI</Badge>}
              </CardTitle>
              <CardDescription>{copy.quizSubtitle}</CardDescription>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!isOnline || aiLoading}
              onClick={() => void handleGenerateExtraDrills()}
            >
              {aiLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{copy.generatingBtn}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <span>{copy.generateEmirAiBtn}</span>
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {aiError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {aiError}
            </div>
          )}

          {submitted ? (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                  gradeResult.passed
                    ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 shrink-0">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-sm">
                      {copy.scoreBanner(
                        gradeResult.correctCount,
                        gradeResult.totalCount,
                        gradeResult.scorePct,
                      )}
                    </p>
                    <p className="text-xs">
                      {gradeResult.passed ? copy.passedNote : copy.retryNote}
                    </p>
                    {savingScore && (
                      <p className="text-[11px] opacity-80 inline-flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>
                          {language === "uz"
                            ? "Saqlanmoqda..."
                            : language === "ru"
                              ? "Сохранение..."
                              : "Saving..."}
                        </span>
                      </p>
                    )}
                    {savedOfflineNote && (
                      <p className="text-[11px] font-medium text-amber-700">
                        {language === "uz"
                          ? "Natija oflayn saqlandi — internet qaytganda avtomatik sinxronlanadi."
                          : language === "ru"
                            ? "Результат сохранён офлайн и синхронизируется при подключении."
                            : "Saved offline — your score will sync automatically once back online."}
                      </p>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRetake}
                  className="shrink-0 bg-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{copy.retakeBtn}</span>
                </Button>
              </div>

              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                {copy.reviewTitle}
              </p>

              <div className="space-y-3">
                {questions.map((q, qIdx) => {
                  const selected = answers[qIdx];
                  const isCorrect = selected === q.correctIndex;
                  const qExplanation =
                    language === "uz"
                      ? q.explanationUz
                      : language === "ru"
                        ? q.explanationRu
                        : q.explanationEn;

                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {qIdx + 1}. {q.prompt}
                        </p>
                        {isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        {copy.rightLabel}:{" "}
                        <strong className="text-emerald-700">
                          {q.options[q.correctIndex]}
                        </strong>
                        {!isCorrect && selected !== null && selected !== undefined && (
                          <>
                            {" "}
                            · {copy.wrongLabel}:{" "}
                            <span className="text-rose-700">
                              {q.options[selected]}
                            </span>
                          </>
                        )}
                      </p>
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        {qExplanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            (() => {
              const q = questions[currentQIdx];
              if (!q) return null;
              const selected = answers[currentQIdx];
              const locked = selected !== null;
              const isCorrect = selected === q.correctIndex;
              const qExplanation =
                language === "uz"
                  ? q.explanationUz
                  : language === "ru"
                    ? q.explanationRu
                    : q.explanationEn;

              return (
                <div className="space-y-4">
                  {/* Viktorina Progress & Streak Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" className="font-mono">
                        {currentQIdx + 1} / {questions.length}
                      </Badge>
                      <Badge variant="sage" className="font-mono">
                        ✓ {gradeResult.correctCount}
                      </Badge>
                      {streak >= 2 && (
                        <Badge variant="ochre" className="font-mono">
                          <Flame className="h-3.5 w-3.5" />
                          {copy.streakLabel(streak)}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-1.5">
                    {questions.map((item, idx) => {
                      const ans = answers[idx];
                      let barColor = "bg-slate-200";
                      if (ans !== null) {
                        barColor =
                          ans === item.correctIndex
                            ? "bg-emerald-700"
                            : "bg-rose-600";
                      } else if (idx === currentQIdx) {
                        barColor = "bg-indigo-600";
                      }
                      return (
                        <div
                          key={item.id}
                          className={`h-2 flex-1 rounded-full transition-colors ${barColor}`}
                        />
                      );
                    })}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-4">
                    <p className="text-base sm:text-lg font-semibold text-slate-900">
                      {currentQIdx + 1}. {q.prompt}
                    </p>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const picked = selected === optIdx;
                        const isRightOption = optIdx === q.correctIndex;

                        let btnStyle =
                          "border-slate-300 bg-white text-slate-900 hover:border-indigo-600";
                        if (locked && isRightOption) {
                          btnStyle =
                            "border-emerald-700 bg-emerald-50 text-emerald-700 font-semibold";
                        } else if (locked && picked && !isRightOption) {
                          btnStyle =
                            "border-rose-600 bg-rose-50 text-rose-700";
                        } else if (locked) {
                          btnStyle =
                            "border-slate-100 bg-white/60 text-slate-500 opacity-75";
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={locked}
                            onClick={() => handleSelectGrammarOption(optIdx)}
                            className={`flex min-h-12 items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs sm:text-sm transition-all ${
                              locked ? "cursor-default" : "cursor-pointer"
                            } ${btnStyle}`}
                          >
                            <span className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-current/15 bg-white/80 font-mono text-xs font-semibold">
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span>{opt}</span>
                            </span>
                            {locked && isRightOption && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                            )}
                            {locked && picked && !isRightOption && (
                              <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {locked && (
                      <div className="space-y-3 pt-1">
                        <div
                          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                            isCorrect
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {qExplanation}
                        </div>

                        <Button
                          type="button"
                          variant="primary"
                          size="lg"
                          className="w-full"
                          onClick={handleNextGrammarQuestion}
                        >
                          <span>
                            {currentQIdx + 1 >= questions.length
                              ? copy.finishQuizBtn
                              : copy.nextQuestionBtn}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </CardContent>
      </Card>

      {/* Sequential Lesson Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {prevSlug ? (
          <Link
            href={`/grammar/${prevSlug}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:border-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>
              {copy.prevLesson}: {prevTitle}
            </span>
          </Link>
        ) : (
          <span />
        )}

        {nextSlug && (
          <Link
            href={`/grammar/${nextSlug}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <span>
              {copy.nextLesson}: {nextTitle}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
