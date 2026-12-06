"use client";

import React, { useState } from "react";
import { useAppContext } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { guestCreateWord, guestUpdateWord } from "@/lib/auth/guest-client";
import type {
  CefrLevelCode,
  SourceDictionary,
  WordBundle,
  WordSourceType,
} from "@/types/database";

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

interface WordFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingWord?: WordBundle | null;
  dictionaries?: SourceDictionary[];
  onSaved: (word: WordBundle, isEdit: boolean) => void;
}

export function WordFormModal({
  open,
  onOpenChange,
  editingWord,
  dictionaries = [],
  onSaved,
}: WordFormModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <WordFormBody
          key={editingWord?.id ?? "new"}
          onOpenChange={onOpenChange}
          editingWord={editingWord}
          dictionaries={dictionaries}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  );
}

function WordFormBody({
  onOpenChange,
  editingWord,
  dictionaries = [],
  onSaved,
}: Omit<WordFormModalProps, "open">) {
  const { dict, profile, isGuest } = useAppContext();
  const [word, setWord] = useState(editingWord?.word ?? "");
  const lemma = editingWord?.lemma ?? word;
  const [ipa, setIpa] = useState(editingWord?.ipa ?? "");
  const [partOfSpeech, setPartOfSpeech] = useState(
    editingWord?.part_of_speech ?? "noun",
  );
  const [cefrLevel, setCefrLevel] = useState<CefrLevelCode>(
    editingWord?.cefr_level ?? profile?.default_cefr_level ?? "B1",
  );
  const [sourceType, setSourceType] = useState<WordSourceType>(
    editingWord?.source_type ?? "user",
  );
  const [unitId, setUnitId] = useState(editingWord?.unit_id ?? "");
  const [bookNumber, setBookNumber] = useState(
    editingWord?.unit?.book_number ? String(editingWord.unit.book_number) : "",
  );
  const [unitNumber, setUnitNumber] = useState(
    editingWord?.unit?.unit_number ? String(editingWord.unit.unit_number) : "",
  );
  const [englishDefinition, setEnglishDefinition] = useState(
    editingWord?.english_definition ?? "",
  );
  const [uzbekTranslation, setUzbekTranslation] = useState(
    editingWord?.uzbek_translation ?? "",
  );
  const [russianTranslation, setRussianTranslation] = useState(
    editingWord?.russian_translation ?? "",
  );
  const [exampleEn, setExampleEn] = useState(
    editingWord?.examples[0]?.english_sentence ?? "",
  );
  const [exampleUz, setExampleUz] = useState(
    editingWord?.examples[0]?.uzbek_translation ?? "",
  );
  const [exampleRu, setExampleRu] = useState(
    editingWord?.examples[0]?.russian_translation ?? "",
  );
  const [usageNotes, setUsageNotes] = useState(editingWord?.usage_notes ?? "");
  const [synonymsInput, setSynonymsInput] = useState(
    editingWord
      ? editingWord.relations
          .filter((r) => r.relation_type === "synonym")
          .map((r) => r.related_term)
          .join(", ")
      : "",
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    const examples = exampleEn.trim()
      ? [
          {
            english_sentence: exampleEn.trim(),
            uzbek_translation: exampleUz.trim(),
            russian_translation: exampleRu.trim(),
          },
          ...(editingWord?.examples.slice(1).map((ex) => ({
            english_sentence: ex.english_sentence,
            uzbek_translation: ex.uzbek_translation,
            russian_translation: ex.russian_translation,
          })) ?? []),
        ]
      : [];

    const synonyms = synonymsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((related_term) => ({ relation_type: "synonym" as const, related_term }));

    const nonSynonymRelations =
      editingWord?.relations
        .filter((r) => r.relation_type !== "synonym")
        .map((r) => ({
          relation_type: r.relation_type,
          related_term: r.related_term,
        })) ?? [];

    const body = {
      word: word.trim(),
      lemma: (lemma || word).trim(),
      ipa: ipa.trim() || null,
      part_of_speech: partOfSpeech.trim(),
      cefr_level: cefrLevel,
      source_type: sourceType,
      unit_id: unitId || null,
      book_number: bookNumber ? Number.parseInt(bookNumber, 10) : null,
      unit_number: unitNumber ? Number.parseInt(unitNumber, 10) : null,
      english_definition: englishDefinition.trim(),
      uzbek_translation: uzbekTranslation.trim(),
      russian_translation: russianTranslation.trim(),
      usage_notes: usageNotes.trim() || null,
      examples,
      relations: [...synonyms, ...nonSynonymRelations],
    };

    try {
      if (isGuest) {
        const saved = editingWord
          ? await guestUpdateWord(
              editingWord.id,
              {
                word: body.word,
                lemma: body.lemma,
                ipa: body.ipa,
                part_of_speech: body.part_of_speech,
                cefr_level: body.cefr_level,
                source_type: body.source_type,
                unit_id: body.unit_id,
                english_definition: body.english_definition,
                uzbek_translation: body.uzbek_translation,
                russian_translation: body.russian_translation,
                usage_notes: body.usage_notes,
                examples: body.examples,
              },
              profile,
            )
          : await guestCreateWord(
              {
                word: body.word,
                lemma: body.lemma,
                ipa: body.ipa,
                part_of_speech: body.part_of_speech,
                cefr_level: body.cefr_level,
                source_type: body.source_type,
                unit_id: body.unit_id,
                english_definition: body.english_definition,
                uzbek_translation: body.uzbek_translation,
                russian_translation: body.russian_translation,
                usage_notes: body.usage_notes,
                examples: body.examples,
              },
              profile,
            );

        if (!saved) {
          setErrorMsg("Could not update vocabulary entry.");
          return;
        }
        onSaved(saved, Boolean(editingWord));
        onOpenChange(false);
        return;
      }

      const endpoint = editingWord
        ? `/api/vocabulary/${editingWord.id}`
        : "/api/vocabulary";
      const method = editingWord ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await res.json()) as { word?: WordBundle; error?: string };
      if (!res.ok || !payload.word) {
        setErrorMsg(payload.error || "Could not save vocabulary entry.");
        return;
      }

      onSaved(payload.word, Boolean(editingWord));
      onOpenChange(false);
    } catch {
      setErrorMsg("Network error while saving entry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {editingWord ? dict.common.edit : dict.vocabulary.addManual}
          </DialogTitle>
          <DialogDescription>
            Add a single word or multi-word phrase with Uzbek and Russian meanings.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Word or phrase *
              </label>
              <Input
                required
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder="e.g. take into account"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                IPA pronunciation
              </label>
              <Input
                value={ipa}
                onChange={(e) => setIpa(e.target.value)}
                placeholder="/rɪˈzɪl.jənt/"
                className="font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">POS</label>
              <Input
                required
                value={partOfSpeech}
                onChange={(e) => setPartOfSpeech(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">CEFR</label>
              <Select
                value={cefrLevel}
                onChange={(e) => setCefrLevel(e.target.value as CefrLevelCode)}
              >
                {CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1 col-span-2">
              <label className="text-xs font-medium text-[#556372]">Source</label>
              <Select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as WordSourceType)}
              >
                <option value="user">{dict.vocabulary.sources.user}</option>
                <option value="cefr">{dict.vocabulary.sources.cefr}</option>
                <option value="essential_4000">{dict.vocabulary.sources.essential_4000}</option>
                <option value="gemini">{dict.vocabulary.sources.gemini}</option>
              </Select>
            </div>
          </div>

          {dictionaries.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Source dictionary (optional)
              </label>
              <Select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
              >
                <option value="">— None / Use book & unit below —</option>
                {dictionaries.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.word_count})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Book # (optional)
              </label>
              <Input
                type="number"
                min={1}
                max={12}
                value={bookNumber}
                onChange={(e) => setBookNumber(e.target.value)}
                placeholder="1-6"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Unit # (optional)
              </label>
              <Input
                type="number"
                min={1}
                max={100}
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="1-30"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#556372]">
              English definition *
            </label>
            <Textarea
              required
              value={englishDefinition}
              onChange={(e) => setEnglishDefinition(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                {dict.common.uzbek} *
              </label>
              <Input
                required
                value={uzbekTranslation}
                onChange={(e) => setUzbekTranslation(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                {dict.common.russian} *
              </label>
              <Input
                required
                value={russianTranslation}
                onChange={(e) => setRussianTranslation(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#556372]">
              Example sentence (English)
            </label>
            <Input
              value={exampleEn}
              onChange={(e) => setExampleEn(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Example (Uzbek)
              </label>
              <Input
                value={exampleUz}
                onChange={(e) => setExampleUz(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Example (Russian)
              </label>
              <Input
                value={exampleRu}
                onChange={(e) => setExampleRu(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Synonyms (comma-separated)
              </label>
              <Input
                value={synonymsInput}
                onChange={(e) => setSynonymsInput(e.target.value)}
                placeholder="steady, reliable"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Usage notes
              </label>
              <Input
                value={usageNotes}
                onChange={(e) => setUsageNotes(e.target.value)}
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-3 text-xs text-[#8f2e29]">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? dict.common.loading : dict.common.save}
            </Button>
          </div>
        </form>
      </DialogContent>
  );
}
