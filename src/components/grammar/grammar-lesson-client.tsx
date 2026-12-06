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
  Loader2,
  RotateCcw,
  Sparkles,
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
    quizTitle: "Mavzuni mustahkamlash testi",
    quizSubtitle:
      "Barcha savollarga javob belgilab tekshiring — 60%+ natija mavzuni yakunlangan deb belgilaydi.",
    submitQuizBtn: "Javoblarni tekshirish va saqlash",
    retakeBtn: "Qayta yechish",
    generateEmirAiBtn: "EmirAI bilan yana 5 ta yangi mashq tuzish",
    generatingBtn: "EmirAI mashq tuzmoqda...",
    scoreBanner: (c, t, pct) => `Natija: ${c} / ${t} to'g'ri (${pct}%)`,
    passedNote: "Ajoyib! Mavzu muvaffaqiyatli mustahkamlandi.",
    retryNote: "Qoidalarni yana bir bor ko'rib chiqib, qayta urinib ko'ring.",
    bestBadge: (pct) => `Eng yuqori: ${pct}%`,
    prevLesson: "Oldingi mavzu",
    nextLesson: "Keyingi mavzu",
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
      "Select an answer for each question and submit — 60%+ marks this part completed.",
    submitQuizBtn: "Check & Save Score",
    retakeBtn: "Retake Quiz",
    generateEmirAiBtn: "Generate 5 Extra Drills with EmirAI",
    generatingBtn: "EmirAI is creating drills...",
    scoreBanner: (c, t, pct) => `Score: ${c} / ${t} correct (${pct}%)`,
    passedNote: "Well done! This grammar part is marked mastered.",
    retryNote: "Review the highlighted explanations below and try again.",
    bestBadge: (pct) => `Best: ${pct}%`,
    prevLesson: "Previous Lesson",
    nextLesson: "Next Lesson",
  },
  ru: {
    backToPlan: "Весь план грамматики CEFR",
    formulaLabel: "Формула и структура",
    rulesTitle: "Объяснение правила",
    examplesTitle: "Озвученные примеры",
    mistakesTitle: "Частые ошибки",
    wrongLabel: "Неверно",
    rightLabel: "Верно",
    quizTitle: "Тест для закрепления темы",
    quizSubtitle:
      "Выберите ответы на все вопросы — результат 60%+ засчитывает тему как пройденную.",
    submitQuizBtn: "Проверить и сохранить",
    retakeBtn: "Пройти заново",
    generateEmirAiBtn: "Создать ещё 5 заданий через EmirAI",
    generatingBtn: "EmirAI создаёт задания...",
    scoreBanner: (c, t, pct) => `Результат: ${c} / ${t} верно (${pct}%)`,
    passedNote: "Отлично! Тема успешно закреплена.",
    retryNote: "Изучите пояснения к ошибкам и попробуйте снова.",
    bestBadge: (pct) => `Лучший: ${pct}%`,
    prevLesson: "Предыдущий урок",
    nextLesson: "Следующий урок",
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
  const allAnswered = answers.every((a) => a !== null);

  async function handleSubmitQuiz() {
    if (!allAnswered) return;
    setSubmitted(true);
    setSavingScore(true);
    setSavedOfflineNote(false);

    const bestScorePct = Math.max(
      topicProgress?.bestScorePct ?? 0,
      gradeResult.scorePct,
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
            correctCount: gradeResult.correctCount,
            totalCount: gradeResult.totalCount,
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
          correctCount: gradeResult.correctCount,
          totalCount: gradeResult.totalCount,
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
          correctCount: gradeResult.correctCount,
          totalCount: gradeResult.totalCount,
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

  function handleRetake() {
    setAnswers(questions.map(() => null));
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
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f6e6c] hover:underline"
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
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#142130]">
              {title}
            </h1>
            <p className="text-sm text-[#556372]">{summary}</p>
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
          <div className="rounded-2xl border border-[#bfe0dd] bg-[#edf6f5] px-4 py-3 font-mono text-xs sm:text-sm font-semibold text-[#134a49]">
            {lesson.formula}
          </div>

          <p className="text-sm leading-relaxed text-[#142130]">{explanation}</p>
          {language !== "en" && (
            <p className="rounded-xl border border-[#efe9de] bg-[#faf7f2] px-3.5 py-2.5 text-xs leading-relaxed text-[#556372]">
              <span className="font-semibold text-[#142130]">EN: </span>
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
                className="flex items-start gap-2.5 rounded-2xl border border-[#efe9de] bg-[#fcfaf6] p-3.5"
              >
                <SpeakButton text={ex.en} className="shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-medium text-[#142130]">{ex.en}</p>
                  <p className="text-[#134a49]">UZ: {ex.uz}</p>
                  <p className="text-[#556372]">RU: {ex.ru}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-[#c27d38]" />
              <span>{copy.mistakesTitle}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {lesson.commonMistakes.map((m, i) => (
              <div
                key={i}
                className="rounded-2xl border border-[#f0dcc2] bg-[#fdf8f0] p-3.5 space-y-2 text-xs"
              >
                <p className="text-[#8f2e29]">
                  <span className="font-semibold">{copy.wrongLabel}: </span>
                  <span className="line-through">{m.wrong}</span>
                </p>
                <p className="text-[#134a49] font-medium">
                  <span className="font-semibold">{copy.rightLabel}: </span>
                  {m.right}
                </p>
                <p className="text-[#556372]">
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
                <ClipboardCheck className="h-5 w-5 text-[#1f6e6c]" />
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
                  <Sparkles className="h-4 w-4 text-[#1f6e6c]" />
                  <span>{copy.generateEmirAiBtn}</span>
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {aiError && (
            <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-3 text-xs text-[#8f2e29]">
              {aiError}
            </div>
          )}

          {submitted && (
            <div
              className={`rounded-2xl border p-4 space-y-1 ${
                gradeResult.passed
                  ? "border-[#bfe0dd] bg-[#e6f2f1] text-[#134a49]"
                  : "border-[#f0dcc2] bg-[#fdf6ec] text-[#8a5415]"
              }`}
            >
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
              {savedOfflineNote && (
                <p className="text-[11px] font-medium text-[#8a5415]">
                  {language === "uz"
                    ? "Natija oflayn saqlandi — internet qaytganda avtomatik sinxronlanadi."
                    : language === "ru"
                      ? "Результат сохранён офлайн и синхронизируется при подключении."
                      : "Saved offline — your score will sync automatically once back online."}
                </p>
              )}
            </div>
          )}

          <div className="space-y-4">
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
                  className="rounded-2xl border border-[#e5dfd3] bg-white p-4 space-y-3"
                >
                  <p className="text-sm font-semibold text-[#142130]">
                    {qIdx + 1}. {q.prompt}
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = selected === optIdx;
                      const isRightOption = optIdx === q.correctIndex;

                      let btnStyle =
                        "border-[#e5dfd3] bg-[#faf8f4] text-[#142130] hover:border-[#1f6e6c]/60";
                      if (!submitted && picked) {
                        btnStyle =
                          "border-[#1f6e6c] bg-[#edf6f5] text-[#134a49] font-semibold";
                      } else if (submitted && isRightOption) {
                        btnStyle =
                          "border-[#2f855a] bg-[#ebf8f2] text-[#1c5c3d] font-semibold";
                      } else if (submitted && picked && !isRightOption) {
                        btnStyle =
                          "border-[#c53030] bg-[#fae9e8] text-[#8f2e29]";
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setAnswers((prev) =>
                              prev.map((val, idx) =>
                                idx === qIdx ? optIdx : val,
                              ),
                            )
                          }
                          className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs sm:text-sm transition-colors ${
                            submitted ? "cursor-default" : "cursor-pointer"
                          } ${btnStyle}`}
                        >
                          <span>
                            <span className="mr-2 font-mono text-xs opacity-60">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </span>
                          {submitted && isRightOption && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2f855a]" />
                          )}
                          {submitted && picked && !isRightOption && (
                            <XCircle className="h-4 w-4 shrink-0 text-[#c53030]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {submitted && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs ${
                        isCorrect
                          ? "bg-[#ebf8f2] text-[#1c5c3d]"
                          : "bg-[#faf7f2] text-[#556372]"
                      }`}
                    >
                      {qExplanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {submitted ? (
              <Button type="button" variant="outline" onClick={handleRetake}>
                <RotateCcw className="h-4 w-4" />
                <span>{copy.retakeBtn}</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                disabled={!allAnswered || savingScore}
                onClick={() => void handleSubmitQuiz()}
              >
                {savingScore ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ClipboardCheck className="h-4 w-4" />
                )}
                <span>{copy.submitQuizBtn}</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Sequential Lesson Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {prevSlug ? (
          <Link
            href={`/grammar/${prevSlug}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#e5dfd3] bg-white px-4 py-2 text-xs font-semibold text-[#142130] hover:border-[#1f6e6c]"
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
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1f6e6c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#175755]"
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
