import { notFound, redirect } from "next/navigation";
import { WordDetailClient } from "@/components/vocabulary/word-detail-client";
import { getWordBundleById } from "@/lib/data/vocabulary-service";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function WordDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const { id } = await params;

  if (ctx.isGuest && ctx.guestSnapshot) {
    const found = ctx.guestSnapshot.words.find((w) => w.id === id) ?? null;
    return <WordDetailClient initialWord={found} reviewHistory={[]} />;
  }

  const result = await getWordBundleById(ctx.supabase, ctx.user.id, id);

  if (!result) notFound();

  return (
    <WordDetailClient
      initialWord={result.word}
      reviewHistory={result.reviewHistory}
    />
  );
}
