"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Compass,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { MemoryaLogo } from "@/components/brand/memorya-logo";
import { InterfaceLanguageSwitch } from "@/components/layout/language-switch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { startGuestSession } from "@/lib/auth/guest-client";
import { resolveBrowserOAuthOrigin } from "@/lib/config/site";
import { usePublicInterfaceLanguage } from "@/lib/i18n/client-lang";
import { getDictionary } from "@/lib/i18n/messages";
import {
  isUnsupportedOAuthProviderError,
  sanitizeAuthNextPath,
} from "@/lib/supabase/auth-helpers";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { isRunningInMemoryaAndroid } from "@/lib/tts/client";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.19 7.19 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.28A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0 fill-current"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
    </svg>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const configured = isSupabaseConfigured();

  const { language, selectedLanguage, setPublicLanguage } =
    usePublicInterfaceLanguage();
  const dict = getDictionary(language);

  const initialMode = searchParams.get("mode");
  const isUpgradeFromGuest = searchParams.get("upgrade") === "guest";
  const isExpiredGuest = searchParams.get("expired") === "guest";
  const safeNext = sanitizeAuthNextPath(searchParams.get("next"));
  const callbackError = searchParams.get("error");

  const [mode, setMode] = useState<"signin" | "signup">(() =>
    isUpgradeFromGuest || initialMode === "signup" || initialMode === "setup"
      ? "signup"
      : "signin",
  );
  const [guestLoading, setGuestLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<"google" | "apple" | null>(null);
  const [appleNotice, setAppleNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [inAndroidApp, setInAndroidApp] = useState(false);
  const [hasNativeGoogleBridge, setHasNativeGoogleBridge] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
      setInAndroidApp(isRunningInMemoryaAndroid() || /; wv\)/i.test(ua));
      setHasNativeGoogleBridge(
        typeof window !== "undefined" &&
          Boolean(window.MemoryaAndroid?.startGoogleSignIn),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  function persistOAuthStateCookies() {
    const chosenLang = selectedLanguage || language;
    const isHttps = window.location.protocol === "https:";
    const cookieFlags = `Path=/; Max-Age=600; SameSite=Lax${isHttps ? "; Secure" : ""}`;
    document.cookie = `memorya_auth_next=${encodeURIComponent(safeNext)}; ${cookieFlags}`;
    document.cookie = `memorya_auth_lang=${encodeURIComponent(chosenLang)}; ${cookieFlags}`;
  }

  async function handleOAuth(provider: "google" | "apple") {
    if (!configured) {
      setErrorMsg(dict.auth.setupNoticeBody);
      return;
    }

    setErrorMsg(null);
    setInfoMsg(null);
    setAppleNotice(null);
    setOauthProvider(provider);

    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      let appleEnabled = false;
      if (supabaseUrl && anonKey) {
        const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: anonKey },
        }).catch(() => null);
        if (settingsRes?.ok) {
          const settings = (await settingsRes.json().catch(() => null)) as {
            external?: Record<string, boolean>;
          } | null;
          appleEnabled = Boolean(settings?.external?.apple);
          if (settings?.external && settings.external[provider] === false) {
            if (provider === "apple") {
              setAppleNotice(dict.auth.appleComingSoon);
            } else {
              setErrorMsg(
                `${dict.auth.oauthProviderNotEnabled} (${provider.toUpperCase()})`,
              );
            }
            setOauthProvider(null);
            return;
          }
        }
      }

      if (provider === "apple" && !appleEnabled) {
        setAppleNotice(dict.auth.appleComingSoon);
        setOauthProvider(null);
        return;
      }

      const chosenLang = selectedLanguage || language;

      const oauthOrigin = resolveBrowserOAuthOrigin(window.location.origin);

      if (provider === "google" && isRunningInMemoryaAndroid() && window.MemoryaAndroid?.startGoogleSignIn) {
        const startUrl = new URL("/auth/android-start", oauthOrigin);
        startUrl.searchParams.set("next", safeNext);
        startUrl.searchParams.set("lang", chosenLang);
        window.MemoryaAndroid.startGoogleSignIn(startUrl.toString());
        setTimeout(() => {
          setOauthProvider(null);
        }, 1500);
        return;
      }

      const supabase = createClient();
      persistOAuthStateCookies();

      // Keep redirectTo free of query parameters so exact Supabase Redirect URL allowlist entries match cleanly.
      const callbackUrl = new URL("/auth/callback", oauthOrigin).toString();

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl,
        },
      });

      if (error) {
        if (provider === "apple" && isUnsupportedOAuthProviderError(error.message)) {
          setAppleNotice(dict.auth.appleComingSoon);
        } else {
          setErrorMsg(
            isUnsupportedOAuthProviderError(error.message)
              ? `${dict.auth.oauthProviderNotEnabled} (${provider.toUpperCase()})`
              : error.message,
          );
        }
        setOauthProvider(null);
      }
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : "OAuth authentication failed.",
      );
      setOauthProvider(null);
    }
  }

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
        router.push(safeNext);
        router.refresh();
      } else {
        persistOAuthStateCookies();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim() || email.split("@")[0],
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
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
          router.push(safeNext);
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

  async function handleGuestEntry() {
    setErrorMsg(null);
    setGuestLoading(true);
    const res = await startGuestSession(selectedLanguage || language);
    if (!res.ok) {
      setErrorMsg(res.error || "Failed to enter guest mode.");
      setGuestLoading(false);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  const displayedError =
    errorMsg ??
    (callbackError === "auth_callback_failed"
      ? "Authentication verification failed. Please try again."
      : callbackError);

  const supabaseCallbackUri = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/callback`
    : "";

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

        {isUpgradeFromGuest && (
          <div className="rounded-2xl border border-[#bfe0dd] bg-[#eef7f6] p-4 text-xs text-[#134a49] flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#1f6e6c]" />
            <p className="leading-relaxed">
              {language === "uz"
                ? "Mehmon rejimida to'plagan barcha so'zlaringiz, jadvallar va grammatika natijalaringiz ro'yxatdan o'tganingizdan so'ng avtomatik hisobingizga o'tkaziladi."
                : language === "ru"
                  ? "Все слова, таблицы и прогресс из гостевого режима автоматически перенесутся в ваш аккаунт сразу после регистрации или входа."
                  : "All words, reference table drills, and grammar scores from your guest session will transfer automatically once you sign up or sign in."}
            </p>
          </div>
        )}

        {isExpiredGuest && (
          <div className="rounded-2xl border border-[#ebd4b0] bg-[#fbf2e3] p-4 text-xs text-[#8a5415] flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {language === "uz"
                ? "Avvalgi mehmon sessiyangiz 7 kun faol bo'lmaganligi sababli tozalandi. Yangi mehmon sessiyasini boshlashingiz yoki doimiy hisob ochishingiz mumkin."
                : language === "ru"
                  ? "Предыдущая гостевая сессия была очищена через 7 дней неактивности. Вы можете начать заново как гость или создать аккаунт."
                  : "Your previous guest session was cleaned up after 7 days of inactivity. You can start fresh as a guest or create a permanent account."}
            </p>
          </div>
        )}

        {!isUpgradeFromGuest && (
          <div className="rounded-2xl border border-[#d9d0c1] bg-white p-4 shadow-xs space-y-2.5">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={guestLoading || loading || oauthProvider !== null}
              onClick={() => void handleGuestEntry()}
            >
              {guestLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Compass className="h-4 w-4" />
              )}
              <span>{dict.auth.tryAsGuest}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="text-[11px] leading-relaxed text-[#556372] text-center">
              {dict.auth.guestHint}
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

          <CardContent className="space-y-4">
            {/* OAuth Providers: Google & Apple */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loading || oauthProvider !== null}
                onClick={() => void handleOAuth("google")}
                className="flex w-full min-h-11 items-center justify-center gap-2.5 rounded-xl border border-[#d3cab9] bg-white px-4 text-sm font-medium text-[#142130] transition-colors hover:bg-[#f7f4ed] disabled:opacity-50 cursor-pointer"
              >
                {oauthProvider === "google" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#1f6e6c]" />
                ) : (
                  <GoogleIcon />
                )}
                <span>{dict.auth.continueWithGoogle}</span>
              </button>

              <button
                type="button"
                disabled={loading || oauthProvider !== null}
                onClick={() => void handleOAuth("apple")}
                className="flex w-full min-h-11 items-center justify-center gap-2.5 rounded-xl border border-[#142130] bg-[#142130] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1e2f44] disabled:opacity-50 cursor-pointer"
              >
                {oauthProvider === "apple" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <AppleIcon />
                )}
                <span>{dict.auth.continueWithApple}</span>
              </button>

              {appleNotice && (
                <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1] px-3.5 py-2.5 text-xs text-[#134a49]">
                  {appleNotice}
                </div>
              )}

              {inAndroidApp && !hasNativeGoogleBridge && (
                <div className="rounded-xl border border-[#ebd4b0] bg-[#fbf2e3] px-3.5 py-2.5 text-xs text-[#8a5415] space-y-2">
                  <p>
                    {language === "uz"
                      ? "Android ilova ichida Google kirish uchun yangi APK versiyasini yuklang yoki quyidagi Email va parol orqali kiring."
                      : language === "ru"
                        ? "Для входа через Google обновите APK или войдите по Email и паролю ниже."
                        : "Update the APK for Chrome Custom Tab Google Sign-In or sign in with Email & password below."}
                  </p>
                </div>
              )}
            </div>

            <div className="relative flex items-center py-1">
              <div className="grow border-t border-[#e5dfd3]" />
              <span className="shrink-0 px-3 text-xs text-[#7c8794]">
                {dict.auth.orWithEmail}
              </span>
              <div className="grow border-t border-[#e5dfd3]" />
            </div>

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

              {displayedError && (
                <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] px-3.5 py-2.5 text-xs text-[#8f2e29] space-y-1">
                  <p>{displayedError}</p>
                  {displayedError.includes(dict.auth.oauthProviderNotEnabled) &&
                    supabaseCallbackUri && (
                      <p className="font-mono text-[10px] break-all opacity-90">
                        {dict.auth.oauthRedirectHint} {supabaseCallbackUri}
                      </p>
                    )}
                </div>
              )}

              {infoMsg && (
                <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1] px-3.5 py-2.5 text-xs text-[#134a49]">
                  {infoMsg}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading || oauthProvider !== null}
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
