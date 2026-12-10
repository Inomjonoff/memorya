import { Suspense } from "react";
import { redirect } from "next/navigation";
import { VocabularyClient } from "@/components/vocabulary/vocabulary-client";
import {
  listUserDictionaries,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

import type { Unit } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function VocabularyPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  let words;
  let dictionaries;
  if (ctx.isGuest && ctx.guestSnapshot) {
    words = ctx.guestSnapshot.words;
    dictionaries = ctx.guestSnapshot.dictionaries;
  } else {
    const [loadedWords, unitsRes] = await Promise.all([
      listUserWords(ctx.supabase, ctx.user.id, {
        includeExamples: false,
        includeRelations: false,
        includeUnits: false,
      }),
      ctx.supabase
        .from("units")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("created_at", { ascending: false }),
    ]);
    words = loadedWords;
    dictionaries = await listUserDictionaries(
      ctx.supabase,
      ctx.user.id,
      loadedWords.map((w) => w.unit_id),
      (unitsRes.data ?? []) as Unit[],
    );
  }

  return (
    <Suspense fallback={<div className="py-10 text-sm text-[#556372]">Loading vocabulary...</div>}>
      <VocabularyClient initialWords={words} initialDictionaries={dictionaries} />
    </Suspense>
  );
}
