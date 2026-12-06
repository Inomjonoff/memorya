import { redirect } from "next/navigation";
import { RecommendationsClient } from "@/components/recommendations/recommendations-client";
import { getRequestAuthContext } from "@/lib/supabase/request-context";
import type { AiRecommendation } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function RecommendationsPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  if (ctx.isGuest) {
    return <RecommendationsClient initialRecommendations={[]} />;
  }

  const { data } = await ctx.supabase
    .from("ai_recommendations")
    .select("*")
    .eq("user_id", ctx.user.id)
    .in("status", ["pending", "saved_for_later"])
    .order("created_at", { ascending: false })
    .limit(40);

  return (
    <RecommendationsClient
      initialRecommendations={(data ?? []) as AiRecommendation[]}
    />
  );
}
