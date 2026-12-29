"use client";

import { useCallback, useEffect, useState } from "react";

export const CURRENT_BUILD_ID =
  process.env.NEXT_PUBLIC_APP_BUILD_ID || "dev";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedAlready = false;
let installCaptureInitialized = false;
const installListeners = new Set<() => void>();

function notifyInstallListeners() {
  for (const fn of installListeners) fn();
}

export function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function initInstallPromptCapture(): void {
  if (typeof window === "undefined" || installCaptureInitialized) return;
  installCaptureInitialized = true;

  installedAlready = isStandalonePwa();

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedAlready = true;
    notifyInstallListeners();
  });
}

export function useInstallPrompt() {
  const [, setTick] = useState(0);

  useEffect(() => {
    initInstallPromptCapture();
    const onChange = () => setTick((n) => n + 1);
    installListeners.add(onChange);
    return () => {
      installListeners.delete(onChange);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<
    "accepted" | "dismissed" | "unavailable"
  > => {
    if (!deferredPrompt) return "unavailable";
    try {
      const promptEvent = deferredPrompt;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      deferredPrompt = null;
      if (choice.outcome === "accepted") {
        installedAlready = true;
      }
      notifyInstallListeners();
      return choice.outcome;
    } catch {
      deferredPrompt = null;
      notifyInstallListeners();
      return "unavailable";
    }
  }, []);

  return {
    canPromptNatively: Boolean(deferredPrompt),
    isInstalled: installedAlready,
    triggerInstall,
  };
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    CURRENT_BUILD_ID === "dev"
  ) {
    return null;
  }
  try {
    // updateViaCache: "none" ensures browsers always fetch fresh sw.js on update checks
    return await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
  } catch {
    return null;
  }
}

/**
 * Clears all Slap228 Cache Storage buckets (SW shell, Next chunks, cached media,
 * and assetCache fonts/stickers) while leaving IndexedDB user drafts, Slap Tray,
 * and uploaded art 100% untouched.
 */
export async function clearSlap228AppCaches(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("slap228-"))
        .map((k) => window.caches.delete(k))
    );
  } catch {
    // Ignore restricted cache storage errors
  }
}

/**
 * Manually checks /version.json and the Service Worker registration for a newer
 * deployed build. Returns true if a newer build is ready to activate.
 */
export async function checkForAppUpdateNow(): Promise<{
  hasUpdate: boolean;
  latestBuildId?: string;
}> {
  if (typeof window === "undefined" || !navigator.onLine) {
    return { hasUpdate: false };
  }

  let swWaiting = false;
  if ("serviceWorker" in navigator && CURRENT_BUILD_ID !== "dev") {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg) {
        await reg.update();
        if (reg.waiting && navigator.serviceWorker.controller) {
          swWaiting = true;
        }
      }
    } catch {
      // Ignore transient SW check errors
    }
  }

  if (CURRENT_BUILD_ID === "dev") {
    return { hasUpdate: swWaiting };
  }

  try {
    const res = await fetch(`/version.json?_=${Date.now()}`, {
      cache: "no-store",
    });
    if (!res.ok) return { hasUpdate: swWaiting };
    const data = (await res.json().catch(() => null)) as {
      buildId?: string;
    } | null;
    if (data?.buildId && data.buildId !== CURRENT_BUILD_ID) {
      return { hasUpdate: true, latestBuildId: data.buildId };
    }
  } catch {
    // Offline or transient network error
  }

  return { hasUpdate: swWaiting };
}

/**
 * Applies any waiting Service Worker update, clears Slap228 Cache Storage
 * (never touching IndexedDB drafts/tray/uploads), and reloads cleanly.
 */
export async function applyAppUpdateAndReload(): Promise<void> {
  if (typeof window === "undefined") return;

  let reloaded = false;
  const reloadOnce = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };

  await clearSlap228AppCaches();

  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
        // iOS standalone WebKit fallback if controllerchange is delayed
        window.setTimeout(reloadOnce, 1200);
        return;
      }
    } catch {
      // Fall through to hard reload
    }
  }

  reloadOnce();
}

