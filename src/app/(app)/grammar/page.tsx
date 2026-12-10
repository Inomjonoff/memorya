import { redirect } from "next/navigation";
import { GrammarHubClient } from "@/components/grammar/grammar-hub-client";
import { getGrammarLessonSummaries } from "@/lib/data/grammar-curriculum";
import { readGrammarProgressFromUser } from "@/lib/grammar/progress";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function GrammarPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const progress =
    ctx.isGuest && ctx.guestSnapshot
      ? ctx.guestSnapshot.grammarProgress
      : readGrammarProgressFromUser(ctx.user);

  return (
    <GrammarHubClient
      lessons={getGrammarLessonSummaries()}
      initialProgress={progress}
    />
  );
}
