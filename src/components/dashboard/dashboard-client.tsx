"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Flame,
  GraduationCap,
  Plus,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import {
  getCachedProfile,
  getCachedWords,
  getPendingMutations,
} from "@/lib/offline/db";
import { buildOfflineDashboardSummary } from "@/lib/offline/hydration";
import { formatShortDate } from "@/lib/utils";
import type { DashboardSummary } from "@/types/database";

export function DashboardClient({ initialData }: { initialData: DashboardSummary }) {
  const router = useRouter();
  const { dict, isOnline } = useAppContext();
  const [data, setData] = useState<DashboardSummary>(initialData);
  const [loadingStarter, setLoadingStarter] = useState(false);
  const [starterMessage, setStarterMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCachedWords(),
      getCachedProfile(),
      getPendingMutations(),
    ]).then(([cachedWords, cachedProfile, pending]) => {
      if (!active) return;
      if (!isOnline || pending.length > 0) {
        setData(
          buildOfflineDashboardSummary(initialData, cachedWords, cachedProfile),
        );
      } else {
        setData(initialData);
      }
    });
    return () => {
      active = false;
    };
  }, [initialData, isOnline]);

  const progressPct = Math.min(
    100,
    Math.round((data.todayNewWords / Math.max(1, data.dailyTarget)) * 100),
  );

  async function handleLoadStarter() {
    setLoadingStarter(true);
    setStarterMessage(null);
    try {
      const res = await fetch("/api/vocabulary/import", { method: "PATCH" });
      const payload = (await res.json()) as { inserted?: number; error?: string };
      if (!res.ok) {
        setStarterMessage(payload.error || "Could not load starter words.");
        return;
      }
      setStarterMessage(`${payload.inserted ?? 0} starter words added.`);
      router.refresh();
    } catch {
      setStarterMessage("Network error while loading starter vocabulary.");
    } finally {
      setLoadingStarter(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Priority Action Banner */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#1f6e6c]">
            MEMORYA · {data.profile.default_cefr_level}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#142130]">
            {dict.dashboard.welcomeTitle}
            {data.profile.display_name ? `, ${data.profile.display_name}` : ""}
          </h1>
          <p className="mt-1 text-sm text-[#556372]">
            {dict.dashboard.welcomeSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {data.dueReviewCount > 0 && (
            <Button asChild variant="accent">
              <Link href="/review">
                <Brain className="h-4 w-4" />
                <span>
                  {dict.dashboard.startReview} ({data.dueReviewCount})
                </span>
              </Link>
            </Button>
          )}
          <Button asChild variant={data.dueReviewCount > 0 ? "outline" : "primary"}>
            <Link href="/learn">
              <GraduationCap className="h-4 w-4" />
              <span>{dict.dashboard.startLearning}</span>
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/vocabulary?tab=analyze">
              <Sparkles className="h-4 w-4 text-[#1f6e6c]" />
              <span>{dict.dashboard.analyzeWord}</span>
            </Link>
          </Button>
        </div>
      </section>

      {/* Empty Account Onboarding State (Zero invented metrics) */}
      {data.totalWords === 0 && (
        <Card className="border-[#bfe0dd] bg-gradient-to-br from-white to-[#f2f8f7]">
          <CardHeader>
            <CardTitle>{dict.dashboard.emptyTitle}</CardTitle>
            <CardDescription>{dict.dashboard.emptyBody}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2.5">
              <Button asChild variant="accent">
                <Link href="/vocabulary?tab=analyze">
                  <Sparkles className="h-4 w-4" />
                  <span>{dict.dashboard.analyzeWord}</span>
                </Link>
              </Button>
              <Button asChild variant="primary">
                <Link href="/vocabulary?tab=add">
                  <Plus className="h-4 w-4" />
                  <span>{dict.vocabulary.addManual}</span>
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/vocabulary?tab=import">
                  <Upload className="h-4 w-4" />
                  <span>{dict.vocabulary.importCsv}</span>
                </Link>
              </Button>
              <Button
                type="button"
                variant="warm"
                disabled={!isOnline || loadingStarter}
                onClick={() => void handleLoadStarter()}
              >
                <BookOpen className="h-4 w-4" />
                <span>
                  {loadingStarter ? dict.common.loading : dict.dashboard.loadStarter}
                </span>
              </Button>
            </div>
            {starterMessage && (
              <p className="text-xs font-medium text-[#134a49]">{starterMessage}</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Priority Due Revision Callout */}
      {data.dueReviewCount > 0 && (
        <Card className="border-[#ebd4b0] bg-[#fbf2e3]/65">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#c27d2c] text-white">
                <Brain className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium text-[#142130]">
                  {data.dueReviewCount} · {dict.dashboard.dueRevision}
                </p>
                <p className="text-xs text-[#6f4b18]">
                  {dict.review.subtitle}
                </p>
              </div>
            </div>
            <Button asChild variant="primary" size="sm">
              <Link href="/review">
                <span>{dict.dashboard.startReview}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Key Metrics Grid */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-[#556372]">
              <span>{dict.dashboard.streak}</span>
              <Flame className="h-4 w-4 text-[#c27d2c]" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#142130]">
              {data.streakDays}{" "}
              <span className="text-xs font-normal text-[#556372]">
                {dict.dashboard.days}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-[#556372]">
              <span>{dict.dashboard.totalWords}</span>
              <BookOpen className="h-4 w-4 text-[#142130]" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#142130]">
              {data.totalWords}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-[#556372]">
              <span>{dict.dashboard.learnedWords}</span>
              <CheckCircle2 className="h-4 w-4 text-[#2d7a4f]" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#142130]">
              {data.learnedWords}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-[#556372]">
              <span>{dict.dashboard.learningWords}</span>
              <GraduationCap className="h-4 w-4 text-[#1f6e6c]" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#142130]">
              {data.learningWords}
            </p>
          </CardContent>
        </Card>

        <Card className="col-span-2 sm:col-span-1">
          <CardContent className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-[#556372]">
              <span>{dict.dashboard.dueRevision}</span>
              <Brain className="h-4 w-4 text-[#c27d2c]" />
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#c27d2c]">
              {data.dueReviewCount}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Today's New-Word Target Progress */}
      <Card>
        <CardContent className="p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#556372]">
                {dict.dashboard.todayTarget}
              </p>
              <p className="mt-0.5 font-serif text-lg font-semibold text-[#142130]">
                {data.todayNewWords} / {data.dailyTarget}{" "}
                <span className="text-sm font-sans font-normal text-[#556372]">
                  ({progressPct}%) · {data.todayReviews} reviews
                </span>
              </p>
            </div>
            <Link
              href="/settings"
              className="text-xs font-medium text-[#1f6e6c] hover:underline"
            >
              {dict.nav.settings} →
            </Link>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#f2efe8]">
            <div
              className="h-full rounded-full bg-[#1f6e6c] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Weekly Activity & CEFR Progress */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.dashboard.weeklyActivity}</CardTitle>
            <CardDescription>{dict.dashboard.todayProgress}</CardDescription>
          </CardHeader>
          <CardContent>
            {data.weeklyActivity.every((d) => d.newWords === 0 && d.reviews === 0) ? (
              <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-[#e5dfd3] bg-[#faf8f4] text-sm text-[#7c8794]">
                {dict.common.empty}
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklyActivity}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#556372", fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #e5dfd3",
                        backgroundColor: "#ffffff",
                      }}
                    />
                    <Bar dataKey="newWords" name="New" fill="#1f6e6c" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="reviews" name="Reviews" fill="#c27d2c" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.dashboard.cefrProgress}</CardTitle>
            <CardDescription>A1 → C2</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {data.cefrProgress.map((row) => {
              const pct =
                row.total > 0 ? Math.round((row.learned / row.total) * 100) : 0;
              return (
                <div key={row.level} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <CefrBadge level={row.level} />
                      <span className="text-[#556372]">
                        {row.learned} / {row.total}
                      </span>
                    </div>
                    <span className="font-mono text-[#142130] tabular-nums">
                      {row.mastered} mastered ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#f2efe8]">
                    <div
                      className="h-full rounded-full bg-[#142130] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      {/* Weak Vocabulary & Recent Learning Activity */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <AlertTriangle className="h-4.5 w-4.5 text-[#c27d2c]" />
              <span>{dict.dashboard.weakWords}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.weakWords.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#e5dfd3] p-5 text-center text-sm text-[#7c8794]">
                {dict.common.empty}
              </p>
            ) : (
              <div className="divide-y divide-[#efeae0]">
                {data.weakWords.map((item) => (
                  <Link
                    key={item.id}
                    href={`/vocabulary/${item.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 py-2.5 hover:bg-[#faf8f4] px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-serif text-base font-semibold text-[#142130]">
                          {item.word}
                        </span>
                        <CefrBadge level={item.cefr_level} />
                      </div>
                      <p className="truncate text-xs text-[#556372]">
                        {item.uzbek_translation}
                      </p>
                    </div>
                    <Badge variant="ochre" className="shrink-0 font-mono">
                      {item.progress?.lapses ?? 0} lapses
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.dashboard.recentActivity}</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentLogs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#e5dfd3] p-5 text-center text-sm text-[#7c8794]">
                {dict.common.empty}
              </p>
            ) : (
              <div className="divide-y divide-[#efeae0]">
                {data.recentLogs.map((log) => (
                  <Link
                    key={log.id}
                    href={`/vocabulary/${log.wordId}`}
                    className="flex min-h-12 items-center justify-between gap-3 py-2.5 hover:bg-[#faf8f4] px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-serif text-base font-medium text-[#142130] truncate">
                        {log.word}
                      </p>
                      <p className="text-xs text-[#7c8794]">
                        {log.mode} · {formatShortDate(log.reviewedAt)}
                      </p>
                    </div>
                    <Badge variant={log.wasCorrect ? "sage" : "crimson"}>
                      {log.rating === 1
                        ? dict.review.again
                        : log.rating === 2
                          ? dict.review.hard
                          : log.rating === 3
                            ? dict.review.good
                            : dict.review.easy}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
