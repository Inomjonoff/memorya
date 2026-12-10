"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  UserPlus,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { InterfaceLanguageSwitch } from "@/components/layout/language-switch";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { markGuestMigrationPending } from "@/lib/auth/guest-client";
import { clearOfflineWorkspace } from "@/lib/offline/db";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface NavItem {
  key:
    | "dashboard"
    | "vocabulary"
    | "grammar"
    | "instructor"
    | "learn"
    | "review"
    | "quiz"
    | "recommendations"
    | "statistics"
    | "settings";
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRACTICE_ITEMS: NavItem[] = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { key: "learn", href: "/learn", icon: GraduationCap },
  { key: "review", href: "/review", icon: Brain },
  { key: "quiz", href: "/quiz", icon: HelpCircle },
];

const LIBRARY_ITEMS: NavItem[] = [
  { key: "vocabulary", href: "/vocabulary", icon: BookOpen },
  { key: "grammar", href: "/grammar", icon: ScrollText },
  { key: "instructor", href: "/instructor", icon: Bot },
  { key: "recommendations", href: "/recommendations", icon: Sparkles },
  { key: "statistics", href: "/statistics", icon: BarChart3 },
];

const SETTINGS_ITEM: NavItem = {
  key: "settings",
  href: "/settings",
  icon: Settings,
};

const ALL_ROUTE_ITEMS: NavItem[] = [
  ...PRACTICE_ITEMS,
  ...LIBRARY_ITEMS,
  SETTINGS_ITEM,
];

