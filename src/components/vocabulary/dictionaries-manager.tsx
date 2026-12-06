"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  FolderPlus,
  GraduationCap,
  Layers,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import {
  guestCreateDictionary,
  guestDeleteDictionary,
  guestDeleteWordsBySource,
} from "@/lib/auth/guest-client";
import type {
  CefrLevelCode,
  InterfaceLanguage,
  SourceDictionary,
  WordSourceType,
} from "@/types/database";

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

const COPY: Record<
  InterfaceLanguage,
  {
    title: string;
    subtitle: string;
    createPlaceholder: string;
    createBtn: string;
    allDictionaries: string;
    wordsCount: (n: number) => string;
    deleteTitle: string;
    deleteDesc: string;
    deleteDictOnlyBtn: string;
    deleteDictAndWordsBtn: string;
    sourceCleanupTitle: string;
    sourceCleanupConfirm: (sourceLabel: string, count: number) => string;
    cancel: string;
  }
> = {
  uz: {
    title: "Manba lug'atlar (Source Dictionaries)",
    subtitle:
      "Mavzu, kitob yoki film bo'yicha alohida lug'at to'plamlari yarating, filtrlang yoki keraksiz to'plamni so'zlari bilan birga o'chiring.",
    createPlaceholder: "Yangi lug'at nomi (masalan: IELTS Writing B2)",
    createBtn: "Yaratish",
    allDictionaries: "Barcha lug'atlar",
    wordsCount: (n) => `${n} ta so'z`,
    deleteTitle: "Manba lug'atni o'chirish",
    deleteDesc:
      "Ushbu lug'atni o'chirganda ichidagi so'zlar bilan nima qilishni tanlang:",
    deleteDictOnlyBtn: "Faqat guruhni o'chirish (so'zlar saqlanadi)",
    deleteDictAndWordsBtn: "Lug'at va barcha so'zlarni o'chirish",
    sourceCleanupTitle: "Manba turi bo'yicha tozalash",
    sourceCleanupConfirm: (label, count) =>
      `"${label}" manbasiga tegishli ${count} ta so'zning barchasini o'chirilsinmi?`,
    cancel: "Bekor qilish",
  },
  en: {
    title: "Source Dictionaries",
    subtitle:
      "Organize words into custom collections, filter by collection, or remove a dictionary with or without its words.",
    createPlaceholder: "New dictionary title (e.g. IELTS Writing B2)",
    createBtn: "Create",
    allDictionaries: "All dictionaries",
    wordsCount: (n) => `${n} words`,
    deleteTitle: "Delete Source Dictionary",
    deleteDesc: "Choose what should happen to the words inside this collection:",
    deleteDictOnlyBtn: "Remove dictionary only (keep words)",
    deleteDictAndWordsBtn: "Delete dictionary & all its words",
    sourceCleanupTitle: "Bulk Delete by Source Type",
    sourceCleanupConfirm: (label, count) =>
      `Delete all ${count} words from "${label}"? This cannot be undone.`,
    cancel: "Cancel",
  },
  ru: {
    title: "Источники-словари (Source Dictionaries)",
    subtitle:
      "Создавайте коллекции слов по темам или книгам, фильтруйте библиотеку и удаляйте словари со словами или без них.",
    createPlaceholder: "Название словаря (напр. IELTS Writing B2)",
    createBtn: "Создать",
    allDictionaries: "Все словари",
    wordsCount: (n) => `${n} слов`,
    deleteTitle: "Удалить словарь-источник",
    deleteDesc: "Выберите, что сделать со словами внутри этого словаря:",
    deleteDictOnlyBtn: "Удалить только группу (слова останутся)",
    deleteDictAndWordsBtn: "Удалить словарь и все его слова",
    sourceCleanupTitle: "Очистка по типу источника",
    sourceCleanupConfirm: (label, count) =>
      `Удалить все слова (${count}) из источника «${label}»? Отменить нельзя.`,
    cancel: "Отмена",
  },
};

interface SourceDictionariesManagerProps {
  dictionaries: SourceDictionary[];
  activeDictionaryId: string | "all";
  onSelectDictionary: (id: string | "all") => void;
  sourceCounts: Record<WordSourceType, number>;
  onChanged: () => void;
}

