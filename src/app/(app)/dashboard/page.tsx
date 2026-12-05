import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { getDashboardAndAnalytics } from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const { dashboard } = await getDashboardAndAnalytics(
    ctx.supabase,
    ctx.user.id,
    ctx.profile,
  );

  return <DashboardClient initialData={dashboard} />;
}
