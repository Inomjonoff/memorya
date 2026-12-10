"use client";

import { SpeakButton } from "@/components/ui/speak-button";

import React, {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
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

const DynamicPanelSkeleton = () => (
  <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 animate-pulse">
    <div className="h-6 w-48 rounded-lg bg-slate-100" />
    <div className="h-24 rounded-xl bg-slate-100" />
    <div className="h-24 rounded-xl bg-slate-100" />
  </div>
);

const ReferenceTablesPanel = dynamic(
  () =>
    import("@/components/vocabulary/reference-tables-panel").then(
      (m) => m.ReferenceTablesPanel,
    ),
  { ssr: false, loading: DynamicPanelSkeleton },
);

const AiWordAnalyzer = dynamic(
  () =>
    import("@/components/vocabulary/ai-word-analyzer").then(
      (m) => m.AiWordAnalyzer,
    ),
  { ssr: false, loading: DynamicPanelSkeleton },
);

const CsvImportPanel = dynamic(
  () =>
    import("@/components/vocabulary/csv-import-panel").then(
      (m) => m.CsvImportPanel,
    ),
  { ssr: false, loading: DynamicPanelSkeleton },
);

const SourceDictionariesManager = dynamic(
  () =>
    import("@/components/vocabulary/dictionaries-manager").then(
      (m) => m.SourceDictionariesManager,
    ),
  { ssr: false, loading: DynamicPanelSkeleton },
);

const WordFormModal = dynamic(
  () =>
    import("@/components/vocabulary/word-form-modal").then(
      (m) => m.WordFormModal,
    ),
  { ssr: false },
);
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

const subscribeTwoCol = (onChange: () => void) => {
  if (typeof window === "undefined") return () => { };
  const mql = window.matchMedia("(min-width: 768px)");
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};

function useIsTwoColumns() {
  return useSyncExternalStore(
    subscribeTwoCol,
    () =>
      typeof window !== "undefined"
        ? window.matchMedia("(min-width: 768px)").matches
        : true,
    () => true,
  );
}

const WordCard = memo(function WordCard({
  item,
  statusLabel,
  sourceLabel,
  unitInfo,
  canModify,
  isEditingLoading,
  detailsLabel,
  onEdit,
  onDelete,
}: {
  item: WordBundle;
  statusLabel: string;
  sourceLabel: string;
  unitInfo: { book_number: number | null; unit_number: number | null; title: string } | null;
  canModify: boolean;
  isEditingLoading: boolean;
  detailsLabel: string;
  onEdit: (item: WordBundle) => void;
  onDelete: (item: WordBundle) => void;
}) {
  const status = item.progress?.status ?? "new";
  return (
    <Card className="flex flex-col justify-between transition-colors hover:border-slate-300">
      <CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/vocabulary/${item.id}`}
                className="font-serif text-xl font-semibold text-slate-900 hover:text-indigo-600 transition-colors"
              >
                {item.word}
              </Link>
              <CefrBadge level={item.cefr_level} />
              <Badge variant="neutral">{item.part_of_speech}</Badge>
            </div>
            {item.ipa && (
              <p className="mt-0.5 font-mono text-xs text-slate-600">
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
              disabled={!canModify || isEditingLoading}
              aria-label={`Edit ${item.word}`}
              onClick={() => onEdit(item)}
            >
              <Edit3 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!canModify}
              aria-label={`Delete ${item.word}`}
              onClick={() => onDelete(item)}
            >
              <Trash2 className="h-4 w-4 text-rose-600" />
            </Button>
          </div>
        </div>

        <p className="text-sm text-slate-900 leading-relaxed line-clamp-2">
          {item.english_definition}
        </p>

        <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-xs space-y-1">
          <p className="text-teal-800 font-medium">
            UZ: {item.uzbek_translation}
          </p>
          <p className="text-slate-600">RU: {item.russian_translation}</p>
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
              {statusLabel}
            </Badge>
            <Badge variant="neutral">{sourceLabel}</Badge>
            {unitInfo?.book_number ? (
              <Badge variant="ochre">
                B{unitInfo.book_number}
                {unitInfo.unit_number ? `·U${unitInfo.unit_number}` : ""}
              </Badge>
            ) : unitInfo?.title ? (
              <Badge variant="teal">{unitInfo.title}</Badge>
            ) : null}
          </div>

          <Link
            href={`/vocabulary/${item.id}`}
            className="font-medium text-teal-700 hover:underline py-1"
          >
            {detailsLabel} →
          </Link>
        </div>
      </CardContent>
    </Card>
  );
});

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
  const deferredSearch = useDeferredValue(search);
  const [cefrFilter, setCefrFilter] = useState<CefrLevelCode | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<WordSourceType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<LearningStatus | "all">("all");
  const [dictionaryFilter, setDictionaryFilter] = useState<string | "all">("all");

  const [formOpen, setFormOpen] = useState(() => tabParam === "add");
  const [formMounted, setFormMounted] = useState(() => tabParam === "add");
  const [editingWord, setEditingWord] = useState<WordBundle | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [deletingWord, setDeletingWord] = useState<WordBundle | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [listElement, setListElement] = useState<HTMLDivElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const isTwoCol = useIsTwoColumns();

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

  useEffect(() => {
    if (!listElement) return;
    const update = () => {
      setScrollMargin(listElement.offsetTop);
    };
    const raf = requestAnimationFrame(update);
    const observeTarget = listElement.parentElement ?? listElement;
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(observeTarget);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [listElement]);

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

  const dictionaryById = useMemo(() => {
    const map = new Map<string, SourceDictionary>();
    for (const d of dictionaries) {
      map.set(d.id, d);
    }
    return map;
  }, [dictionaries]);

  const indexedWords = useMemo(
    () =>
      words.map((item) => ({
        item,
        searchText: `${item.word}\0${item.lemma}\0${item.uzbek_translation}\0${item.russian_translation}\0${item.english_definition}`.toLowerCase(),
      })),
    [words],
  );

  const filteredWords = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const matched: WordBundle[] = [];
    for (const { item, searchText } of indexedWords) {
      if (cefrFilter !== "all" && item.cefr_level !== cefrFilter) continue;
      if (sourceFilter !== "all" && item.source_type !== sourceFilter) continue;
      if (dictionaryFilter !== "all" && item.unit_id !== dictionaryFilter) {
        continue;
      }
      const st = item.progress?.status ?? "new";
      if (statusFilter !== "all" && st !== statusFilter) continue;
      if (q && !searchText.includes(q)) continue;
      matched.push(item);
    }
    return matched;
  }, [
    indexedWords,
    deferredSearch,
    cefrFilter,
    sourceFilter,
    dictionaryFilter,
    statusFilter,
  ]);

  const columns = isTwoCol ? 2 : 1;
  const rowCount = Math.ceil(filteredWords.length / columns);

  const rowVirtualizer = useWindowVirtualizer({
    count: activeTab === "library" ? rowCount : 0,
    estimateSize: () => 228,
    overscan: 6,
    scrollMargin,
  });

  const handleEditWord = useCallback(
    async (item: WordBundle) => {
      let wordForEdit = item;
      if (
        !isGuest &&
        isOnline &&
        item.examples.length === 0 &&
        item.relations.length === 0
      ) {
        setLoadingEditId(item.id);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        try {
          const res = await fetch(`/api/vocabulary/${item.id}`, {
            cache: "no-store",
            signal: controller.signal,
          });
          if (res.ok) {
            const payload = (await res.json()) as { word?: WordBundle };
            if (payload.word) {
              wordForEdit = payload.word;
              setWords((prev) =>
                prev.map((w) => (w.id === payload.word!.id ? payload.word! : w)),
              );
              void upsertCachedWord(payload.word);
            }
          }
        } catch {
          // Proceed with summary fields if fetch times out or fails
        } finally {
          clearTimeout(timer);
          setLoadingEditId(null);
        }
      }
      setFormMounted(true);
      setEditingWord(wordForEdit);
      setFormOpen(true);
    },
    [isGuest, isOnline],
  );

  const handleDeleteRequest = useCallback((item: WordBundle) => {
    setDeletingWord(item);
  }, []);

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
  const detailsLabel =
    language === "uz"
      ? "Batafsil"
      : language === "ru"
        ? "Подробнее"
        : "Details";

  return (
    <div className="space-y-5">
      {/* Page Title & Primary Tabs */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-slate-900">
            {dict.vocabulary.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{dict.vocabulary.subtitle}</p>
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
              setFormMounted(true);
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
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => selectTab("library")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${activeTab === "library"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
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
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${activeTab === "tables"
            ? "bg-white text-indigo-700 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
            }`}
        >
          <Table2 className="h-4 w-4 shrink-0 text-indigo-600" />
          <span className="truncate">{tablesTabLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab("analyze")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${activeTab === "analyze"
            ? "bg-white text-indigo-700 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
            }`}
        >
          <Sparkles className="h-4 w-4 shrink-0 text-indigo-600" />
          <span className="truncate">{dict.vocabulary.analyzeAi}</span>
        </button>

        <button
          type="button"
          onClick={() => selectTab("import")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${activeTab === "import"
            ? "bg-white text-slate-900 shadow-xs"
            : "text-slate-600 hover:text-slate-900"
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
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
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
                <p className="text-sm text-slate-600">{dict.common.empty}</p>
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
            <div ref={setListElement}>
              <div
                className="relative"
                style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
              >
                {rowVirtualizer.getVirtualItems().map((vRow) => {
                  const startIdx = vRow.index * columns;
                  const rowItems = filteredWords.slice(
                    startIdx,
                    startIdx + columns,
                  );
                  return (
                    <div
                      key={vRow.index}
                      data-index={vRow.index}
                      ref={rowVirtualizer.measureElement}
                      className="pb-3 grid gap-3 md:grid-cols-2"
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${vRow.start - scrollMargin}px)`,
                      }}
                    >
                      {rowItems.map((item) => {
                        const status = item.progress?.status ?? "new";
                        const resolvedUnit =
                          item.unit ??
                          (item.unit_id
                            ? dictionaryById.get(item.unit_id) ?? null
                            : null);
                        return (
                          <WordCard
                            key={item.id}
                            item={item}
                            statusLabel={dict.vocabulary.statuses[status]}
                            sourceLabel={
                              dict.vocabulary.sources[item.source_type]
                            }
                            unitInfo={resolvedUnit}
                            canModify={isOnline || isGuest}
                            isEditingLoading={loadingEditId === item.id}
                            detailsLabel={detailsLabel}
                            onEdit={handleEditWord}
                            onDelete={handleDeleteRequest}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Manual Add / Edit Modal */}
      {formMounted && (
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
      )}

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
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="font-serif text-lg font-semibold text-slate-900">
                  {deletingWord.word}
                </p>
                <p className="text-xs text-slate-600">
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
