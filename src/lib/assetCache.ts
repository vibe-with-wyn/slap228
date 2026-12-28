/**
 * Persistent browser Cache Storage layer + configurable Cloudflare R2 asset URL
 * resolver for Slap228 static fonts and sticker packs.
 *
 * Uses window.caches directly (no Service Worker intercepting Next.js JS chunks)
 * so fonts and sticker cutouts load in ~1-2ms from local disk on repeat visits
 * with ZERO network requests to Cloudflare CDN / R2.
 */

const ASSET_CACHE_NAME = "slap228-assets-v3";
const ASSET_CACHE_PREFIX = "slap228-assets-";

const RAW_ASSET_BASE = (
  process.env.NEXT_PUBLIC_ASSET_BASE_URL ?? ""
).replace(/\/+$/, "");

let cachePromise: Promise<Cache | null> | null = null;
const objectUrlMemoryCache = new Map<string, string>();
const inFlightObjectUrls = new Map<string, Promise<string>>();

/**
 * Resolves a static asset path (e.g. "/fonts/stickers/antihero.woff") against
 * NEXT_PUBLIC_ASSET_BASE_URL when serving packs from Cloudflare R2, or leaves
 * it relative when served from local public/. Data/blob/http URLs pass through.
 */
export function resolveAssetUrl(path: string): string {
  if (
    !path ||
    !RAW_ASSET_BASE ||
    path.startsWith("data:") ||
    path.startsWith("blob:") ||
    path.startsWith("http://") ||
    path.startsWith("https://")
  ) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${RAW_ASSET_BASE}${normalized}`;
}

function openAssetCache(): Promise<Cache | null> {
  if (typeof window === "undefined" || !("caches" in window)) {
    return Promise.resolve(null);
  }
  if (cachePromise) return cachePromise;

  cachePromise = (async () => {
    try {
      const cache = await window.caches.open(ASSET_CACHE_NAME);
      // Quietly prune any older Slap228 asset cache versions
      void window.caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (k) => k.startsWith(ASSET_CACHE_PREFIX) && k !== ASSET_CACHE_NAME
              )
              .map((k) => window.caches.delete(k))
          )
        )
        .catch(() => undefined);
      return cache;
    } catch {
      return null;
    }
  })();

  return cachePromise;
}

/**
 * Fetches an immutable binary asset (e.g. .woff / .woff2 / .ttf font) using
 * persistent Cache Storage first so repeat visits read from local disk with
 * zero network requests.
 */
export async function fetchCachedArrayBuffer(
  rawUrl: string
): Promise<ArrayBuffer | null> {
  const url = resolveAssetUrl(rawUrl);
  const cache = await openAssetCache();

  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        return await hit.arrayBuffer();
      }
    } catch {
      // Fall through to network fetch
    }
  }

  try {
    const res = await fetch(url, { mode: "cors", cache: "force-cache" });
    if (!res.ok) return null;
    if (cache) {
      void cache.put(url, res.clone()).catch(() => undefined);
    }
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

/**
 * Fetches an immutable image asset (e.g. sticker cutout or sprite sheet) via
 * persistent Cache Storage and returns a local blob: URL (cached in memory
 * for the lifetime of the tab). Data/blob URLs pass through untouched.
 */
export function fetchCachedImageUrl(rawUrl: string): Promise<string> {
  if (
    !rawUrl ||
    rawUrl.startsWith("data:") ||
    rawUrl.startsWith("blob:")
  ) {
    return Promise.resolve(rawUrl);
  }

  const resolved = resolveAssetUrl(rawUrl);
  const memHit = objectUrlMemoryCache.get(resolved);
  if (memHit) return Promise.resolve(memHit);

  const pending = inFlightObjectUrls.get(resolved);
  if (pending) return pending;

  const job = (async (): Promise<string> => {
    const cache = await openAssetCache();

    if (cache) {
      try {
        const hit = await cache.match(resolved);
        if (hit && hit.ok) {
          const blob = await hit.blob();
          const objUrl = URL.createObjectURL(blob);
          objectUrlMemoryCache.set(resolved, objUrl);
          return objUrl;
        }
      } catch {
        // Fall through to network fetch
      }
    }

    try {
      const res = await fetch(resolved, { mode: "cors", cache: "force-cache" });
      if (!res.ok) return resolved;
      if (cache) {
        void cache.put(resolved, res.clone()).catch(() => undefined);
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      objectUrlMemoryCache.set(resolved, objUrl);
      return objUrl;
    } catch {
      return resolved;
    }
  })().finally(() => {
    inFlightObjectUrls.delete(resolved);
  });

  inFlightObjectUrls.set(resolved, job);
  return job;
}

/**
 * Synchronously returns an already-resolved local blob: URL for a cached image
 * if available, otherwise returns the resolved asset URL.
 */
export function getCachedImageUrlSync(rawUrl: string): string {
  const resolved = resolveAssetUrl(rawUrl);
  return objectUrlMemoryCache.get(resolved) ?? resolved;
}

/**
 * Warms a single static asset into persistent Cache Storage without throwing.
 */
export async function warmCachedAsset(rawUrl: string): Promise<void> {
  const url = resolveAssetUrl(rawUrl);
  const cache = await openAssetCache();
  if (!cache) return;
  try {
    const hit = await cache.match(url);
    if (hit) return;
    const res = await fetch(url, { mode: "cors", cache: "force-cache" });
    if (res.ok) {
      await cache.put(url, res);
    }
  } catch {
    // Non-fatal cache warm failure
  }
}
