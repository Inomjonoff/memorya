"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ExternalLink, Loader2 } from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { Button } from "@/components/ui/button";
import { resolveBrowserOAuthOrigin } from "@/lib/config/site";
import {
  normalizeInterfaceLangParam,
  sanitizeAuthNextPath,
} from "@/lib/supabase/auth-helpers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

function AndroidGoogleStartContent() {
  const searchParams = useSearchParams();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const safeNext = sanitizeAuthNextPath(searchParams.get("next"));
  const lang = normalizeInterfaceLangParam(searchParams.get("lang")) ?? "uz";

  const beginOAuth = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setErrorMsg("Supabase configuration is missing.");
      return;
    }

    try {
      const isHttps = window.location.protocol === "https:";
      const cookieFlags = `Path=/; Max-Age=600; SameSite=Lax${isHttps ? "; Secure" : ""}`;
      document.cookie = `memorya_auth_android=1; ${cookieFlags}`;
      document.cookie = `memorya_auth_next=${encodeURIComponent(safeNext)}; ${cookieFlags}`;
      document.cookie = `memorya_auth_lang=${encodeURIComponent(lang)}; ${cookieFlags}`;

      const supabase = createClient();
      const callbackUrl = new URL(
        "/auth/callback",
        resolveBrowserOAuthOrigin(window.location.origin),
      ).toString();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });

      if (error) {
        setErrorMsg(error.message);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not open Google Sign-In.",
      );
    }
  }, [lang, safeNext]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) {
        void beginOAuth();
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [beginOAuth]);

  function handleRetry() {
    setErrorMsg(null);
    void beginOAuth();
  }

  return (
    <div className="min-h-dvh bg-[#faf8f4] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-sm rounded-2xl border border-[#e5dfd3] bg-white p-6 text-center shadow-[0_10px_28px_rgba(20,33,48,0.06)] space-y-4">
        <div className="flex justify-center">
          <MemoryaLogo />
        </div>

        {errorMsg ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-[#efc4c0] bg-[#fbeaea] p-3 text-left text-xs text-[#9e332e]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <div className="flex flex-col gap-2">
              <Button type="button" variant="primary" onClick={handleRetry}>
                Try Again
              </Button>
              <Button asChild variant="outline">
                <a href={`memorya://auth#error=${encodeURIComponent(errorMsg)}`}>
                  <ExternalLink className="h-4 w-4" />
                  <span>Return to MEMORYA App</span>
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 py-2">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#1f6e6c]" />
            <h1 className="font-serif text-xl font-semibold text-[#142130]">
              {lang === "uz"
                ? "Google orqali kirilmoqda..."
                : lang === "ru"
                  ? "Вход через Google..."
                  : "Opening Google Sign-In..."}
            </h1>
            <p className="text-xs text-[#556372]">
              {lang === "uz"
                ? "Hisobni tanlaganingizdan so'ng avtomatik MEMORYA ilovasiga qaytasiz."
                : lang === "ru"
                  ? "После выбора аккаунта вы автоматически вернётесь в MEMORYA."
                  : "After choosing your Google account you will return to the MEMORYA app."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AndroidStartPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#faf8f4] flex items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#1f6e6c]" />
        </div>
      }
    >
      <AndroidGoogleStartContent />
    </Suspense>
  );
}
