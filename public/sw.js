const BUILD_ID = "__SLAP228_BUILD_ID__";
const SHELL_CACHE = `slap228-shell-${BUILD_ID}`;
const NEXT_CACHE = `slap228-next-${BUILD_ID}`;
const MEDIA_CACHE = `slap228-media-${BUILD_ID}`;
const ALLOWED_CACHES = new Set([SHELL_CACHE, NEXT_CACHE, MEDIA_CACHE]);

const SHELL_ASSETS = [
  "/",
  "/studio/blank/",
  "/tools/sheet/",
  "/manifest.webmanifest",
  "/slap228-nav-kid.webp",
  "/slap228-sticker.webp",
  "/icons/icon-180.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.slice(0, keys.length - maxEntries);
  await Promise.all(excess.map((req) => cache.delete(req)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.all(
        SHELL_ASSETS.map((assetPath) =>
          // Bypass HTTP cache on install so a new SW never caches stale root HTML
          fetch(new Request(assetPath, { cache: "reload" }))
            .then((res) => {
              if (res.ok) return cache.put(assetPath, res);
            })
            .catch(() => {})
        )
      )
    )
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith("slap228-shell-") ||
                  key.startsWith("slap228-next-") ||
                  key.startsWith("slap228-media-")) &&
                !ALLOWED_CACHES.has(key)
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the build version probe or service worker script
  if (url.pathname === "/version.json" || url.pathname === "/sw.js") return;

  // HTML navigations: NetworkFirst with cache revalidation so deploys show up immediately
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(new Request(request, { cache: "no-cache" }))
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(url.pathname, copy))
              .then(() => trimCache(SHELL_CACHE, 45));
          }
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(url.pathname);
          if (exact) return exact;
          const root = await caches.match("/");
          if (root) return root;
          return new Response(
            "Slap228 is offline and this page is not cached yet.",
            {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            }
          );
        })
    );
    return;
  }

  // Immutable hashed Next.js JS/CSS chunks: CacheFirst (zero repeat Worker requests)
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches
              .open(NEXT_CACHE)
              .then((cache) => cache.put(request, copy))
              .then(() => trimCache(NEXT_CACHE, 160));
          }
          return res;
        });
      })
    );
    return;
  }

  // Fonts, sticker cutouts, and PWA icons: CacheFirst with bounded offline cache
  if (
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/stickers/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/slap228-nav-kid.webp" ||
    url.pathname === "/slap228-sticker.webp"
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches
              .open(MEDIA_CACHE)
              .then((cache) => cache.put(request, copy))
              .then(() => trimCache(MEDIA_CACHE, 220));
          }
          return res;
        });
      })
    );
    return;
  }

  // Other shell files (manifest, og-image, RSC payload): NetworkFirst with cache fallback
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches
            .open(SHELL_CACHE)
            .then((cache) => cache.put(request, copy))
            .then(() => trimCache(SHELL_CACHE, 60));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response("", { status: 503 });
      })
  );
});
