"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
  const { dict } = useAppContext();
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("weekly");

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
        <h1 className="font-serif text-3xl font-semibold text-[#142130]">
          {dict.statistics.title}
        </h1>
        <p className="mt-1 text-sm text-[#556372]">{dict.statistics.subtitle}</p>
      </div>

      {/* KPI Summary Row */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: dict.dashboard.totalWords, value: dashboard.totalWords },
          { label: dict.statistics.mastered, value: analytics.totalMastered },
          { label: dict.dashboard.learningWords, value: analytics.totalBeingLearned },
          { label: dict.dashboard.dueRevision, value: analytics.awaitingReview },
          { label: dict.dashboard.streak, value: `${dashboard.streakDays}d` },
          { label: dict.statistics.accuracy, value: `${analytics.quizAccuracyPct}%` },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4 space-y-1">
              <p className="text-xs text-[#556372] truncate">{kpi.label}</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#142130]">
                {kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* Correct vs Incorrect Summary */}
      <Card>
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-[#556372]">
              Correct vs Incorrect Answers
            </p>
            <p className="font-serif text-xl font-semibold text-[#142130]">
              {analytics.totalCorrect} correct · {analytics.totalIncorrect} incorrect
            </p>
          </div>
          <div className="flex gap-2">
            {(["daily", "weekly", "monthly"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`min-h-10 rounded-xl px-3.5 text-xs font-medium capitalize cursor-pointer ${
                  range === r
                    ? "bg-[#142130] text-[#faf8f4]"
                    : "bg-[#f2efe8] text-[#556372]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Activity & Vocabulary Growth Charts */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Study Activity ({range})</CardTitle>
            <CardDescription>New words learned & FSRS reviews completed</CardDescription>
          </CardHeader>
          <CardContent>
            {activitySeries.length === 0 ? (
              <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-[#e5dfd3] text-sm text-[#7c8794]">
                {dict.common.empty}
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activitySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: "#556372", fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="newWords" name="New Words" fill="#1f6e6c" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="reviews" name="Reviews" fill="#c27d2c" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.statistics.growth}</CardTitle>
            <CardDescription>Cumulative studied vocabulary over time</CardDescription>
          </CardHeader>
          <CardContent>
            {growthSeries.length === 0 ? (
              <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-[#e5dfd3] text-sm text-[#7c8794]">
                {dict.common.empty}
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={growthSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: "#556372", fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="cumulativeWords"
                      name="Studied"
                      stroke="#1f6e6c"
                      fill="#d6ecea"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* CEFR Level Mastery Chart & Weakest Groups */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.dashboard.cefrProgress}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard.cefrProgress}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
                  <XAxis dataKey="level" tick={{ fill: "#142130", fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Total" fill="#d3cab9" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="learned" name="Learned" fill="#1f6e6c" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="mastered" name="Mastered" fill="#2d7a4f" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.statistics.weakestGroups}</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.weakestGroups.length === 0 ? (
              <p className="text-sm text-[#7c8794]">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-[#efeae0] text-sm">
                {analytics.weakestGroups.map((grp) => (
                  <div
                    key={grp.group}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium text-[#142130]">{grp.group}</p>
                      <p className="text-xs text-[#7c8794]">
                        {grp.wordCount} word(s) with mistakes
                      </p>
                    </div>
                    <Badge variant="ochre" className="font-mono">
                      Score {grp.avgWeakness}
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
            <CardTitle className="text-lg">Recent Quiz Results</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.quizResults.length === 0 ? (
              <p className="text-sm text-[#7c8794]">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-[#efeae0] text-xs">
                {analytics.quizResults.slice(0, 8).map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium text-[#142130]">
                        {dict.quiz.formats[q.quiz_format]}
                      </p>
                      <p className="text-[#7c8794]">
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
            <CardTitle className="text-lg">{dict.statistics.reviewHistory}</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.recentLogs.length === 0 ? (
              <p className="text-sm text-[#7c8794]">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-[#efeae0] text-xs">
                {dashboard.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-serif text-sm font-medium text-[#142130]">
                        {log.word}
                      </p>
                      <p className="text-[#7c8794]">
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
