"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Brain, CheckCircle2, Eye, Volume2 } from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  cacheWordsOffline,
  enqueueOfflineMutation,
  getCachedWords,
  upsertCachedWord,
} from "@/lib/offline/db";
import {
  previewReviewIntervals,
  scheduleWordReview,
  sortDueWords,
} from "@/lib/srs/fsrs";
import { createUuid } from "@/lib/utils";
import type { ReviewOrder, WordBundle } from "@/types/database";

export function ReviewClient({
  initialWords,
  reviewOrder,
}: {
  initialWords: WordBundle[];
  reviewOrder: ReviewOrder;
}) {
  const { dict, isOnline, triggerSync } = useAppContext();
  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [intervals, setIntervals] = useState<Record<1 | 2 | 3 | 4, string>>({
    1: "1m",
    2: "6m",
    3: "10m",
    4: "4d",
  });

  useEffect(() => {
    if (initialWords.length > 0) {
      void cacheWordsOffline(initialWords);
    } else if (!isOnline) {
      void getCachedWords().then((cached) => {
        if (cached.length > 0) setWords(cached);
      });
    }
  }, [initialWords, isOnline]);

  const dueQueue = useMemo(
    () => sortDueWords(words, reviewOrder, new Date()),
    [words, reviewOrder],
  );

  const currentWord = dueQueue[0] ?? null;

  useEffect(() => {
    if (!currentWord) return;
    void previewReviewIntervals(currentWord.progress, currentWord.id, new Date()).then(
      setIntervals,
    );
  }, [currentWord]);

  function speak(text: string) {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      window.speechSynthesis.speak(u);
    }
  }

  async function handleRate(rating: 1 | 2 | 3 | 4) {
    if (!currentWord) return;
    const now = new Date();
    const clientEventId = createUuid();

    const scheduled = await scheduleWordReview(
      currentWord.progress,
      currentWord.id,
      rating,
      now,
    );

    const updatedBundle: WordBundle = {
      ...currentWord,
      progress: {
        id: currentWord.progress?.id ?? createUuid(),
        user_id: currentWord.progress?.user_id ?? "",
        word_id: currentWord.id,
        created_at: currentWord.progress?.created_at ?? now.toISOString(),
        updated_at: now.toISOString(),
        ...scheduled.nextProgress,
      },
    };

    setWords((prev) =>
      prev.map((w) => (w.id === currentWord.id ? updatedBundle : w)),
    );
    await upsertCachedWord(updatedBundle);

    setRevealed(false);
    setReviewedCount((c) => c + 1);

    const payload = {
      wordId: currentWord.id,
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
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#142130]">
            {dict.review.title}
          </h1>
          <p className="mt-1 text-sm text-[#556372]">{dict.review.subtitle}</p>
        </div>
        <Badge variant="teal" className="font-mono">
          {dueQueue.length} due · {reviewedCount} done
        </Badge>
      </div>

      {!currentWord ? (
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8f5ed] text-[#2d7a4f]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-serif text-2xl font-semibold text-[#142130]">
                {dict.review.noDueTitle}
              </h2>
              <p className="text-sm text-[#556372] max-w-md mx-auto">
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
                      {currentWord.progress?.lapses} lapses
                    </Badge>
                  )}
                </div>
                <h2 className="mt-2 font-serif text-4xl font-semibold text-[#142130]">
                  {currentWord.word}
                </h2>
                {currentWord.ipa && (
                  <p className="mt-1 font-mono text-sm text-[#556372]">
                    {currentWord.ipa}
                  </p>
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Listen pronunciation"
                onClick={() => speak(currentWord.word)}
              >
                <Volume2 className="h-5 w-5" />
              </Button>
            </div>

            {!revealed ? (
              <div className="rounded-2xl border border-dashed border-[#d3cab9] bg-[#faf8f4] p-8 text-center space-y-4">
                <Brain className="mx-auto h-7 w-7 text-[#1f6e6c]" />
                <p className="text-sm text-[#556372]">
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
                <p className="text-base leading-relaxed text-[#142130]">
                  {currentWord.english_definition}
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1]/60 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#134a49]">
                      {dict.common.uzbek}
                    </p>
                    <p className="mt-1 text-base font-medium text-[#142130]">
                      {currentWord.uzbek_translation}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#556372]">
                      {dict.common.russian}
                    </p>
                    <p className="mt-1 text-base font-medium text-[#142130]">
                      {currentWord.russian_translation}
                    </p>
                  </div>
                </div>

                {currentWord.examples[0] && (
                  <div className="rounded-xl border border-[#e5dfd3] bg-white p-3.5 text-sm space-y-1">
                    <p className="text-[#142130]">
                      {currentWord.examples[0].english_sentence}
                    </p>
                    {currentWord.examples[0].uzbek_translation && (
                      <p className="text-xs text-[#134a49]">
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
