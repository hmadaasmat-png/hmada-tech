// AI HMADA Tech — Offline-First Service Worker v1
const CACHE_NAME = "hmada-tech-offline-v1";
const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];
const CDN_FILES = [
  "https://cdn.tailwindcss.com/3.4.17",
  "https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache local app files strictly
    await cache.addAll(APP_FILES);
    // Cache CDN libraries safely (opaque/no-cors allowed so offline styling/icons/charts work)
    await Promise.allSettled(
      CDN_FILES.map(async (url) => {
        try {
          const req = new Request(url, { mode: "no-cors", credentials: "omit" });
          const res = await fetch(req);
          if (res && (res.ok || res.type === "opaque")) {
            await cache.put(url, res);
          }
        } catch (e) {}
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Try cache first (instant offline & fast online)
    const cached = await cache.match(event.request, { ignoreSearch: false });
    if (cached) {
      // Refresh local index in background when online
      if (navigator.onLine && event.request.url.startsWith(self.location.origin)) {
        event.waitUntil(
          fetch(event.request).then((netRes) => {
            if (netRes && netRes.ok) cache.put(event.request, netRes.clone());
          }).catch(() => {})
        );
      }
      return cached;
    }
    try {
      const netRes = await fetch(event.request);
      if (netRes && (netRes.ok || netRes.type === "opaque")) {
        cache.put(event.request, netRes.clone());
      }
      return netRes;
    } catch (err) {
      // Fallback to cached index.html for page navigations
      if (event.request.mode === "navigate") {
        const fallback = await cache.match("./index.html");
        if (fallback) return fallback;
      }
      return new Response("Offline", { status: 503, statusText: "Offline" });
    }
  })());
});
