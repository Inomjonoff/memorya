import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  GUEST_COOKIE_NAME,
  GUEST_INACTIVITY_DAYS,
  signGuestToken,
  verifyGuestToken,
} from "@/lib/auth/guest";
import {
  getCanonicalSiteOrigin,
  shouldRedirectHostToCanonical,
} from "@/lib/config/site";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/vocabulary",
  "/learn",
  "/review",
  "/quiz",
  "/grammar",
  "/instructor",
  "/recommendations",
  "/statistics",
  "/settings",
  "/analyzer",
];

export async function updateSession(request: NextRequest) {
  const incomingHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.split(",")[0]?.trim() ||
    request.nextUrl.hostname;

  if (
    process.env.NODE_ENV === "production" &&
    shouldRedirectHostToCanonical(incomingHost, request.nextUrl.pathname)
  ) {
    const targetUrl = new URL(getCanonicalSiteOrigin());
    targetUrl.pathname =
      request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")
        ? "/auth/callback"
        : request.nextUrl.pathname;
    targetUrl.search = request.nextUrl.search;
    return NextResponse.redirect(targetUrl, 307);
  }

  // Rescue OAuth callbacks dropped onto "/" by Supabase Site URL fallback
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    return NextResponse.redirect(callbackUrl, 307);
  }

  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If env vars are not configured yet (e.g. initial local setup), allow rendering setup banner on /login
  if (!url || !anonKey || url.includes("your-project-ref")) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const isAuthenticated = !claimsError && Boolean(claimsData?.claims?.sub);
  const { pathname } = request.nextUrl;

  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  const rawGuestCookie = request.cookies.get(GUEST_COOKIE_NAME)?.value;
  const guestToken = !isAuthenticated ? await verifyGuestToken(rawGuestCookie) : null;
  const hasSession = isAuthenticated || Boolean(guestToken);

  if (isProtectedRoute && !hasSession) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    const redirectRes = NextResponse.redirect(loginUrl);
    if (rawGuestCookie) {
      redirectRes.cookies.set(GUEST_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 0,
      });
    }
    return redirectRes;
  }

  if (pathname === "/login" && isAuthenticated) {
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = "/dashboard";
    return NextResponse.redirect(dashUrl);
  }

  // Roll the 7-day guest window forward on active browsing (at most once per hour)
  if (guestToken && !isAuthenticated && Date.now() - guestToken.lastActiveAt > 60 * 60 * 1000) {
    const refreshedToken = await signGuestToken({
      ...guestToken,
      lastActiveAt: Date.now(),
    });
    supabaseResponse.cookies.set(GUEST_COOKIE_NAME, refreshedToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: GUEST_INACTIVITY_DAYS * 24 * 60 * 60,
    });
  }

  return supabaseResponse;
}
