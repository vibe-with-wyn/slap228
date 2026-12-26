import type { StickerConfig, StickerStamp } from "@/presets/types";

export type StampDrawFn = (
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  centerX: number,
  centerY: number,
  refW: number,
  refH: number
) => void;

type StampPreloadFn = (stamps: StickerStamp[]) => Promise<void>;

let registeredDrawer: StampDrawFn | null = null;
let registeredPreloader: StampPreloadFn | null = null;
let loadPromise: Promise<void> | null = null;

export function registerStampRenderer(
  fn: StampDrawFn,
  preloader?: StampPreloadFn
) {
  registeredDrawer = fn;
  if (preloader) registeredPreloader = preloader;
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
 * Lazily loads the sticker library only when a composition actually contains
 * stamps or when Studio opens, keeping homepage JS lean.
 */
export function ensureStampRendererLoaded(): Promise<void> {
  if (registeredDrawer) return Promise.resolve();
  if (!loadPromise) {
    loadPromise = import("./stickerLibrary")
      .then((mod) => {
        registeredDrawer = mod.drawPlacedStamp;
        registeredPreloader = mod.preloadStampImages;
      })
      .catch(() => {
        loadPromise = null;
      });
  }
  return loadPromise;
}

/**
 * Preloads the sticker renderer and every image-backed stamp (inspo cutouts +
 * user uploads) referenced by a StickerConfig before canvas rasterization.
 */
export async function preloadStampsForConfig(
  config: Pick<StickerConfig, "stamps">
): Promise<void> {
  const stamps = config.stamps;
  if (!stamps || stamps.length === 0) return;
  await ensureStampRendererLoaded();
  if (registeredPreloader) {
    await registeredPreloader(stamps);
  }
}
