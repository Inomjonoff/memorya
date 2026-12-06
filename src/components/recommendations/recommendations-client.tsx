"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  CloudOff,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GuestAiNotice } from "@/components/ui/guest-ai-notice";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AiRecommendation } from "@/types/database";

export function RecommendationsClient({
  initialRecommendations,
}: {
  initialRecommendations: AiRecommendation[];
}) {
  const { dict, isOnline, isGuest } = useAppContext();
  const [items, setItems] = useState<AiRecommendation[]>(initialRecommendations);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [acceptedWordBanner, setAcceptedWordBanner] = useState<{
    word: string;
    wordId: string;
  } | null>(null);

  async function handleGenerate() {
    if (!isOnline) {
      setErrorMsg(dict.status.offlineAiNotice);
      return;
    }

    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: 6 }),
      });
      const payload = (await res.json()) as {
        recommendations?: AiRecommendation[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(payload.error || "Could not generate recommendations.");
        return;
      }

      if (payload.recommendations) {
        setItems((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const rec of payload.recommendations!) {
            if (!existingIds.has(rec.id)) merged.unshift(rec);
          }
          return merged;
        });
      }
    } catch {
      setErrorMsg("Network error while fetching recommendations.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleAction(
    rec: AiRecommendation,
    action: "accept" | "reject" | "save_for_later",
  ) {
    if (!isOnline) {
      setErrorMsg("Internet connection required to update recommendations.");
      return;
    }

    setBusyId(rec.id);
    setErrorMsg(null);
    setAcceptedWordBanner(null);

    try {
      const res = await fetch(`/api/ai/recommendations/${rec.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const payload = (await res.json()) as {
        recommendation?: AiRecommendation;
        wordId?: string;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(payload.error || "Action failed.");
        return;
      }

      if (action === "accept") {
        setItems((prev) => prev.filter((item) => item.id !== rec.id));
        if (payload.wordId) {
          setAcceptedWordBanner({
            word: rec.suggested_word,
            wordId: payload.wordId,
          });
        }
      } else if (action === "reject") {
        setItems((prev) => prev.filter((item) => item.id !== rec.id));
      } else if (payload.recommendation) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === rec.id ? payload.recommendation! : item,
          ),
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#142130]">
            {dict.recommendations.title}
          </h1>
          <p className="mt-1 text-sm text-[#556372]">
            {dict.recommendations.subtitle}
          </p>
        </div>

        <Button
          type="button"
          variant="accent"
          disabled={!isOnline || isGuest || generating}
          onClick={() => void handleGenerate()}
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{dict.recommendations.generating}</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>{dict.recommendations.generate}</span>
            </>
          )}
        </Button>
      </div>

      {isGuest && <GuestAiNotice featureName="EmirAI Recommendations" />}

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-[#ebd4b0] bg-[#fbf2e3] p-3 text-xs text-[#8a5415]">
          <CloudOff className="h-4 w-4 shrink-0" />
          <span>{dict.status.offlineAiNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-3 text-xs text-[#8f2e29]">
          {errorMsg}
        </div>
      )}

      {acceptedWordBanner && (
        <div className="flex items-center justify-between rounded-xl border border-[#bfe2cd] bg-[#e8f5ed] p-3.5 text-xs text-[#1e5c39]">
          <span>
            <strong>{acceptedWordBanner.word}</strong> added to your vocabulary.
          </span>
          <Link
            href={`/vocabulary/${acceptedWordBanner.wordId}`}
            className="font-semibold underline"
          >
            View word →
          </Link>
        </div>
      )}

      {items.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{dict.common.empty}</CardTitle>
            <CardDescription>
              Tap &ldquo;{dict.recommendations.generate}&rdquo; to let EmirAI suggest
              related vocabulary tailored to your current CEFR progress.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((rec) => (
            <Card key={rec.id} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-serif text-2xl font-semibold text-[#142130]">
                        {rec.suggested_word}
                      </h3>
                      <CefrBadge level={rec.cefr_level} />
                      <Badge variant="neutral">{rec.part_of_speech}</Badge>
                    </div>
                  </div>
                  {rec.status === "saved_for_later" && (
                    <Badge variant="ochre">Saved</Badge>
                  )}
                </div>

                <p className="text-sm text-[#142130] leading-relaxed">
                  {rec.short_definition}
                </p>

                <div className="rounded-xl border border-[#efeae0] bg-[#faf8f4] p-3 text-xs space-y-1">
                  <p className="font-medium text-[#134a49]">
                    UZ: {rec.uzbek_translation}
                  </p>
                  <p className="text-[#556372]">RU: {rec.russian_translation}</p>
                </div>

                <div className="space-y-1.5 text-xs">
                  <p className="text-[#556372] leading-relaxed">{rec.reason}</p>
                  {rec.related_known_words.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-[#7c8794]">
                        {dict.recommendations.relatedTo}:
                      </span>
                      {rec.related_known_words.map((known) => (
                        <Badge key={known} variant="teal">
                          {known}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#efeae0]">
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled={busyId === rec.id || !isOnline}
                    onClick={() => void handleAction(rec, "accept")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span className="truncate">{dict.recommendations.accept}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === rec.id || !isOnline}
                    onClick={() => void handleAction(rec, "save_for_later")}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span className="truncate">{dict.recommendations.saveLater}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyId === rec.id || !isOnline}
                    onClick={() => void handleAction(rec, "reject")}
                  >
                    <X className="h-3.5 w-3.5 text-[#b4433d]" />
                    <span className="truncate">{dict.recommendations.reject}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
