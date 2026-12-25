import {
  CURATED_FONTS,
  RANSOM_FONT_FAMILIES,
  buildGoogleFontsUrl,
} from "@/presets/fonts";
import type { StickerConfig } from "@/presets/types";

const FONT_PARAM_BY_FAMILY = new Map<string, string>(
  CURATED_FONTS.map((f) => [f.family, f.googleParam])
);

const stylesheetPromises = new Map<string, Promise<void>>();
const loadedSpecs = new Set<string>();
const inFlightLoads = new Map<string, Promise<void>>();

function isAlreadyInDomHead(family: string): boolean {
  if (typeof document === "undefined") return false;
  const param = FONT_PARAM_BY_FAMILY.get(family);
  if (!param) return false;
  const links = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="stylesheet"][href*="fonts.googleapis.com"]'
  );
  for (const link of links) {
    if (link.href.includes(`family=${param}`)) {
      return true;
    }
  }
  return false;
}

/**
 * Injects a deduplicated Google Fonts stylesheet for any not-yet-requested
 * families and resolves once the stylesheet has registered its @font-face rules
 * (with a 2s safety timeout so offline/slow networks never leave a blank card).
 */
export function ensureFontStylesheet(families: string[]): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();

  const missingFamilies: string[] = [];
  const pending: Promise<void>[] = [];

  for (const family of families) {
    const existing = stylesheetPromises.get(family);
    if (existing) {
      pending.push(existing);
      continue;
    }
    if (isAlreadyInDomHead(family)) {
      const resolved = Promise.resolve();
      stylesheetPromises.set(family, resolved);
      continue;
    }
    if (!FONT_PARAM_BY_FAMILY.has(family)) continue;
    missingFamilies.push(family);
  }

  if (missingFamilies.length > 0) {
    const href = buildGoogleFontsUrl(missingFamilies);
    if (href) {
      const linkPromise = new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const timer = window.setTimeout(finish, 2000);
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.onload = () => {
          window.clearTimeout(timer);
          finish();
        };
        link.onerror = () => {
          window.clearTimeout(timer);
          finish();
        };
        document.head.appendChild(link);
      });

      for (const fam of missingFamilies) {
        stylesheetPromises.set(fam, linkPromise);
      }
      pending.push(linkPromise);
    }
  }

  return pending.length > 0
    ? Promise.all(pending).then(() => undefined)
    : Promise.resolve();
}

/**
 * Loads a single curated sticker font on demand and caches its ready state.
 */
export function loadStickerFont(
  family: string,
  weight = 400
): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) {
    return Promise.resolve();
  }

  const key = `${weight}|${family}`;
  if (loadedSpecs.has(key)) return Promise.resolve();

  const existing = inFlightLoads.get(key);
  if (existing) return existing;

  const promise = ensureFontStylesheet([family])
    .then(() =>
      Promise.race([
        document.fonts.load(`${weight} 48px "${family}"`, "STAY UP 228"),
        new Promise<FontFace[]>((r) => window.setTimeout(() => r([]), 2200)),
      ])
    )
    .then((faces) => {
      if (faces.length > 0) {
        loadedSpecs.add(key);
      }
    })
    .catch(() => {
      // Allow fallback render without looping
    })
    .finally(() => {
      inFlightLoads.delete(key);
    });

  inFlightLoads.set(key, promise);
  return promise;
}

/**
 * Loads the font(s) required by a StickerConfig (including the 6 cutout
 * typefaces when the Ransom Cutout material is active).
 */
export function loadFontsForConfig(config: StickerConfig): Promise<void> {
  if (config.material === "ransom") {
    const allFamilies = Array.from(
      new Set([config.fontFamily, ...RANSOM_FONT_FAMILIES])
    );
    return ensureFontStylesheet(allFamilies).then(() =>
      Promise.all([
        loadStickerFont(config.fontFamily, config.fontWeight),
        ...RANSOM_FONT_FAMILIES.map((fam) => loadStickerFont(fam, 400)),
      ]).then(() => undefined)
    );
  }
  return loadStickerFont(config.fontFamily, config.fontWeight);
}

/**
 * Lazily loads all 23 curated sticker fonts only when the user opens the
 * visual font picker inside the Studio Text dock.
 */
export function loadAllCatalogFonts() {
  void ensureFontStylesheet(CURATED_FONTS.map((f) => f.family));
}
