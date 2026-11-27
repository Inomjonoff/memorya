import { redirect } from "next/navigation";
import { LearnClient } from "@/components/study/learn-client";
import {
  ensureUserProfile,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";
import { toIsoDateKey } from "@/lib/utils";
import type { StudySession } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await ensureUserProfile(supabase, user);
  const [words, sessionsRes, todayRes] = await Promise.all([
    listUserWords(supabase, user.id),
    supabase
      .from("study_sessions")
      .select("*")
      .eq("user_id", user.id)
      .eq("session_type", "learn")
      .in("status", ["in_progress", "paused"])
      .order("updated_at", { ascending: false })
      .limit(3),
    supabase
      .from("daily_stats")
      .select("new_words_learned")
      .eq("user_id", user.id)
      .eq("stat_date", toIsoDateKey(new Date()))
      .maybeSingle(),
  ]);

  return (
    <LearnClient
      initialWords={words}
      initialSessions={(sessionsRes.data ?? []) as StudySession[]}
      dailyTarget={profile.daily_new_word_goal}
      todayNewWords={todayRes.data?.new_words_learned ?? 0}
    />
  );
}
