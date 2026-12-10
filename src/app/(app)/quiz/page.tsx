import { redirect } from "next/navigation";
import { QuizClient } from "@/components/quiz/quiz-client";
import { listUserWords } from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function QuizPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const words =
    ctx.isGuest && ctx.guestSnapshot
      ? ctx.guestSnapshot.words
      : await listUserWords(ctx.supabase, ctx.user.id, {
          includeExamples: false,
          includeRelations: false,
          includeUnits: false,
        });

  return <QuizClient initialWords={words} />;
}
