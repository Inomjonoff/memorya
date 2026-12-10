"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  Flame,
  GraduationCap,
  HelpCircle,
  RotateCw,
  ScrollText,
  Sparkles,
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
import { guestImportReferencePack } from "@/lib/auth/guest-client";
import {
  getCachedProfile,
  getCachedWords,
  getPendingMutations,
} from "@/lib/offline/db";
import { buildOfflineDashboardSummary } from "@/lib/offline/hydration";
import { formatShortDate } from "@/lib/utils";
import type { DashboardSummary } from "@/types/database";

const WeeklyActivityChart = dynamic(
  () =>
    import("@/components/dashboard/weekly-activity-chart").then(
      (m) => m.WeeklyActivityChart,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full rounded-xl bg-slate-100 animate-pulse" />
    ),
  },
);

export function DashboardClient({
  initialData,
}: {
  initialData: DashboardSummary;
}) {
  const router = useRouter();
  const { dict, language, isOnline, isGuest } = useAppContext();
  const [data, setData] = useState<DashboardSummary>(initialData);
  const [loadingStarter, setLoadingStarter] = useState(false);
  const [starterNotice, setStarterNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [cachedWords, cachedProfile, pending] = await Promise.all([
        getCachedWords(),
        getCachedProfile(),
        getPendingMutations(),
      ]);
      if (!active) return;

      if (
        cachedWords.length > 0 &&
        (isGuest || !isOnline || pending.length > 0 || initialData.totalWords === 0)
      ) {
        setData(
          buildOfflineDashboardSummary(initialData, cachedWords, cachedProfile),
        );
      } else if (cachedProfile) {
        setData((prev) => ({
          ...prev,
          profile: cachedProfile,
          dailyTarget: cachedProfile.daily_new_word_goal,
        }));
      }
    })();

    return () => {
      active = false;
    };
  }, [initialData, isOnline, isGuest]);

  async function handleLoadStarter() {
    setLoadingStarter(true);
    setStarterNotice(null);
    try {
      if (isGuest) {
        await guestImportReferencePack("countable-uncountable", data.profile);
        const [cachedWords, cachedProfile] = await Promise.all([
          getCachedWords(),
          getCachedProfile(),
        ]);
        setData(
          buildOfflineDashboardSummary(initialData, cachedWords, cachedProfile),
        );
        setStarterNotice(deskCopy.starterLoaded);
        router.refresh();
        return;
      }

      const res = await fetch("/api/dictionaries/reference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId: "countable-uncountable" }),
      });
      if (res.ok) {
        const freshRes = await fetch("/api/dashboard", { cache: "no-store" });
        if (freshRes.ok) {
          const fresh = (await freshRes.json()) as {
            dashboard?: DashboardSummary;
          };
          if (fresh.dashboard) {
            setData(fresh.dashboard);
          }
        }
        setStarterNotice(deskCopy.starterLoaded);
        router.refresh();
      }
    } finally {
      setLoadingStarter(false);
    }
  }

  const dailyPct = Math.min(
    100,
    Math.round((data.todayNewWords / Math.max(1, data.dailyTarget)) * 100),
  );
  const ringRadius = 40;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (dailyPct / 100) * ringCirc;

  const deskCopy =
    language === "uz"
      ? {
          focusEyebrow: "Bugungi fokus",
          tablesCta: "Tayyor jadvallar",
          quizCta: "Viktorina",
          grammarShortcut: "Grammatika (A1–C2)",
          instructorShortcut: "EmirAI Live suhbat",
          analyzerShortcut: "EmirAI so'z tahlili",
          streakUnit: "kun",
          metrics: {
            total: "Jami so'zlar",
            learned: "O'rganilgan",
            due: "Takrorlashga",
            reviews: "Bugungi takror",
          },
          weakSubtitle: "Eng ko'p xato qilingan so'zlar navbati",
          weakCta: "Takrorlash",
          lapsesUnit: "xato",
          ratingPrefix: "Baho",
          cefrLink: "Barcha so'zlar",
          newWordsChart: "Yangi so'zlar",
          reviewsChart: "Takrorlashlar",
          shortcutsTitle: "Tezkor bo'limlar",
          starterLoaded:
            "Boshlang'ich to'plam (Countable & Uncountable) lug'atingizga yuklandi!",
        }
      : language === "ru"
        ? {
            focusEyebrow: "Фокус дня",
            tablesCta: "Готовые таблицы",
            quizCta: "Викторина",
            grammarShortcut: "Грамматика (A1–C2)",
            instructorShortcut: "Чат EmirAI Live",
            analyzerShortcut: "AI Разбор слов",
            streakUnit: "дн.",
            metrics: {
              total: "Всего слов",
              learned: "Изучено",
              due: "К повтору",
              reviews: "Повторов сегодня",
            },
            weakSubtitle: "Слова с наибольшим числом ошибок",
            weakCta: "Повторить",
            lapsesUnit: "ошиб.",
            ratingPrefix: "Оценка",
            cefrLink: "Весь словарь",
            newWordsChart: "Новые слова",
            reviewsChart: "Повторения",
            shortcutsTitle: "Быстрый доступ",
            starterLoaded: "Стартовый набор слов успешно загружен в ваш словарь!",
          }
        : {
            focusEyebrow: "Daily Focus",
            tablesCta: "Reference Tables",
            quizCta: "Quiz Arena",
            grammarShortcut: "Grammar (A1–C2)",
            instructorShortcut: "EmirAI Live Chat",
            analyzerShortcut: "AI Word Analyzer",
            streakUnit: "d",
            metrics: {
              total: "Total words",
              learned: "Learned",
              due: "Due now",
              reviews: "Reviews today",
            },
            weakSubtitle: "Words with the most lapses in review",
            weakCta: "Review",
            lapsesUnit: "lapses",
            ratingPrefix: "Rating",
            cefrLink: "Full vocabulary",
            newWordsChart: "New words",
            reviewsChart: "Reviews",
            shortcutsTitle: "Studio Modules",
            starterLoaded: "Starter vocabulary pack added to your library!",
          };

  return (
    <div className="space-y-6 animate-folio">
      {/* Daily Focus Hero */}
      <Card className="overflow-hidden border-slate-200/90 bg-white">
        <CardContent className="p-5 sm:p-7 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-4 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="teal">{deskCopy.focusEyebrow}</Badge>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                <Flame className="h-3.5 w-3.5 text-amber-600" />
                <span>
                  {data.streakDays} {deskCopy.streakUnit}
                </span>
              </span>
            </div>

            <div>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
                {dict.dashboard.welcomeTitle}, {data.profile.display_name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {data.dueReviewCount > 0
                  ? `${data.dueReviewCount} ${dict.dashboard.dueRevision.toLowerCase()} · ${data.todayNewWords}/${data.dailyTarget}`
                  : dict.dashboard.welcomeSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Button asChild variant="primary">
                <Link href="/learn">
                  <GraduationCap className="h-4 w-4" />
                  <span>{dict.dashboard.startLearning}</span>
                </Link>
              </Button>

              <Button
                asChild
                variant={data.dueReviewCount > 0 ? "accent" : "outline"}
              >
                <Link href="/review">
                  <Brain className="h-4 w-4" />
                  <span>
                    {dict.dashboard.startReview} ({data.dueReviewCount})
                  </span>
                </Link>
              </Button>

              <Button asChild variant="outline">
                <Link href="/quiz">
                  <HelpCircle className="h-4 w-4 text-teal-600" />
                  <span>{deskCopy.quizCta}</span>
                </Link>
              </Button>
            </div>
          </div>

          {/* Circular Daily Target Ring */}
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-5 py-4 shrink-0">
            <div className="relative h-24 w-24 shrink-0">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="#0d9488"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-lg font-bold text-slate-900">
                  {dailyPct}%
                </span>
              </div>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-slate-500">
                {dict.dashboard.todayTarget}
              </p>
              <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {data.todayNewWords}
                <span className="text-sm font-normal text-slate-400">
                  {" "}
                  / {data.dailyTarget}
                </span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4 Clean KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 shrink-0">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              {deskCopy.metrics.total}
            </p>
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {data.totalWords}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              {deskCopy.metrics.learned}
            </p>
            <p className="font-mono text-2xl font-bold text-teal-700 tabular-nums">
              {data.learnedWords}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 shrink-0">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              {deskCopy.metrics.due}
            </p>
            <p className="font-mono text-2xl font-bold text-amber-600 tabular-nums">
              {data.dueReviewCount}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <RotateCw className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              {deskCopy.metrics.reviews}
            </p>
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {data.todayReviews}
            </p>
          </div>
        </div>
      </section>

      {starterNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{starterNotice}</span>
        </div>
      )}

      {/* Starter Empty State */}
      {data.totalWords === 0 && (
        <Card className="border-dashed border-slate-300 bg-white/80">
          <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-semibold text-slate-900">
                {dict.dashboard.emptyTitle}
              </h2>
              <p className="text-sm text-slate-600 max-w-xl">
                {dict.dashboard.emptyBody}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                variant="accent"
                disabled={(!isOnline && !isGuest) || loadingStarter}
                onClick={() => void handleLoadStarter()}
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {loadingStarter
                    ? dict.common.loading
                    : dict.dashboard.loadStarter}
                </span>
              </Button>
              <Button asChild variant="outline">
                <Link href="/vocabulary?tab=tables">
                  <Table2 className="h-4 w-4 text-teal-600" />
                  <span>{deskCopy.tablesCta}</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Studio Shortcuts Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link
          href="/learn?table=countable-uncountable"
          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-800 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Table2 className="h-4 w-4 text-teal-600 shrink-0" />
            <span className="truncate">{deskCopy.tablesCta}</span>
          </span>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </Link>

        <Link
          href="/grammar"
          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-800 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
        >
          <span className="flex items-center gap-2.5 truncate">
            <ScrollText className="h-4 w-4 text-teal-600 shrink-0" />
            <span className="truncate">{deskCopy.grammarShortcut}</span>
          </span>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </Link>

        <Link
          href="/instructor"
          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-800 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Bot className="h-4 w-4 text-teal-600 shrink-0" />
            <span className="truncate">{deskCopy.instructorShortcut}</span>
          </span>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </Link>

        <Link
          href="/vocabulary?tab=analyze"
          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-800 hover:border-teal-400 hover:bg-teal-50/40 transition-colors"
        >
          <span className="flex items-center gap-2.5 truncate">
            <Sparkles className="h-4 w-4 text-teal-600 shrink-0" />
            <span className="truncate">{deskCopy.analyzerShortcut}</span>
          </span>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </Link>
      </section>

      {/* Weekly Activity & CEFR Ladder */}
      <section className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>{dict.dashboard.weeklyActivity}</CardTitle>
            <CardDescription>{dict.dashboard.todayProgress}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <WeeklyActivityChart
                data={data.weeklyActivity}
                newWordsLabel={deskCopy.newWordsChart}
                reviewsLabel={deskCopy.reviewsChart}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{dict.dashboard.cefrProgress}</CardTitle>
              <CardDescription>A1 – C2</CardDescription>
            </div>
            <Link
              href="/vocabulary"
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              {deskCopy.cefrLink} →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.cefrProgress.map((row) => {
              const pct =
                row.total > 0 ? Math.round((row.learned / row.total) * 100) : 0;
              return (
                <div key={row.level} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <CefrBadge level={row.level} />
                      <span className="text-slate-500">
                        {row.learned} / {row.total}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      {/* Weak Vocabulary & Recent Activity */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{dict.dashboard.weakWords}</CardTitle>
              <CardDescription>{deskCopy.weakSubtitle}</CardDescription>
            </div>
            {data.weakWords.length > 0 && (
              <Button asChild variant="outline" size="sm">
                <Link href="/review">{deskCopy.weakCta}</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {data.weakWords.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.weakWords.map((word) => (
                  <Link
                    key={word.id}
                    href={`/vocabulary/${word.id}`}
                    className="flex items-center justify-between py-2.5 hover:bg-slate-50 px-2 -mx-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-slate-900 truncate">
                        {word.word}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {word.uzbek_translation}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <CefrBadge level={word.cefr_level} />
                      <Badge variant="crimson">
                        {word.progress?.lapses ?? 0} {deskCopy.lapsesUnit}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{dict.dashboard.recentActivity}</CardTitle>
            <CardDescription>{dict.statistics.reviewHistory}</CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentLogs.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/vocabulary/${log.wordId}`}
                        className="font-medium text-slate-900 hover:text-teal-700"
                      >
                        {log.word}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {log.mode} · {formatShortDate(log.reviewedAt)}
                      </p>
                    </div>
                    <Badge variant={log.wasCorrect ? "sage" : "crimson"}>
                      {deskCopy.ratingPrefix} {log.rating}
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
