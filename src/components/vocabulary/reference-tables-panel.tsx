"use client";

import React, {
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  GraduationCap,
  Loader2,
  PlusCircle,
  Search,
  Table2,
  Trash2,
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
import { Input } from "@/components/ui/input";
import { SpeakButton } from "@/components/ui/speak-button";
import {
  guestDeleteReferencePack,
  guestImportReferencePack,
} from "@/lib/auth/guest-client";
import type {
  ReferencePackId,
  ReferenceTableItem,
  ReferenceTablePack,
} from "@/lib/data/reference-tables";
import {
  loadReferenceTablePacks,
  REFERENCE_TABLE_META,
  type ReferenceTablePackMeta,
} from "@/lib/data/reference-tables-meta";
import type { InterfaceLanguage, SourceDictionary } from "@/types/database";

const subscribeMedia = (queryStr: string) => (onChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(queryStr);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};

function useIsDesktopLg() {
  return useSyncExternalStore(
    useMemo(() => subscribeMedia("(min-width: 1024px)"), []),
    () =>
      typeof window !== "undefined"
        ? window.matchMedia("(min-width: 1024px)").matches
        : true,
    () => true,
  );
}

const DesktopTableRow = memo(function DesktopTableRow({
  item,
  language,
  index,
  measureRef,
}: {
  item: ReferenceTableItem;
  language: InterfaceLanguage;
  index: number;
  measureRef: (node: HTMLTableRowElement | null) => void;
}) {
  return (
    <tr
      data-index={index}
      ref={measureRef}
      className="align-top transition-colors hover:bg-[#faf8f4]"
    >
      <td className="px-4 py-3.5 w-52">
        <div className="flex items-center gap-1.5">
          <span className="font-serif text-base font-semibold text-[#142130]">
            {item.word}
          </span>
          <SpeakButton text={item.word} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs text-[#556372]">{item.ipa}</span>
          <CefrBadge level={item.cefrLevel} />
          <Badge variant="neutral">{item.partOfSpeech}</Badge>
        </div>
      </td>

      <td className="px-4 py-3.5 w-56">
        <Badge variant="teal">{item.tableTag}</Badge>
        <p className="mt-1.5 font-mono text-xs font-medium text-[#134a49]">
          {item.helperForm}
        </p>
        <p className="mt-1 text-xs text-[#556372]">{item.usageNotes}</p>
      </td>

      <td className="px-4 py-3.5 w-64 space-y-1">
        <p className="text-xs text-[#142130]">
          <span className="font-semibold text-[#1f6e6c]">UZ: </span>
          {item.uzbekTranslation}
        </p>
        <p className="text-xs text-[#142130]">
          <span className="font-semibold text-[#a56625]">RU: </span>
          {item.russianTranslation}
        </p>
        <p className="text-xs text-[#556372]">{item.englishDefinition}</p>
      </td>

      <td className="px-4 py-3.5 space-y-2">
        <div className="flex items-start gap-1.5">
          <SpeakButton text={item.exampleSentence} />
          <div className="space-y-0.5 text-xs">
            <p className="font-medium text-[#142130]">{item.exampleSentence}</p>
            <p className="text-[#556372]">
              {language === "ru" ? item.exampleRussian : item.exampleUzbek}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-1.5 rounded-xl bg-[#fdf6ec] px-2.5 py-1.5 text-[11px] text-[#7c4d12]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c27d38]" />
          <span>{item.commonMistakes}</span>
        </div>
      </td>
    </tr>
  );
});

interface ReferenceTablesPanelProps {
  dictionaries: SourceDictionary[];
  onPackChanged: () => void;
}

const UI_COPY: Record<
  InterfaceLanguage,
  {
    headerTitle: string;
    headerSubtitle: string;
    searchPlaceholder: string;
    importBtn: string;
    syncMissingBtn: string;
    removeBtn: string;
    confirmRemoveTitle: string;
    confirmBtn: string;
    cancelBtn: string;
    inLibraryBadge: (count: number) => string;
    columnWord: string;
    columnMeanings: string;
    columnExampleMistake: string;
    addedSummary: (added: number, skipped: number) => string;
    removedSummary: (count: number) => string;
  }
> = {
  uz: {
    headerTitle: "Ingliz tili tizimli so'z jadvallari",
    headerSubtitle:
      "Countable / Uncountable otlar, noto'g'ri ko'plik va fe'llar, chalg'ituvchi juftliklar, predloglar, frazali fe'llar, kollokatsiyalar va so'z oilalarini o'rganing yoki 1 bosishda lug'atingizga qo'shing.",
    searchPlaceholder: "Jadval ichidan qidirish (so'z, o'lchov shakli, tarjima)...",
    importBtn: "Jadvalni lug'atimga qo'shish",
    syncMissingBtn: "Yetishmayotganlarini qo'shish",
    removeBtn: "Jadvalni o'chirish",
    confirmRemoveTitle: "Ushbu jadval lug'atini va unga bog'liq barcha so'zlarni o'chirilsinmi?",
    confirmBtn: "Ha, o'chirish",
    cancelBtn: "Bekor qilish",
    inLibraryBadge: (count) => `Lug'atingizda (${count} ta)`,
    columnWord: "So'z · IPA · Daraja",
    columnMeanings: "UZ / RU tarjima va ta'rif",
    columnExampleMistake: "Misol va ko'p uchraydigan xato",
    addedSummary: (added, skipped) =>
      `${added} ta so'z alohida manba lug'at sifatida qo'shildi${
        skipped > 0 ? ` (${skipped} ta avvaldan mavjud edi)` : ""
      }.`,
    removedSummary: (count) =>
      `Jadval lug'ati o'chirildi (${count} ta so'z olib tashlandi).`,
  },
  en: {
    headerTitle: "Structured English Reference Tables",
    headerSubtitle:
      "Browse 1,400+ curated Countable/Uncountable nouns, irregular plurals & verbs, confusing pairs, dependent prepositions, phrasal verbs, collocations, and word families — or import any table in 1 click.",
    searchPlaceholder: "Filter table (word, form, translation)...",
    importBtn: "Add table to my vocabulary",
    syncMissingBtn: "Sync missing words",
    removeBtn: "Delete table dictionary",
    confirmRemoveTitle:
      "Delete this reference dictionary and remove its imported words?",
    confirmBtn: "Yes, delete",
    cancelBtn: "Cancel",
    inLibraryBadge: (count) => `In your library (${count})`,
    columnWord: "Word · IPA · Level",
    columnMeanings: "UZ / RU Meaning & Definition",
    columnExampleMistake: "Example & Common Trap",
    addedSummary: (added, skipped) =>
      `${added} words saved under a dedicated source dictionary${
        skipped > 0 ? ` (${skipped} already in library)` : ""
      }.`,
    removedSummary: (count) =>
      `Reference dictionary removed (${count} words deleted).`,
  },
  ru: {
    headerTitle: "Структурированные таблицы английской лексики",
    headerSubtitle:
      "Изучайте более 1 400 слов и выражений: исчисляемые/неисчисляемые, неправильные глаголы и формы, схожие пары, предлоги, фразовые глаголы, коллокации и семейства слов — добавление в 1 клик.",
    searchPlaceholder: "Поиск в таблице (слово, форма, перевод)...",
    importBtn: "Добавить таблицу в словарь",
    syncMissingBtn: "Добавить недостающие",
    removeBtn: "Удалить словарь таблицы",
    confirmRemoveTitle:
      "Удалить этот словарь таблицы и все импортированные из него слова?",
    confirmBtn: "Да, удалить",
    cancelBtn: "Отмена",
    inLibraryBadge: (count) => `В вашем словаре (${count})`,
    columnWord: "Слово · IPA · Уровень",
    columnMeanings: "UZ / RU перевод и определение",
    columnExampleMistake: "Пример и частая ошибка",
    addedSummary: (added, skipped) =>
      `Добавлено слов: ${added} в отдельный источник-словарь${
        skipped > 0 ? ` (${skipped} уже было в словаре)` : ""
      }.`,
    removedSummary: (count) =>
      `Словарь таблицы удалён (удалено слов: ${count}).`,
  },
};

export function ReferenceTablesPanel({
  dictionaries,
  onPackChanged,
}: ReferenceTablesPanelProps) {
  const { language, isOnline, isGuest, profile } = useAppContext();
  const copy = UI_COPY[language];

  const [packs, setPacks] = useState<ReferenceTablePack[] | null>(null);
  const [activePackId, setActivePackId] =
    useState<ReferencePackId>("countable-uncountable");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [busyAction, setBusyAction] = useState<"import" | "delete" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [listElement, setListElement] = useState<HTMLDivElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const isDesktop = useIsDesktopLg();

  useEffect(() => {
    let active = true;
    void loadReferenceTablePacks().then((loaded) => {
      if (active) setPacks(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!listElement) return;
    const update = () => {
      setScrollMargin(listElement.offsetTop);
    };
    const raf = requestAnimationFrame(update);
    const observeTarget = listElement.parentElement ?? listElement;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(update)
        : null;
    ro?.observe(observeTarget);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [listElement]);

  const activePackMeta = useMemo(
    () =>
      REFERENCE_TABLE_META.find((p) => p.id === activePackId) ??
      REFERENCE_TABLE_META[0]!,
    [activePackId],
  );

  const activePack = useMemo(
    () => packs?.find((p) => p.id === activePackId) ?? null,
    [packs, activePackId],
  );

  const dictionaryByTitle = useMemo(() => {
    const map = new Map<string, SourceDictionary>();
    for (const d of dictionaries) {
      map.set(d.title.trim().toLowerCase(), d);
    }
    return map;
  }, [dictionaries]);

  const activeDictionary = dictionaryByTitle.get(
    activePackMeta.dictionaryTitle.toLowerCase(),
  );

  const indexedItems = useMemo(() => {
    if (!activePack) return [];
    return activePack.items.map((item) => ({
      item,
      searchText: `${item.word}\0${item.helperForm}\0${item.tableTag}\0${item.uzbekTranslation}\0${item.russianTranslation}\0${item.englishDefinition}`.toLowerCase(),
    }));
  }, [activePack]);

  const filteredItems = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return indexedItems.map((entry) => entry.item);
    const matched: ReferenceTableItem[] = [];
    for (const entry of indexedItems) {
      if (entry.searchText.includes(q)) {
        matched.push(entry.item);
      }
    }
    return matched;
  }, [indexedItems, deferredQuery]);

  const rowVirtualizer = useWindowVirtualizer({
    count: activePack ? filteredItems.length : 0,
    estimateSize: () => (isDesktop ? 132 : 240),
    overscan: 6,
    scrollMargin,
  });

  async function handleImportPack() {
    if (!isOnline && !isGuest) return;
    setBusyAction("import");
    setFeedback(null);
    setConfirmingDelete(false);

    try {
      if (isGuest) {
        const res = await guestImportReferencePack(activePackMeta.id, profile);
        setFeedback({
          type: "success",
          text: copy.addedSummary(res.savedCount, res.skippedDuplicates),
        });
        onPackChanged();
        return;
      }

      const res = await fetch("/api/dictionaries/reference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId: activePackMeta.id }),
      });

      const payload = (await res.json()) as {
        savedWords?: unknown[];
        skippedDuplicates?: unknown[];
        error?: string;
      };

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error || "Failed to import reference table.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: copy.addedSummary(
          payload.savedWords?.length ?? 0,
          payload.skippedDuplicates?.length ?? 0,
        ),
      });
      onPackChanged();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while importing reference table.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeletePack() {
    if (!isOnline && !isGuest) return;
    setBusyAction("delete");
    setFeedback(null);

    try {
      if (isGuest) {
        const res = await guestDeleteReferencePack(activePackMeta.id, profile);
        setConfirmingDelete(false);
        setFeedback({
          type: "success",
          text: copy.removedSummary(res.deletedWords),
        });
        onPackChanged();
        return;
      }

      const res = await fetch(
        `/api/dictionaries/reference?packId=${encodeURIComponent(activePackMeta.id)}`,
        { method: "DELETE" },
      );

      const payload = (await res.json()) as {
        deletedWordsCount?: number;
        error?: string;
      };

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: payload.error || "Failed to delete reference dictionary.",
        });
        return;
      }

      setConfirmingDelete(false);
      setFeedback({
        type: "success",
        text: copy.removedSummary(payload.deletedWordsCount ?? 0),
      });
      onPackChanged();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while removing reference dictionary.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  const getPackTitle = (pack: ReferenceTablePackMeta) =>
    language === "uz"
      ? pack.titleUz
      : language === "ru"
        ? pack.titleRu
        : pack.titleEn;

  const packSubtitle =
    language === "uz"
      ? activePackMeta.subtitleUz
      : language === "ru"
        ? activePackMeta.subtitleRu
        : activePackMeta.subtitleEn;

  const helperColumnTitle =
    language === "uz"
      ? activePackMeta.helperColumnUz
      : language === "ru"
        ? activePackMeta.helperColumnRu
        : activePackMeta.helperColumnEn;

  const virtualRows = rowVirtualizer.getVirtualItems();
  const desktopPadTop =
    virtualRows.length > 0
      ? Math.max(0, virtualRows[0]!.start - scrollMargin)
      : 0;
  const desktopPadBottom =
    virtualRows.length > 0
      ? Math.max(
          0,
          rowVirtualizer.getTotalSize() -
            (virtualRows[virtualRows.length - 1]!.end - scrollMargin),
        )
      : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Table2 className="h-5 w-5 text-[#1f6e6c]" />
            <span>{copy.headerTitle}</span>
          </CardTitle>
          <CardDescription>{copy.headerSubtitle}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Pack Picker Chips */}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {REFERENCE_TABLE_META.map((pack) => {
              const isSelected = pack.id === activePackMeta.id;
              const imported = dictionaryByTitle.get(
                pack.dictionaryTitle.toLowerCase(),
              );
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    setActivePackId(pack.id);
                    setConfirmingDelete(false);
                    setFeedback(null);
                  }}
                  className={`flex flex-col justify-between gap-2 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#1f6e6c] bg-[#edf6f5] shadow-xs"
                      : "border-[#e5dfd3] bg-white hover:border-[#c8bfae]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={isSelected ? "teal" : "neutral"}>
                      {pack.cefrBand}
                    </Badge>
                    <span className="text-[11px] font-medium text-[#556372]">
                      {pack.itemCount} ta
                    </span>
                  </div>
                  <p className="text-sm font-semibold leading-snug text-[#142130]">
                    {getPackTitle(pack)}
                  </p>
                  {imported && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#134a49]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {copy.inLibraryBadge(imported.word_count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Pack Toolbar */}
          <div className="rounded-2xl border border-[#e5dfd3] bg-[#faf7f2] p-4 space-y-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-xl font-semibold text-[#142130]">
                    {getPackTitle(activePackMeta)}
                  </h2>
                  <Badge variant="ochre">{activePackMeta.cefrBand}</Badge>
                  {activeDictionary && (
                    <Badge variant="teal">
                      <BookMarked className="mr-1 h-3 w-3" />
                      {copy.inLibraryBadge(activeDictionary.word_count)}
                    </Badge>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#556372]">
                  {packSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button asChild variant="primary">
                  <Link href={`/learn?table=${activePackMeta.id}`}>
                    <GraduationCap className="h-4 w-4" />
                    <span>
                      {language === "uz"
                        ? "Ushbu jadvalni o'rganish"
                        : language === "ru"
                          ? "Учить эту таблицу"
                          : "Study this table"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={(!isOnline && !isGuest) || busyAction !== null}
                  onClick={() => void handleImportPack()}
                >
                  {busyAction === "import" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlusCircle className="h-4 w-4" />
                  )}
                  <span>
                    {activeDictionary ? copy.syncMissingBtn : copy.importBtn}
                  </span>
                </Button>

                {activeDictionary && !confirmingDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={(!isOnline && !isGuest) || busyAction !== null}
                    onClick={() => setConfirmingDelete(true)}
                  >
                    <Trash2 className="h-4 w-4 text-[#a93832]" />
                    <span>{copy.removeBtn}</span>
                  </Button>
                )}
              </div>
            </div>

            {confirmingDelete && activeDictionary && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-3 text-xs text-[#8f2e29]">
                <span className="font-medium">{copy.confirmRemoveTitle}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmingDelete(false)}
                  >
                    {copy.cancelBtn}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    disabled={busyAction !== null}
                    onClick={() => void handleDeletePack()}
                  >
                    {busyAction === "delete" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      copy.confirmBtn
                    )}
                  </Button>
                </div>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  feedback.type === "success"
                    ? "border-[#bfe0dd] bg-[#e6f2f1] text-[#134a49]"
                    : "border-[#ebc2bf] bg-[#fae9e8] text-[#8f2e29]"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#7c8794]" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder={copy.searchPlaceholder}
                className="pl-10 bg-white"
              />
            </div>

            <p className="text-[11px] font-medium text-[#556372]">
              {activePack
                ? language === "uz"
                  ? `Ko'rsatilmoqda: ${filteredItems.length} ta yozuv`
                  : language === "ru"
                    ? `Записей: ${filteredItems.length}`
                    : `Showing ${filteredItems.length} entries`
                : language === "uz"
                  ? `Jadval yuklanmoqda (${activePackMeta.itemCount} ta yozuv)...`
                  : language === "ru"
                    ? `Загрузка таблицы (${activePackMeta.itemCount})...`
                    : `Loading table (${activePackMeta.itemCount} entries)...`}
            </p>
          </div>

          <div ref={setListElement}>
            {!activePack ? (
              <div className="space-y-2.5 animate-pulse">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-2xl bg-[#f3efe7]" />
                ))}
              </div>
            ) : isDesktop ? (
              /* Desktop / Tablet Structured Virtualized Table */
              <div className="overflow-x-auto rounded-2xl border border-[#e5dfd3] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e5dfd3] bg-[#f7f4ee] text-xs uppercase tracking-wider text-[#556372]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">
                        {copy.columnWord}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {helperColumnTitle}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {copy.columnMeanings}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {copy.columnExampleMistake}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efe9de]">
                    {desktopPadTop > 0 && (
                      <tr
                        aria-hidden="true"
                        style={{ height: `${desktopPadTop}px` }}
                      >
                        <td colSpan={4} />
                      </tr>
                    )}
                    {virtualRows.map((vRow) => {
                      const item = filteredItems[vRow.index];
                      if (!item) return null;
                      return (
                        <DesktopTableRow
                          key={`${activePackMeta.id}-${vRow.index}-${item.word}`}
                          item={item}
                          language={language}
                          index={vRow.index}
                          measureRef={rowVirtualizer.measureElement}
                        />
                      );
                    })}
                    {desktopPadBottom > 0 && (
                      <tr
                        aria-hidden="true"
                        style={{ height: `${desktopPadBottom}px` }}
                      >
                        <td colSpan={4} />
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Mobile Virtualized Card Grid */
              <div
                className="relative"
                style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
              >
                {virtualRows.map((vRow) => {
                  const item = filteredItems[vRow.index];
                  if (!item) return null;
                  return (
                    <div
                      key={`${activePackMeta.id}-m-${vRow.index}-${item.word}`}
                      data-index={vRow.index}
                      ref={rowVirtualizer.measureElement}
                      className="pb-3"
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${vRow.start - scrollMargin}px)`,
                      }}
                    >
                      <div className="rounded-2xl border border-[#e5dfd3] bg-white p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-serif text-lg font-semibold text-[#142130]">
                                {item.word}
                              </span>
                              <CefrBadge level={item.cefrLevel} />
                              <Badge variant="teal">{item.tableTag}</Badge>
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-[#556372]">
                              {item.ipa} · {item.helperForm}
                            </p>
                          </div>
                          <SpeakButton text={item.word} />
                        </div>

                        <div className="grid gap-1 text-xs rounded-xl bg-[#f7f4ee] p-2.5">
                          <p>
                            <span className="font-semibold text-[#1f6e6c]">
                              UZ:{" "}
                            </span>
                            {item.uzbekTranslation}
                          </p>
                          <p>
                            <span className="font-semibold text-[#a56625]">
                              RU:{" "}
                            </span>
                            {item.russianTranslation}
                          </p>
                          <p className="text-[#556372]">
                            {item.englishDefinition}
                          </p>
                        </div>

                        <div className="flex items-start gap-1.5 text-xs">
                          <SpeakButton text={item.exampleSentence} />
                          <div>
                            <p className="font-medium text-[#142130]">
                              {item.exampleSentence}
                            </p>
                            <p className="text-[#556372]">
                              {language === "ru"
                                ? item.exampleRussian
                                : item.exampleUzbek}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-1.5 rounded-xl bg-[#fdf6ec] px-2.5 py-1.5 text-[11px] text-[#7c4d12]">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c27d38]" />
                          <span>{item.commonMistakes}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
