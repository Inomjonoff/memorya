import { redirect } from "next/navigation";
import { ReviewClient } from "@/components/study/review-client";
import { listUserWords } from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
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

  return (
    <ReviewClient
      initialWords={words}
      reviewOrder={ctx.profile.review_order}
    />
  );
}
