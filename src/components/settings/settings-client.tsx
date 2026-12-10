"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Download,
  RefreshCw,
  Save,
  Smartphone,
  Upload,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { guestSaveProfilePatch } from "@/lib/auth/guest-client";
import { serializeVocabularyToCsv } from "@/lib/csv/vocab-csv";
import {
  getCachedWords,
  getOfflineCacheSummary,
  type OfflineCacheSummary,
} from "@/lib/offline/db";
import { isRunningInMemoryaAndroid } from "@/lib/tts/client";
import type {
  CefrLevelCode,
  InterfaceLanguage,
  Profile,
  ReviewOrder,
} from "@/types/database";

export function SettingsClient({
  initialProfile,
  userEmail,
}: {
  initialProfile: Profile;
  userEmail: string | null;
}) {
  const router = useRouter();
  const {
    dict,
    language,
    setLanguage,
    setProfile,
    isOnline,
    isGuest,
    profile,
    syncStatus,
    triggerSync,
    refreshCache,
  } = useAppContext();

  const [displayName, setDisplayName] = useState(initialProfile.display_name);
  const [dailyGoal, setDailyGoal] = useState(initialProfile.daily_new_word_goal);
  const [translationLangs, setTranslationLangs] = useState<string[]>(
    initialProfile.translation_languages,
  );
  const [defaultCefr, setDefaultCefr] = useState<CefrLevelCode>(
    initialProfile.default_cefr_level,
  );
  const [reviewOrder, setReviewOrder] = useState<ReviewOrder>(
    initialProfile.review_order,
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    initialProfile.reminder_enabled,
  );
  const [reminderTime, setReminderTime] = useState(initialProfile.reminder_time);

  const [saving, setSaving] = useState(false);
  const [cachingOffline, setCachingOffline] = useState(false);
  const [offlineSummary, setOfflineSummary] = useState<OfflineCacheSummary | null>(null);
  const [androidNative, setAndroidNative] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getOfflineCacheSummary().then((summary) => {
      if (!active) return;
      setOfflineSummary(summary);
      setAndroidNative(isRunningInMemoryaAndroid());
    });
    return () => {
      active = false;
    };
  }, [syncStatus.lastSyncedAt]);

  function toggleTranslationLang(code: "uz" | "ru") {
    setTranslationLangs((prev) => {
      if (prev.includes(code)) {
        const next = prev.filter((item) => item !== code);
        return next.length > 0 ? next : prev;
      }
      return [...prev, code];
    });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSaveMessage(null);

    try {
      if (isGuest) {
        const updated = await guestSaveProfilePatch(
          {
            display_name: displayName.trim() || "Mehmon",
            daily_new_word_goal: dailyGoal,
            interface_language: language,
            translation_languages: translationLangs,
            default_cefr_level: defaultCefr,
            review_order: reviewOrder,
            reminder_enabled: reminderEnabled,
            reminder_time: reminderTime,
          },
          profile ?? initialProfile,
        );
        setProfile(updated);
        setLanguage(updated.interface_language);
        setSaveMessage(
          language === "uz"
            ? "Sozlamalar saqlandi."
            : language === "ru"
              ? "Настройки сохранены."
              : "Settings saved.",
        );
        return;
      }

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim(),
          daily_new_word_goal: dailyGoal,
          interface_language: language,
          translation_languages: translationLangs,
          default_cefr_level: defaultCefr,
          review_order: reviewOrder,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderTime,
        }),
      });
      const payload = (await res.json()) as { profile?: Profile; error?: string };
      if (!res.ok || !payload.profile) {
        setErrorMsg(payload.error || "Could not update settings.");
        return;
      }

      setProfile(payload.profile);
      setLanguage(payload.profile.interface_language);
      setSaveMessage("Settings saved.");
      router.refresh();
    } catch {
      setErrorMsg("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleExport(format: "csv" | "json") {
    try {
      if (isGuest || !isOnline) {
        const words = await getCachedWords();
        const content =
          format === "csv"
            ? serializeVocabularyToCsv(words)
            : JSON.stringify({ exportedAt: new Date().toISOString(), words }, null, 2);
        const blob = new Blob([content], {
          type: format === "csv" ? "text/csv;charset=utf-8" : "application/json",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download =
          format === "csv"
            ? `memorya-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`
            : `memorya-backup-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        return;
      }

      const res = await fetch(`/api/vocabulary/export?format=${format}`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        format === "csv"
          ? `memorya-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`
          : `memorya-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg("Failed to export vocabulary.");
    }
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-slate-900">
          {dict.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{dict.settings.subtitle}</p>
      </div>

      {/* Learning & Language Preferences */}
      <form onSubmit={(e) => void handleSaveSettings(e)}>
        <Card>
          <CardHeader>
            <CardTitle>Learning & Interface Preferences</CardTitle>
            <CardDescription>
              Default interface language is Uzbek; switchable anytime.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.settings.account} (Name)
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.settings.dailyGoal}
                </label>
                <Input
                  type="number"
                  min={5}
                  max={250}
                  value={dailyGoal}
                  onChange={(e) => setDailyGoal(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.settings.interfaceLang}
                </label>
                <Select
                  value={language}
                  onChange={(e) =>
                    setLanguage(e.target.value as InterfaceLanguage)
                  }
                >
                  <option value="uz">O&apos;zbekcha (Default)</option>
                  <option value="en">English</option>
                  <option value="ru">Русский</option>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.settings.defaultCefr}
                </label>
                <Select
                  value={defaultCefr}
                  onChange={(e) => setDefaultCefr(e.target.value as CefrLevelCode)}
                >
                  {(["A1", "A2", "B1", "B2", "C1", "C2"] as CefrLevelCode[]).map(
                    (lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ),
                  )}
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">
                  {dict.settings.reviewOrder}
                </label>
                <Select
                  value={reviewOrder}
                  onChange={(e) => setReviewOrder(e.target.value as ReviewOrder)}
                >
                  <option value="due_first">Due earliest first</option>
                  <option value="hard_first">Difficult / weak first</option>
                  <option value="random">Randomized due queue</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-600">
                {dict.settings.translationLangs}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["uz", "ru"] as const).map((code) => {
                  const active = translationLangs.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => toggleTranslationLang(code)}
                      className={`min-h-11 rounded-xl border px-4 text-sm font-medium cursor-pointer ${
                        active
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-300 bg-white text-slate-600"
                      }`}
                    >
                      {code === "uz" ? dict.common.uzbek : dict.common.russian}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-900 cursor-pointer min-h-11">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>{dict.settings.reminders}</span>
              </label>
              <div className="space-y-1">
                <label className="text-xs text-slate-600">Reminder time</label>
                <Input
                  type="time"
                  value={reminderTime}
                  disabled={!reminderEnabled}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 font-medium">{errorMsg}</p>
            )}
            {saveMessage && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                <Check className="h-4 w-4" />
                <span>{saveMessage}</span>
              </div>
            )}

            <Button type="submit" variant="primary" disabled={!isOnline || saving}>
              <Save className="h-4 w-4" />
              <span>{saving ? dict.common.loading : dict.common.save}</span>
            </Button>
          </CardContent>
        </Card>
      </form>

      {/* Offline Synchronization Status */}
      <Card>
        <CardHeader>
          <CardTitle>{dict.settings.offlineSync}</CardTitle>
          <CardDescription>
            IndexedDB local persistence for vocabulary, source dictionaries, reference tables, and A1–C2 grammar quizzes with automatic sync.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={isOnline ? "sage" : "ochre"}>
              {isOnline ? dict.status.online : dict.status.offline}
            </Badge>
            <Badge variant="neutral" className="font-mono">
              Pending: {syncStatus.pendingCount}
            </Badge>
            {syncStatus.lastSyncedAt && (
              <span className="text-slate-600">
                Last synced: {new Date(syncStatus.lastSyncedAt).toLocaleString()}
              </span>
            )}
          </div>

          {offlineSummary && (
            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
              <div>
                <p className="font-mono text-base font-bold text-slate-900">
                  {offlineSummary.wordsCount}
                </p>
                <p className="text-[11px] text-slate-600">Words</p>
              </div>
              <div>
                <p className="font-mono text-base font-bold text-indigo-600">
                  {offlineSummary.dictionariesCount}
                </p>
                <p className="text-[11px] text-slate-600">Dictionaries</p>
              </div>
              <div>
                <p className="font-mono text-base font-bold text-indigo-700">
                  {offlineSummary.grammarCompletedCount}/36
                </p>
                <p className="text-[11px] text-slate-600">Grammar</p>
              </div>
            </div>
          )}

          {syncStatus.lastError && (
            <p className="text-xs text-rose-600">{syncStatus.lastError}</p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={!isOnline || syncStatus.isSyncing}
              onClick={() => void triggerSync()}
            >
              <RefreshCw
                className={`h-4 w-4 ${syncStatus.isSyncing ? "animate-spin" : ""}`}
              />
              <span>{dict.status.syncNow}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!isOnline || cachingOffline}
              onClick={async () => {
                setCachingOffline(true);
                try {
                  await refreshCache();
                  const next = await getOfflineCacheSummary();
                  setOfflineSummary(next);
                } finally {
                  setCachingOffline(false);
                }
              }}
            >
              <Download className={`h-4 w-4 ${cachingOffline ? "animate-bounce" : ""}`} />
              <span>
                {cachingOffline
                  ? dict.common.loading
                  : language === "uz"
                    ? "Barcha ma'lumotlarni oflayn yuklash"
                    : language === "ru"
                      ? "Скачать всё для офлайна"
                      : "Download full offline snapshot"}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Android Native APK */}
      <Card className="border-indigo-200 bg-indigo-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-indigo-600" />
            <span>
              {language === "uz"
                ? "Android ilova (.apk · Onlayn va Oflayn bir xil)"
                : language === "ru"
                  ? "Android-приложение (.apk · Онлайн и Офлайн 1:1)"
                  : "Android App (.apk · Unified Online & Offline)"}
            </span>
          </CardTitle>
          <CardDescription>
            {androidNative
              ? language === "uz"
                ? "Siz Android ilova ichidasiz — onlayn interfeys, Google kirish, oflayn kesh va Android ovozli talaffuz faol."
                : language === "ru"
                  ? "Вы в Android-приложении — единый интерфейс, вход Google, офлайн-кэш и нативный голос активны."
                  : "Android native wrapper active — unified MEMORYA UI, Chrome Custom Tab Google Sign-In, offline cache, and Android TTS voice enabled."
              : language === "uz"
                ? "Onlayn veb-ilova bilan bir xil interfeysga ega Android .apk: internetsiz ham lug'at, jadval, flashcard va 36 grammatika darslari ishlaydi."
                : language === "ru"
                  ? "Android .apk с тем же интерфейсом, что и веб-версия: словари, таблицы, карточки и 36 уроков грамматики работают без интернета."
                  : "Install the MEMORYA Android .apk with the exact same UI online and offline, plus native Android voice TTS and Google Sign-In."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2.5">
          {androidNative ? (
            <>
              <Badge variant="teal">Android Native App · Active</Badge>
              <Button
                type="button"
                variant="outline"
                disabled={!isOnline || cachingOffline}
                onClick={async () => {
                  setCachingOffline(true);
                  try {
                    await refreshCache();
                    const next = await getOfflineCacheSummary();
                    setOfflineSummary(next);
                  } finally {
                    setCachingOffline(false);
                  }
                }}
              >
                <Download className={`h-4 w-4 ${cachingOffline ? "animate-bounce" : ""}`} />
                <span>
                  {language === "uz"
                    ? "Oflayn keshni yangilash"
                    : language === "ru"
                      ? "Обновить офлайн-кэш"
                      : "Refresh Offline Cache"}
                </span>
              </Button>
            </>
          ) : (
            <Button asChild variant="accent">
              <a
                href="/downloads/memorya-android.apk"
                download="MEMORYA-v2.0-Android.apk"
              >
                <Download className="h-4 w-4" />
                <span>
                  {language === "uz"
                    ? "Android APK yuklab olish"
                    : language === "ru"
                      ? "Скачать Android APK"
                      : "Download Android APK"}
                </span>
              </a>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Data Export & CSV Import */}
      <Card>
        <CardHeader>
          <CardTitle>Data Export & Import</CardTitle>
          <CardDescription>
            Export all vocabulary and spaced repetition progress or import CSV datasets.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExport("csv")}
          >
            <Download className="h-4 w-4" />
            <span>{dict.settings.exportCsv}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExport("json")}
          >
            <Download className="h-4 w-4" />
            <span>{dict.settings.exportJson}</span>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/vocabulary?tab=import">
              <Upload className="h-4 w-4" />
              <span>{dict.vocabulary.importCsv}</span>
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Account */}
      <Card className={isGuest ? "border-amber-200 bg-amber-50" : undefined}>
        <CardHeader>
          <CardTitle>{dict.settings.account}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-600">
          {isGuest ? (
            <>
              <p className="text-slate-900">
                {language === "uz"
                  ? "Hozir Mehmon rejimidasiz. Ma'lumotlar 7 kun faol bo'lmasangiz bazadan o'chiriladi — doimiy saqlash uchun bepul hisob yarating."
                  : language === "ru"
                    ? "Вы в гостевом режиме. При неактивности более 7 дней данные очищаются — создайте аккаунт для постоянного хранения."
                    : "You are in Guest mode. Workspaces inactive for 7 days are automatically purged — create a free account to keep everything."}
              </p>
              <Button asChild variant="primary">
                <Link href="/login?upgrade=guest">
                  {language === "uz"
                    ? "Hisob yaratish (Ma'lumotni saqlash)"
                    : language === "ru"
                      ? "Создать аккаунт и сохранить данные"
                      : "Create Account & Save Data"}
                </Link>
              </Button>
            </>
          ) : (
            <p>
              Signed in as <span className="font-medium text-slate-900">{userEmail}</span>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
