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
  ClipboardCheck,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  UserPlus,
  WifiOff,
  X,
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
];

const INSIGHTS_ITEMS: NavItem[] = [
  { key: "recommendations", href: "/recommendations", icon: Sparkles },
  { key: "statistics", href: "/statistics", icon: BarChart3 },
  { key: "settings", href: "/settings", icon: Settings },
];

const ALL_NAV_ITEMS: NavItem[] = [
  ...PRACTICE_ITEMS,
  ...LIBRARY_ITEMS,
  ...INSIGHTS_ITEMS,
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
  const [moreOpen, setMoreOpen] = useState(false);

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

  const mobilePrimary: NavItem[] = [
    PRACTICE_ITEMS[0]!,
    LIBRARY_ITEMS[0]!,
    PRACTICE_ITEMS[1]!,
    PRACTICE_ITEMS[2]!,
  ];

  const sectionLabels =
    language === "uz"
      ? { practice: "Mashg'ulot", library: "Kutubxona", insights: "Tahlil" }
      : language === "ru"
        ? { practice: "Практика", library: "База знаний", insights: "Анализ" }
        : { practice: "Practice", library: "Library", insights: "Insights" };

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
    { label: sectionLabels.practice, items: PRACTICE_ITEMS },
    { label: sectionLabels.library, items: LIBRARY_ITEMS },
    { label: sectionLabels.insights, items: INSIGHTS_ITEMS },
  ];

  return (
    <div className="min-h-dvh bg-[#faf8f4] text-[#142130] flex flex-col lg:flex-row">
      {/* Desktop Left Studio Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#e5dfd3] bg-[#fbf9f5]">
        <div className="p-5 border-b border-[#ebe5da]">
          <Link href="/dashboard" className="block">
            <MemoryaLogo />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5"
        >
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7c8794]">
                {group.label}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                      active
                        ? "bg-[#edf6f5] text-[#134a49] shadow-2xs border border-[#cfe5e3]"
                        : "text-[#4a5766] hover:bg-[#f2efe8] hover:text-[#142130] border border-transparent",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-[#1f6e6c]" : "text-[#718090]",
                      )}
                    />
                    <span className="truncate">{dict.nav[item.key]}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#ebe5da] space-y-3 bg-[#f7f4ed]/70">
          {isGuest && (
            <div className="rounded-xl border border-[#ebd4b0] bg-[#fbf4e7] p-3 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-semibold text-[#8a5415]">
                  {guestBannerText.badge}
                </span>
                <span className="font-mono text-[10px] text-[#8a5415]">7d</span>
              </div>
              <p className="text-[11px] leading-snug text-[#6c4f24]">
                {guestBannerText.note}
              </p>
              <Button asChild variant="primary" size="sm" className="w-full">
                <Link href="/login?upgrade=guest">
                  <UserPlus className="h-3.5 w-3.5" />
                  <span className="truncate">{guestBannerText.cta}</span>
                </Link>
              </Button>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#647180]">
              {dict.langSwitch.label}
            </p>
            <InterfaceLanguageSwitch
              value={language}
              onChange={setLanguage}
              label={dict.langSwitch.label}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <span className="truncate text-[#556372]">
              {profile?.display_name ?? userEmail ?? "Learner"}
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#556372] hover:bg-[#e8e3d9] hover:text-[#142130] cursor-pointer"
              title={isGuest ? guestBannerText.exit : "Sign out"}
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        {/* Top Mobile Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#e5dfd3] bg-[#faf8f4]/95 px-4 py-2.5 backdrop-blur-sm safe-pt lg:hidden">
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
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#d3cab9] bg-white px-2.5 text-xs font-medium text-[#134a49] cursor-pointer"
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
              variant="cycle"
              value={language}
              onChange={setLanguage}
              label={dict.langSwitch.label}
            />
          </div>
        </header>

        {/* Mobile Guest Upgrade Ribbon */}
        {isGuest && (
          <Link
            href="/login?upgrade=guest"
            className="lg:hidden flex items-center justify-between gap-2 border-b border-[#ebd4b0] bg-[#fbf4e7] px-4 py-2 text-xs font-medium text-[#8a5415] hover:bg-[#f7ebd4]"
          >
            <span className="truncate">{guestBannerText.mobileCta}</span>
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#1f6e6c]" />
          </Link>
        )}

        {/* Offline Banner */}
        {!isOnline && (
          <div className="border-b border-[#ebd4b0] bg-[#fbf2e3] px-4 py-2 text-xs text-[#8a5415] flex items-center justify-between gap-2">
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

        {/* Online Sync Bar when pending mutations exist */}
        {isOnline && syncStatus.pendingCount > 0 && (
          <div className="border-b border-[#bfe0dd] bg-[#eef7f6] px-4 py-2 text-xs text-[#134a49] flex items-center justify-between gap-2">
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
          <div className="border-b border-[#bfe2cd] bg-[#e8f5ed] px-4 py-2.5 text-xs text-[#1e5c39] flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{guestMigratedNotice}</span>
            </span>
            <button
              type="button"
              onClick={dismissGuestMigratedNotice}
              aria-label="Close"
              className="p-1 text-[#1e5c39] hover:opacity-75 cursor-pointer"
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
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[#e5dfd3] bg-[#faf8f4]/95 backdrop-blur-md safe-pb lg:hidden"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  active ? "text-[#1f6e6c]" : "text-[#647180]",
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
            onClick={() => setMoreOpen((v) => !v)}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer",
              moreOpen ? "text-[#1f6e6c]" : "text-[#647180]",
            )}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>{dict.nav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#142130]/35 backdrop-blur-xs lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="absolute bottom-16 inset-x-3 mb-2 rounded-2xl border border-[#e5dfd3] bg-[#faf8f4] p-4 shadow-xl space-y-4 max-h-[75dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-serif text-base font-semibold">
                {profile?.display_name ?? userEmail ?? "MEMORYA"}
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label={dict.common.close}
                className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[#f2efe8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isGuest && (
              <div className="rounded-xl border border-[#ebd4b0] bg-[#fbf4e7] p-3 flex items-center justify-between gap-2">
                <span className="text-xs text-[#8a5415]">{guestBannerText.note}</span>
                <Button asChild size="sm" variant="primary">
                  <Link href="/login?upgrade=guest" onClick={() => setMoreOpen(false)}>
                    {guestBannerText.cta}
                  </Link>
                </Button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {ALL_NAV_ITEMS.filter(
                (i) => !mobilePrimary.some((m) => m.href === i.href),
              ).map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium",
                      active
                        ? "border-[#1f6e6c] bg-[#edf6f5] text-[#134a49]"
                        : "border-[#e5dfd3] bg-white text-[#142130]",
                    )}
                  >
                    <Icon className="h-4 w-4 text-[#1f6e6c] shrink-0" />
                    <span className="truncate">{dict.nav[item.key]}</span>
                  </Link>
                );
              })}

              <Link
                href="/vocabulary?tab=tables"
                onClick={() => setMoreOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[#e5dfd3] bg-white px-3 py-2 text-sm font-medium text-[#142130]"
              >
                <ClipboardCheck className="h-4 w-4 text-[#1f6e6c] shrink-0" />
                <span className="truncate">Tables</span>
              </Link>
            </div>

            <div className="pt-2 border-t border-[#e5dfd3] flex items-center justify-between gap-3">
              <InterfaceLanguageSwitch
                value={language}
                onChange={setLanguage}
                label={dict.langSwitch.label}
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleSignOut()}
              >
                <LogOut className="h-4 w-4" />
                <span>{isGuest ? guestBannerText.exit : "Sign out"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
