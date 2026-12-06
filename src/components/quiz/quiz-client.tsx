"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  HelpCircle,
  Play,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { guestApplyWordReview } from "@/lib/auth/guest-client";
import { enqueueOfflineMutation } from "@/lib/offline/db";
import { resolveClientWords } from "@/lib/offline/hydration";
import {
  checkQuizAnswer,
  generateQuizQuestions,
  type QuizQuestion,
} from "@/lib/quiz/generator";
import { createUuid } from "@/lib/utils";
import type {
  CefrLevelCode,
  QuizAnswerDetail,
  QuizFormat,
  WordBundle,
} from "@/types/database";

const ALL_FORMATS: QuizFormat[] = [
  "en_to_uz",
  "en_to_ru",
  "translation_to_en",
  "multiple_choice",
  "fill_missing_word",
  "type_english",
  "match_definitions",
  "context_completion",
];

export function QuizClient({ initialWords }: { initialWords: WordBundle[] }) {
  const { dict, isOnline, isGuest, profile, triggerSync } = useAppContext();
  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [format, setFormat] = useState<QuizFormat>("en_to_uz");
  const [cefr, setCefr] = useState<CefrLevelCode | "all">("all");
  const [scope, setScope] = useState<"all" | "learned" | "weak">("all");
  const [questionCount, setQuestionCount] = useState(8);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState<number>(0);
  const [submittedResults, setSubmittedResults] = useState<QuizAnswerDetail[] | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void resolveClientWords(initialWords, isOnline, isGuest).then((resolved) => {
      if (active) setWords(resolved);
    });
    return () => {
      active = false;
    };
  }, [initialWords, isOnline, isGuest]);

  async function handleStartQuiz() {
    setErrorMsg(null);
    setSubmittedResults(null);
    setAnswersMap({});

    let pool = words;
    if (cefr !== "all") {
      pool = pool.filter((w) => w.cefr_level === cefr);
    }
    if (scope === "learned") {
      const learned = pool.filter((w) => w.progress && w.progress.status !== "new");
      if (learned.length > 0) pool = learned;
    } else if (scope === "weak") {
      const weak = pool.filter(
        (w) => (w.progress?.lapses ?? 0) > 0 || (w.progress?.incorrect_count ?? 0) > 0,
      );
      if (weak.length > 0) pool = weak;
    }

    if (pool.length === 0) {
      setErrorMsg("No vocabulary matches your current quiz filter.");
      return;
    }

    if (isOnline && !isGuest) {
      try {
        const res = await fetch("/api/quiz/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ format, cefr, scope, count: questionCount }),
        });
        const payload = (await res.json()) as {
          questions?: QuizQuestion[];
          error?: string;
        };
        if (res.ok && payload.questions?.length) {
          setQuestions(payload.questions);
          setStartedAt(Date.now());
          return;
        }
      } catch {
        // Fallback to local generation from cached words
      }
    }

    const generated = generateQuizQuestions(pool, format, questionCount);
    setQuestions(generated);
    setStartedAt(Date.now());
  }

  async function handleSubmitQuiz(e: React.FormEvent) {
    e.preventDefault();
    if (questions.length === 0) return;

    setSubmitting(true);
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

    const evaluated: QuizAnswerDetail[] = questions.map((q) => {
      const userAnswer = (answersMap[q.id] ?? "").trim();
      return {
        wordId: q.wordId,
        word: q.word,
        questionPrompt: q.prompt,
        userAnswer: userAnswer || "—",
        correctAnswer: q.correctAnswer,
        isCorrect: checkQuizAnswer(userAnswer, q.correctAnswer),
        explanation: q.explanation,
      };
    });

    const clientQuizId = createUuid();
    const completedAt = new Date().toISOString();

    const payload = {
      clientQuizId,
      quizFormat: format,
      durationSeconds,
      completedAt,
      answers: evaluated,
    };

    if (isGuest) {
      const updatedMap = new Map<string, WordBundle>();
      for (const ans of evaluated) {
        const current =
          updatedMap.get(ans.wordId) ?? words.find((w) => w.id === ans.wordId);
        if (current) {
          const updated = await guestApplyWordReview(
            current,
            ans.isCorrect ? 3 : 1,
            profile,
          );
          updatedMap.set(ans.wordId, updated);
        }
      }
      if (updatedMap.size > 0) {
        setWords((prev) => prev.map((w) => updatedMap.get(w.id) ?? w));
      }
      setSubmittedResults(evaluated);
      setSubmitting(false);
      return;
    }

    let synced = false;
    if (isOnline && !isGuest) {
      try {
        const res = await fetch("/api/quiz/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.ok) synced = true;
      } catch {
        synced = false;
      }
    }

    if (!synced) {
      await enqueueOfflineMutation({
        clientEventId: clientQuizId,
        kind: "quiz",
        createdAt: completedAt,
        attempts: 0,
        payload,
      });
      if (isOnline) void triggerSync();
    }

    setSubmittedResults(evaluated);
    setSubmitting(false);
  }

  const correctTotal =
    submittedResults?.filter((r) => r.isCorrect).length ?? 0;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[#142130]">
          {dict.quiz.title}
        </h1>
        <p className="mt-1 text-sm text-[#556372]">{dict.quiz.subtitle}</p>
      </div>

      {/* Quiz Setup */}
      {questions.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-[#1f6e6c]" />
              <span>{dict.quiz.startQuiz}</span>
            </CardTitle>
            <CardDescription>
              Choose one of the 8 active-recall formats below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {words.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#e5dfd3] p-6 text-center space-y-3">
                <p className="text-sm text-[#556372]">{dict.common.empty}</p>
                <Button asChild variant="accent">
                  <Link href="/vocabulary?tab=analyze">{dict.vocabulary.analyzeAi}</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ALL_FORMATS.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`min-h-12 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                        format === fmt
                          ? "border-[#1f6e6c] bg-[#e6f2f1] text-[#134a49]"
                          : "border-[#e5dfd3] bg-white text-[#142130] hover:bg-[#faf8f4]"
                      }`}
                    >
                      {dict.quiz.formats[fmt]}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#556372]">
                      {dict.vocabulary.filterLevel}
                    </label>
                    <Select
                      value={cefr}
                      onChange={(e) => setCefr(e.target.value as CefrLevelCode | "all")}
                    >
                      <option value="all">{dict.common.all}</option>
                      {(["A1", "A2", "B1", "B2", "C1", "C2"] as CefrLevelCode[]).map(
                        (lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ),
                      )}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#556372]">Scope</label>
                    <Select
                      value={scope}
                      onChange={(e) =>
                        setScope(e.target.value as "all" | "learned" | "weak")
                      }
                    >
                      <option value="all">{dict.common.all}</option>
                      <option value="learned">{dict.dashboard.learnedWords}</option>
                      <option value="weak">{dict.dashboard.weakWords}</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#556372]">
                      Questions
                    </label>
                    <Select
                      value={String(questionCount)}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                    >
                      <option value="5">5</option>
                      <option value="8">8</option>
                      <option value="12">12</option>
                    </Select>
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-[#b4433d] font-medium">{errorMsg}</p>
                )}

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full sm:w-auto"
                  onClick={() => void handleStartQuiz()}
                >
                  <Play className="h-4 w-4" />
                  <span>{dict.quiz.startQuiz}</span>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Active Quiz Questions */}
      {questions.length > 0 && !submittedResults && (
        <form onSubmit={(e) => void handleSubmitQuiz(e)} className="space-y-4">
          <div className="flex items-center justify-between">
            <Badge variant="teal">{dict.quiz.formats[format]}</Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setQuestions([])}
            >
              {dict.common.cancel}
            </Button>
          </div>

          {questions.map((q, idx) => (
            <Card key={q.id}>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-[#7c8794]">
                      Q{idx + 1} / {questions.length}
                    </span>
                    <h3 className="mt-1 font-serif text-xl font-semibold text-[#142130]">
                      {q.prompt}
                    </h3>
                    {q.helperText && (
                      <p className="mt-0.5 text-xs text-[#556372]">{q.helperText}</p>
                    )}
                  </div>
                </div>

                {q.options && q.options.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const chosen = answersMap[q.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setAnswersMap((prev) => ({ ...prev, [q.id]: opt }))
                          }
                          className={`min-h-11 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                            chosen
                              ? "border-[#142130] bg-[#142130] text-[#faf8f4]"
                              : "border-[#d3cab9] bg-white text-[#142130] hover:bg-[#faf8f4]"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <Input
                    value={answersMap[q.id] ?? ""}
                    onChange={(e) =>
                      setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Type the English word..."
                    autoComplete="off"
                    autoCapitalize="none"
                  />
                )}
              </CardContent>
            </Card>
          ))}

          <Button
            type="submit"
            variant="accent"
            size="lg"
            disabled={submitting}
            className="w-full"
          >
            {submitting ? dict.common.loading : dict.quiz.submitQuiz}
          </Button>
        </form>
      )}

      {/* Post-Quiz Results & Explanations */}
      {submittedResults && (
        <div className="space-y-4">
          <Card className="border-[#1f6e6c]/40 bg-[#f7faf9]">
            <CardContent className="p-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#134a49]">
                  {dict.quiz.score}
                </p>
                <p className="mt-1 font-serif text-3xl font-semibold text-[#142130]">
                  {correctTotal} / {submittedResults.length} (
                  {Math.round((correctTotal / submittedResults.length) * 100)}%)
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setQuestions([]);
                  setSubmittedResults(null);
                }}
              >
                <RotateCcw className="h-4 w-4" />
                <span>New Quiz</span>
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {submittedResults.map((res, i) => (
              <Card key={i}>
                <CardContent className="p-4 sm:p-5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-serif text-lg font-semibold text-[#142130]">
                      {i + 1}. {res.word}
                    </p>
                    {res.isCorrect ? (
                      <Badge variant="sage">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Correct
                      </Badge>
                    ) : (
                      <Badge variant="crimson">
                        <XCircle className="h-3.5 w-3.5" />
                        Needs review
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-[#556372]">
                    Your answer:{" "}
                    <span className="font-medium text-[#142130]">{res.userAnswer}</span>
                    {!res.isCorrect && (
                      <>
                        {" "}
                        · Correct:{" "}
                        <span className="font-semibold text-[#1e5c39]">
                          {res.correctAnswer}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="rounded-xl bg-[#faf8f4] p-2.5 text-xs text-[#556372]">
                    <span className="font-semibold text-[#142130]">
                      {dict.quiz.explanation}:
                    </span>{" "}
                    {res.explanation}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
