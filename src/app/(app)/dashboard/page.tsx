import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import {
  ensureUserProfile,
  getDashboardAndAnalytics,
} from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await ensureUserProfile(supabase, user);
  const { dashboard } = await getDashboardAndAnalytics(supabase, user.id, profile);

  return <DashboardClient initialData={dashboard} />;
}
