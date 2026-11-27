"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CloudOff,
  Loader2,
  Sparkles,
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
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  getOfflineAiDrafts,
  removeOfflineAiDraft,
  saveOfflineAiDraft,
  type AiDraftItem,
} from "@/lib/offline/db";
import type { GeminiWordAnalysis } from "@/lib/validation/schemas";
import type { CefrLevelCode, WordBundle } from "@/types/database";

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export function AiWordAnalyzer({
  onWordSaved,
}: {
  onWordSaved: (word: WordBundle) => void;
}) {
  const { dict, isOnline } = useAppContext();
  const [term, setTerm] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<AiDraftItem[]>([]);
  const [preview, setPreview] = useState<GeminiWordAnalysis | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [duplicateWordId, setDuplicateWordId] = useState<string | null>(null);

  useEffect(() => {
    void getOfflineAiDrafts().then(setDrafts);
  }, []);

  function speakTerm(text: string) {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      window.speechSynthesis.speak(utterance);
    }
  }

  async function handleAnalyze(e?: React.FormEvent, overrideTerm?: string) {
    if (e) e.preventDefault();
    const targetTerm = (overrideTerm ?? term).trim();
    if (!targetTerm) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isOnline) {
      await saveOfflineAiDraft(targetTerm);
      setDrafts(await getOfflineAiDrafts());
      setErrorMsg(dict.status.offlineAiNotice);
      return;
    }

    setAnalyzing(true);
    setPreview(null);
    setDuplicateWordId(null);

    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: targetTerm }),
      });

      const payload = (await res.json()) as {
        analysis?: GeminiWordAnalysis;
        model?: string;
        duplicateWordId?: string | null;
        error?: string;
      };

      if (!res.ok || !payload.analysis) {
        setErrorMsg(payload.error || "AI analysis failed.");
        return;
      }

      setPreview(payload.analysis);
      setModelUsed(payload.model ?? null);
      setDuplicateWordId(payload.duplicateWordId ?? null);

      await removeOfflineAiDraft(targetTerm.toLowerCase());
      setDrafts(await getOfflineAiDrafts());
    } catch {
      await saveOfflineAiDraft(targetTerm);
      setDrafts(await getOfflineAiDrafts());
      setErrorMsg("Network error. Your word has been saved in local drafts.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleApproveAndSave() {
    if (!preview) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: preview.originalWord,
          lemma: preview.lemma,
          ipa: preview.ipa,
          part_of_speech: preview.partOfSpeech,
          cefr_level: preview.cefrLevel,
          cefr_confidence: preview.cefrConfidence,
          source_type: "gemini",
          english_definition: preview.englishDefinition,
          uzbek_translation: preview.uzbekTranslation,
          russian_translation: preview.russianTranslation,
          usage_notes: preview.usageNotes,
          common_mistakes: preview.commonMistakes,
          difficulty_explanation: preview.difficultyExplanation,
          ai_metadata: {
            senses: preview.additionalSenses,
            cefrConfidenceReason: preview.cefrConfidenceReason,
            model: modelUsed ?? undefined,
            analyzedAt: new Date().toISOString(),
          },
          examples: preview.examples.map((ex) => ({
            english_sentence: ex.englishSentence,
            uzbek_translation: ex.uzbekTranslation,
            russian_translation: ex.russianTranslation,
          })),
          relations: [
            ...preview.wordFamily.map((t) => ({
              relation_type: "word_family" as const,
              related_term: t,
            })),
            ...preview.synonyms.map((t) => ({
              relation_type: "synonym" as const,
              related_term: t,
            })),
            ...preview.antonyms.map((t) => ({
              relation_type: "antonym" as const,
              related_term: t,
            })),
            ...preview.commonCollocations.map((t) => ({
              relation_type: "collocation" as const,
              related_term: t,
            })),
            ...preview.relatedVocabulary.map((t) => ({
              relation_type: "related" as const,
              related_term: t,
            })),
          ],
        }),
      });

      const payload = (await res.json()) as {
        word?: WordBundle;
        duplicate?: boolean;
        existingWordId?: string | null;
        error?: string;
      };

      if (!res.ok || !payload.word) {
        if (payload.duplicate && payload.existingWordId) {
          setDuplicateWordId(payload.existingWordId);
        }
        setErrorMsg(payload.error || "Could not save analyzed word.");
        return;
      }

      onWordSaved(payload.word);
      setSuccessMsg(`"${payload.word.word}" saved to your vocabulary!`);
      setPreview(null);
      setTerm("");
    } catch {
      setErrorMsg("Failed to save word to server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#1f6e6c]" />
            <span>{dict.analyzer.title}</span>
          </CardTitle>
          <CardDescription>{dict.analyzer.subtitle}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!isOnline && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#ebd4b0] bg-[#fbf2e3] p-3 text-xs text-[#8a5415]">
              <CloudOff className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{dict.status.offlineAiNotice}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleAnalyze(e)} className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder={dict.analyzer.inputPlaceholder}
                aria-label={dict.analyzer.inputLabel}
              />
            </div>
            <Button
              type="submit"
              variant="accent"
              disabled={analyzing || !term.trim()}
              className="sm:w-auto"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{dict.analyzer.analyzing}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>{dict.analyzer.analyzeBtn}</span>
                </>
              )}
            </Button>
          </form>

          {drafts.length > 0 && (
            <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3 space-y-2">
              <p className="text-xs font-medium text-[#556372]">
                Saved offline entries ready to analyze:
              </p>
              <div className="flex flex-wrap gap-2">
                {drafts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setTerm(d.term);
                      if (isOnline) void handleAnalyze(undefined, d.term);
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#d3cab9] bg-white px-3 py-1 text-xs font-medium text-[#142130] hover:bg-[#e6f2f1] cursor-pointer"
                  >
                    <span>{d.term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-3 text-xs text-[#8f2e29]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {duplicateWordId && (
                  <Link
                    href={`/vocabulary/${duplicateWordId}`}
                    className="inline-block font-semibold underline"
                  >
                    View existing entry →
                  </Link>
                )}
              </div>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[#bfe2cd] bg-[#e8f5ed] p-3 text-xs font-medium text-[#1e5c39]">
              <Check className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preview & Approval Screen (Mandatory human-in-the-loop before saving) */}
      {preview && (
        <Card className="border-[#1f6e6c]/40">
          <CardHeader className="border-b border-[#efeae0] bg-[#f7faf9] rounded-t-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge variant="teal">{dict.analyzer.previewTitle}</Badge>
                <p className="mt-1.5 text-xs text-[#556372]">
                  {dict.analyzer.previewNotice}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <CefrBadge level={preview.cefrLevel} />
                <Badge variant="neutral" className="font-mono">
                  {dict.analyzer.confidence}: {Math.round(preview.cefrConfidence * 100)}%
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-5">
            {duplicateWordId && (
              <div className="rounded-xl border border-[#ebd4b0] bg-[#fbf2e3] p-3 text-xs text-[#8a5415] flex items-center justify-between gap-2">
                <span>{dict.vocabulary.duplicateFound}</span>
                <Link
                  href={`/vocabulary/${duplicateWordId}`}
                  className="font-semibold underline"
                >
                  Open existing →
                </Link>
              </div>
            )}

            {/* Editable Core Header */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#556372]">Word / Phrase</label>
                <div className="flex gap-1.5">
                  <Input
                    value={preview.originalWord}
                    onChange={(e) =>
                      setPreview({ ...preview, originalWord: e.target.value })
                    }
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Listen pronunciation"
                    onClick={() => speakTerm(preview.originalWord)}
                  >
                    <Volume2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#556372]">Lemma</label>
                <Input
                  value={preview.lemma}
                  onChange={(e) => setPreview({ ...preview, lemma: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#556372]">IPA</label>
                <Input
                  value={preview.ipa}
                  onChange={(e) => setPreview({ ...preview, ipa: e.target.value })}
                  className="font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#556372]">POS</label>
                  <Input
                    value={preview.partOfSpeech}
                    onChange={(e) =>
                      setPreview({ ...preview, partOfSpeech: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#556372]">CEFR</label>
                  <Select
                    value={preview.cefrLevel}
                    onChange={(e) =>
                      setPreview({
                        ...preview,
                        cefrLevel: e.target.value as CefrLevelCode,
                      })
                    }
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            {/* Definitions & Translations */}
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1 md:col-span-3">
                <label className="text-xs font-medium text-[#556372]">
                  English Definition
                </label>
                <Textarea
                  value={preview.englishDefinition}
                  onChange={(e) =>
                    setPreview({ ...preview, englishDefinition: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#556372]">
                  {dict.common.uzbek}
                </label>
                <Input
                  value={preview.uzbekTranslation}
                  onChange={(e) =>
                    setPreview({ ...preview, uzbekTranslation: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-medium text-[#556372]">
                  {dict.common.russian}
                </label>
                <Input
                  value={preview.russianTranslation}
                  onChange={(e) =>
                    setPreview({ ...preview, russianTranslation: e.target.value })
                  }
                />
              </div>
            </div>

            {/* 3 Bilingual/Trilingual Example Sentences */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#556372]">
                {dict.analyzer.examples}
              </h4>
              <div className="space-y-2.5">
                {preview.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3.5 text-sm space-y-1"
                  >
                    <p className="font-medium text-[#142130]">
                      {idx + 1}. {ex.englishSentence}
                    </p>
                    <p className="text-xs text-[#134a49]">UZ: {ex.uzbekTranslation}</p>
                    <p className="text-xs text-[#556372]">RU: {ex.russianTranslation}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Lexical Relations */}
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { label: dict.analyzer.wordFamily, items: preview.wordFamily },
                { label: dict.analyzer.synonyms, items: preview.synonyms },
                { label: dict.analyzer.antonyms, items: preview.antonyms },
                { label: dict.analyzer.collocations, items: preview.commonCollocations },
                { label: dict.analyzer.related, items: preview.relatedVocabulary },
              ].map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="text-xs font-medium text-[#556372]">{group.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.length === 0 ? (
                      <span className="text-xs text-[#7c8794]">—</span>
                    ) : (
                      group.items.map((item) => (
                        <Badge key={item} variant="neutral">
                          {item}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Usage Notes, Common Mistakes, Difficulty & Confidence */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#142130]">
                  {dict.analyzer.commonMistakes}
                </p>
                <p className="text-xs leading-relaxed text-[#556372]">
                  {preview.commonMistakes}
                </p>
                <p className="text-xs leading-relaxed text-[#556372] pt-1">
                  {preview.usageNotes}
                </p>
              </div>
              <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#142130]">
                  {dict.analyzer.difficultyNote}
                </p>
                <p className="text-xs leading-relaxed text-[#556372]">
                  {preview.difficultyExplanation}
                </p>
                <p className="text-[11px] text-[#134a49] pt-1">
                  CEFR calibration: {preview.cefrConfidenceReason}
                </p>
              </div>
            </div>

            {/* Additional Senses */}
            {preview.additionalSenses.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#556372]">
                  {dict.analyzer.additionalSenses}
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {preview.additionalSenses.map((sense, i) => (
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

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#efeae0] pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPreview(null)}
              >
                {dict.common.cancel}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={saving}
                onClick={() => void handleApproveAndSave()}
              >
                <Check className="h-4 w-4" />
                <span>
                  {saving ? dict.common.loading : dict.common.approveAndSave}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
