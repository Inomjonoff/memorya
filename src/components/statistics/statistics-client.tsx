"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  Flame,
  GraduationCap,
  History,
  Layers,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";

const ChartSkeleton = () => (
  <div className="h-full w-full rounded-xl bg-slate-100 animate-pulse" />
);

const ActivityBarChart = dynamic(
  () =>
    import("@/components/statistics/statistics-charts").then(
      (m) => m.ActivityBarChart,
    ),
  { ssr: false, loading: ChartSkeleton },
);

const GrowthAreaChart = dynamic(
  () =>
    import("@/components/statistics/statistics-charts").then(
      (m) => m.GrowthAreaChart,
    ),
  { ssr: false, loading: ChartSkeleton },
);

const CefrProgressBarChart = dynamic(
  () =>
    import("@/components/statistics/statistics-charts").then(
      (m) => m.CefrProgressBarChart,
    ),
  { ssr: false, loading: ChartSkeleton },
);
import { useAppContext } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatShortDate } from "@/lib/utils";
import type {
  DailyStat,
  DashboardSummary,
  QuizResult,
  ReviewLog,
} from "@/types/database";

interface AnalyticsPayload {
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
}

export function StatisticsClient({
  dashboard,
  analytics,
}: {
  dashboard: DashboardSummary;
  analytics: AnalyticsPayload;
}) {
  const { dict, language } = useAppContext();
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("weekly");

  const statsCopy =
    language === "uz"
      ? {
          rangeLabels: { daily: "Kunlik", weekly: "Haftalik", monthly: "Oylik" },
          activityTitle: "O'quv faolligi",
          activityDesc: "Yangi o'rganilgan so'zlar va FSRS takrorlashlar",
          growthDesc: "Vaqt bo'yicha o'rganilgan umumiy so'zlar",
          recentQuizzes: "So'nggi test natijalari",
          streakUnit: "k",
          scorePrefix: "Ball",
          newWords: "Yangi so'zlar",
          reviews: "Takrorlashlar",
          studied: "O'rganilgan",
          total: "Jami",
          learned: "O'rganilgan",
          mastered: "Mukammal",
          correctTotal: "To'g'ri va noto'g'ri javoblar",
          correctWord: "to'g'ri",
          incorrectWord: "xato",
        }
      : language === "ru"
        ? {
            rangeLabels: { daily: "День", weekly: "Неделя", monthly: "Месяц" },
            activityTitle: "Учебная активность",
            activityDesc: "Изученные новые слова и повторения FSRS",
            growthDesc: "Накопленный объём изученных слов",
            recentQuizzes: "Недавние тесты",
            streakUnit: "д",
            scorePrefix: "Балл",
            newWords: "Новые слова",
            reviews: "Повторения",
            studied: "Изучено",
            total: "Всего",
            learned: "Изучено",
            mastered: "Освоено",
            correctTotal: "Верные и неверные ответы",
            correctWord: "верно",
            incorrectWord: "ошибок",
          }
        : {
            rangeLabels: { daily: "Daily", weekly: "Weekly", monthly: "Monthly" },
            activityTitle: "Study Activity",
            activityDesc: "New words learned & FSRS reviews completed",
            growthDesc: "Cumulative studied vocabulary over time",
            recentQuizzes: "Recent Quiz Results",
            streakUnit: "d",
            scorePrefix: "Score",
            newWords: "New Words",
            reviews: "Reviews",
            studied: "Studied",
            total: "Total",
            learned: "Learned",
            mastered: "Mastered",
            correctTotal: "Correct vs Incorrect Answers",
            correctWord: "correct",
            incorrectWord: "incorrect",
          };

  const activitySeries = useMemo(() => {
    const sliceLen = range === "daily" ? 7 : range === "weekly" ? 14 : 30;
    const recent = analytics.dailyStats.slice(-sliceLen);
    return recent.map((s) => ({
      date: formatShortDate(s.stat_date),
      newWords: s.new_words_learned,
      reviews: s.reviews_completed,
      quizzes: s.quizzes_completed,
    }));
  }, [analytics.dailyStats, range]);

  const growthSeries = useMemo(() => {
    return analytics.dailyStats.reduce<
      Array<{ date: string; cumulativeWords: number }>
    >((acc, s) => {
      const prevTotal = acc[acc.length - 1]?.cumulativeWords ?? 0;
      acc.push({
        date: formatShortDate(s.stat_date),
        cumulativeWords: prevTotal + s.new_words_learned,
      });
      return acc;
    }, []);
  }, [analytics.dailyStats]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-slate-900">
          {dict.statistics.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{dict.statistics.subtitle}</p>
      </div>

      {/* KPI Summary Row */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: dict.dashboard.totalWords, value: dashboard.totalWords, icon: BookOpen, color: "text-indigo-600 bg-indigo-50" },
          { label: dict.statistics.mastered, value: analytics.totalMastered, icon: Award, color: "text-emerald-600 bg-emerald-50" },
          { label: dict.dashboard.learningWords, value: analytics.totalBeingLearned, icon: GraduationCap, color: "text-sky-600 bg-sky-50" },
          { label: dict.dashboard.dueRevision, value: analytics.awaitingReview, icon: Brain, color: "text-amber-600 bg-amber-50" },
          { label: dict.dashboard.streak, value: `${dashboard.streakDays}${statsCopy.streakUnit}`, icon: Flame, color: "text-orange-600 bg-orange-50" },
          { label: dict.statistics.accuracy, value: `${analytics.quizAccuracyPct}%`, icon: Target, color: "text-violet-600 bg-violet-50" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="hover:border-slate-300 transition-colors">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 truncate">{kpi.label}</p>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${kpi.color}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {kpi.value}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Correct vs Incorrect Summary */}
      <Card>
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="space-y-0.5">
              <p className="text-xs uppercase tracking-wider text-slate-500">
                {statsCopy.correctTotal}
              </p>
              <p className="text-lg sm:text-xl font-bold text-slate-900">
                {analytics.totalCorrect} {statsCopy.correctWord} · {analytics.totalIncorrect} {statsCopy.incorrectWord}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {(["daily", "weekly", "monthly"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`min-h-10 rounded-xl px-3.5 text-xs font-medium cursor-pointer ${
                  range === r
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {statsCopy.rangeLabels[r]}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Activity & Vocabulary Growth Charts */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              <span>
                {statsCopy.activityTitle} ({statsCopy.rangeLabels[range]})
              </span>
            </CardTitle>
            <CardDescription>{statsCopy.activityDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {activitySeries.length === 0 ? (
              <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
                {dict.common.empty}
              </div>
            ) : (
              <div className="h-60 w-full">
                <ActivityBarChart
                  data={activitySeries}
                  newWordsLabel={statsCopy.newWords}
                  reviewsLabel={statsCopy.reviews}
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <TrendingUp className="h-4 w-4 text-teal-600" />
              <span>{dict.statistics.growth}</span>
            </CardTitle>
            <CardDescription>{statsCopy.growthDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {growthSeries.length === 0 ? (
              <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
                {dict.common.empty}
              </div>
            ) : (
              <div className="h-60 w-full">
                <GrowthAreaChart
                  data={growthSeries}
                  studiedLabel={statsCopy.studied}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* CEFR Level Mastery Chart & Weakest Groups */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Layers className="h-4 w-4 text-indigo-600" />
              <span>{dict.dashboard.cefrProgress}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <CefrProgressBarChart
                data={dashboard.cefrProgress}
                totalLabel={statsCopy.total}
                learnedLabel={statsCopy.learned}
                masteredLabel={statsCopy.mastered}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span>{dict.statistics.weakestGroups}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.weakestGroups.length === 0 ? (
              <p className="text-sm text-slate-500">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {analytics.weakestGroups.map((grp) => (
                  <div
                    key={grp.group}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{grp.group}</p>
                      <p className="text-xs text-slate-500">
                        {grp.wordCount} word(s) with mistakes
                      </p>
                    </div>
                    <Badge variant="ochre" className="font-mono">
                      {statsCopy.scorePrefix} {grp.avgWeakness}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Recent Quizzes & Review Logs */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>{statsCopy.recentQuizzes}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.quizResults.length === 0 ? (
              <p className="text-sm text-slate-500">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {analytics.quizResults.slice(0, 8).map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {dict.quiz.formats[q.quiz_format]}
                      </p>
                      <p className="text-slate-500">
                        {formatShortDate(q.completed_at)} · {q.correct_answers}/
                        {q.total_questions}
                      </p>
                    </div>
                    <Badge
                      variant={Number(q.accuracy_pct) >= 75 ? "sage" : "ochre"}
                      className="font-mono"
                    >
                      {q.accuracy_pct}%
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <History className="h-4 w-4 text-indigo-600" />
              <span>{dict.statistics.reviewHistory}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.recentLogs.length === 0 ? (
              <p className="text-sm text-slate-500">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {dashboard.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-serif text-sm font-medium text-slate-900">
                        {log.word}
                      </p>
                      <p className="text-slate-500">
                        {log.mode} · {formatShortDate(log.reviewedAt)}
                      </p>
                    </div>
                    <Badge variant={log.wasCorrect ? "sage" : "crimson"}>
                      R{log.rating}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
