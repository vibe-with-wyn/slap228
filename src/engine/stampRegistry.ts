import type { StickerStamp } from "@/presets/types";

export type StampDrawFn = (
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  centerX: number,
  centerY: number,
  refW: number,
  refH: number
) => void;

let registeredDrawer: StampDrawFn | null = null;
let loadPromise: Promise<void> | null = null;

export function registerStampRenderer(fn: StampDrawFn) {
  registeredDrawer = fn;
}

export function drawRegisteredStamp(
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  centerX: number,
  centerY: number,
  refW: number,
  refH: number
) {
  registeredDrawer?.(ctx, stamp, centerX, centerY, refW, refH);
}

/**
 * Lazily loads the 24-piece vector sticker library only when a composition
 * actually contains stamps or when Studio opens, keeping homepage JS lean.
 */
export function ensureStampRendererLoaded(): Promise<void> {
  if (registeredDrawer) return Promise.resolve();
  if (!loadPromise) {
    loadPromise = import("./stickerLibrary")
      .then((mod) => {
        registeredDrawer = mod.drawPlacedStamp;
      })
      .catch(() => {
        loadPromise = null;
      });
  }
  return loadPromise;
}
