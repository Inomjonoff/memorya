import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getCanonicalSiteOrigin,
  shouldRedirectHostToCanonical,
} from "@/lib/config/site";
import { ensureUserProfile } from "@/lib/data/vocabulary-service";
import {
  normalizeInterfaceLangParam,
  sanitizeAuthNextPath,
} from "@/lib/supabase/auth-helpers";
import { createClient } from "@/lib/supabase/server";

function getSafeRedirectOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";

  if (!isLocal) {
    const cleanHost = (forwardedHost ?? url.host).split(",")[0]?.trim();
    if (cleanHost && shouldRedirectHostToCanonical(cleanHost, "/auth/callback")) {
      return getCanonicalSiteOrigin();
    }
    if (cleanHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(cleanHost)) {
      return `https://${cleanHost}`;
    }
    return getCanonicalSiteOrigin();
  }
  return url.origin;
}

function redirectWithClearedAuthCookies(destination: string): NextResponse {
  const res = NextResponse.redirect(destination);
  res.cookies.delete("memorya_auth_next");
  res.cookies.delete("memorya_auth_lang");
  res.cookies.delete("memorya_auth_android");
  return res;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function androidDeepLinkResponse(
  fragmentParams: URLSearchParams,
  allCookies: Array<{ name: string; value: string }>,
): NextResponse {
  const deepLink = `memorya://auth#${fragmentParams.toString()}`;
  const html = `<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>MEMORYA · Return to App</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif;">
  <div style="width:100%;max-width:360px;background:#ffffff;border:1px solid #e2e8f0;border-radius:22px;padding:26px;text-align:center;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
    <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;color:#4f46e5;text-transform:uppercase;margin-bottom:8px;">MEMORYA</div>
    <h1 style="margin:0 0 8px;font-size:22px;font-family:system-ui,-apple-system,sans-serif;font-weight:700;">Ilovaga qaytilmoqda...</h1>
    <p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#475569;">Google kirish tasdiqlandi. Agar ilova avtomatik ochilmasa, pastdagi tugmani bosing.</p>
    <a id="openBtn" href="${escapeHtmlAttr(deepLink)}" style="display:inline-block;width:100%;box-sizing:border-box;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 18px;border-radius:14px;">MEMORYA ilovasini ochish</a>
  </div>
  <script>
    (function () {
      var target = ${JSON.stringify(deepLink)};
      window.location.replace(target);
      setTimeout(function () {
        var btn = document.getElementById("openBtn");
        if (btn) btn.click();
      }, 450);
    })();
  </script>
</body>
</html>`;

  const res = new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });

  res.cookies.delete("memorya_auth_next");
  res.cookies.delete("memorya_auth_lang");
  res.cookies.delete("memorya_auth_android");
  // Prevent Custom Tab Chrome from retaining/rotating the APK's single-use refresh token
  for (const c of allCookies) {
    if (c.name.startsWith("sb-")) {
      res.cookies.delete(c.name);
    }
  }
  return res;
}

function safeDecodeCookieValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cookieStore = await cookies();
  const origin = getSafeRedirectOrigin(request);
  const code = searchParams.get("code");
  const providerError =
    searchParams.get("error_description") || searchParams.get("error");

  const isAndroidHandoff = cookieStore.get("memorya_auth_android")?.value === "1";
  const rawNext =
    searchParams.get("next") ??
    safeDecodeCookieValue(cookieStore.get("memorya_auth_next")?.value);
  const rawLang =
    searchParams.get("lang") ?? cookieStore.get("memorya_auth_lang")?.value;

  const safeNext = sanitizeAuthNextPath(rawNext);
  const preferredLang = normalizeInterfaceLangParam(rawLang);
  const existingCookies = cookieStore.getAll();

  if (providerError) {
    if (isAndroidHandoff) {
      const errParams = new URLSearchParams({ error: providerError });
      return androidDeepLinkResponse(errParams, existingCookies);
    }
    return redirectWithClearedAuthCookies(
      `${origin}/login?error=${encodeURIComponent(providerError)}`,
    );
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (data.user) {
        try {
          await ensureUserProfile(supabase, data.user, preferredLang);
        } catch {
          // Profile fallback will still initialize on first authenticated page/API access
        }
      }

      if (
        isAndroidHandoff &&
        data.session?.access_token &&
        data.session?.refresh_token
      ) {
        const handoffParams = new URLSearchParams({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          next: safeNext,
        });
        if (preferredLang) {
          handoffParams.set("lang", preferredLang);
        }
        return androidDeepLinkResponse(handoffParams, existingCookies);
      }

      return redirectWithClearedAuthCookies(`${origin}${safeNext}`);
    }

    if (isAndroidHandoff) {
      const errParams = new URLSearchParams({ error: error.message });
      return androidDeepLinkResponse(errParams, existingCookies);
    }

    return redirectWithClearedAuthCookies(
      `${origin}/login?error=${encodeURIComponent(error.message)}`,
    );
  }

  if (isAndroidHandoff) {
    const errParams = new URLSearchParams({ error: "auth_callback_failed" });
    return androidDeepLinkResponse(errParams, existingCookies);
  }

  return redirectWithClearedAuthCookies(
    `${origin}/login?error=auth_callback_failed`,
  );
}
