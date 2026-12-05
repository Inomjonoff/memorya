"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  CloudOff,
  Compass,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { InterfaceLanguageSwitch } from "@/components/layout/language-switch";
import { useAppContext } from "@/components/providers/app-provider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function AppShell({
  userEmail,
  children,
}: {
  userEmail: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { dict, language, setLanguage, isOnline, syncStatus, triggerSync } =
    useAppContext();
  const [moreOpen, setMoreOpen] = useState(false);

  const navItems = [
    { href: "/dashboard", label: dict.nav.dashboard, icon: LayoutDashboard },
    { href: "/vocabulary", label: dict.nav.vocabulary, icon: BookOpen },
    { href: "/learn", label: dict.nav.learn, icon: GraduationCap },
    { href: "/review", label: dict.nav.review, icon: Brain },
    { href: "/grammar", label: dict.nav.grammar, icon: BookMarked },
    { href: "/instructor", label: dict.nav.instructor, icon: Bot },
    { href: "/quiz", label: dict.nav.quiz, icon: CheckCircle2 },
    { href: "/recommendations", label: dict.nav.recommendations, icon: Sparkles },
    { href: "/statistics", label: dict.nav.statistics, icon: BarChart3 },
    { href: "/settings", label: dict.nav.settings, icon: Settings },
  ];

  const mobilePrimary = navItems.slice(0, 4);
  const mobileSecondary = navItems.slice(4);

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-[#faf8f4] text-[#142130] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#e5dfd3] bg-[#f7f4ed] px-4 py-6 justify-between">
        <div className="space-y-6">
          <Link href="/dashboard" className="block px-2">
            <MemoryaLogo />
          </Link>

          <nav className="space-y-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#142130] text-[#faf8f4] shadow-xs"
                      : "text-[#4a5766] hover:bg-[#eae5db]/80 hover:text-[#142130]",
                  )}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[#e5dfd3] pt-4">
          {/* Interface-only language switcher */}
          <div className="space-y-1.5">
            <p className="px-1 text-[11px] font-medium uppercase tracking-wider text-[#7c8794]">
              {dict.langSwitch.label}
            </p>
            <InterfaceLanguageSwitch
              value={language}
              onChange={setLanguage}
              label={dict.langSwitch.label}
            />
          </div>

          {/* Connection & Sync Pill */}
          <div className="rounded-xl border border-[#e5dfd3] bg-white p-3 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium">
                {isOnline ? (
                  <>
                    <Wifi className="h-3.5 w-3.5 text-[#1f6e6c]" />
                    <span className="text-[#134a49]">{dict.status.online}</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="h-3.5 w-3.5 text-[#c27d2c]" />
                    <span className="text-[#8a5415]">{dict.status.offline}</span>
                  </>
                )}
              </span>
              {syncStatus.pendingCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={() => void triggerSync()}
                  className="inline-flex items-center gap-1 text-[#1f6e6c] hover:underline font-medium cursor-pointer"
                >
                  <RefreshCw
                    className={cn("h-3 w-3", syncStatus.isSyncing && "animate-spin")}
                  />
                  {dict.status.syncNow}
                </button>
              )}
            </div>
            {syncStatus.pendingCount > 0 && (
              <p className="text-[#8a5415]">
                {syncStatus.pendingCount} {dict.status.pendingSync}
              </p>
            )}
            {syncStatus.lastError && (
              <p className="text-[#b4433d] line-clamp-2">{syncStatus.lastError}</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#142130]">
                {userEmail ?? "Owner Account"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label={dict.common.signOut}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#556372] hover:bg-[#eae5db] hover:text-[#142130] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e5dfd3] bg-[#faf8f4]/95 px-4 py-2.5 backdrop-blur-sm safe-pt lg:hidden">
        <Link href="/dashboard" className="min-h-11 flex items-center">
          <MemoryaLogo />
        </Link>

        <div className="flex items-center gap-1.5">
          <InterfaceLanguageSwitch
            value={language}
            onChange={setLanguage}
            variant="cycle"
            label={dict.langSwitch.label}
          />

          <button
            type="button"
            onClick={() => {
              if (isOnline && syncStatus.pendingCount > 0) void triggerSync();
            }}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
              isOnline
                ? "border-[#bfe0dd] bg-[#e6f2f1] text-[#134a49]"
                : "border-[#ebd4b0] bg-[#fbf2e3] text-[#8a5415]",
            )}
          >
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <CloudOff className="h-3.5 w-3.5" />
            )}
            <span>
              {syncStatus.isSyncing
                ? dict.status.syncing
                : syncStatus.pendingCount > 0
                  ? `${syncStatus.pendingCount}`
                  : isOnline
                    ? dict.status.online
                    : dict.status.offline}
            </span>
          </button>

          <Link
            href="/vocabulary?tab=analyze"
            aria-label={dict.vocabulary.analyzeAi}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#e5dfd3] bg-white text-[#1f6e6c]"
          >
            <Compass className="h-5 w-5" />
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-68 pb-24 lg:pb-10">
        {!isOnline && (
          <div className="border-b border-[#ebd4b0] bg-[#fbf2e3] px-4 py-2 text-xs text-[#8a5415]">
            <div className="mx-auto max-w-5xl flex items-center gap-2">
              <CloudOff className="h-4 w-4 shrink-0" />
              <span>{dict.status.offlineReadOnlyNotice}</span>
            </div>
          </div>
        )}
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-7 animate-folio">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation (iPhone-first >= 44px touch targets + safe area) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5dfd3] bg-[#faf8f4]/96 backdrop-blur-md safe-pb lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1.5">
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "text-[#1f6e6c] bg-[#e6f2f1]/70"
                    : "text-[#556372]",
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium cursor-pointer",
              moreOpen || mobileSecondary.some((m) => pathname.startsWith(m.href))
                ? "text-[#1f6e6c] bg-[#e6f2f1]/70"
                : "text-[#556372]",
            )}
          >
            {moreOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            <span>{dict.nav.more}</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Drawer for Quiz, AI Recommendations, Statistics, Settings */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#142130]/35 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="absolute inset-x-0 bottom-20 mx-3 rounded-2xl border border-[#e5dfd3] bg-[#faf8f4] p-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-2 gap-2">
              {mobileSecondary.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex min-h-12 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium",
                      active
                        ? "border-[#1f6e6c] bg-[#e6f2f1] text-[#134a49]"
                        : "border-[#e5dfd3] bg-white text-[#142130]",
                    )}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-2.5 border-t border-[#e5dfd3] pt-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-medium text-[#556372]">
                  {dict.langSwitch.label}
                </span>
                <InterfaceLanguageSwitch
                  value={language}
                  onChange={setLanguage}
                  label={dict.langSwitch.label}
                  className="w-36"
                />
              </div>
              <div className="flex items-center justify-between px-1">
                <span className="truncate text-xs text-[#556372]">
                  {userEmail ?? "Owner"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#b4433d] hover:bg-[#fae9e8] cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  {dict.common.signOut}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
