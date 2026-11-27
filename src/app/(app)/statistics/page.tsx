import { redirect } from "next/navigation";
import { StatisticsClient } from "@/components/statistics/statistics-client";
import {
  ensureUserProfile,
  getDashboardAndAnalytics,
} from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function StatisticsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await ensureUserProfile(supabase, user);
  const { dashboard, analytics } = await getDashboardAndAnalytics(
    supabase,
    user.id,
    profile,
  );

  return <StatisticsClient dashboard={dashboard} analytics={analytics} />;
}
