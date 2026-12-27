"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  STYLE_PRESETS,
  getPresetBySlug,
  presetToConfig,
} from "@/presets/catalog";
import { loadFontsForConfig } from "@/lib/fontLoader";
import {
  ensureStampRendererLoaded,
  preloadStampsForConfig,
} from "@/engine/stampRegistry";
import { fetchCachedImageUrl } from "@/lib/assetCache";

const MIN_DISPLAY_MS = 900;
const MAX_WAIT_MS = 4000;

function preloadImage(src: string): Promise<void> {
  return fetchCachedImageUrl(src).then(
    (resolvedUrl) =>
      new Promise<void>((resolve) => {
        const img = new Image();
        const done = () => resolve();
        img.onload = () => {
          if (typeof img.decode === "function") {
            img.decode().then(done).catch(done);
          } else {
            done();
          }
        };
        img.onerror = done;
        img.src = resolvedUrl;
      })
  );
}

function getStageMessage(pct: number): string {
  if (pct < 32) return "Hold up, shaking the paint...";
  if (pct < 68) return "Stealing the good fonts off your RAM...";
  if (pct < 98) return "Almost there, try not to close the tab...";
  return "Fine, go ruin a lamppost.";
}

/**
 * Global initial-load screen mounted in RootLayout.
 * Because Next.js App Router keeps RootLayout mounted across in-app route
 * transitions, this runs cleanly on every fresh visit or browser refresh (and
 * never interrupts clicking between Styles, Studio, Canvas, Die-Cut, or Sheet).
 */
export function GlobalPreloader() {
  const pathname = usePathname();
  const [percent, setPercent] = useState(6);
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let assetsReady = false;
    let exitStarted = false;
    let targetPct = 14;
    let shownPct = 6;
    let rafId = 0;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minHoldMs = reducedMotion ? 220 : MIN_DISPLAY_MS;
    const startedAt = performance.now();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const beginExit = () => {
      if (exitStarted || cancelled) return;
      exitStarted = true;
      setPercent(100);
      window.setTimeout(
        () => {
          if (cancelled) return;
          setLeaving(true);
          document.body.style.overflow = prevOverflow;
          window.setTimeout(
            () => {
              if (!cancelled) setDone(true);
            },
            reducedMotion ? 60 : 320
          );
        },
        reducedMotion ? 80 : 180
      );
    };

    // Smoothly advance displayed percentage toward real loaded progress
    const tick = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startedAt;
      const timeCeiling = assetsReady
        ? Math.min(100, Math.round((elapsed / minHoldMs) * 100))
        : Math.min(targetPct, 94);
      const goal = assetsReady ? Math.min(100, timeCeiling) : targetPct;

      if (shownPct < goal) {
        shownPct = Math.min(goal, shownPct + Math.max(1.5, (goal - shownPct) * 0.22));
        setPercent(Math.round(shownPct));
      }

      if (assetsReady && elapsed >= minHoldMs && shownPct >= 99) {
        beginExit();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    // Safety ceiling so slow networks never trap users on the loading screen
    const hardCap = window.setTimeout(() => {
      assetsReady = true;
      targetPct = 100;
      beginExit();
    }, MAX_WAIT_MS);

    const runBoot = async () => {
      // 1. UI webfonts (Dirtyline, Geist, IBM Plex Mono)
      const pUiFonts =
        typeof document !== "undefined" && document.fonts
          ? Promise.race([
              document.fonts.ready.then(() => undefined),
              new Promise<void>((r) => window.setTimeout(r, 1500)),
            ])
          : Promise.resolve();

      // 2. Critical brand marks + single-request 56-sticker sprite sheet
      const pAssets = Promise.all([
        preloadImage("/slap228-nav-kid.webp"),
        preloadImage("/slap228-sticker.webp"),
        preloadImage("/stickers/inspo-sprite-v2.webp"),
      ]).then(() => undefined);

      // 3. Stamp renderer module warm-up
      const pEngine = ensureStampRendererLoaded();

      // 4. Route-aware critical sticker fonts (Studio active preset or first 6 wall cuts)
      const pRouteFonts = (async () => {
        if (pathname && pathname.startsWith("/studio/")) {
          const slug = pathname.replace("/studio/", "").split("/")[0];
          const preset = getPresetBySlug(slug);
          if (preset) {
            const cfg = presetToConfig(preset);
            await Promise.all([
              loadFontsForConfig(cfg),
              preloadStampsForConfig(cfg),
            ]);
          }
          return;
        }
        const firstFold = STYLE_PRESETS.slice(0, 6).map((p) =>
          presetToConfig(p)
        );
        await Promise.all(
          firstFold.map((cfg) =>
            Promise.all([loadFontsForConfig(cfg), preloadStampsForConfig(cfg)])
          )
        );
      })();

      let loadedWeight = 14;
      const track = (p: Promise<void>, weight: number) =>
        p
          .catch(() => undefined)
          .finally(() => {
            loadedWeight = Math.min(96, loadedWeight + weight);
            targetPct = Math.max(targetPct, loadedWeight);
          });

      await Promise.all([
        track(pUiFonts, 22),
        track(pAssets, 26),
        track(pEngine, 16),
        track(pRouteFonts, 22),
      ]);

      assetsReady = true;
      targetPct = 100;
    };

    void runBoot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(hardCap);
      document.body.style.overflow = prevOverflow;
    };
    // Run once on initial full page mount (RootLayout stays mounted on in-app nav)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (done) return null;

  const clamped = Math.max(6, Math.min(100, Math.round(percent)));

  return (
    <div
      id="slap-global-loader"
      role="status"
      aria-live="polite"
      aria-busy={!leaving}
      aria-label="Loading Slap228"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-wall text-spray px-6 transition-[opacity,transform] duration-300 ease-out ${
        leaving
          ? "opacity-0 -translate-y-2 pointer-events-none"
          : "opacity-100 translate-y-0"
      }`}
    >
      {/* Subtle Architectural Registration Frame */}
      <div className="relative flex w-full max-w-[360px] flex-col items-center rounded-[14px] border border-hairline bg-brick px-8 py-9 text-center shadow-[0_24px_60px_rgba(0,0,0,0.16)]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 h-3 w-3 border-t border-l border-pink-vivid/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 h-3 w-3 border-t border-r border-pink-vivid/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 h-3 w-3 border-b border-l border-pink-vivid/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 h-3 w-3 border-b border-r border-pink-vivid/70"
        />

        {/* Official Slap228 Marks */}
        <div className="flex items-center justify-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/slap228-nav-kid.webp"
            alt="Slap228 Beanie Kid"
            width={223}
            height={240}
            fetchPriority="high"
            className="h-14 w-auto select-none object-contain -rotate-6 drop-shadow-[0_6px_14px_rgba(0,0,0,0.24)]"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/slap228-sticker.webp"
            alt="Slap228"
            width={520}
            height={403}
            fetchPriority="high"
            className="h-14 w-auto select-none object-contain rotate-2 drop-shadow-[0_6px_14px_rgba(0,0,0,0.2)]"
          />
        </div>

        {/* Live Asset Preload Bar */}
        <div className="mt-7 w-full space-y-2.5">
          <div className="flex items-center justify-between gap-3 font-mono text-[11px]">
            <span className="truncate text-ash">
              {getStageMessage(clamped)}
            </span>
            <span className="shrink-0 font-semibold text-pink-228">
              {clamped}%
            </span>
          </div>

          <div className="h-[3px] w-full overflow-hidden rounded-full bg-mortar">
            <div
              style={{ transform: `scaleX(${clamped / 100})` }}
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-pink-228 to-pink-vivid will-change-transform"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
