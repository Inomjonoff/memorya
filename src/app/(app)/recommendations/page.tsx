import { redirect } from "next/navigation";
import { RecommendationsClient } from "@/components/recommendations/recommendations-client";
import { createClient } from "@/lib/supabase/server";
import type { AiRecommendation } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function RecommendationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data } = await supabase
    .from("ai_recommendations")
    .select("*")
    .eq("user_id", user.id)
    .in("status", ["pending", "saved_for_later"])
    .order("created_at", { ascending: false })
    .limit(40);

  return (
    <RecommendationsClient
      initialRecommendations={(data ?? []) as AiRecommendation[]}
    />
  );
}
