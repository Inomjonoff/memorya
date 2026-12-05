import { GRAMMAR_A1_B1_LESSONS } from "@/lib/data/grammar-a1-b1";
import { GRAMMAR_B2_C2_LESSONS } from "@/lib/data/grammar-b2-c2";
import { GRAMMAR_C2_LESSONS } from "@/lib/data/grammar-c2";
import type { GrammarLesson, GrammarQuizQuestion } from "@/lib/data/grammar-types";
import type { CefrLevelCode } from "@/types/database";

export * from "@/lib/data/grammar-types";

export const GRAMMAR_LESSONS: GrammarLesson[] = [
  ...GRAMMAR_A1_B1_LESSONS,
  ...GRAMMAR_B2_C2_LESSONS,
  ...GRAMMAR_C2_LESSONS,
].sort((a, b) => a.moduleOrder - b.moduleOrder);

export function getGrammarLessonBySlug(slug: string): GrammarLesson | undefined {
  return GRAMMAR_LESSONS.find((lesson) => lesson.slug === slug);
}

export function getGrammarLessonsByLevel(level: CefrLevelCode): GrammarLesson[] {
  return GRAMMAR_LESSONS.filter((lesson) => lesson.cefrLevel === level).sort(
    (a, b) => a.partNumber - b.partNumber,
  );
}

export function gradeGrammarQuiz(
  questions: GrammarQuizQuestion[],
  selectedIndices: Array<number | null>,
): {
  correctCount: number;
  totalCount: number;
  scorePct: number;
  passed: boolean;
} {
  const totalCount = questions.length;
  if (totalCount === 0) {
    return { correctCount: 0, totalCount: 0, scorePct: 0, passed: false };
  }

  let correctCount = 0;
  questions.forEach((question, index) => {
    if (selectedIndices[index] === question.correctIndex) {
      correctCount += 1;
    }
  });

  const scorePct = Math.round((correctCount / totalCount) * 100);
  return {
    correctCount,
    totalCount,
    scorePct,
    passed: scorePct >= 60,
  };
}
