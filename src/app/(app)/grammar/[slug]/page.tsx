import { notFound, redirect } from "next/navigation";
import { GrammarLessonClient } from "@/components/grammar/grammar-lesson-client";
import {
  getGrammarLessonBySlug,
  GRAMMAR_LESSONS,
} from "@/lib/data/grammar-curriculum";
import { readGrammarProgressFromUser } from "@/lib/grammar/progress";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function GrammarLessonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  const { slug } = await params;
  const lesson = getGrammarLessonBySlug(slug);
  if (!lesson) notFound();

  const idx = GRAMMAR_LESSONS.findIndex((item) => item.slug === lesson.slug);
  const prevLesson = idx > 0 ? GRAMMAR_LESSONS[idx - 1]! : null;
  const nextLesson =
    idx >= 0 && idx < GRAMMAR_LESSONS.length - 1 ? GRAMMAR_LESSONS[idx + 1]! : null;

  const allProgress =
    ctx.isGuest && ctx.guestSnapshot
      ? ctx.guestSnapshot.grammarProgress
      : readGrammarProgressFromUser(ctx.user);
  const topicProgress = allProgress[lesson.slug] ?? null;

  return (
    <GrammarLessonClient
      lesson={lesson}
      initialTopicProgress={topicProgress}
      prevSlug={prevLesson?.slug ?? null}
      prevTitle={prevLesson?.titleEn ?? null}
      nextSlug={nextLesson?.slug ?? null}
      nextTitle={nextLesson?.titleEn ?? null}
    />
  );
}
