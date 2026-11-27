import { Suspense } from "react";
import { redirect } from "next/navigation";
import { VocabularyClient } from "@/components/vocabulary/vocabulary-client";
import { listUserWords } from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function VocabularyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const words = await listUserWords(supabase, user.id);

  return (
    <Suspense fallback={<div className="py-10 text-sm text-[#556372]">Loading vocabulary...</div>}>
      <VocabularyClient initialWords={words} />
    </Suspense>
  );
}