export function SourceDictionariesManager({
  dictionaries,
  activeDictionaryId,
  onSelectDictionary,
  sourceCounts,
  onChanged,
}: SourceDictionariesManagerProps) {
  const { dict, language, isOnline, isGuest, profile } = useAppContext();
  const copy = COPY[language];

  const [newTitle, setNewTitle] = useState("");
  const [newSource, setNewSource] = useState<WordSourceType>("user");
  const [newLevel, setNewLevel] = useState<CefrLevelCode | "">("");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deletingDict, setDeletingDict] = useState<SourceDictionary | null>(null);
  const [deletingSource, setDeletingSource] = useState<WordSourceType | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || (!isOnline && !isGuest)) return;
    setCreating(true);
    setErrorMsg(null);

    try {
      if (isGuest) {
        await guestCreateDictionary(
          {
            title: newTitle.trim(),
            sourceType: newSource,
            cefrLevel: newLevel || null,
          },
          profile,
        );
        setNewTitle("");
        setNewLevel("");
        onChanged();
        return;
      }

      const res = await fetch("/api/dictionaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          sourceType: newSource,
          cefrLevel: newLevel || null,
        }),
      });
      const payload = (await res.json()) as {
        dictionary?: SourceDictionary;
        error?: string;
      };
      if (!res.ok || !payload.dictionary) {
        setErrorMsg(payload.error || "Could not create dictionary.");
        return;
      }

      setNewTitle("");
      setNewLevel("");
      onChanged();
    } catch {
      setErrorMsg("Network error while creating dictionary.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteDictionary(deleteWords: boolean) {
    if (!deletingDict || (!isOnline && !isGuest)) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      if (isGuest) {
        await guestDeleteDictionary(deletingDict.id, deleteWords, profile);
        if (activeDictionaryId === deletingDict.id) {
          onSelectDictionary("all");
        }
        setDeletingDict(null);
        onChanged();
        return;
      }

      const res = await fetch(
        `/api/dictionaries/${deletingDict.id}?deleteWords=${deleteWords ? "true" : "false"}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const payload = (await res.json()) as { error?: string };
        setErrorMsg(payload.error || "Could not delete dictionary.");
        return;
      }
      if (activeDictionaryId === deletingDict.id) {
        onSelectDictionary("all");
      }
      setDeletingDict(null);
      onChanged();
    } catch {
      setErrorMsg("Network error while deleting dictionary.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSourceType() {
    if (!deletingSource || (!isOnline && !isGuest)) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      if (isGuest) {
        await guestDeleteWordsBySource(deletingSource, profile);
        setDeletingSource(null);
        onChanged();
        return;
      }

      const res = await fetch(
        `/api/dictionaries?sourceType=${encodeURIComponent(deletingSource)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const payload = (await res.json()) as { error?: string };
        setErrorMsg(payload.error || "Failed to delete words for source.");
        return;
      }
      setDeletingSource(null);
      onChanged();
    } catch {
      setErrorMsg("Network error while deleting words.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#1f6e6c]" />
              <h2 className="text-sm font-semibold text-[#142130]">
                {copy.title}
              </h2>
            </div>
            <p className="text-xs text-[#556372]">{copy.subtitle}</p>
          </div>

          {/* Create Dictionary Form */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="grid gap-2.5 sm:grid-cols-12"
          >
            <div className="sm:col-span-5">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={copy.createPlaceholder}
                minLength={2}
                maxLength={120}
              />
            </div>
            <div className="sm:col-span-3">
              <Select
                aria-label="Dictionary source"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value as WordSourceType)}
              >
                <option value="user">{dict.vocabulary.sources.user}</option>
                <option value="cefr">{dict.vocabulary.sources.cefr}</option>
                <option value="essential_4000">
                  {dict.vocabulary.sources.essential_4000}
                </option>
                <option value="gemini">{dict.vocabulary.sources.gemini}</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Select
                aria-label="Dictionary CEFR"
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value as CefrLevelCode | "")}
              >
                <option value="">CEFR</option>
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={(!isOnline && !isGuest) || creating || newTitle.trim().length < 2}
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FolderPlus className="h-4 w-4" />
                )}
                <span>{copy.createBtn}</span>
              </Button>
            </div>
          </form>

          {errorMsg && (
            <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-2.5 text-xs text-[#8f2e29]">
              {errorMsg}
            </div>
          )}

          {/* Custom / Unit Dictionaries Chips */}
          {dictionaries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectDictionary("all")}
                className={`min-h-10 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeDictionaryId === "all"
                    ? "border-[#1f6e6c] bg-[#edf6f5] text-[#134a49]"
                    : "border-[#e5dfd3] bg-white text-[#556372] hover:text-[#142130]"
                }`}
              >
                {copy.allDictionaries}
              </button>

              {dictionaries.map((d) => {
                const active = activeDictionaryId === d.id;
                return (
                  <div
                    key={d.id}
                    className={`inline-flex min-h-10 items-center rounded-xl border transition-colors ${
                      active
                        ? "border-[#1f6e6c] bg-[#edf6f5]"
                        : "border-[#e5dfd3] bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDictionary(active ? "all" : d.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#142130] cursor-pointer"
                    >
                      <span>{d.title}</span>
                      {d.cefr_level && <CefrBadge level={d.cefr_level} />}
                      <Badge variant="neutral">{d.word_count}</Badge>
                    </button>
                    {d.word_count > 0 && (
                      <Link
                        href={`/learn?dict=${encodeURIComponent(d.id)}`}
                        title="O'rganish / Study this dictionary"
                        aria-label={`Study ${d.title}`}
                        className="flex h-10 w-8 items-center justify-center border-l border-[#e5dfd3] text-[#1f6e6c] hover:bg-[#edf6f5] transition-colors"
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeletingDict(d)}
                      aria-label={`Delete ${d.title}`}
                      className="flex h-10 w-8 items-center justify-center rounded-r-xl border-l border-[#e5dfd3] text-[#7c8794] hover:bg-[#fae9e8] hover:text-[#a93832] transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Bulk Cleanup by Built-in Source Type */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#efe9de] pt-3">
            <span className="text-[11px] font-medium text-[#7c8794]">
              {copy.sourceCleanupTitle}:
            </span>
            {(["cefr", "essential_4000", "gemini", "user"] as WordSourceType[])
              .filter((st) => sourceCounts[st] > 0)
              .map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setDeletingSource(st)}
                  disabled={!isOnline && !isGuest}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#e5dfd3] bg-[#faf7f2] px-2.5 py-1 text-[11px] font-medium text-[#556372] hover:border-[#ebc2bf] hover:bg-[#fae9e8] hover:text-[#8f2e29] transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>
                    {dict.vocabulary.sources[st]} ({sourceCounts[st]})
                  </span>
                </button>
              ))}
          </div>
        </CardContent>
      </Card>

      {/* Delete Dictionary Modal (With or Without Words) */}
      <Dialog
        open={Boolean(deletingDict)}
        onOpenChange={(open) => {
          if (!open) setDeletingDict(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.deleteTitle}</DialogTitle>
            <DialogDescription>{copy.deleteDesc}</DialogDescription>
          </DialogHeader>
          {deletingDict && (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#e5dfd3] bg-[#faf7f2] p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm text-[#142130]">
                    {deletingDict.title}
                  </p>
                  <p className="text-xs text-[#556372]">
                    {dict.vocabulary.sources[deletingDict.source_type]}
                  </p>
                </div>
                <Badge variant="neutral">
                  {copy.wordsCount(deletingDict.word_count)}
                </Badge>
              </div>

              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleDeleteDictionary(false)}
                >
                  {copy.deleteDictOnlyBtn}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={busy}
                  onClick={() => void handleDeleteDictionary(true)}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    copy.deleteDictAndWordsBtn
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDeletingDict(null)}
                >
                  {copy.cancel}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Bulk Source Delete Modal */}
      <Dialog
        open={Boolean(deletingSource)}
        onOpenChange={(open) => {
          if (!open) setDeletingSource(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.sourceCleanupTitle}</DialogTitle>
            <DialogDescription>
              {deletingSource
                ? copy.sourceCleanupConfirm(
                    dict.vocabulary.sources[deletingSource],
                    sourceCounts[deletingSource],
                  )
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeletingSource(null)}
            >
              {copy.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() => void handleDeleteSourceType()}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                dict.common.delete
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
