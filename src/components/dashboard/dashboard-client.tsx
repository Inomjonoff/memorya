"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  Brain,
  Flame,
  GraduationCap,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Table2,
  UserPlus,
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

export function DashboardClient({
  initialData,
}: {
  initialData: DashboardSummary;
}) {
  const router = useRouter();
  const { dict, language, isOnline, isGuest } = useAppContext();
  const [data, setData] = useState<DashboardSummary>(initialData);
  const [loadingStarter, setLoadingStarter] = useState(false);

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
        setData(buildOfflineDashboardSummary(initialData, cachedWords, cachedProfile));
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
    try {
      const res = await fetch("/api/vocabulary/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ starterPack: true }),
      });
      if (res.ok) {
        router.refresh();
        const fresh = await fetch("/api/dashboard").then((r) => r.json());
        if (fresh?.dashboard) {
          setData(fresh.dashboard);
        }
      }
    } finally {
      setLoadingStarter(false);
    }
  }

  const dailyPct = Math.min(
    100,
    Math.round((data.todayNewWords / Math.max(1, data.dailyTarget)) * 100),
  );

  const deskCopy =
    language === "uz"
      ? {
          guestTitle: "Mehmon rejimidasiz — so'zlaringizni saqlab qo'ying",
          guestBody:
            "7 kun faol bo'lmasangiz mehmon ma'lumotlari bazadan o'chiriladi. Bepul hisob ochsangiz barcha so'zlar, jadvallar va test natijalaringiz saqlanib qoladi.",
          guestBtn: "Hisob yaratish (Saqlash)",
          tablesCta: "Jadvallar mashqi",
          streakUnit: "kun",
          metrics: {
            total: "Jami so'zlar",
            learned: "O'rganilgan",
            due: "Takrorlashga",
            reviews: "Bugungi takror",
          },
          grammarShortcut: "Grammatika (A1–C2)",
          instructorShortcut: "EmirAI Live suhbat",
          weakCta: "Takrorlash",
          cefrLink: "Barcha so'zlar",
        }
      : language === "ru"
        ? {
            guestTitle: "Вы в гостевом режиме — сохраните свой прогресс",
            guestBody:
              "Через 7 дней бездействия гостевые данные удаляются из базы. Создайте бесплатный аккаунт, и все ваши слова, таблицы и результаты тестов перенесутся автоматически.",
            guestBtn: "Создать аккаунт (Сохранить)",
            tablesCta: "Учить таблицы",
            streakUnit: "дн.",
            metrics: {
              total: "Всего слов",
              learned: "Изучено",
              due: "К повтору",
              reviews: "Повторов сегодня",
            },
            grammarShortcut: "Грамматика (A1–C2)",
            instructorShortcut: "Чат EmirAI Live",
            weakCta: "Повторить",
            cefrLink: "Весь словарь",
          }
        : {
            guestTitle: "Guest session active — save your progress",
            guestBody:
              "Guest data is automatically purged after 7 days of inactivity. Create a free account anytime to keep all your words, table drills, and test scores.",
            guestBtn: "Create Account (Save Data)",
            tablesCta: "Study Tables",
            streakUnit: "d",
            metrics: {
              total: "Total words",
              learned: "Learned",
              due: "Due now",
              reviews: "Reviews today",
            },
            grammarShortcut: "Grammar (A1–C2)",
            instructorShortcut: "EmirAI Live Chat",
            weakCta: "Review",
            cefrLink: "Full vocabulary",
          };

  return (
    <div className="space-y-6 animate-folio">
      {/* Guest Upgrade Invitation Card */}
      {isGuest && (
        <div className="rounded-2xl border border-[#e7d4b8] bg-[#fbf4e7] p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#ead6b8] text-[#1f6e6c]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#142130]">
                {deskCopy.guestTitle}
              </p>
              <p className="text-xs leading-relaxed text-[#5e513e] max-w-2xl">
                {deskCopy.guestBody}
              </p>
            </div>
          </div>

          <Button asChild variant="primary" size="sm" className="shrink-0">
            <Link href="/login?upgrade=guest">
              <UserPlus className="h-4 w-4" />
              <span>{deskCopy.guestBtn}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}

      {/* Row 1: Asymmetric Study Desk Hero */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Left 7 Cols: Greeting, Goal Progress, Primary Actions */}
        <Card className="lg:col-span-7 overflow-hidden border-[#dfd7c8] bg-white">
          <CardContent className="p-5 sm:p-7 flex flex-col justify-between gap-6 h-full">
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-[#1f6e6c]">
                {dict.dashboard.todayTarget} · {dailyPct}%
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#142130]">
                {dict.dashboard.welcomeTitle}, {data.profile.display_name}
              </h1>
              <p className="text-sm text-[#556372]">
                {data.dueReviewCount > 0
                  ? `${data.dueReviewCount} ${dict.dashboard.dueRevision.toLowerCase()} · ${data.todayNewWords}/${data.dailyTarget}`
                  : `${data.todayNewWords}/${data.dailyTarget} · ${dict.dashboard.todayProgress}`}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-[#556372]">{dict.dashboard.todayTarget}</span>
                <span className="font-mono font-semibold text-[#142130]">
                  {data.todayNewWords} / {data.dailyTarget}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#efeae0]">
                <div
                  className="h-full rounded-full bg-[#1f6e6c] transition-all duration-500"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button asChild variant="primary">
                <Link href="/learn">
                  <GraduationCap className="h-4 w-4" />
                  <span>{dict.dashboard.startLearning}</span>
                </Link>
              </Button>

              <Button asChild variant="outline">
                <Link href="/learn?table=countable-uncountable">
                  <Table2 className="h-4 w-4 text-[#1f6e6c]" />
                  <span>{deskCopy.tablesCta}</span>
                </Link>
              </Button>

              <Button
                asChild
                variant={data.dueReviewCount > 0 ? "accent" : "secondary"}
              >
                <Link href="/review">
                  <Brain className="h-4 w-4" />
                  <span>
                    {dict.dashboard.startReview} ({data.dueReviewCount})
                  </span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right 5 Cols: Streak, 2x2 KPI Grid & Fast Modules */}
        <Card className="lg:col-span-5 border-[#dfd7c8] bg-[#faf7f2]">
          <CardContent className="p-5 sm:p-6 space-y-4 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#556372]">
                {dict.dashboard.streak}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ebd4b0] bg-[#fbf2e3] px-3 py-1 text-xs font-semibold text-[#8a5415]">
                <Flame className="h-3.5 w-3.5 text-[#c27d2c]" />
                <span>
                  {data.streakDays} {deskCopy.streakUnit}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#e5dfd3] bg-white p-3.5">
                <p className="text-[11px] font-medium text-[#647180]">
                  {deskCopy.metrics.total}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#142130]">
                  {data.totalWords}
                </p>
              </div>
              <div className="rounded-xl border border-[#e5dfd3] bg-white p-3.5">
                <p className="text-[11px] font-medium text-[#647180]">
                  {deskCopy.metrics.learned}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#1f6e6c]">
                  {data.learnedWords}
                </p>
              </div>
              <div className="rounded-xl border border-[#e5dfd3] bg-white p-3.5">
                <p className="text-[11px] font-medium text-[#647180]">
                  {deskCopy.metrics.due}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#c27d2c]">
                  {data.dueReviewCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#e5dfd3] bg-white p-3.5">
                <p className="text-[11px] font-medium text-[#647180]">
                  {deskCopy.metrics.reviews}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#142130]">
                  {data.todayReviews}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link
                href="/grammar"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#e5dfd3] bg-white px-3 py-2.5 text-xs font-medium text-[#142130] hover:border-[#1f6e6c] transition-colors"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <ScrollText className="h-3.5 w-3.5 text-[#1f6e6c] shrink-0" />
                  <span className="truncate">{deskCopy.grammarShortcut}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#7c8794] shrink-0" />
              </Link>

              <Link
                href="/instructor"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#e5dfd3] bg-white px-3 py-2.5 text-xs font-medium text-[#142130] hover:border-[#1f6e6c] transition-colors"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Bot className="h-3.5 w-3.5 text-[#1f6e6c] shrink-0" />
                  <span className="truncate">{deskCopy.instructorShortcut}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#7c8794] shrink-0" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Starter Empty State */}
      {data.totalWords === 0 && (
        <Card className="border-dashed border-[#c8bfae] bg-[#f7f4ed]/70">
          <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-semibold text-[#142130]">
                {dict.dashboard.emptyTitle}
              </h2>
              <p className="text-sm text-[#556372] max-w-xl">
                {dict.dashboard.emptyBody}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {!isGuest && (
                <Button
                  type="button"
                  variant="accent"
                  disabled={!isOnline || loadingStarter}
                  onClick={() => void handleLoadStarter()}
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {loadingStarter
                      ? dict.common.loading
                      : dict.dashboard.loadStarter}
                  </span>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link href="/vocabulary?tab=tables">
                  <Table2 className="h-4 w-4 text-[#1f6e6c]" />
                  <span>{deskCopy.tablesCta}</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Row 2: Weekly Activity & CEFR Ladder */}
      <section className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>{dict.dashboard.weeklyActivity}</CardTitle>
            <CardDescription>{dict.dashboard.todayProgress}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.weeklyActivity}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#ece7dc"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#647180", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#647180", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#e5dfd3",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="newWords"
                    name="New words"
                    fill="#142130"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="reviews"
                    name="Reviews"
                    fill="#1f6e6c"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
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
              className="text-xs font-medium text-[#1f6e6c] hover:underline"
            >
              {deskCopy.cefrLink} →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {data.cefrProgress.map((item) => {
              const pct =
                item.total > 0
                  ? Math.round((item.learned / item.total) * 100)
                  : 0;
              return (
                <div key={item.level} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <CefrBadge level={item.level} />
                      <span className="font-mono text-[#556372]">
                        {item.learned}/{item.total}
                      </span>
                    </div>
                    <span className="font-mono font-medium text-[#134a49]">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#efeae0]">
                    <div
                      className="h-full rounded-full bg-[#1f6e6c]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      {/* Row 3: Weak Words & Recent Activity */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{dict.dashboard.weakWords}</CardTitle>
              <CardDescription>
                FSRS priority queue
              </CardDescription>
            </div>
            {data.weakWords.length > 0 && (
              <Button asChild variant="outline" size="sm">
                <Link href="/review">{deskCopy.weakCta}</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {data.weakWords.length === 0 ? (
              <p className="text-sm text-[#7c8794] py-4">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-[#efeae0]">
                {data.weakWords.map((word) => (
                  <Link
                    key={word.id}
                    href={`/vocabulary/${word.id}`}
                    className="flex items-center justify-between py-2.5 hover:bg-[#f7f4ed] px-2 -mx-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-[#142130] truncate">
                        {word.word}
                      </p>
                      <p className="text-xs text-[#556372] truncate">
                        {word.uzbek_translation}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <CefrBadge level={word.cefr_level} />
                      <Badge variant="crimson">
                        {word.progress?.lapses ?? 0} lapses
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
              <p className="text-sm text-[#7c8794] py-4">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-[#efeae0]">
                {data.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/vocabulary/${log.wordId}`}
                        className="font-medium text-[#142130] hover:text-[#1f6e6c]"
                      >
                        {log.word}
                      </Link>
                      <p className="text-xs text-[#647180]">
                        {log.mode} · {formatShortDate(log.reviewedAt)}
                      </p>
                    </div>
                    <Badge variant={log.wasCorrect ? "sage" : "crimson"}>
                      Rating {log.rating}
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