/**
 * Dual-layer PWA update watcher (modeled on WaitWhat):
 * 1) Watches Service Worker waiting/installing/updatefound/controllerchange.
 * 2) Probes /version.json?_=<ts> (cache: "no-store") on boot, periodic intervals,
 *    visibilitychange, focus, pageshow (iOS BFCache), and online reconnect.
 */
export function watchServiceWorkerUpdates(
  onUpdateReady: (applyUpdate: () => void) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  let reloading = false;
  let notified = false;
  let lastCheckAt = 0;
  const CHECK_INTERVAL_MS = 2 * 1000;
  const PERIODIC_CHECK_MS = 5 * 60 * 1000;
  let registration: ServiceWorkerRegistration | null = null;
  let active = true;

  const triggerReloadOnce = () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  };

  const applyPendingUpdate = () => {
    const waiting = registration?.waiting;
    if (waiting) {
      void clearSlap228AppCaches().finally(() => {
        waiting.postMessage({ type: "SKIP_WAITING" });
        // Fallback for iOS standalone WebKit if controllerchange is delayed or missed
        window.setTimeout(triggerReloadOnce, 1200);
      });
      return;
    }

    // No waiting SW (e.g. detected via /version.json on iOS or non-SW context): clear caches & reload
    void clearSlap228AppCaches().finally(triggerReloadOnce);
  };

  const notifyOnce = () => {
    if (!active || notified) return;
    notified = true;
    onUpdateReady(applyPendingUpdate);
  };

  const watchInstallingWorker = (worker: ServiceWorker | null | undefined) => {
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (
        worker.state === "installed" &&
        navigator.serviceWorker?.controller
      ) {
        notifyOnce();
      }
    });
  };

  const handleUpdateFound = () => {
    watchInstallingWorker(registration?.installing);
  };

  const probeVersionManifest = async () => {
    if (!active || notified || !navigator.onLine || CURRENT_BUILD_ID === "dev") {
      return;
    }
    try {
      const res = await fetch(`/version.json?_=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as {
        buildId?: string;
      } | null;
      if (data?.buildId && data.buildId !== CURRENT_BUILD_ID) {
        void registration?.update().catch(() => {});
        notifyOnce();
      }
    } catch {
      // Offline or transient glitch: ignore quietly
    }
  };

  if ("serviceWorker" in navigator && CURRENT_BUILD_ID !== "dev") {
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      triggerReloadOnce
    );

    void registerServiceWorker().then((reg) => {
      if (!active || !reg) return;
      registration = reg;

      if (reg.waiting && navigator.serviceWorker.controller) {
        notifyOnce();
      }
      if (reg.installing) {
        watchInstallingWorker(reg.installing);
      }

      reg.addEventListener("updatefound", handleUpdateFound);
      void reg.update().catch(() => {});
    });
  }

  const checkForUpdate = (force = false) => {
    if (!active || notified || document.visibilityState === "hidden") return;
    const now = Date.now();
    if (!force && now - lastCheckAt < CHECK_INTERVAL_MS) return;
    lastCheckAt = now;
    if (registration) {
      void registration.update().catch(() => {});
    }
    void probeVersionManifest();
  };

  const handleVisibilityChange = () => checkForUpdate();
  const handleFocus = () => checkForUpdate();
  const handleOnline = () => checkForUpdate();
  const handlePageShow = (event: PageTransitionEvent) => {
    // Always re-check when iOS Safari/PWA restores a page from BFCache
    checkForUpdate(event.persisted === true);
  };

  // Deferred initial check so it never competes with first paint / LCP
  const initialTimer = window.setTimeout(() => {
    if (lastCheckAt === 0) {
      checkForUpdate(true);
    }
  }, 1500);

  const periodicTimer = window.setInterval(() => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      checkForUpdate();
    }
  }, PERIODIC_CHECK_MS);

  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("focus", handleFocus);
  window.addEventListener("pageshow", handlePageShow);
  window.addEventListener("online", handleOnline);

  return () => {
    active = false;
    window.clearTimeout(initialTimer);
    window.clearInterval(periodicTimer);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        triggerReloadOnce
      );
    }
    registration?.removeEventListener("updatefound", handleUpdateFound);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("focus", handleFocus);
    window.removeEventListener("pageshow", handlePageShow);
    window.removeEventListener("online", handleOnline);
  };
}
