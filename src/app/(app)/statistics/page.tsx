import { redirect } from "next/navigation";
import { StatisticsClient } from "@/components/statistics/statistics-client";
import {
  buildDashboardSummaryFromGuestSnapshot,
  buildStatisticsAnalyticsFromGuestSnapshot,
} from "@/lib/auth/guest-server";
import { getDashboardAndAnalytics } from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function StatisticsPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  if (ctx.isGuest && ctx.guestSnapshot) {
    return (
      <StatisticsClient
        dashboard={buildDashboardSummaryFromGuestSnapshot(ctx.guestSnapshot)}
        analytics={buildStatisticsAnalyticsFromGuestSnapshot(ctx.guestSnapshot)}
      />
    );
  }

  const { dashboard, analytics } = await getDashboardAndAnalytics(
    ctx.supabase,
    ctx.user.id,
    ctx.profile,
  );

  return <StatisticsClient dashboard={dashboard} analytics={analytics} />;
}
