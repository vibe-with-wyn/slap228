import {
  CURATED_FONTS,
  RANSOM_FONT_FAMILIES,
  buildFontshareUrl,
  buildGoogleFontsUrl,
  getFontEntry,
  type CuratedFont,
  type FontCategory,
} from "@/presets/fonts";
import type { StickerConfig } from "@/presets/types";
import {
  fetchCachedArrayBuffer,
  resolveAssetUrl,
} from "@/lib/assetCache";

const stylesheetPromises = new Map<string, Promise<void>>();
const localFacePromises = new Map<string, Promise<void>>();
const loadedSpecs = new Set<string>();
const inFlightLoads = new Map<string, Promise<void>>();
const customFonts: CuratedFont[] = [];

function isAlreadyInDomHead(family: string): boolean {
  if (typeof document === "undefined") return false;
  const entry = getFontEntry(family);
  if (!entry) return false;

  if (entry.source === "google" && entry.googleParam) {
    const links = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="stylesheet"][href*="fonts.googleapis.com"]'
    );
    for (const link of links) {
      if (link.href.includes(`family=${entry.googleParam}`)) return true;
    }
  } else if (entry.source === "fontshare" && entry.fontshareParam) {
    const links = document.querySelectorAll<HTMLLinkElement>(
      'link[rel="stylesheet"][href*="api.fontshare.com"]'
    );
    for (const link of links) {
      if (link.href.includes(entry.fontshareParam)) return true;
    }
  }
  return false;
}

function injectStylesheet(href: string): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 2400);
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
}

function loadLocalFontEntry(entry: CuratedFont): Promise<void> {
  if (
    typeof document === "undefined" ||
    typeof FontFace === "undefined" ||
    !entry.localUrl
  ) {
    return Promise.resolve();
  }
  const existing = localFacePromises.get(entry.family);
  if (existing) return existing;

  const weight = String(entry.weights[0] ?? 400);
  const rawUrl = entry.localUrl;
  const resolvedUrl = resolveAssetUrl(rawUrl);
  const fmt = rawUrl.endsWith(".woff2")
    ? "woff2"
    : rawUrl.endsWith(".woff")
      ? "woff"
      : rawUrl.endsWith(".otf")
        ? "opentype"
        : "truetype";
  const promise = (async () => {
    try {
      const cachedBuffer = await fetchCachedArrayBuffer(rawUrl);
      const source: string | ArrayBuffer =
        cachedBuffer ?? `url(${resolvedUrl}) format("${fmt}")`;
      const face = new FontFace(entry.family, source, {
        weight: "100 900",
        style: "normal",
        display: "swap",
      });
      const loaded = await Promise.race([
        face.load(),
        new Promise<null>((r) => window.setTimeout(() => r(null), 3000)),
      ]);
      if (loaded) {
        document.fonts.add(loaded);
        loadedSpecs.add(`${weight}|${entry.family}`);
        loadedSpecs.add(`400|${entry.family}`);
      }
    } catch {
      // Allow graceful fallback if a local font fails to load
    }
  })();

  localFacePromises.set(entry.family, promise);
  return promise;
}

/**
 * Ensures stylesheets or self-hosted FontFace instances are registered for all
 * requested curated families across Google Fonts, Fontshare, and local OFL woff2s.
 */
