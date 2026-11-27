import { notFound, redirect } from "next/navigation";
import { WordDetailClient } from "@/components/vocabulary/word-detail-client";
import { getWordBundleById } from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function WordDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { id } = await params;
  const result = await getWordBundleById(supabase, user.id, id);

  if (!result) notFound();

  return (
    <WordDetailClient
      initialWord={result.word}
      reviewHistory={result.reviewHistory}
    />
  );
}
