"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Compass,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Smartphone,
  Table2,
} from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { InterfaceLanguageSwitch } from "@/components/layout/language-switch";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PronunciationControls, SpeakButton } from "@/components/ui/speak-button";
import { startGuestSession } from "@/lib/auth/guest-client";
import { usePublicInterfaceLanguage } from "@/lib/i18n/client-lang";
import { getDictionary } from "@/lib/i18n/messages";

const CEFR_PILLS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export function WelcomeView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const router = useRouter();
  const { language, setPublicLanguage } = usePublicInterfaceLanguage();
  const dict = getDictionary(language);
  const [revealSpecimen, setRevealSpecimen] = useState(true);
  const [guestLoading, setGuestLoading] = useState(false);

  const pillarIcons = [BookOpen, Table2, Brain, Smartphone];

  async function handleStartGuest() {
    setGuestLoading(true);
    const res = await startGuestSession(language);
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
      return;
    }
    setGuestLoading(false);
    router.push("/login");
  }

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      {/* Top Studio Header */}
      <header className="border-b border-slate-200 bg-slate-50/95 sticky top-0 z-20 backdrop-blur-sm safe-pt">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/welcome" className="shrink-0">
            <MemoryaLogo />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <InterfaceLanguageSwitch
              value={language}
              onChange={setPublicLanguage}
              label={dict.langSwitch.label}
              className="w-32 sm:w-36"
            />
            {isAuthenticated ? (
              <Button asChild variant="primary" size="sm">
                <Link href="/dashboard">
                  <span>{dict.welcome.ctaOpenApp}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                <Link href="/login">
                  <span>{dict.welcome.ctaSignIn}</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-16 space-y-16">
        {/* Asymmetric Editorial Hero */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6 animate-folio">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-indigo-700 shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
              <span>{dict.welcome.eyebrow}</span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-tight leading-[1.08] text-slate-900">
              {dict.welcome.title}
            </h1>

            <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
              {dict.welcome.subtitle}
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <Button asChild variant="primary" size="lg">
                  <Link href="/dashboard">
                    <span>{dict.welcome.ctaOpenApp}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={guestLoading}
                    onClick={() => void handleStartGuest()}
                  >
                    {guestLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Compass className="h-4 w-4" />
                    )}
                    <span>{dict.welcome.ctaGuest}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>

                  <Button asChild variant="outline" size="lg">
                    <Link href="/login">
                      <span>{dict.welcome.ctaSignIn}</span>
                    </Link>
                  </Button>

                  <Button asChild variant="ghost" size="lg">
                    <Link href="/login?mode=signup">
                      <span>{dict.welcome.ctaSetup}</span>
                    </Link>
                  </Button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-1.5">
                {CEFR_PILLS.map((lvl) => (
                  <CefrBadge key={lvl} level={lvl} />
                ))}
              </div>
              <span className="text-xs text-slate-500">
                · 1,410+ table entries & A1–C2 grammar
              </span>
            </div>

            <div>
              <a
                href="/downloads/memorya-android.apk"
                download="MEMORYA-v2.0-Android.apk"
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50 transition-colors"
              >
                <Download className="h-3.5 w-3.5 text-indigo-600" />
                <span>Android APK (.apk)</span>
              </a>
            </div>
          </div>

          {/* Right Column: Interactive Notebook Specimen */}
          <div className="lg:col-span-5">
            <Card className="overflow-hidden border-slate-300 bg-white shadow-md">
              <div className="border-b border-slate-100 bg-slate-50 px-5 py-3 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-indigo-700">
                  {dict.welcome.specimenBadge}
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">adjective</Badge>
                  <CefrBadge level="B2" />
                </div>
              </div>

              <CardContent className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-3xl font-semibold text-slate-900">
                      resilient
                    </h2>
                    <p className="mt-1 font-mono text-sm text-slate-600">
                      /rɪˈzɪl.jənt/
                    </p>
                  </div>
                  <PronunciationControls text="resilient" />
                </div>

                <p className="text-sm leading-relaxed text-slate-800">
                  Able to recover quickly and keep going after difficulty or change.
                </p>

                <button
                  type="button"
                  onClick={() => setRevealSpecimen((v) => !v)}
                  className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  {revealSpecimen ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>{dict.welcome.specimenHide}</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>{dict.welcome.specimenReveal}</span>
                    </>
                  )}
                </button>

                {revealSpecimen && (
                  <div className="space-y-3 border-t border-slate-100 pt-3.5">
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
                          O&apos;zbekcha
                        </span>
                        <span className="mt-1 block font-semibold text-slate-900">
                          bardoshli, matonatli
                        </span>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                          Русский
                        </span>
                        <span className="mt-1 block font-semibold text-slate-900">
                          стойкий, упорный
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-slate-900">
                          &ldquo;Resilient learners stay calm when a word takes three tries.&rdquo;
                        </p>
                        <SpeakButton
                          text="Resilient learners stay calm when a word takes three tries."
                          variant="ghost"
                          ariaLabel="Speak example"
                        />
                      </div>
                      <p className="text-indigo-700">
                        Matonatli o&apos;rganuvchilar so&apos;z uch urinishda esda qolsa ham xotirjam davom etadi.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 text-[11px] text-slate-600">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600 mt-0.5" />
                  <span>{dict.welcome.specimenNote}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Studio Overview Grid */}
        <section className="space-y-6 border-t border-slate-200 pt-12">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900">
              {dict.welcome.pillarsTitle}
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {dict.welcome.pillars.map((pillar, idx) => {
              const Icon = pillarIcons[idx] ?? BookOpen;
              return (
                <Card key={pillar.title} className="bg-white border-slate-200">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        0{idx + 1}
                      </span>
                    </div>
                    <h3 className="font-semibold text-base text-slate-900">
                      {pillar.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-600">
                      {pillar.body}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-slate-200 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>{dict.welcome.privateNote}</span>
          <span className="font-mono">MEMORYA · Studio Edition</span>
        </footer>
      </main>
    </div>
  );
}