export function ensureFontStylesheet(families: string[]): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();

  const missingGoogle: string[] = [];
  const missingFontshare: string[] = [];
  const pending: Promise<void>[] = [];

  for (const family of families) {
    const entry = getFontEntry(family);
    if (!entry) continue;

    if (entry.source === "local") {
      pending.push(loadLocalFontEntry(entry));
      continue;
    }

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

    if (entry.source === "google") {
      missingGoogle.push(family);
    } else if (entry.source === "fontshare") {
      missingFontshare.push(family);
    }
  }

  if (missingGoogle.length > 0) {
    const href = buildGoogleFontsUrl(missingGoogle);
    if (href) {
      const p = injectStylesheet(href);
      for (const fam of missingGoogle) stylesheetPromises.set(fam, p);
      pending.push(p);
    }
  }

  if (missingFontshare.length > 0) {
    const href = buildFontshareUrl(missingFontshare);
    if (href) {
      const p = injectStylesheet(href);
      for (const fam of missingFontshare) stylesheetPromises.set(fam, p);
      pending.push(p);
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

  const entry = getFontEntry(family);
  const resolvedWeight = entry?.weights[0] ?? weight;
  const key = `${resolvedWeight}|${family}`;
  if (loadedSpecs.has(key)) return Promise.resolve();

  const existing = inFlightLoads.get(key);
  if (existing) return existing;

  const promise = ensureFontStylesheet([family])
    .then(() => {
      if (loadedSpecs.has(key)) return [];
      return Promise.race([
        document.fonts.load(`${resolvedWeight} 48px "${family}"`, "STAY UP 228"),
        new Promise<FontFace[]>((r) => window.setTimeout(() => r([]), 2400)),
      ]);
    })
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
 * Synchronous check for whether a single font family is already loaded in memory.
 */
export function isFontLoaded(family: string, weight = 400): boolean {
  const entry = getFontEntry(family);
  const resolvedWeight = entry?.weights[0] ?? weight;
  return (
    loadedSpecs.has(`${resolvedWeight}|${family}`) ||
    loadedSpecs.has(`${weight}|${family}`) ||
    loadedSpecs.has(`400|${family}`)
  );
}

/**
 * Synchronous fast-path check: returns true when every font required by `config`
 * is already loaded, allowing StudioCanvas to render without an async bounce.
 */
export function areFontsLoadedForConfig(config: StickerConfig): boolean {
  if (!isFontLoaded(config.fontFamily, config.fontWeight)) return false;
  if (config.material === "ransom") {
    for (const fam of RANSOM_FONT_FAMILIES) {
      if (!isFontLoaded(fam, 400)) return false;
    }
  }
  const stamps = config.stamps;
  if (stamps) {
    for (const s of stamps) {
      if (s.kind === "text" && s.fontFamily && !isFontLoaded(s.fontFamily, 700)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Loads the font(s) required by a StickerConfig (including the 6 cutout
 * typefaces when the Ransom Cutout material is active).
 */
export function loadFontsForConfig(config: StickerConfig): Promise<void> {
  const stampFonts = (config.stamps ?? [])
    .filter((s) => s.kind === "text" && s.fontFamily)
    .map((s) => s.fontFamily!);

  if (config.material === "ransom") {
    const allFamilies = Array.from(
      new Set([config.fontFamily, ...RANSOM_FONT_FAMILIES, ...stampFonts])
    );
    return ensureFontStylesheet(allFamilies).then(() =>
      Promise.all([
        loadStickerFont(config.fontFamily, config.fontWeight),
        ...RANSOM_FONT_FAMILIES.map((fam) => loadStickerFont(fam, 400)),
        ...stampFonts.map((fam) => loadStickerFont(fam, 700)),
      ]).then(() => undefined)
    );
  }

  if (stampFonts.length > 0) {
    const allFamilies = Array.from(new Set([config.fontFamily, ...stampFonts]));
    return ensureFontStylesheet(allFamilies).then(() =>
      Promise.all([
        loadStickerFont(config.fontFamily, config.fontWeight),
        ...stampFonts.map((fam) => loadStickerFont(fam, 700)),
      ]).then(() => undefined)
    );
  }

  return loadStickerFont(config.fontFamily, config.fontWeight);
}

/**
 * Lazily loads only the fonts belonging to one culture tab inside the Studio
 * font picker (10-19 fonts per tab instead of blasting 90+ requests at once).
 */
export function loadFontCategory(category: FontCategory): Promise<void> {
  const fams = CURATED_FONTS.filter((f) => f.vibe === category).map(
    (f) => f.family
  );
  return ensureFontStylesheet(fams);
}

/**
 * Registers a user-provided local .ttf / .otf / .woff2 font file straight into
 * document.fonts via the native FontFace API (100% client-side, zero upload).
 */
export async function registerCustomFontFile(
  file: File
): Promise<CuratedFont> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") {
    throw new Error("FontFace API not supported in this browser");
  }

  const rawName = file.name
    .replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .trim();
  const family = rawName.length > 0 ? rawName.slice(0, 32) : `Custom Font ${customFonts.length + 1}`;
  const id = `custom-${family.toLowerCase().replace(/\s+/g, "-")}-${Date.now().toString(36)}`;

  const buffer = await file.arrayBuffer();
  const face = new FontFace(family, buffer, {
    weight: "100 900",
    style: "normal",
  });
  const loaded = await face.load();
  document.fonts.add(loaded);
  loadedSpecs.add(`400|${family}`);

  const existingIdx = customFonts.findIndex((f) => f.family === family);
  const entry: CuratedFont = {
    id,
    family,
    label: family,
    vibe: "graffiti",
    weights: [400],
    source: "custom",
    foundry: "Local",
  };
  if (existingIdx >= 0) {
    customFonts[existingIdx] = entry;
  } else {
    customFonts.unshift(entry);
  }
  return entry;
}

export function getCustomFonts(): CuratedFont[] {
  return customFonts;
}
