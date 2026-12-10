"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  GraduationCap,
  Layers,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CEFR_GRAMMAR_LEVELS,
  CEFR_LEVEL_GOALS,
  type GrammarLessonSummary,
} from "@/lib/data/grammar-types";
import {
  cacheGrammarProgressOffline,
  getCachedGrammarProgress,
} from "@/lib/offline/db";
import type {
  CefrLevelCode,
  GrammarTopicProgress,
  InterfaceLanguage,
} from "@/types/database";

const COPY: Record<
  InterfaceLanguage,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    planTitle: string;
    masteredLabel: (done: number, total: number) => string;
    partPrefix: (n: number) => string;
    bestScore: (pct: number) => string;
    notStarted: string;
    openLessonBtn: string;
    reviewLessonBtn: string;
    questionsCount: (n: number) => string;
    sourceNote: string;
  }
> = {
  uz: {
    eyebrow: "A1 dan C2 gacha tizimli reja",
    title: "Grammatika darslari va mustahkamlash testlari",
    subtitle:
      "Har bir CEFR darajasi 6 ta aniq qismga bo'lingan: qisqa formula, UZ/RU/EN tushuntirish, ovozli misollar, tipik xatolar tahlili va mavzu testi.",
    planTitle: "CEFR A1–C2 O'quv Rejasi",
    masteredLabel: (done, total) => `${done} / ${total} mavzu yakunlandi`,
    partPrefix: (n) => `${n}-qism`,
    bestScore: (pct) => `Eng yuqori: ${pct}%`,
    notStarted: "Hali yechilmagan",
    openLessonBtn: "Dars va testni boshlash",
    reviewLessonBtn: "Qayta ko'rish / Test",
    questionsCount: (n) => `${n} ta savol + EmirAI`,
    sourceNote:
      "Ochiq manbali CEFR / itunlp_tsar va OscarVcode MIT dasturlari asosida tuzilgan.",
  },
  en: {
    eyebrow: "Structured A1–C2 Curriculum",
    title: "Grammar Lessons & Topic Mastery Quizzes",
    subtitle:
      "Every CEFR tier is broken into 6 focused parts: concise formulas, trilingual rules, spoken audio examples, common traps, and mastery quizzes.",
    planTitle: "CEFR A1–C2 Study Plan",
    masteredLabel: (done, total) => `${done} / ${total} topics mastered`,
    partPrefix: (n) => `Part ${n}`,
    bestScore: (pct) => `Best: ${pct}%`,
    notStarted: "Not started",
    openLessonBtn: "Study lesson & quiz",
    reviewLessonBtn: "Review & retake quiz",
    questionsCount: (n) => `${n} questions + EmirAI`,
    sourceNote:
      "Grounded in open MIT-licensed CEFR grammar curricula (itunlp_tsar & OscarVcode).",
  },
  ru: {
    eyebrow: "Системная программа от A1 до C2",
    title: "Уроки грамматики и тесты по темам",
    subtitle:
      "Каждый уровень CEFR разделён на 6 логических частей: формула, правила на UZ/RU/EN, озвученные примеры, разбор частых ошибок и тест на закрепление.",
    planTitle: "План обучения CEFR A1–C2",
    masteredLabel: (done, total) => `${done} / ${total} тем пройдено`,
    partPrefix: (n) => `Часть ${n}`,
    bestScore: (pct) => `Лучший: ${pct}%`,
    notStarted: "Не пройдено",
    openLessonBtn: "Открыть урок и тест",
    reviewLessonBtn: "Повторить и пройти тест",
    questionsCount: (n) => `${n} вопросов + EmirAI`,
    sourceNote:
      "Составлено на базе открытых программ MIT (itunlp_tsar и OscarVcode CEFR).",
  },
};

