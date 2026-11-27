"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, KeyRound, Lock, Mail } from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<"signin" | "setup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      setErrorMsg(
        "Supabase environment variables are not configured yet. Update .env.local first.",
      );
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
          router.push("/dashboard");
          router.refresh();
        } else {
          setInfoMsg(
            "Owner account created. Check your email confirmation link or confirm the user in Supabase Auth Dashboard.",
          );
        }
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#faf8f4] px-4 py-10 flex flex-col items-center justify-center">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <MemoryaLogo />
          <p className="text-sm text-[#556372] max-w-sm pt-2">
            Shaxsiy ingliz tili lug&apos;ati · CEFR A1–C2 · FSRS aqlli takrorlash · Gemini AI
          </p>
        </div>

        {!configured && (
          <div className="rounded-2xl border border-[#ebd4b0] bg-[#fbf2e3] p-4 text-xs text-[#8a5415] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Supabase sozlanishi kutilmoqda (.env.local)</span>
            </div>
            <p className="leading-relaxed">
              <code>NEXT_PUBLIC_SUPABASE_URL</code> va{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> qiymatlarini{" "}
              <code>.env.local</code> fayliga kiriting va migratsiyalarni ishga tushiring.
            </p>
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
                Kirish / Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("setup");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-11 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  mode === "setup"
                    ? "bg-white text-[#142130] shadow-xs"
                    : "text-[#556372]"
                }`}
              >
                Egasi hisobi / Owner Setup
              </button>
            </div>
            <div>
              <CardTitle>
                {mode === "signin"
                  ? "Shaxsiy kabinetga kirish"
                  : "Shaxsiy egasi hisobini yaratish"}
              </CardTitle>
              <CardDescription>
                {mode === "signin"
                  ? "MEMORYA faqat shaxsiy foydalanish uchun himoyalangan."
                  : "Ilovani birinchi marta ishga tushirishda asosiy hisob yarating (Supabase Dashboard orqali ochiq ro'yxatdan o'tishni o'chirib qo'yish tavsiya etiladi)."}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "setup" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#556372]" htmlFor="displayName">
                    Ismingiz / Display name
                  </label>
                  <Input
                    id="displayName"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Masalan: Naim"
                    autoComplete="name"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#556372]" htmlFor="email">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#7c8794]" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    autoComplete="email"
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#556372]" htmlFor="password">
                  Parol / Password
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
                    ? "Kutilmoqda..."
                    : mode === "signin"
                      ? "Kirish"
                      : "Hisob yaratish"}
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
