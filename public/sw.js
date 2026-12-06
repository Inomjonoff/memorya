const CACHE_VERSION = "memorya-shell-v3";
const SHELL_URLS = [
  "/",
  "/welcome",
  "/dashboard",
  "/vocabulary",
  "/grammar",
  "/instructor",
  "/learn",
  "/review",
  "/quiz",
  "/recommendations",
  "/statistics",
  "/settings",
  "/login",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      return Promise.allSettled(
        SHELL_URLS.map((url) =>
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

  // Never intercept non-GET or API requests so mutations and auth stay strictly online-aware
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) {
    return;
  }

  // Static Next.js assets & icons: Stale-While-Revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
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

  // App navigation pages: Network-first with cached shell fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (
            (await cache.match(request)) ||
            (await cache.match("/dashboard")) ||
            (await cache.match("/vocabulary")) ||
            (await cache.match("/grammar")) ||
            new Response(
              "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'><title>MEMORYA Offline</title></head><body style='margin:0;font-family:system-ui,-apple-system,sans-serif;background:#FAF8F4;color:#142130;padding:24px;display:flex;min-height:100vh;align-items:center;justify-content:center;'><div style='max-width:420px;background:#fff;border:1px solid #e5dfd3;border-radius:20px;padding:24px;box-shadow:0 8px 24px rgba(20,33,48,.06);'><div style='font-size:12px;font-weight:700;letter-spacing:.08em;color:#1f6e6c;text-transform:uppercase;'>MEMORYA · Offline Mode</div><h1 style='margin:8px 0 10px;font-size:22px;'>Ushbu sahifa hali keshlanmagan</h1><p style='margin:0 0 18px;font-size:14px;line-height:1.5;color:#556372;'>Internetga ulanganingizda Settings → «Download latest words offline» tugmasini bosing, barcha sahifalar oflayn ochiladi.</p><a href='/dashboard' style='display:inline-block;background:#1f6e6c;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 18px;border-radius:12px;'>Bosh sahifaga qaytish</a></div></body></html>",
              { headers: { "Content-Type": "text/html; charset=utf-8" } },
            )
          );
        }),
    );
  }
});
