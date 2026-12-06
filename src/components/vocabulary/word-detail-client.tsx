"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Edit3, Trash2 } from "lucide-react";
import { PronunciationControls, SpeakButton } from "@/components/ui/speak-button";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WordFormModal } from "@/components/vocabulary/word-form-modal";
import { guestDeleteWord } from "@/lib/auth/guest-client";
import {
  deleteCachedWord,
  getCachedWords,
  upsertCachedWord,
} from "@/lib/offline/db";
import { formatIntervalDays, formatShortDate } from "@/lib/utils";
import type { ReviewLog, WordBundle } from "@/types/database";

export function WordDetailClient({
  initialWord,
  reviewHistory,
}: {
  initialWord: WordBundle | null;
  reviewHistory: ReviewLog[];
}) {
  const params = useParams<{ id?: string }>();
  const routeId = typeof params?.id === "string" ? params.id : initialWord?.id ?? "";
  const router = useRouter();
  const { dict, isOnline, isGuest, profile } = useAppContext();
  const [word, setWord] = useState<WordBundle | null>(initialWord);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isOnline || isGuest || !initialWord || routeId !== initialWord.id) {
      void getCachedWords().then((cached) => {
        if (!active) return;
        const found = cached.find((item) => item.id === routeId);
        if (found) setWord(found);
      });
    }
    return () => {
      active = false;
    };
  }, [initialWord, isOnline, isGuest, routeId]);

  async function handleDelete() {
    if (!word) return;
    setDeleting(true);
    try {
      if (isGuest) {
        await guestDeleteWord(word.id, profile);
        router.push("/vocabulary");
        router.refresh();
        return;
      }
      const res = await fetch(`/api/vocabulary/${word.id}`, { method: "DELETE" });
      if (res.ok) {
        await deleteCachedWord(word.id);
        router.push("/vocabulary");
        router.refresh();
      }
    } finally {
      setDeleting(false);
    }
  }

  if (!word) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-4">
          <p className="text-sm text-[#556372]">{dict.common.empty}</p>
          <Button asChild variant="outline">
            <Link href="/vocabulary">{dict.common.back}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const relationsByType = {
    word_family: word.relations.filter((r) => r.relation_type === "word_family"),
    synonym: word.relations.filter((r) => r.relation_type === "synonym"),
    antonym: word.relations.filter((r) => r.relation_type === "antonym"),
    collocation: word.relations.filter((r) => r.relation_type === "collocation"),
    related: word.relations.filter((r) => r.relation_type === "related"),
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/vocabulary">
            <ArrowLeft className="h-4 w-4" />
            <span>{dict.common.back}</span>
          </Link>
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!isOnline && !isGuest}
            onClick={() => setEditOpen(true)}
          >
            <Edit3 className="h-4 w-4" />
            <span>{dict.common.edit}</span>
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={!isOnline && !isGuest}
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            <span>{dict.common.delete}</span>
          </Button>
        </div>
      </div>

      {/* Main Lexicon Folio Card */}
      <Card>
        <CardContent className="p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efeae0] pb-5">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#142130]">
                  {word.word}
                </h1>
                <CefrBadge level={word.cefr_level} />
                <Badge variant="neutral">{word.part_of_speech}</Badge>
                {word.cefr_confidence != null && (
                  <Badge variant="teal" className="font-mono">
                    {Math.round(word.cefr_confidence * 100)}% conf
                  </Badge>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-[#556372]">
                {word.ipa && <span className="font-mono">{word.ipa}</span>}
                <span>Lemma: {word.lemma}</span>
                <span>Source: {dict.vocabulary.sources[word.source_type]}</span>
                {word.unit && (
                  <span>
                    {word.unit.book_number ? `Book ${word.unit.book_number}` : ""}{" "}
                    {word.unit.unit_number ? `Unit ${word.unit.unit_number}` : ""}
                  </span>
                )}
              </div>
            </div>

            <PronunciationControls text={word.word} />
          </div>

          <div className="space-y-3">
            <p className="text-base leading-relaxed text-[#142130]">
              {word.english_definition}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1]/55 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#134a49]">
                  {dict.common.uzbek}
                </p>
                <p className="mt-1 text-base font-medium text-[#142130]">
                  {word.uzbek_translation}
                </p>
              </div>
              <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#556372]">
                  {dict.common.russian}
                </p>
                <p className="mt-1 text-base font-medium text-[#142130]">
                  {word.russian_translation}
                </p>
              </div>
            </div>
          </div>

          {/* Examples */}
          {word.examples.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#556372]">
                {dict.analyzer.examples}
              </h2>
              <div className="space-y-2.5">
                {word.examples.map((ex, i) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3.5 text-sm space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-[#142130]">
                        {i + 1}. {ex.english_sentence}
                      </p>
                      <SpeakButton
                        text={ex.english_sentence}
                        variant="ghost"
                        compact
                        ariaLabel={`Pronounce example ${i + 1}`}
                      />
                    </div>
                    {ex.uzbek_translation && (
                      <p className="text-xs text-[#134a49]">UZ: {ex.uzbek_translation}</p>
                    )}
                    {ex.russian_translation && (
                      <p className="text-xs text-[#556372]">RU: {ex.russian_translation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Relations */}
          <div className="grid gap-4 sm:grid-cols-2 pt-2">
            {(
              [
                [dict.analyzer.wordFamily, relationsByType.word_family],
                [dict.analyzer.synonyms, relationsByType.synonym],
                [dict.analyzer.antonyms, relationsByType.antonym],
                [dict.analyzer.collocations, relationsByType.collocation],
                [dict.analyzer.related, relationsByType.related],
              ] as const
            ).map(([label, list]) =>
              list.length > 0 ? (
                <div key={label} className="space-y-1.5">
                  <p className="text-xs font-medium text-[#556372]">{label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {list.map((rel) => (
                      <Badge key={rel.id} variant="neutral">
                        {rel.related_term}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null,
            )}
          </div>

          {/* Notes & Additional Senses */}
          {(word.usage_notes || word.common_mistakes || word.difficulty_explanation) && (
            <div className="grid gap-3 md:grid-cols-2 pt-2">
              {(word.usage_notes || word.common_mistakes) && (
                <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-[#142130]">
                    {dict.analyzer.commonMistakes}
                  </p>
                  {word.common_mistakes && (
                    <p className="text-[#556372] leading-relaxed">
                      {word.common_mistakes}
                    </p>
                  )}
                  {word.usage_notes && (
                    <p className="text-[#556372] leading-relaxed">
                      {word.usage_notes}
                    </p>
                  )}
                </div>
              )}
              {word.difficulty_explanation && (
                <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-[#142130]">
                    {dict.analyzer.difficultyNote}
                  </p>
                  <p className="text-[#556372] leading-relaxed">
                    {word.difficulty_explanation}
                  </p>
                </div>
              )}
            </div>
          )}

          {word.ai_metadata?.senses && word.ai_metadata.senses.length > 0 && (
            <div className="space-y-2 pt-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#556372]">
                {dict.analyzer.additionalSenses}
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {word.ai_metadata.senses.map((sense, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[#e5dfd3] bg-white p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral">{sense.partOfSpeech}</Badge>
                      <CefrBadge level={sense.cefrLevel} />
                    </div>
                    <p className="font-medium text-[#142130]">
                      {sense.englishDefinition}
                    </p>
                    <p className="text-[#134a49]">UZ: {sense.uzbekTranslation}</p>
                    <p className="text-[#556372]">RU: {sense.russianTranslation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* FSRS Memory State & Review Logs */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">FSRS Spaced Repetition State</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#faf8f4] p-3">
              <p className="text-[#556372]">Status</p>
              <p className="mt-0.5 font-semibold text-[#142130]">
                {dict.vocabulary.statuses[word.progress?.status ?? "new"]}
              </p>
            </div>
            <div className="rounded-xl bg-[#faf8f4] p-3">
              <p className="text-[#556372]">Next review</p>
              <p className="mt-0.5 font-mono font-semibold text-[#142130]">
                {word.progress?.next_review_at
                  ? formatShortDate(word.progress.next_review_at)
                  : "Not scheduled"}
              </p>
            </div>
            <div className="rounded-xl bg-[#faf8f4] p-3">
              <p className="text-[#556372]">Interval / Reps</p>
              <p className="mt-0.5 font-mono font-semibold text-[#142130]">
                {formatIntervalDays(word.progress?.interval_days ?? 0)} ·{" "}
                {word.progress?.reps ?? 0} reps
              </p>
            </div>
            <div className="rounded-xl bg-[#faf8f4] p-3">
              <p className="text-[#556372]">Accuracy</p>
              <p className="mt-0.5 font-mono font-semibold text-[#142130]">
                {word.progress?.correct_count ?? 0} ✓ /{" "}
                {word.progress?.incorrect_count ?? 0} ✗
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{dict.statistics.reviewHistory}</CardTitle>
          </CardHeader>
          <CardContent>
            {reviewHistory.length === 0 ? (
              <p className="text-sm text-[#7c8794]">{dict.common.empty}</p>
            ) : (
              <div className="divide-y divide-[#efeae0] text-xs">
                {reviewHistory.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between py-2"
                  >
                    <div>
                      <span className="font-medium text-[#142130]">{log.mode}</span>
                      <span className="ml-2 text-[#7c8794]">
                        {formatShortDate(log.reviewed_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#556372]">
                        {log.previous_interval}d → {log.new_interval}d
                      </span>
                      <Badge variant={log.was_correct ? "sage" : "crimson"}>
                        R{log.rating}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <WordFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        editingWord={word}
        onSaved={(updated) => {
          setWord(updated);
          void upsertCachedWord(updated);
          router.refresh();
        }}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dict.vocabulary.deleteConfirmTitle}</DialogTitle>
            <DialogDescription>{dict.vocabulary.deleteConfirmBody}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={() => void handleDelete()}
            >
              {deleting ? dict.common.loading : dict.common.delete}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
