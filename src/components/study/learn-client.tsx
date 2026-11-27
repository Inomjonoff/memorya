"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  GraduationCap,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import {
  cacheWordsOffline,
  enqueueOfflineMutation,
  getCachedWords,
  upsertCachedWord,
} from "@/lib/offline/db";
import { scheduleWordReview } from "@/lib/srs/fsrs";
import { createUuid } from "@/lib/utils";
import type { CefrLevelCode, StudySession, WordBundle } from "@/types/database";

export function LearnClient({
  initialWords,
  initialSessions,
  dailyTarget,
  todayNewWords,
}: {
  initialWords: WordBundle[];
  initialSessions: StudySession[];
  dailyTarget: number;
  todayNewWords: number;
}) {
  const { dict, isOnline, triggerSync } = useAppContext();
  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [batchSize, setBatchSize] = useState<number>(Math.min(15, dailyTarget));
  const [cefrFilter, setCefrFilter] = useState<CefrLevelCode | "all">("all");
  const [sessionId, setSessionId] = useState<string>(createUuid());
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [recallGuess, setRecallGuess] = useState("");
  const [completedInSession, setCompletedInSession] = useState(0);
  const [correctInSession, setCorrectInSession] = useState(0);
  const [pausedSession, setPausedSession] = useState<StudySession | null>(
    initialSessions.find((s) => s.status === "paused" || s.status === "in_progress") ?? null,
  );
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);

  useEffect(() => {
    if (initialWords.length > 0) {
      void cacheWordsOffline(initialWords);
    } else if (!isOnline) {
      void getCachedWords().then((cached) => {
        if (cached.length > 0) setWords(cached);
      });
    }
  }, [initialWords, isOnline]);

  const unstudiedPool = useMemo(() => {
    return words.filter((w) => {
      const status = w.progress?.status ?? "new";
      if (status !== "new") return false;
      if (cefrFilter !== "all" && w.cefr_level !== cefrFilter) return false;
      return true;
    });
  }, [words, cefrFilter]);

  const currentWord = useMemo(() => {
    const id = queueIds[index];
    return words.find((w) => w.id === id) ?? null;
  }, [queueIds, index, words]);

  function speak(text: string) {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      window.speechSynthesis.speak(u);
    }
  }

  function startNewSession() {
    const chosen = unstudiedPool.slice(0, batchSize).map((w) => w.id);
    if (chosen.length === 0) return;
    const newId = createUuid();
    setSessionId(newId);
    setQueueIds(chosen);
    setIndex(0);
    setCompletedInSession(0);
    setCorrectInSession(0);
    setRevealed(false);
    setRecallGuess("");
    setSessionDone(false);
    setSessionActive(true);
  }

  function resumePausedSession() {
    if (!pausedSession) return;
    setSessionId(pausedSession.client_session_id);
    setQueueIds(pausedSession.word_ids);
    setIndex(Math.min(pausedSession.current_index, Math.max(0, pausedSession.word_ids.length - 1)));
    setCompletedInSession(pausedSession.completed_count);
    setCorrectInSession(pausedSession.correct_count);
    setRevealed(false);
    setRecallGuess("");
    setSessionDone(false);
    setSessionActive(true);
    setPausedSession(null);
  }

  async function persistSessionCheckpoint(
    status: "in_progress" | "paused" | "completed",
    nextIndex: number,
    nextCompleted: number,
    nextCorrect: number,
  ) {
    const payload = {
      clientSessionId: sessionId,
      sessionType: "learn" as const,
      cefrFilter: cefrFilter === "all" ? null : cefrFilter,
      targetCount: queueIds.length || batchSize,
      completedCount: nextCompleted,
      correctCount: nextCorrect,
      incorrectCount: Math.max(0, nextCompleted - nextCorrect),
      status,
      wordIds: queueIds,
      currentIndex: nextIndex,
    };

    if (isOnline) {
      try {
        await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        return;
      } catch {
        // Fallback to offline queue
      }
    }

    await enqueueOfflineMutation({
      clientEventId: createUuid(),
      kind: "session",
      createdAt: new Date().toISOString(),
      attempts: 0,
      payload,
    });
  }

  async function handlePause() {
    await persistSessionCheckpoint("paused", index, completedInSession, correctInSession);
    setSessionActive(false);
    setPausedSession({
      id: sessionId,
      user_id: "",
      client_session_id: sessionId,
      session_type: "learn",
      cefr_filter: cefrFilter === "all" ? null : cefrFilter,
      target_count: queueIds.length,
      completed_count: completedInSession,
      correct_count: correctInSession,
      incorrect_count: completedInSession - correctInSession,
      status: "paused",
      word_ids: queueIds,
      current_index: index,
      started_at: new Date().toISOString(),
      ended_at: null,
      updated_at: new Date().toISOString(),
    });
  }

  async function handleWordDecision(known: boolean) {
    if (!currentWord) return;
    const rating = known ? 3 : 2;
    const clientEventId = createUuid();
    const now = new Date();

    // Optimistic FSRS state locally so offline IndexedDB stays accurate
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

    setWords((prev) => prev.map((w) => (w.id === currentWord.id ? updatedBundle : w)));
    await upsertCachedWord(updatedBundle);

    const reviewPayload = {
      wordId: currentWord.id,
      rating: rating as 2 | 3,
      mode: "learn" as const,
      clientEventId,
      reviewedAt: now.toISOString(),
      studyMinutesDelta: 0,
    };

    let sentOnline = false;
    if (isOnline) {
      try {
        const res = await fetch("/api/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reviewPayload),
        });
        if (res.ok) sentOnline = true;
      } catch {
        sentOnline = false;
      }
    }

    if (!sentOnline) {
      await enqueueOfflineMutation({
        clientEventId,
        kind: "review",
        createdAt: now.toISOString(),
        attempts: 0,
        payload: reviewPayload,
      });
      if (isOnline) void triggerSync();
    }

    const nextCompleted = completedInSession + 1;
    const nextCorrect = correctInSession + (known ? 1 : 0);
    const nextIdx = index + 1;

    setCompletedInSession(nextCompleted);
    setCorrectInSession(nextCorrect);
    setRevealed(false);
    setRecallGuess("");

    if (nextIdx >= queueIds.length) {
      await persistSessionCheckpoint("completed", nextIdx, nextCompleted, nextCorrect);
      setSessionActive(false);
      setSessionDone(true);
    } else {
      setIndex(nextIdx);
      await persistSessionCheckpoint("in_progress", nextIdx, nextCompleted, nextCorrect);
    }
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-[#142130]">
          {dict.learn.title}
        </h1>
        <p className="mt-1 text-sm text-[#556372]">
          {dict.learn.subtitle} · Daily goal: {todayNewWords}/{dailyTarget}
        </p>
      </div>

      {/* Resume Paused Session Banner */}
      {!sessionActive && pausedSession && pausedSession.word_ids.length > pausedSession.current_index && (
        <Card className="border-[#1f6e6c]/40 bg-[#e6f2f1]/50">
          <CardContent className="p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-[#142130]">
                {dict.learn.resumeSession}
              </p>
              <p className="text-xs text-[#134a49]">
                {pausedSession.current_index} / {pausedSession.word_ids.length} completed
              </p>
            </div>
            <Button type="button" variant="accent" onClick={resumePausedSession}>
              <Play className="h-4 w-4" />
              <span>{dict.learn.resumeSession}</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Session Setup Card */}
      {!sessionActive && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-[#1f6e6c]" />
              <span>{unstudiedPool.length} new words ready</span>
            </CardTitle>
            <CardDescription>
              Pick a comfortable chunk size. You can pause and resume at any time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sessionDone && (
              <div className="rounded-xl border border-[#bfe2cd] bg-[#e8f5ed] p-4 text-sm text-[#1e5c39] flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>
                  {dict.learn.sessionComplete} ({completedInSession} studied ·{" "}
                  {correctInSession} marked known)
                </span>
              </div>
            )}

            {unstudiedPool.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#e5dfd3] p-6 text-center space-y-3">
                <p className="text-sm text-[#556372]">{dict.learn.noNewWords}</p>
                <Button asChild variant="accent">
                  <Link href="/vocabulary?tab=analyze">{dict.vocabulary.analyzeAi}</Link>
                </Button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#556372]">
                    Session batch size
                  </label>
                  <Select
                    value={String(batchSize)}
                    onChange={(e) => setBatchSize(Number(e.target.value))}
                  >
                    <option value="10">10 words (Quick)</option>
                    <option value="15">15 words (Focused)</option>
                    <option value="25">25 words (Standard)</option>
                    <option value="50">50 words (Full daily target)</option>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#556372]">
                    {dict.vocabulary.filterLevel}
                  </label>
                  <Select
                    value={cefrFilter}
                    onChange={(e) =>
                      setCefrFilter(e.target.value as CefrLevelCode | "all")
                    }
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

                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full"
                    onClick={startNewSession}
                  >
                    <Play className="h-4 w-4" />
                    <span>{dict.dashboard.startLearning}</span>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Active Study Card */}
      {sessionActive && currentWord && (
        <Card>
          <CardContent className="p-5 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#556372]">
              <span className="font-mono font-medium">
                {index + 1} / {queueIds.length}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handlePause()}
              >
                <Pause className="h-3.5 w-3.5" />
                <span>{dict.learn.pauseSession}</span>
              </Button>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f2efe8]">
              <div
                className="h-full rounded-full bg-[#1f6e6c] transition-all"
                style={{
                  width: `${Math.round(((index + 1) / queueIds.length) * 100)}%`,
                }}
              />
            </div>

            <div className="flex items-start justify-between gap-3 pt-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CefrBadge level={currentWord.cefr_level} />
                  <Badge variant="neutral">{currentWord.part_of_speech}</Badge>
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
                aria-label="Listen"
                onClick={() => speak(currentWord.word)}
              >
                <Volume2 className="h-5 w-5" />
              </Button>
            </div>

            <p className="text-base leading-relaxed text-[#142130]">
              {currentWord.english_definition}
            </p>

            {/* Recall Prompt before reveal */}
            {!revealed ? (
              <div className="space-y-3 rounded-2xl border border-[#e5dfd3] bg-[#faf8f4] p-4">
                <label className="block text-xs font-medium text-[#556372]">
                  {dict.learn.practiceRecall}
                </label>
                <input
                  type="text"
                  value={recallGuess}
                  onChange={(e) => setRecallGuess(e.target.value)}
                  placeholder="Optional: type your recall in Uzbek or Russian..."
                  className="w-full min-h-11 rounded-xl border border-[#d3cab9] bg-white px-3.5 text-sm focus:outline-none focus:border-[#1f6e6c]"
                />
                <Button
                  type="button"
                  variant="accent"
                  className="w-full"
                  onClick={() => setRevealed(true)}
                >
                  <Eye className="h-4 w-4" />
                  <span>{dict.learn.revealTranslation}</span>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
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

                {currentWord.examples.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#556372]">
                      {dict.analyzer.examples}
                    </p>
                    {currentWord.examples.slice(0, 2).map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-xl border border-[#e5dfd3] bg-white p-3 text-sm space-y-1"
                      >
                        <p className="text-[#142130]">{ex.english_sentence}</p>
                        {ex.uzbek_translation && (
                          <p className="text-xs text-[#134a49]">
                            {ex.uzbek_translation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <Button
                    type="button"
                    variant="warm"
                    size="lg"
                    onClick={() => void handleWordDecision(false)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{dict.learn.stillLearning}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="accent"
                    size="lg"
                    onClick={() => void handleWordDecision(true)}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{dict.learn.iKnowThis}</span>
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
