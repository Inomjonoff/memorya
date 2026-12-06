"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { InterfaceLanguageSwitch } from "@/components/layout/language-switch";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PronunciationControls, SpeakButton } from "@/components/ui/speak-button";
import { usePublicInterfaceLanguage } from "@/lib/i18n/client-lang";
import { getDictionary } from "@/lib/i18n/messages";

const CEFR_PILLS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export function WelcomeView({ isAuthenticated }: { isAuthenticated: boolean }) {
  const { language, setPublicLanguage } = usePublicInterfaceLanguage();
  const dict = getDictionary(language);
  const [revealSpecimen, setRevealSpecimen] = useState(true);

  const pillarIcons = [BookOpen, Sparkles, Brain, Smartphone];

  return (
    <div className="min-h-dvh bg-[#faf8f4] text-[#142130]">
      {/* Top Academic Navigation Bar */}
      <header className="border-b border-[#e5dfd3] bg-[#faf8f4]/95 sticky top-0 z-20 backdrop-blur-sm safe-pt">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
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
              <Button asChild variant="primary" size="sm" className="hidden sm:inline-flex">
                <Link href="/dashboard">
                  <span>{dict.welcome.ctaOpenApp}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild variant="primary" size="sm" className="hidden sm:inline-flex">
                <Link href="/login">
                  <span>{dict.welcome.ctaSignIn}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-10 sm:py-16 space-y-14">
        {/* Editorial Hero + Interactive Lexicon Specimen */}
        <section className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#bfe0dd] bg-[#e6f2f1] px-3 py-1 text-[11px] font-mono font-semibold tracking-wider text-[#134a49]">
              <span>{dict.welcome.eyebrow}</span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.12] text-[#142130]">
              {dict.welcome.title}
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#556372] max-w-xl">
              {dict.welcome.subtitle}
            </p>

            {/* Primary Actions */}
            <div className="flex flex-wrap gap-3 pt-1">
              {isAuthenticated ? (
                <Button asChild variant="primary" size="lg">
                  <Link href="/dashboard">
                    <span>{dict.welcome.ctaOpenApp}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild variant="primary" size="lg">
                    <Link href="/login">
                      <span>{dict.welcome.ctaSignIn}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href="/login?mode=signup">
                      <span>{dict.welcome.ctaSetup}</span>
                    </Link>
                  </Button>
                </>
              )}
              <Button asChild variant="secondary" size="lg">
                <a
                  href="/downloads/memorya-android.apk"
                  download="MEMORYA-v2.0-Android.apk"
                >
                  <Download className="h-4 w-4 text-[#1f6e6c]" />
                  <span>
                    {language === "uz"
                      ? "Android APK"
                      : language === "ru"
                        ? "Android APK"
                        : "Android APK"}
                  </span>
                </a>
              </Button>
            </div>

            {/* CEFR Progression Track */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {CEFR_PILLS.map((lvl) => (
                <CefrBadge key={lvl} level={lvl} />
              ))}
            </div>
          </div>

          {/* Interactive Lexicon Specimen Card */}
          <div className="lg:col-span-5">
            <Card className="border-[#d3cab9] bg-white shadow-[0_6px_24px_rgba(20,33,48,0.06)]">
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#efeae0] pb-3">
                  <Badge variant="teal" className="font-mono text-[10px]">
                    {dict.welcome.specimenBadge}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setRevealSpecimen((v) => !v)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[#1f6e6c] hover:bg-[#e6f2f1] cursor-pointer"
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
                </div>

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-serif text-3xl font-semibold text-[#142130]">
                        resilient
                      </h2>
                      <Badge variant="neutral">adjective</Badge>
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#556372]">
                      /rɪˈzɪl.jənt/
                    </p>
                  </div>
                  <PronunciationControls text="resilient" />
                </div>

                <p className="text-sm leading-relaxed text-[#142130]">
                  Able to recover quickly and adapt effectively after difficulties or setbacks.
                </p>

                {revealSpecimen && (
                  <div className="space-y-3 pt-1">
                    <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1]/60 p-3 text-xs space-y-1">
                      <p className="font-semibold text-[#134a49]">
                        UZ: bardoshli, matonatli, tez tiklanuvchi
                      </p>
                      <p className="text-[#556372]">
                        RU: стойкий, жизнестойкий, упругий
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-3 text-xs space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-[#142130]">
                          &ldquo;Resilient learners treat mistakes as diagnostic feedback.&rdquo;
                        </p>
                        <SpeakButton
                          text="Resilient learners treat mistakes as diagnostic feedback."
                          variant="ghost"
                          compact
                          ariaLabel="Pronounce example sentence"
                        />
                      </div>
                      <p className="text-[#134a49]">
                        Matonatli o&apos;rganuvchilar xatolarni foydali signal deb biladi.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-[#efeae0] text-center font-mono text-[11px]">
                  <div className="rounded-lg bg-[#fae9e8] py-1.5 text-[#8f2e29]">
                    {dict.review.again} · 1m
                  </div>
                  <div className="rounded-lg bg-[#fbf2e3] py-1.5 text-[#8a5415]">
                    {dict.review.hard} · 6m
                  </div>
                  <div className="rounded-lg bg-[#e6f2f1] py-1.5 text-[#134a49]">
                    {dict.review.good} · 10m
                  </div>
                  <div className="rounded-lg bg-[#e8f5ed] py-1.5 text-[#1e5c39]">
                    {dict.review.easy} · 4d
                  </div>
                </div>

                <p className="flex items-center gap-1.5 text-[11px] text-[#7c8794]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#1f6e6c] shrink-0" />
                  <span>{dict.welcome.specimenNote}</span>
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Four Core Pillars */}
        <section className="space-y-5">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#142130]">
            {dict.welcome.pillarsTitle}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {dict.welcome.pillars.map((pillar, idx) => {
              const Icon = pillarIcons[idx] ?? BookOpen;
              return (
                <Card key={pillar.title}>
                  <CardContent className="p-5 sm:p-6 flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#bfe0dd] bg-[#e6f2f1] text-[#1f6e6c]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-serif text-lg font-semibold text-[#142130]">
                        {pillar.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#556372]">
                        {pillar.body}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e5dfd3] bg-[#f7f4ed] py-6">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#556372]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1f6e6c] shrink-0" />
            <span>{dict.welcome.privateNote}</span>
          </div>
          <span className="font-mono">MEMORYA · {dict.brandTagline}</span>
        </div>
      </footer>
    </div>
  );
}
