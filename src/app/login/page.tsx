"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, KeyRound, Lock, Mail } from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { InterfaceLanguageSwitch } from "@/components/layout/language-switch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { usePublicInterfaceLanguage } from "@/lib/i18n/client-lang";
import { getDictionary } from "@/lib/i18n/messages";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const configured = isSupabaseConfigured();

  const { language, selectedLanguage, setPublicLanguage } =
    usePublicInterfaceLanguage();
  const dict = getDictionary(language);

  const initialMode = searchParams.get("mode");
  const [mode, setMode] = useState<"signin" | "signup">(() =>
    initialMode === "signup" || initialMode === "setup" ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      setErrorMsg(dict.auth.setupNoticeBody);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const supabase = createClient();
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (selectedLanguage) {
          await fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ interface_language: selectedLanguage }),
          }).catch(() => undefined);
        }
        router.push("/dashboard");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim() || email.split("@")[0],
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          if (selectedLanguage) {
            await fetch("/api/profile", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ interface_language: selectedLanguage }),
            }).catch(() => undefined);
          }
          router.push("/dashboard");
          router.refresh();
        } else {
          setInfoMsg(dict.auth.accountCreatedMsg);
        }
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#faf8f4] px-4 py-8 flex flex-col items-center justify-center relative">
      <div className="w-full max-w-md flex items-center justify-between gap-2 mb-4">
        <Link
          href="/welcome"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[#556372] hover:bg-[#f2efe8] hover:text-[#142130]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{dict.auth.backToWelcome}</span>
        </Link>

        <InterfaceLanguageSwitch
          value={language}
          onChange={setPublicLanguage}
          label={dict.langSwitch.label}
          className="w-36"
        />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <MemoryaLogo />
          <p className="text-sm text-[#556372] max-w-sm pt-2">
            {dict.auth.tagline}
          </p>
        </div>

        {!configured && (
          <div className="rounded-2xl border border-[#ebd4b0] bg-[#fbf2e3] p-4 text-xs text-[#8a5415] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{dict.auth.setupNoticeTitle}</span>
            </div>
            <p className="leading-relaxed">{dict.auth.setupNoticeBody}</p>
          </div>
        )}

        <Card>
          <CardHeader className="space-y-3">
            <div className="grid grid-cols-2 rounded-xl bg-[#f2efe8] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-11 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  mode === "signin"
                    ? "bg-white text-[#142130] shadow-xs"
                    : "text-[#556372]"
                }`}
              >
                {dict.auth.signInTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-11 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  mode === "signup"
                    ? "bg-white text-[#142130] shadow-xs"
                    : "text-[#556372]"
                }`}
              >
                {dict.auth.setupTab}
              </button>
            </div>
            <div>
              <CardTitle>
                {mode === "signin"
                  ? dict.auth.signInTitle
                  : dict.auth.setupTitle}
              </CardTitle>
              <CardDescription>
                {mode === "signin"
                  ? dict.auth.signInDesc
                  : dict.auth.setupDesc}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#556372]" htmlFor="displayName">
                    {dict.auth.displayNameLabel}
                  </label>
                  <Input
                    id="displayName"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={dict.auth.displayNamePlaceholder}
                    autoComplete="name"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#556372]" htmlFor="email">
                  {dict.auth.emailLabel}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#7c8794]" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#556372]" htmlFor="password">
                  {dict.auth.passwordLabel}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#7c8794]" />
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    className="pl-10"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] px-3.5 py-2.5 text-xs text-[#8f2e29]">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1] px-3.5 py-2.5 text-xs text-[#134a49]">
                  {infoMsg}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full"
                size="lg"
              >
                <Lock className="h-4 w-4" />
                <span>
                  {loading
                    ? dict.auth.waitingBtn
                    : mode === "signin"
                      ? dict.auth.signInBtn
                      : dict.auth.createAccountBtn}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#faf8f4] flex items-center justify-center text-sm text-[#556372]">
          MEMORYA...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
