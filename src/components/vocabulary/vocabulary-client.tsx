"use client";

import { SpeakButton } from "@/components/ui/speak-button";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Edit3,
  FileSpreadsheet,
  FolderKanban,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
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
import { AiWordAnalyzer } from "@/components/vocabulary/ai-word-analyzer";
import { CsvImportPanel } from "@/components/vocabulary/csv-import-panel";
import { SourceDictionariesManager } from "@/components/vocabulary/dictionaries-manager";
import { ReferenceTablesPanel } from "@/components/vocabulary/reference-tables-panel";
import { WordFormModal } from "@/components/vocabulary/word-form-modal";
import { guestDeleteWord } from "@/lib/auth/guest-client";
import {
  cacheDictionariesOffline,
  cacheWordsOffline,
  deleteCachedWord,
  getCachedDictionaries,
  getCachedWords,
  upsertCachedWord,
} from "@/lib/offline/db";
import {
  resolveClientDictionaries,
  resolveClientWords,
} from "@/lib/offline/hydration";
import type {
  CefrLevelCode,
  LearningStatus,
  SourceDictionary,
  WordBundle,
  WordSourceType,
} from "@/types/database";

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export function VocabularyClient({
  initialWords,
  initialDictionaries = [],
}: {
  initialWords: WordBundle[];
  initialDictionaries?: SourceDictionary[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dict, language, isOnline, isGuest, profile } = useAppContext();

  const tabParam = searchParams.get("tab");
  const activeTab: "library" | "tables" | "analyze" | "import" =
    tabParam === "tables"
      ? "tables"
      : tabParam === "analyze"
        ? "analyze"
        : tabParam === "import"
          ? "import"
          : "library";

  const [words, setWords] = useState<WordBundle[]>(initialWords);
  const [dictionaries, setDictionaries] =
    useState<SourceDictionary[]>(initialDictionaries);
  const [showDictionaries, setShowDictionaries] = useState(
    initialDictionaries.length > 0,
  );
  const [search, setSearch] = useState("");
  const [cefrFilter, setCefrFilter] = useState<CefrLevelCode | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<WordSourceType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<LearningStatus | "all">("all");
  const [dictionaryFilter, setDictionaryFilter] = useState<string | "all">("all");

  const [formOpen, setFormOpen] = useState(() => tabParam === "add");
  const [editingWord, setEditingWord] = useState<WordBundle | null>(null);
  const [deletingWord, setDeletingWord] = useState<WordBundle | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  function selectTab(nextTab: "library" | "tables" | "analyze" | "import") {
    router.replace(
      nextTab === "library" ? "/vocabulary" : `/vocabulary?tab=${nextTab}`,
      { scroll: false },
    );
  }

  useEffect(() => {
    let active = true;
    void resolveClientWords(initialWords, isOnline, isGuest).then((resolved) => {
      if (active) setWords(resolved);
    });
    void resolveClientDictionaries(initialDictionaries, isOnline, isGuest).then(
      (resolved) => {
        if (active) setDictionaries(resolved);
      },
    );
    return () => {
      active = false;
    };
  }, [initialWords, initialDictionaries, isOnline, isGuest]);

  async function reloadWords() {
    if (isGuest) {
      const [cached, cachedDicts] = await Promise.all([
        getCachedWords(),
        getCachedDictionaries(),
      ]);
      setWords(cached);
      setDictionaries(cachedDicts);
      return;
    }
    try {
      const [vocabRes, dictRes] = await Promise.all([
        fetch("/api/vocabulary", { cache: "no-store" }),
        fetch("/api/dictionaries", { cache: "no-store" }),
      ]);
      if (vocabRes.ok) {
        const data = (await vocabRes.json()) as { words?: WordBundle[] };
        if (data.words) {
          setWords(data.words);
          await cacheWordsOffline(data.words);
        }
      }
      if (dictRes.ok) {
        const dData = (await dictRes.json()) as {
          dictionaries?: SourceDictionary[];
        };
        if (dData.dictionaries) {
          setDictionaries(dData.dictionaries);
          await cacheDictionariesOffline(dData.dictionaries);
        }
      }
    } catch {
      const [cached, cachedDicts] = await Promise.all([
        getCachedWords(),
        getCachedDictionaries(),
      ]);
      setWords(cached);
      if (cachedDicts.length > 0) setDictionaries(cachedDicts);
    }
    router.refresh();
  }

  const sourceCounts = useMemo(() => {
    const counts: Record<WordSourceType, number> = {
      cefr: 0,
      essential_4000: 0,
      user: 0,
      gemini: 0,
    };
    for (const w of words) {
      counts[w.source_type] = (counts[w.source_type] ?? 0) + 1;
    }
    return counts;
  }, [words]);

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return words.filter((item) => {
      if (cefrFilter !== "all" && item.cefr_level !== cefrFilter) return false;
      if (sourceFilter !== "all" && item.source_type !== sourceFilter) return false;
      if (dictionaryFilter !== "all" && item.unit_id !== dictionaryFilter) {
        return false;
      }
      const st = item.progress?.status ?? "new";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.lemma.toLowerCase().includes(q) ||
        item.uzbek_translation.toLowerCase().includes(q) ||
        item.russian_translation.toLowerCase().includes(q) ||
        item.english_definition.toLowerCase().includes(q)
      );
    });
  }, [words, search, cefrFilter, sourceFilter, dictionaryFilter, statusFilter]);

  async function handleConfirmDelete() {
    if (!deletingWord) return;
    setDeletingBusy(true);
    try {
      if (isGuest) {
        await guestDeleteWord(deletingWord.id, profile);
        setWords((prev) => prev.filter((w) => w.id !== deletingWord.id));
        setDeletingWord(null);
        void reloadWords();
        return;
      }
      const res = await fetch(`/api/vocabulary/${deletingWord.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setWords((prev) => prev.filter((w) => w.id !== deletingWord.id));
        await deleteCachedWord(deletingWord.id);
        setDeletingWord(null);
        void reloadWords();
      }
    } finally {
      setDeletingBusy(false);
    }
  }

  const tablesTabLabel =
    language === "uz" ? "Jadvallar" : language === "ru" ? "Таблицы" : "Tables";
  const dictionariesBtnLabel =
    language === "uz"
      ? "Manbalar"
      : language === "ru"
        ? "Словари"
        : "Dictionaries";

  return (
    <div className="space-y-5">
      {/* Page Title & Primary Tabs */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#142130]">
            {dict.vocabulary.title}
          </h1>
          <p className="mt-1 text-sm text-[#556372]">{dict.vocabulary.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={showDictionaries ? "secondary" : "outline"}
            onClick={() => {
              if (activeTab !== "library") selectTab("library");
              setShowDictionaries((prev) => !prev);
            }}
          >
            <FolderKanban className="h-4 w-4" />
            <span>
              {dictionariesBtnLabel} ({dictionaries.length})
            </span>
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!isOnline && !isGuest}
            onClick={() => {
              setEditingWord(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{dict.vocabulary.addManual}</span>
          </Button>
        </div>
      </section>

      {/* Section Mode Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#e5dfd3] bg-[#f2efe8] p-1.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => selectTab("library")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            activeTab === "library"
              ? "bg-white text-[#142130] shadow-xs"
              : "text-[#556372] hover:text-[#142130]"
          }`}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {dict.nav.vocabulary} ({words.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => selectTab("tables")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            activeTab === "tables"
              ? "bg-white text-[#134a49] shadow-xs"
              : "text-[#556372] hover:text-[#142130]"
          }`}
        >
          <Table2 className="h-4 w-4 shrink-0 text-[#1f6e6c]" />
          <span className="truncate">{tablesTabLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab("analyze")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            activeTab === "analyze"
              ? "bg-white text-[#134a49] shadow-xs"
              : "text-[#556372] hover:text-[#142130]"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0 text-[#1f6e6c]" />
          <span className="truncate">{dict.vocabulary.analyzeAi}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab("import")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            activeTab === "import"
              ? "bg-white text-[#142130] shadow-xs"
              : "text-[#556372] hover:text-[#142130]"
          }`}
        >
          <FileSpreadsheet className="h-4 w-4 shrink-0" />
          <span className="truncate">{dict.vocabulary.importCsv}</span>
        </button>
      </div>

      {activeTab === "tables" && (
        <ReferenceTablesPanel
          dictionaries={dictionaries}
          onPackChanged={() => void reloadWords()}
        />
      )}

      {activeTab === "analyze" && (
        <AiWordAnalyzer
          dictionaries={dictionaries}
          onWordSaved={(saved) => {
            setWords((prev) => [saved, ...prev]);
            void upsertCachedWord(saved);
            void reloadWords();
          }}
          onWordsSaved={(savedList) => {
            if (savedList.length === 0) return;
            setWords((prev) => {
              const seenIds = new Set(prev.map((w) => w.id));
              const fresh = savedList.filter((w) => !seenIds.has(w.id));
              return [...fresh, ...prev];
            });
            for (const item of savedList) {
              void upsertCachedWord(item);
            }
            void reloadWords();
          }}
        />
      )}

      {activeTab === "import" && (
        <CsvImportPanel
          dictionaries={dictionaries}
          onImported={() => void reloadWords()}
        />
      )}

      {activeTab === "library" && (
        <>
          {showDictionaries && (
            <SourceDictionariesManager
              dictionaries={dictionaries}
              activeDictionaryId={dictionaryFilter}
              onSelectDictionary={setDictionaryFilter}
              sourceCounts={sourceCounts}
              onChanged={() => void reloadWords()}
            />
          )}

          {/* Search & Filters */}
          <Card>
            <CardContent className="p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#7c8794]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={dict.vocabulary.searchPlaceholder}
                  className="pl-10"
                />
              </div>
              <Select
                aria-label={dict.vocabulary.filterLevel}
                value={cefrFilter}
                onChange={(e) => setCefrFilter(e.target.value as CefrLevelCode | "all")}
              >
                <option value="all">
                  {dict.vocabulary.filterLevel}: {dict.common.all}
                </option>
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </Select>
              <Select
                aria-label={dict.vocabulary.filterSource}
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(e.target.value as WordSourceType | "all")
                }
              >
                <option value="all">
                  {dict.vocabulary.filterSource}: {dict.common.all}
                </option>
                <option value="cefr">{dict.vocabulary.sources.cefr}</option>
                <option value="essential_4000">
                  {dict.vocabulary.sources.essential_4000}
                </option>
                <option value="user">{dict.vocabulary.sources.user}</option>
                <option value="gemini">{dict.vocabulary.sources.gemini}</option>
              </Select>
              <Select
                aria-label={dict.vocabulary.filterStatus}
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as LearningStatus | "all")
                }
              >
                <option value="all">
                  {dict.vocabulary.filterStatus}: {dict.common.all}
                </option>
                <option value="new">{dict.vocabulary.statuses.new}</option>
                <option value="learning">{dict.vocabulary.statuses.learning}</option>
                <option value="reviewing">{dict.vocabulary.statuses.reviewing}</option>
                <option value="mastered">{dict.vocabulary.statuses.mastered}</option>
              </Select>
            </CardContent>
          </Card>

          {/* Word Cards */}
          {filteredWords.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <p className="text-sm text-[#556372]">{dict.common.empty}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    variant="accent"
                    onClick={() => selectTab("analyze")}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>{dict.vocabulary.analyzeAi}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => selectTab("import")}
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>{dict.vocabulary.importCsv}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredWords.map((item) => {
                const status = item.progress?.status ?? "new";
                return (
                  <Card
                    key={item.id}
                    className="flex flex-col justify-between transition-colors hover:border-[#c8bfae]"
                  >
                    <CardContent className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/vocabulary/${item.id}`}
                              className="font-serif text-xl font-semibold text-[#142130] hover:text-[#1f6e6c] transition-colors"
                            >
                              {item.word}
                            </Link>
                            <CefrBadge level={item.cefr_level} />
                            <Badge variant="neutral">{item.part_of_speech}</Badge>
                          </div>
                          {item.ipa && (
                            <p className="mt-0.5 font-mono text-xs text-[#556372]">
                              {item.ipa}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <SpeakButton
                            text={item.word}
                            variant="ghost"
                            ariaLabel={`Pronounce ${item.word}`}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={!isOnline && !isGuest}
                            aria-label={`Edit ${item.word}`}
                            onClick={() => {
                              setEditingWord(item);
                              setFormOpen(true);
                            }}
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={!isOnline && !isGuest}
                            aria-label={`Delete ${item.word}`}
                            onClick={() => setDeletingWord(item)}
                          >
                            <Trash2 className="h-4 w-4 text-[#b4433d]" />
                          </Button>
                        </div>
                      </div>

                      <p className="text-sm text-[#142130] leading-relaxed line-clamp-2">
                        {item.english_definition}
                      </p>

                      <div className="rounded-xl bg-[#faf8f4] border border-[#efeae0] p-2.5 text-xs space-y-1">
                        <p className="text-[#134a49] font-medium">
                          UZ: {item.uzbek_translation}
                        </p>
                        <p className="text-[#556372]">RU: {item.russian_translation}</p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              status === "mastered"
                                ? "sage"
                                : status === "learning" || status === "reviewing"
                                  ? "teal"
                                  : "neutral"
                            }
                          >
                            {dict.vocabulary.statuses[status]}
                          </Badge>
                          <Badge variant="neutral">
                            {dict.vocabulary.sources[item.source_type]}
                          </Badge>
                          {item.unit?.book_number ? (
                            <Badge variant="ochre">
                              B{item.unit.book_number}
                              {item.unit.unit_number ? `·U${item.unit.unit_number}` : ""}
                            </Badge>
                          ) : item.unit?.title ? (
                            <Badge variant="teal">{item.unit.title}</Badge>
                          ) : null}
                        </div>

                        <Link
                          href={`/vocabulary/${item.id}`}
                          className="font-medium text-[#1f6e6c] hover:underline py-1"
                        >
                          Details →
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Manual Add / Edit Modal */}
      <WordFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingWord={editingWord}
        dictionaries={dictionaries}
        onSaved={(saved, isEdit) => {
          setWords((prev) =>
            isEdit
              ? prev.map((w) => (w.id === saved.id ? saved : w))
              : [saved, ...prev],
          );
          void upsertCachedWord(saved);
          void reloadWords();
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingWord)}
        onOpenChange={(open) => {
          if (!open) setDeletingWord(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dict.vocabulary.deleteConfirmTitle}</DialogTitle>
            <DialogDescription>{dict.vocabulary.deleteConfirmBody}</DialogDescription>
          </DialogHeader>
          {deletingWord && (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#e5dfd3] bg-white p-3.5">
                <p className="font-serif text-lg font-semibold text-[#142130]">
                  {deletingWord.word}
                </p>
                <p className="text-xs text-[#556372]">
                  {deletingWord.uzbek_translation}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDeletingWord(null)}
                >
                  {dict.common.cancel}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={deletingBusy}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deletingBusy ? dict.common.loading : dict.common.delete}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
