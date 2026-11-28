import { NextResponse } from "next/server";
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

  if (!isLocal && forwardedHost) {
    const cleanHost = forwardedHost.split(",")[0]?.trim();
    if (cleanHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(cleanHost)) {
      return `https://${cleanHost}`;
    }
  }
  return url.origin;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = getSafeRedirectOrigin(request);
  const code = searchParams.get("code");
  const providerError =
    searchParams.get("error_description") || searchParams.get("error");
  const safeNext = sanitizeAuthNextPath(searchParams.get("next"));
  const preferredLang = normalizeInterfaceLangParam(searchParams.get("lang"));

  if (providerError) {
    return NextResponse.redirect(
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
      return NextResponse.redirect(`${origin}${safeNext}`);
    }

    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error.message)}`,
    );
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
