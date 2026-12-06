"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { Button } from "@/components/ui/button";
import {
  normalizeInterfaceLangParam,
  sanitizeAuthNextPath,
} from "@/lib/supabase/auth-helpers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function AndroidCompletePage() {
  const [status, setStatus] = useState<"completing" | "done" | "error">("completing");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeSession() {
      const hashRaw =
        typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : "";
      const params = new URLSearchParams(hashRaw);

      if (typeof window !== "undefined" && window.location.hash) {
        window.history.replaceState(null, "", "/auth/android-complete");
      }

      const authError = params.get("error");
      if (authError) {
        if (!active) return;
        setErrorMsg(authError);
        setStatus("error");
        return;
      }

      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      const nextPath = sanitizeAuthNextPath(params.get("next"));
      const preferredLang = normalizeInterfaceLangParam(params.get("lang"));

      if (!accessToken || !refreshToken) {
        if (!active) return;
        setErrorMsg("Sign-in session tokens were missing. Please try again.");
        setStatus("error");
        return;
      }

      if (!isSupabaseConfigured()) {
        if (!active) return;
        setErrorMsg("Supabase configuration is missing.");
        setStatus("error");
        return;
      }

      try {
        const supabase = createClient();
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) {
          if (!active) return;
          setErrorMsg(error.message);
          setStatus("error");
          return;
        }

        if (preferredLang) {
          try {
            window.localStorage.setItem("memorya_ui_lang", preferredLang);
          } catch {
            // Ignore restricted storage mode
          }
          await fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ interface_language: preferredLang }),
          }).catch(() => undefined);
        }

        window.MemoryaAndroid?.flushCookies?.();

        if (!active) return;
        setStatus("done");
        window.location.replace(nextPath);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Could not complete sign-in.",
        );
        setStatus("error");
      }
    }

    void completeSession();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-dvh bg-[#faf8f4] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-sm rounded-2xl border border-[#e5dfd3] bg-white p-6 text-center shadow-[0_10px_28px_rgba(20,33,48,0.06)] space-y-4">
        <div className="flex justify-center">
          <MemoryaLogo />
        </div>

        {status === "error" ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-[#efc4c0] bg-[#fbeaea] p-3 text-left text-xs text-[#9e332e]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <Button asChild variant="primary" className="w-full">
              <Link href="/login">Back to Sign In</Link>
            </Button>
          </div>
        ) : status === "done" ? (
          <div className="space-y-2 py-2">
            <CheckCircle2 className="mx-auto h-7 w-7 text-[#1f6e6c]" />
            <h1 className="font-serif text-xl font-semibold text-[#142130]">
              MEMORYA tayyor
            </h1>
          </div>
        ) : (
          <div className="space-y-2 py-2">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#1f6e6c]" />
            <h1 className="font-serif text-xl font-semibold text-[#142130]">
              Hisob bog&apos;lanmoqda...
            </h1>
            <p className="text-xs text-[#556372]">
              Google sessiyasi ilovaga saqlanmoqda.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