export function GrammarHubClient({
  lessons,
  initialProgress,
}: {
  lessons: GrammarLessonSummary[];
  initialProgress: Record<string, GrammarTopicProgress>;
}) {
  const { language, profile, isOnline } = useAppContext();
  const copy = COPY[language];

  const [selectedLevel, setSelectedLevel] = useState<CefrLevelCode>(
    profile?.default_cefr_level ?? "A1",
  );
  const [progressMap, setProgressMap] =
    useState<Record<string, GrammarTopicProgress>>(initialProgress);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (isOnline && Object.keys(initialProgress).length > 0) {
        await cacheGrammarProgressOffline(initialProgress);
      }
      const cached = await getCachedGrammarProgress();
      if (!active) return;
      const merged: Record<string, GrammarTopicProgress> = { ...initialProgress };
      for (const [slug, c] of Object.entries(cached)) {
        const s = merged[slug];
        if (!s) {
          merged[slug] = c;
        } else {
          merged[slug] = {
            ...s,
            completed: s.completed || c.completed,
            bestScorePct: Math.max(s.bestScorePct, c.bestScorePct),
            attempts: Math.max(s.attempts, c.attempts),
          };
        }
      }
      setProgressMap(merged);
    })();
    return () => {
      active = false;
    };
  }, [initialProgress, isOnline]);

  const levelStats = useMemo(() => {
    const map = new Map<
      CefrLevelCode,
      { total: number; completed: number; avgBest: number }
    >();
    for (const lvl of CEFR_GRAMMAR_LEVELS) {
      const topics = lessons.filter((l) => l.cefrLevel === lvl);
      const completed = topics.filter(
        (t) => progressMap[t.slug]?.completed,
      ).length;
      const scores = topics
        .map((t) => progressMap[t.slug]?.bestScorePct)
        .filter((v): v is number => typeof v === "number");
      const avgBest =
        scores.length > 0
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 0;
      map.set(lvl, { total: topics.length, completed, avgBest });
    }
    return map;
  }, [lessons, progressMap]);

  const totalCompleted = useMemo(
    () => lessons.filter((l) => progressMap[l.slug]?.completed).length,
    [lessons, progressMap],
  );

  const visibleLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.cefrLevel === selectedLevel)
        .sort((a, b) => a.partNumber - b.partNumber),
    [lessons, selectedLevel],
  );

  const activeGoal = CEFR_LEVEL_GOALS[selectedLevel][language];
  const activeStats = levelStats.get(selectedLevel) ?? {
    total: 6,
    completed: 0,
    avgBest: 0,
  };

  return (
    <div className="space-y-6">
      {/* Page Hero */}
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            <GraduationCap className="h-4 w-4" />
            <span>{copy.eyebrow}</span>
          </p>
          <h1 className="font-serif text-3xl font-semibold text-slate-900">
            {copy.title}
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">{copy.subtitle}</p>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
            <Award className="h-4 w-4 text-indigo-600" />
            <span>{copy.masteredLabel(totalCompleted, lessons.length)}</span>
          </div>
          <div className="mt-2 h-2 w-48 overflow-hidden rounded-full bg-white/80">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{
                width: `${Math.round((totalCompleted / Math.max(1, lessons.length)) * 100)}%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* A1–C2 Level Plan Strip */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Compass className="h-4 w-4 text-indigo-600" />
            <span>{copy.planTitle}</span>
          </CardTitle>
          <CardDescription className="text-xs">{copy.sourceNote}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {CEFR_GRAMMAR_LEVELS.map((lvl) => {
            const st = levelStats.get(lvl) ?? { total: 6, completed: 0, avgBest: 0 };
            const selected = selectedLevel === lvl;
            const goal = CEFR_LEVEL_GOALS[lvl][language];
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setSelectedLevel(lvl)}
                className={`flex flex-col justify-between gap-2 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                  selected
                    ? "border-indigo-600 bg-indigo-50 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <CefrBadge level={lvl} />
                  <span className="text-[11px] font-semibold text-indigo-700">
                    {st.completed}/{st.total}
                  </span>
                </div>
                <p className="text-xs font-semibold leading-snug text-slate-900">
                  {goal.badge}
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{
                      width: `${Math.round((st.completed / Math.max(1, st.total)) * 100)}%`,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* Active Level Summary */}
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CefrBadge level={selectedLevel} />
            <h2 className="font-serif text-xl font-semibold text-slate-900">
              {selectedLevel} · {activeGoal.badge}
            </h2>
          </div>
          <p className="text-xs text-slate-600">{activeGoal.goal}</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-indigo-700">
          <Layers className="h-4 w-4 text-indigo-600" />
          <span>{copy.masteredLabel(activeStats.completed, activeStats.total)}</span>
        </div>
      </div>

      {/* Ordered Lesson Cards (6 Parts for Selected Level) */}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleLessons.map((lesson) => {
          const prog = progressMap[lesson.slug];
          const isCompleted = Boolean(prog?.completed);
          const title =
            language === "uz"
              ? lesson.titleUz
              : language === "ru"
                ? lesson.titleRu
                : lesson.titleEn;
          const summary =
            language === "uz"
              ? lesson.summaryUz
              : language === "ru"
                ? lesson.summaryRu
                : lesson.summaryEn;
          const partTitle =
            language === "uz"
              ? lesson.partTitleUz
              : language === "ru"
                ? lesson.partTitleRu
                : lesson.partTitleEn;

          return (
            <Card
              key={lesson.slug}
              className={`flex flex-col justify-between transition-colors ${
                isCompleted
                  ? "border-indigo-200 bg-indigo-50"
                  : "hover:border-slate-300"
              }`}
            >
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="teal">
                      {copy.partPrefix(lesson.partNumber)}
                    </Badge>
                    <span className="text-[11px] font-medium text-slate-600">
                      {partTitle}
                    </span>
                  </div>
                  {prog ? (
                    <Badge variant={isCompleted ? "sage" : "ochre"}>
                      {isCompleted && (
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                      )}
                      {copy.bestScore(prog.bestScorePct)}
                    </Badge>
                  ) : (
                    <Badge variant="neutral">{copy.notStarted}</Badge>
                  )}
                </div>

                <CardTitle className="mt-2 font-serif text-lg leading-snug text-slate-900">
                  {title}
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {summary}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3 pt-1">
                <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 font-mono text-[11px] text-indigo-700">
                  {lesson.formula}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                    <BookOpenCheck className="h-3.5 w-3.5 text-indigo-600" />
                    {copy.questionsCount(lesson.quizCount)}
                  </span>

                  <Link
                    href={`/grammar/${lesson.slug}`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                  >
                    <span>
                      {prog ? copy.reviewLessonBtn : copy.openLessonBtn}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
