import { describe, expect, it } from "vitest";
import {
  CEFR_GRAMMAR_LEVELS,
  getGrammarLessonBySlug,
  getGrammarLessonsByLevel,
  gradeGrammarQuiz,
  GRAMMAR_LESSONS,
} from "@/lib/data/grammar-curriculum";
import {
  getReferencePackById,
  REFERENCE_TABLE_PACKS,
} from "@/lib/data/reference-tables";

describe("Reference vocabulary tables", () => {
  it("contains curated countable/uncountable and structured English packs", () => {
    expect(REFERENCE_TABLE_PACKS.length).toBeGreaterThanOrEqual(5);

    const cuPack = getReferencePackById("countable-uncountable");
    expect(cuPack).toBeDefined();
    expect(cuPack?.items.length).toBeGreaterThanOrEqual(15);

    for (const pack of REFERENCE_TABLE_PACKS) {
      expect(pack.dictionaryTitle.length).toBeGreaterThan(3);
      for (const item of pack.items) {
        expect(item.word.trim().length).toBeGreaterThan(0);
        expect(item.uzbekTranslation.trim().length).toBeGreaterThan(0);
        expect(item.russianTranslation.trim().length).toBeGreaterThan(0);
        expect(item.englishDefinition.trim().length).toBeGreaterThan(5);
        expect(item.commonMistakes.trim().length).toBeGreaterThan(5);
        expect(item.exampleSentence.trim().length).toBeGreaterThan(5);
      }
    }
  });
});

describe("CEFR A1–C2 grammar curriculum & quizzes", () => {
  it("covers all six CEFR levels with ordered parts and unique slugs", () => {
    const slugs = new Set<string>();

    for (const level of CEFR_GRAMMAR_LEVELS) {
      const levelLessons = getGrammarLessonsByLevel(level);
      expect(levelLessons.length).toBe(6);

      levelLessons.forEach((lesson, idx) => {
        expect(lesson.partNumber).toBe(idx + 1);
        expect(slugs.has(lesson.slug)).toBe(false);
        slugs.add(lesson.slug);

        expect(lesson.formula.length).toBeGreaterThan(5);
        expect(lesson.examples.length).toBeGreaterThanOrEqual(3);
        expect(lesson.commonMistakes.length).toBeGreaterThanOrEqual(2);
        expect(lesson.quizQuestions.length).toBeGreaterThanOrEqual(5);

        for (const q of lesson.quizQuestions) {
          expect(q.options.length).toBe(4);
          expect(q.correctIndex).toBeGreaterThanOrEqual(0);
          expect(q.correctIndex).toBeLessThanOrEqual(3);
          expect(q.explanationUz.length).toBeGreaterThan(5);
          expect(q.explanationEn.length).toBeGreaterThan(5);
          expect(q.explanationRu.length).toBeGreaterThan(5);
        }
      });
    }

    expect(GRAMMAR_LESSONS.length).toBe(36);
    expect(getGrammarLessonBySlug("a1-present-simple-habits")?.cefrLevel).toBe("A1");
    expect(getGrammarLessonBySlug("c2-concessive-multi-shift-mastery")?.cefrLevel).toBe("C2");
  });

  it("grades grammar mastery quizzes accurately", () => {
    const lesson = getGrammarLessonBySlug("a2-countable-uncountable-quantifiers")!;
    const allRight = lesson.quizQuestions.map((q) => q.correctIndex);
    const partial = lesson.quizQuestions.map((q, idx) =>
      idx < 3 ? q.correctIndex : ((q.correctIndex + 1) % 4),
    );
    const low = lesson.quizQuestions.map((q, idx) =>
      idx === 0 ? q.correctIndex : ((q.correctIndex + 1) % 4),
    );

    expect(gradeGrammarQuiz(lesson.quizQuestions, allRight)).toEqual({
      correctCount: 5,
      totalCount: 5,
      scorePct: 100,
      passed: true,
    });
    expect(gradeGrammarQuiz(lesson.quizQuestions, partial)).toEqual({
      correctCount: 3,
      totalCount: 5,
      scorePct: 60,
      passed: true,
    });
    expect(gradeGrammarQuiz(lesson.quizQuestions, low)).toEqual({
      correctCount: 1,
      totalCount: 5,
      scorePct: 20,
      passed: false,
    });
  });
});