export function AppShell({
  userEmail,
  isGuest: initialIsGuest = false,
  children,
}: {
  userEmail: string | null;
  isGuest?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    profile,
    language,
    setLanguage,
    dict,
    isOnline,
    isGuest: contextIsGuest,
    syncStatus,
    triggerSync,
    guestMigratedNotice,
    dismissGuestMigratedNotice,
  } = useAppContext();

  const isGuest = contextIsGuest || initialIsGuest;
  const [accountOpen, setAccountOpen] = useState(false);

  async function handleSignOut() {
    if (isGuest) {
      await fetch("/api/guest/state", { method: "DELETE" }).catch(() => undefined);
      await clearOfflineWorkspace();
      markGuestMigrationPending(false);
      router.push("/welcome");
      router.refresh();
      return;
    }

    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const sectionLabels =
    language === "uz"
      ? {
          practice: "Mashg'ulot",
          knowledge: "Kutubxona va Tahlil",
          guestFallback: "O'quvchi",
          account: "Hisob",
        }
      : language === "ru"
        ? {
            practice: "Практика",
            knowledge: "База и Аналитика",
            guestFallback: "Ученик",
            account: "Профиль",
          }
        : {
            practice: "Practice",
            knowledge: "Library & Insights",
            guestFallback: "Learner",
            account: "Account",
          };

  const guestBannerText =
    language === "uz"
      ? {
          badge: "Mehmon rejimi",
          note: "7 kun faol bo'lmasangiz bazadan o'chiriladi.",
          cta: "Hisob yaratish (Saqlash)",
          mobileCta: "Mehmon · Saqlash uchun hisob oching →",
          exit: "Mehmon chiqish",
        }
      : language === "ru"
        ? {
            badge: "Гостевой режим",
            note: "Удаляется через 7 дней бездействия.",
            cta: "Создать аккаунт (Сохранить)",
            mobileCta: "Гость · Создать аккаунт для сохранения →",
            exit: "Выйти",
          }
        : {
            badge: "Guest session",
            note: "Purged after 7 days of inactivity.",
            cta: "Create Account (Save Data)",
            mobileCta: "Guest · Create account to keep data →",
            exit: "Exit guest",
          };

  const navGroups = [
    { label: sectionLabels.practice, icon: Zap, items: PRACTICE_ITEMS },
    { label: sectionLabels.knowledge, icon: Layers, items: LIBRARY_ITEMS },
  ];

  const userDisplay =
    profile?.display_name ?? userEmail ?? sectionLabels.guestFallback;
  const userInitial = (userDisplay.trim()[0] ?? "M").toUpperCase();

  const isNavActive = (href: string) =>
    pathname === href ||
    (href !== "/dashboard" && pathname.startsWith(`${href}/`));

  const activeItem = ALL_ROUTE_ITEMS.find((item) => isNavActive(item.href));
  const ActiveIcon = activeItem?.icon ?? LayoutDashboard;
  const activeTitle = activeItem ? dict.nav[activeItem.key] : "MEMORYA";

  return (
    <div className="min-h-dvh text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Left Studio Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="px-5 py-4 border-b border-slate-100">
          <Link href="/dashboard" className="block">
            <MemoryaLogo />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5"
        >
          {navGroups.map((group) => {
            const GroupIcon = group.icon;
            return (
              <div key={group.label} className="space-y-1">
                <p className="px-3 pb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  <GroupIcon className="h-3 w-3 text-indigo-500/80" />
                  <span>{group.label}</span>
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                        active
                          ? "bg-indigo-50/90 text-indigo-700 border border-indigo-200/80 shadow-2xs font-semibold"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-indigo-600" : "text-slate-400",
                        )}
                      />
                      <span className="truncate">{dict.nav[item.key]}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-68 flex flex-col min-w-0">
        {/* Desktop Top Utility Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
              <ActiveIcon className="h-4 w-4" />
            </span>
            <span className="truncate text-sm font-bold text-slate-900 tracking-tight">
              {activeTitle}
            </span>

            {!isOnline && (
              <Badge variant="ochre" className="gap-1 shrink-0">
                <WifiOff className="h-3 w-3" />
                <span>{dict.status.offline}</span>
              </Badge>
            )}

            {syncStatus.pendingCount > 0 && (
              <button
                type="button"
                onClick={() => void triggerSync()}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-indigo-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={cn(
                    "h-3.5 w-3.5",
                    syncStatus.isSyncing && "animate-spin",
                  )}
                />
                <span>{syncStatus.pendingCount}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isGuest && (
              <Button
                asChild
                variant="primary"
                size="sm"
                className="shrink-0 whitespace-nowrap"
              >
                <Link
                  href="/login?upgrade=guest"
                  aria-label={guestBannerText.cta}
                  title={guestBannerText.cta}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{guestBannerText.cta}</span>
                </Link>
              </Button>
            )}

            <InterfaceLanguageSwitch
              variant="dropdown"
              value={language}
              onChange={setLanguage}
              label={dict.langSwitch.label}
            />

            <Link
              href="/settings"
              aria-label={dict.nav.settings}
              title={dict.nav.settings}
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-all",
                isNavActive("/settings")
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200/80 shadow-2xs"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <Settings className="h-4 w-4" />
            </Link>

            <span className="h-5 w-px bg-slate-200" aria-hidden="true" />

            <div className="flex items-center gap-2 max-w-44">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white shadow-2xs">
                {userInitial}
              </span>
              <span className="truncate text-xs font-medium text-slate-700">
                {userDisplay}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
              aria-label={isGuest ? guestBannerText.exit : dict.common.signOut}
              title={isGuest ? guestBannerText.exit : dict.common.signOut}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Top Mobile Header & Library Strip */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl safe-pt lg:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <Link href="/dashboard">
              <MemoryaLogo compact />
            </Link>

            <div className="flex items-center gap-2">
              {!isOnline && (
                <Badge variant="ochre" className="gap-1">
                  <WifiOff className="h-3 w-3" />
                  <span>{dict.status.offline}</span>
                </Badge>
              )}

              {syncStatus.pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => void triggerSync()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-indigo-700 cursor-pointer"
                >
                  <RefreshCw
                    className={cn(
                      "h-3.5 w-3.5",
                      syncStatus.isSyncing && "animate-spin",
                    )}
                  />
                  <span>{syncStatus.pendingCount}</span>
                </button>
              )}

              <InterfaceLanguageSwitch
                variant="dropdown"
                value={language}
                onChange={setLanguage}
                label={dict.langSwitch.label}
              />

              <Link
                href="/settings"
                aria-label={dict.nav.settings}
                title={dict.nav.settings}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors",
                  isNavActive("/settings")
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200/80"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <nav
            aria-label="Mobile library navigation"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 pb-2.5 pt-0.5"
          >
            {LIBRARY_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all shrink-0",
                    active
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100/90 text-slate-700 hover:bg-slate-200/70",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{dict.nav[item.key]}</span>
                </Link>
              );
            })}
          </nav>
        </header>

        {/* Mobile Guest Upgrade Ribbon */}
        {isGuest && (
          <Link
            href="/login?upgrade=guest"
            className="lg:hidden flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100/70"
          >
            <span className="truncate">{guestBannerText.mobileCta}</span>
            <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-600" />
          </Link>
        )}

        {/* Offline Banner */}
        {!isOnline && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>{dict.status.offlineReadOnlyNotice}</span>
            </span>
            {syncStatus.pendingCount > 0 && (
              <span className="font-mono shrink-0">
                {syncStatus.pendingCount} {dict.status.pendingSync}
              </span>
            )}
          </div>
        )}

        {/* Online Sync Bar */}
        {isOnline && syncStatus.pendingCount > 0 && (
          <div className="border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-900 flex items-center justify-between gap-2">
            <span>
              {syncStatus.isSyncing
                ? dict.status.syncing
                : `${syncStatus.pendingCount} ${dict.status.pendingSync}`}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void triggerSync()}
              disabled={syncStatus.isSyncing}
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5",
                  syncStatus.isSyncing && "animate-spin",
                )}
              />
              <span>{dict.status.syncNow}</span>
            </Button>
          </div>
        )}

        {/* Migrated Guest Progress Success Toast */}
        {guestMigratedNotice && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{guestMigratedNotice}</span>
            </span>
            <button
              type="button"
              onClick={dismissGuestMigratedNotice}
              aria-label={dict.common.close}
              className="p-1 text-emerald-800 hover:opacity-75 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/90 bg-white/90 backdrop-blur-xl safe-pb lg:hidden"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {PRACTICE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setAccountOpen(false)}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  active ? "text-indigo-600 font-semibold" : "text-slate-500",
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-[68px]">
                  {dict.nav[item.key]}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setAccountOpen((v) => !v)}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer",
              accountOpen ? "text-indigo-600 font-semibold" : "text-slate-500",
            )}
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-[10px] font-bold text-white">
              {userInitial}
            </span>
            <span>{sectionLabels.account}</span>
          </button>
        </div>
      </nav>

      {/* Mobile Account Sheet */}
      {accountOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-xs lg:hidden"
          onClick={() => setAccountOpen(false)}
        >
          <div
            className="absolute bottom-16 inset-x-3 mb-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl space-y-4 max-h-[75dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white">
                  {userInitial}
                </span>
                <span className="truncate text-base font-bold text-slate-900">
                  {userDisplay}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAccountOpen(false)}
                aria-label={dict.common.close}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isGuest && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-center justify-between gap-2">
                <span className="text-xs text-amber-900">{guestBannerText.note}</span>
                <Button asChild size="sm" variant="primary">
                  <Link href="/login?upgrade=guest" onClick={() => setAccountOpen(false)}>
                    {guestBannerText.cta}
                  </Link>
                </Button>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-center"
                onClick={() => void handleSignOut()}
              >
                <LogOut className="h-4 w-4" />
                <span>{isGuest ? guestBannerText.exit : dict.common.signOut}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
