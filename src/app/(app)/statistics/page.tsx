import { redirect } from "next/navigation";
import { StatisticsClient } from "@/components/statistics/statistics-client";
import { getDashboardAndAnalytics } from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function StatisticsPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const { dashboard, analytics } = await getDashboardAndAnalytics(
    ctx.supabase,
    ctx.user.id,
    ctx.profile,
  );

  return <StatisticsClient dashboard={dashboard} analytics={analytics} />;
}
