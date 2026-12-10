const CACHE_VERSION = "memorya-shell-v12";
const STATIC_INSTALL_URLS = [
  "/welcome",
  "/login",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

function isSafePageResponse(requestUrl, response) {
  if (!response || !response.ok) return false;
  if (response.redirected) {
    try {
      const resolved = new URL(response.url);
      if (resolved.pathname === "/login") return false;
    } catch {
      return false;
    }
  }
  try {
    const resolved = new URL(response.url || requestUrl.href);
    if (resolved.pathname !== requestUrl.pathname) {
      return false;
    }
  } catch {
    return false;
  }
  return true;
}

function rscNormalizedKeys(url) {
  const clean = new URL(url.href);
  clean.searchParams.delete("_rsc");
  return {
    exact: `${clean.origin}/__sw_rsc__${clean.pathname}${clean.search}`,
    pathOnly: `${clean.origin}/__sw_rsc__${clean.pathname}`,
  };
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      return Promise.allSettled(
        STATIC_INSTALL_URLS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => undefined),
        ),
      );
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never intercept non-GET, cross-origin, API, Auth, or APK binary downloads
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/downloads/")
  ) {
    return;
  }

  // Static Next.js assets, fonts & icons: Cache-first / Stale-While-Revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse.ok) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      }),
    );
    return;
  }

  // Next.js App Router RSC payload requests (client-side <Link> navigation)
  const isRscRequest =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");

  if (isRscRequest) {
    const keys = rscNormalizedKeys(url);
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isSafePageResponse(url, response)) {
            const copyExact = response.clone();
            const copyPath = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(keys.exact, copyExact);
              cache.put(keys.pathOnly, copyPath);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          const matched =
            (await cache.match(keys.exact)) || (await cache.match(keys.pathOnly));
          // Returning Response.error() causes Next.js Link to cleanly trigger hard navigation,
          // which hits the HTML cache / dynamic template fallback below.
          return matched || Response.error();
        }),
    );
    return;
  }

  // Full HTML page navigation or pre-warm request
  const isHtmlRequest =
    request.mode === "navigate" ||
    request.headers.get("X-Memorya-Prewarm") === "1";

  if (isHtmlRequest) {
    const exactPageKey = `${url.origin}${url.pathname}${url.search}`;
    const pathPageKey = `${url.origin}${url.pathname}`;

    event.respondWith(
      fetch(request)
        .then((response) => {
          const contentType = response.headers.get("content-type") || "";
          if (isSafePageResponse(url, response) && contentType.includes("text/html")) {
            const copyExact = response.clone();
            const copyPath = response.clone();
            const isGrammarSlug =
              url.pathname.startsWith("/grammar/") && url.pathname.length > "/grammar/".length;
            const isWordSlug =
              url.pathname.startsWith("/vocabulary/") &&
              url.pathname.length > "/vocabulary/".length;
            const copyTemplate = isGrammarSlug || isWordSlug ? response.clone() : null;

            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(exactPageKey, copyExact);
              cache.put(pathPageKey, copyPath);
              if (copyTemplate && isGrammarSlug) {
                cache.put(`${url.origin}/__sw_html__/grammar-template`, copyTemplate);
              }
              if (copyTemplate && isWordSlug) {
                cache.put(`${url.origin}/__sw_html__/word-template`, copyTemplate);
              }
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          const direct =
            (await cache.match(exactPageKey)) || (await cache.match(pathPageKey));
          if (direct) return direct;

          if (
            url.pathname.startsWith("/grammar/") &&
            url.pathname.length > "/grammar/".length
          ) {
            const grammarTemplate = await cache.match(
              `${url.origin}/__sw_html__/grammar-template`,
            );
            if (grammarTemplate) return grammarTemplate;
          }

          if (
            url.pathname.startsWith("/vocabulary/") &&
            url.pathname.length > "/vocabulary/".length
          ) {
            const wordTemplate = await cache.match(
              `${url.origin}/__sw_html__/word-template`,
            );
            if (wordTemplate) return wordTemplate;
          }

          if (url.pathname === "/") {
            const dash = await cache.match(`${url.origin}/dashboard`);
            if (dash) return dash;
            const welcome = await cache.match(`${url.origin}/welcome`);
            if (welcome) return welcome;
          }

          const dashboardFallback = await cache.match(`${url.origin}/dashboard`);
          if (dashboardFallback) return dashboardFallback;

          return new Response(
            "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'><title>MEMORYA Offline</title></head><body style='margin:0;font-family:system-ui,-apple-system,sans-serif;background:#FAF8F4;color:#142130;padding:24px;display:flex;min-height:100vh;align-items:center;justify-content:center;'><div style='max-width:420px;background:#fff;border:1px solid #e5dfd3;border-radius:20px;padding:24px;box-shadow:0 8px 24px rgba(20,33,48,.06);'><div style='font-size:12px;font-weight:700;letter-spacing:.08em;color:#1f6e6c;text-transform:uppercase;'>MEMORYA · Offline</div><h1 style='margin:8px 0 10px;font-size:22px;font-family:Georgia,serif;'>Sahifa hali keshlanmagan</h1><p style='margin:0 0 18px;font-size:14px;line-height:1.5;color:#556372;'>Internetga qisqa vaqt ulansangiz, barcha MEMORYA bo'limlari oflayn foydalanish uchun avtomatik saqlanadi.</p><a href='/dashboard' style='display:inline-block;background:#1f6e6c;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 18px;border-radius:12px;'>Bosh sahifaga o'tish</a></div></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }),
    );
  }
});
