import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnClient } from "@/components/study/learn-client";
import { buildDashboardSummaryFromGuestSnapshot } from "@/lib/auth/guest-server";
import {
  listUserDictionaries,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";
import { toIsoDateKey } from "@/lib/utils";
import type { StudySession, Unit } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  if (ctx.isGuest && ctx.guestSnapshot) {
    const summary = buildDashboardSummaryFromGuestSnapshot(ctx.guestSnapshot);
    return (
      <Suspense fallback={<div className="py-10 text-sm text-slate-600">Yuklanmoqda...</div>}>
        <LearnClient
          initialWords={ctx.guestSnapshot.words}
          initialDictionaries={ctx.guestSnapshot.dictionaries}
          initialSessions={[]}
          dailyTarget={ctx.profile.daily_new_word_goal}
          todayNewWords={summary.todayNewWords}
        />
      </Suspense>
    );
  }

  const [words, unitsRes, sessionsRes, todayRes] = await Promise.all([
    listUserWords(ctx.supabase, ctx.user.id, {
      includeExamples: false,
      includeRelations: false,
      includeUnits: false,
    }),
    ctx.supabase
      .from("units")
      .select("*")
      .eq("user_id", ctx.user.id)
      .order("created_at", { ascending: false }),
    ctx.supabase
      .from("study_sessions")
      .select("*")
      .eq("user_id", ctx.user.id)
      .eq("session_type", "learn")
      .in("status", ["in_progress", "paused"])
      .order("updated_at", { ascending: false })
      .limit(3),
    ctx.supabase
      .from("daily_stats")
      .select("new_words_learned")
      .eq("user_id", ctx.user.id)
      .eq("stat_date", toIsoDateKey(new Date()))
      .maybeSingle(),
  ]);

  const dictionaries = await listUserDictionaries(
    ctx.supabase,
    ctx.user.id,
    words.map((w) => w.unit_id),
    (unitsRes.data ?? []) as Unit[],
  );

  return (
    <Suspense fallback={<div className="py-10 text-sm text-slate-600">Yuklanmoqda...</div>}>
      <LearnClient
        initialWords={words}
        initialDictionaries={dictionaries}
        initialSessions={(sessionsRes.data ?? []) as StudySession[]}
        dailyTarget={ctx.profile.daily_new_word_goal}
        todayNewWords={todayRes.data?.new_words_learned ?? 0}
      />
    </Suspense>
  );
}
