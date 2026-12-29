"use client";

import { useEffect } from "react";
import { useSlapStore } from "@/store/useSlapStore";
import {
  initInstallPromptCapture,
  watchServiceWorkerUpdates,
} from "@/lib/pwaClient";

/**
 * Global headless PWA manager:
 * - Captures native install prompt early
 * - Registers /sw.js and polls /version.json for fresh Cloudflare deploys
 * - Pops an actionable "Refresh now" toast when a new build drops
 * - Surfaces quiet offline/online status toasts
 */
export function PwaManager() {
  const pushToast = useSlapStore((s) => s.pushToast);

  useEffect(() => {
    initInstallPromptCapture();

    const stopWatching = watchServiceWorkerUpdates((applyUpdate) => {
      pushToast(
        "Fresh cut deployed",
        "New Slap228 build is live. Refresh to flush old cache and load the latest.",
        {
          duration: 60000,
          action: {
            label: "Refresh now",
            onClick: applyUpdate,
          },
        }
      );
    });

    const onOffline = () => {
      pushToast(
        "Offline mode",
        "Cached slaps and local fonts still run straight on your rig."
      );
    };
    const onOnline = () => {
      pushToast("Back online", "Ready to pull fresh fonts and updates.");
    };

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    return () => {
      stopWatching();
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [pushToast]);

  return null;
}
