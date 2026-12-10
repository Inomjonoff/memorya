import { Suspense } from "react";
import { redirect } from "next/navigation";
import { VocabularyClient } from "@/components/vocabulary/vocabulary-client";
import {
  listUserDictionaries,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function VocabularyPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const [words, dictionaries] =
    ctx.isGuest && ctx.guestSnapshot
      ? [ctx.guestSnapshot.words, ctx.guestSnapshot.dictionaries]
      : await Promise.all([
          listUserWords(ctx.supabase, ctx.user.id, {
            includeExamples: false,
            includeRelations: false,
            includeUnits: false,
          }),
          listUserDictionaries(ctx.supabase, ctx.user.id),
        ]);

  return (
    <Suspense fallback={<div className="py-10 text-sm text-[#556372]">Loading vocabulary...</div>}>
      <VocabularyClient initialWords={words} initialDictionaries={dictionaries} />
    </Suspense>
  );
}
