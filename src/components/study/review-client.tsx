"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Brain, CheckCircle2, Eye } from "lucide-react";
import { PronunciationControls } from "@/components/ui/speak-button";
import { prefetchSmartSpeech } from "@/lib/tts/client";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  enqueueOfflineMutation,
  upsertCachedWord,
} from "@/lib/offline/db";
import { guestApplyWordReview } from "@/lib/auth/guest-client";
import { resolveClientWords } from "@/lib/offline/hydration";
import {
  previewReviewIntervals,
  scheduleWordReview,
  sortDueWords,
} from "@/lib/srs/fsrs";
import { createUuid } from "@/lib/utils";
import type { ReviewOrder, WordBundle, WordExample } from "@/types/database";

export function ReviewClient({
  initialWords,
  reviewOrder,
}: {
  initialWords: WordBundle[];
  reviewOrder: ReviewOrder;
}) {
  const { dict, language, isOnline, isGuest, profile, triggerSync } =
    useAppContext();
  const reviewCopy =
    language === "uz"
      ? { due: "navbatda", done: "bajarildi", lapses: "xato" }
      : language === "ru"
        ? { due: "к повтору", done: "готово", lapses: "ошиб." }
        : { due: "due", done: "done", lapses: "lapses" };
  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [pendingRatedIds, setPendingRatedIds] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const hydratedExampleIdsRef = useRef<Set<string>>(new Set());
  const [intervals, setIntervals] = useState<Record<1 | 2 | 3 | 4, string>>({
    1: "1m",
    2: "6m",
    3: "10m",
    4: "4d",
  });

  useEffect(() => {
    let active = true;
    void resolveClientWords(initialWords, isOnline, isGuest).then((resolved) => {
      if (active) setWords(resolved);
    });
    return () => {
      active = false;
    };
  }, [initialWords, isOnline, isGuest]);

  const dueQueue = useMemo(() => {
    const baseDue = sortDueWords(words, reviewOrder, new Date());
    if (pendingRatedIds.length === 0) return baseDue;
    const pendingSet = new Set(pendingRatedIds);
    return baseDue.filter((w) => !pendingSet.has(w.id));
  }, [words, reviewOrder, pendingRatedIds]);

  const currentWord = dueQueue[0] ?? null;

  useEffect(() => {
    if (dueQueue.length === 0) return;
    prefetchSmartSpeech(dueQueue.slice(0, 3).map((w) => w.word));
  }, [dueQueue]);

  useEffect(() => {
    if (isGuest || !isOnline || dueQueue.length === 0) return;
    const missingIds = dueQueue
      .slice(0, 30)
      .filter(
        (w) =>
          w.examples.length === 0 && !hydratedExampleIdsRef.current.has(w.id),
      )
      .map((w) => w.id);
    if (missingIds.length === 0) return;

    for (const id of missingIds) {
      hydratedExampleIdsRef.current.add(id);
    }

    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/vocabulary/examples", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wordIds: missingIds }),
        });
        if (!res.ok || !active) return;
        const payload = (await res.json()) as {
          examplesByWordId?: Record<string, WordExample[]>;
        };
        const map = payload.examplesByWordId;
        if (!map || Object.keys(map).length === 0 || !active) return;
        setWords((prev) =>
          prev.map((w) => {
            const fetched = map[w.id];
            return fetched && fetched.length > 0 ? { ...w, examples: fetched } : w;
          }),
        );
      } catch {
        // Gracefully keep examples optional
      }
    })();

    return () => {
      active = false;
    };
  }, [isGuest, isOnline, dueQueue]);

  useEffect(() => {
    if (!currentWord) return;
    void previewReviewIntervals(currentWord.progress, currentWord.id, new Date()).then(
      setIntervals,
    );
  }, [currentWord]);

  function handleRate(rating: 1 | 2 | 3 | 4) {
    if (!currentWord) return;
    const wordSnapshot = currentWord;

    // Advance immediately so there is zero UI delay before FSRS + network finish
    setPendingRatedIds((prev) =>
      prev.includes(wordSnapshot.id) ? prev : [...prev, wordSnapshot.id],
    );
    setRevealed(false);
    setReviewedCount((c) => c + 1);

    if (isGuest) {
      void guestApplyWordReview(wordSnapshot, rating, profile).then((updatedBundle) => {
        setWords((prev) =>
          prev.map((w) => (w.id === wordSnapshot.id ? updatedBundle : w)),
        );
        setPendingRatedIds((prev) => prev.filter((id) => id !== wordSnapshot.id));
      });
      return;
    }

    const now = new Date();
    const clientEventId = createUuid();

    void (async () => {
      const scheduled = await scheduleWordReview(
        wordSnapshot.progress,
        wordSnapshot.id,
        rating,
        now,
      );

      const updatedBundle: WordBundle = {
        ...wordSnapshot,
        progress: {
          id: wordSnapshot.progress?.id ?? createUuid(),
          user_id: wordSnapshot.progress?.user_id ?? "",
          word_id: wordSnapshot.id,
          created_at: wordSnapshot.progress?.created_at ?? now.toISOString(),
          updated_at: now.toISOString(),
          ...scheduled.nextProgress,
        },
      };

      setWords((prev) =>
        prev.map((w) => (w.id === wordSnapshot.id ? updatedBundle : w)),
      );
      setPendingRatedIds((prev) => prev.filter((id) => id !== wordSnapshot.id));
      await upsertCachedWord(updatedBundle);

      const payload = {
        wordId: wordSnapshot.id,
        rating,
        mode: "review" as const,
        clientEventId,
        reviewedAt: now.toISOString(),
        studyMinutesDelta: 0,
      };

      let syncedOnline = false;
      if (isOnline) {
        try {
          const res = await fetch("/api/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (res.ok) syncedOnline = true;
        } catch {
          syncedOnline = false;
        }
      }

      if (!syncedOnline) {
        await enqueueOfflineMutation({
          clientEventId,
          kind: "review",
          createdAt: now.toISOString(),
          attempts: 0,
          payload,
        });
        if (isOnline) void triggerSync();
      }
    })();
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-slate-900">
            {dict.review.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{dict.review.subtitle}</p>
        </div>
        <Badge variant="teal" className="font-mono">
          {dueQueue.length} {reviewCopy.due} · {reviewedCount} {reviewCopy.done}
        </Badge>
      </div>

      {!currentWord ? (
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-semibold text-slate-900">
                {dict.review.noDueTitle}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                {dict.review.noDueBody}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Button asChild variant="primary">
                <Link href="/learn">{dict.dashboard.startLearning}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/quiz">{dict.nav.quiz}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-5 sm:p-7 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CefrBadge level={currentWord.cefr_level} />
                  <Badge variant="neutral">{currentWord.part_of_speech}</Badge>
                  {(currentWord.progress?.lapses ?? 0) > 0 && (
                    <Badge variant="ochre" className="font-mono">
                      {currentWord.progress?.lapses} {reviewCopy.lapses}
                    </Badge>
                  )}
                </div>
                <h2 className="mt-2 font-serif text-4xl font-semibold text-slate-900">
                  {currentWord.word}
                </h2>
                {currentWord.ipa && (
                  <p className="mt-1 font-mono text-sm text-slate-600">
                    {currentWord.ipa}
                  </p>
                )}
              </div>

              <PronunciationControls text={currentWord.word} />
            </div>

            {!revealed ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-4">
                <Brain className="mx-auto h-7 w-7 text-indigo-600" />
                <p className="text-sm text-slate-600">
                  {dict.learn.practiceRecall}
                </p>
                <Button
                  type="button"
                  variant="accent"
                  size="lg"
                  onClick={() => setRevealed(true)}
                >
                  <Eye className="h-4 w-4" />
                  <span>{dict.review.showAnswer}</span>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-base leading-relaxed text-slate-900">
                  {currentWord.english_definition}
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                      {dict.common.uzbek}
                    </p>
                    <p className="mt-1 text-base font-medium text-slate-900">
                      {currentWord.uzbek_translation}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      {dict.common.russian}
                    </p>
                    <p className="mt-1 text-base font-medium text-slate-900">
                      {currentWord.russian_translation}
                    </p>
                  </div>
                </div>

                {currentWord.examples[0] && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm space-y-1">
                    <p className="text-slate-900">
                      {currentWord.examples[0].english_sentence}
                    </p>
                    {currentWord.examples[0].uzbek_translation && (
                      <p className="text-xs text-indigo-700">
                        {currentWord.examples[0].uzbek_translation}
                      </p>
                    )}
                  </div>
                )}

                {/* 4 FSRS Rating Buttons with live interval previews */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 pt-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="lg"
                    className="flex-col gap-0.5 h-auto py-3"
                    onClick={() => void handleRate(1)}
                  >
                    <span>{dict.review.again}</span>
                    <span className="font-mono text-[11px] opacity-85">
                      {intervals[1]}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="warm"
                    size="lg"
                    className="flex-col gap-0.5 h-auto py-3"
                    onClick={() => void handleRate(2)}
                  >
                    <span>{dict.review.hard}</span>
                    <span className="font-mono text-[11px] opacity-85">
                      {intervals[2]}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="accent"
                    size="lg"
                    className="flex-col gap-0.5 h-auto py-3"
                    onClick={() => void handleRate(3)}
                  >
                    <span>{dict.review.good}</span>
                    <span className="font-mono text-[11px] opacity-85">
                      {intervals[3]}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="flex-col gap-0.5 h-auto py-3"
                    onClick={() => void handleRate(4)}
                  >
                    <span>{dict.review.easy}</span>
                    <span className="font-mono text-[11px] opacity-85">
                      {intervals[4]}
                    </span>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
