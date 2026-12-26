/**
 * Lightweight zero-dependency OKLab color palette extractor and
 * shading-preserving selective color remapper for raster stickers & uploads.
 *
 * Lets users recolor individual details (beanie, hair, skin tone, cap, petals,
 * etc.) on any PNG/WebP sticker in ~4-6ms client-side while preserving
 * highlights, shadows, anti-aliased edges, and crisp black ink line art.
 */

export interface ExtractedColorSwatch {
  /** Representative uppercase hex color of this artwork region */
  hex: string;
  /** Human-readable color hint (e.g. "Red", "Skin / Peach", "Brown", "Pink") */
  label: string;
  /** OKLab centroid of this color cluster */
  L: number;
  a: number;
  b: number;
  /** Fraction of fill pixels represented by this cluster (0..1) */
  ratio: number;
}

export interface ExtractedPalette {
  swatches: ExtractedColorSwatch[];
  /** True when pure black outline ink was excluded so line art stays crisp */
  hasProtectedInk: boolean;
}

// ---------------------------------------------------------------------------
// Perceptual OKLab <-> sRGB math (Björn Ottosson)
// ---------------------------------------------------------------------------

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function rgbToOklab(
  r255: number,
  g255: number,
  b255: number
): [number, number, number] {
  const r = srgbToLinear(r255 / 255);
  const g = srgbToLinear(g255 / 255);
  const b = srgbToLinear(b255 / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinearRgb(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/**
 * Converts OKLab to clamped sRGB with soft chroma compression when out of gamut
 * so vivid shifts (e.g. dark beanie -> neon pink) never clip into muddy hues.
 */
export function oklabToRgb(L: number, a: number, b: number): [number, number, number] {
  const cL = Math.max(0, Math.min(1, L));
  let [lr, lg, lb] = oklabToLinearRgb(cL, a, b);

  if (lr < 0 || lr > 1 || lg < 0 || lg > 1 || lb < 0 || lb > 1) {
    // Pull chroma gently inward toward neutral until inside sRGB gamut
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) * 0.5;
      const [tr, tg, tb] = oklabToLinearRgb(cL, a * mid, b * mid);
      if (tr >= 0 && tr <= 1 && tg >= 0 && tg <= 1 && tb >= 0 && tb <= 1) {
        lo = mid;
        lr = tr;
        lg = tg;
        lb = tb;
      } else {
        hi = mid;
      }
    }
  }

  return [
    Math.round(linearToSrgb(lr) * 255),
    Math.round(linearToSrgb(lg) * 255),
    Math.round(linearToSrgb(lb) * 255),
  ];
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

function labelOklabColor(L: number, a: number, b: number): string {
  const chroma = Math.hypot(a, b);
  if (chroma < 0.028) {
    if (L > 0.9) return "White";
    if (L > 0.72) return "Light Gray";
    if (L > 0.42) return "Gray";
    if (L > 0.2) return "Charcoal";
    return "Ink";
  }

  let deg = (Math.atan2(b, a) * 180) / Math.PI;
  if (deg < 0) deg += 360;

  // Detect warm low-to-mid chroma skin / peach / tan / brown tones cleanly
  if (deg >= 25 && deg <= 75 && chroma < 0.115) {
    if (L > 0.84) return "Cream";
    if (L > 0.67) return "Skin";
    if (L > 0.48) return "Tan";
    return "Brown";
  }
  if (deg >= 75 && deg <= 105 && chroma < 0.085 && L > 0.82) {
    return "Cream";
  }

  if (deg >= 312 && deg < 358) return L < 0.42 ? "Berry" : "Pink";
  if (deg >= 358 || deg < 26) return L > 0.68 ? "Pink" : "Red";
  if (deg < 48) return L < 0.46 ? "Brown" : "Red";
  if (deg < 72) return L < 0.52 ? "Brown" : "Orange";
  if (deg < 102) return L < 0.62 ? "Gold" : "Yellow";
  if (deg < 138) return "Lime";
  if (deg < 168) return "Green";
  if (deg < 205) return "Teal";
  if (deg < 245) return "Sky Blue";
  if (deg < 278) return "Blue";
  return "Purple";
}

function weightedLabDistSq(
  L1: number,
  a1: number,
  b1: number,
  L2: number,
  a2: number,
  b2: number
): number {
  const dL = L1 - L2;
  const da = a1 - a2;
  const db = b1 - b2;
  // Strongly prioritize hue/chroma over lightness so:
  // - Red beanie vs Pink hair stay completely separate swatches
  // - Shaded folds of the same beanie or skin stay unified in one swatch
  return 0.48 * dL * dL + 4.8 * (da * da + db * db);
}

// ---------------------------------------------------------------------------
// Palette Extraction (Cached by image source key)
// ---------------------------------------------------------------------------

const paletteCache = new Map<string, ExtractedPalette>();
const MAX_PALETTE_CACHE = 80;

export function extractImageColorPalette(
  img: HTMLImageElement,
  cacheKey: string,
  maxColors = 6
): ExtractedPalette {
  const cached = paletteCache.get(cacheKey);
  if (cached) return cached;

  const fallback: ExtractedPalette = { swatches: [], hasProtectedInk: false };
  if (typeof document === "undefined" || !img.naturalWidth || !img.naturalHeight) {
    return fallback;
  }

  const sampleDim = 88;
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const w = Math.max(8, Math.round(ratio >= 1 ? sampleDim : sampleDim * ratio));
  const h = Math.max(8, Math.round(ratio >= 1 ? sampleDim / ratio : sampleDim));

  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return fallback;
  ctx.drawImage(img, 0, 0, w, h);

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return fallback;
  }
  c.width = 1;
  c.height = 1;

  const data = imgData.data;
  const totalPx = w * h;
  // Precompute per-pixel OKLab + alpha so we can filter out anti-aliased
  // transition pixels hugging black ink outlines (prevents muddy fringe clusters!)
  const gridL = new Float32Array(totalPx);
  const gridA = new Float32Array(totalPx);
  const gridB = new Float32Array(totalPx);
  const gridAlpha = new Uint8Array(totalPx);

  for (let p = 0; p < totalPx; p++) {
    const idx = p * 4;
    const alpha = data[idx + 3];
    gridAlpha[p] = alpha;
    if (alpha < 180) continue;
    const [L, la, lb] = rgbToOklab(data[idx], data[idx + 1], data[idx + 2]);
    gridL[p] = L;
    gridA[p] = la;
    gridB[p] = lb;
  }

  const fillL: number[] = [];
  const fillA: number[] = [];
  const fillB: number[] = [];
  const fillR: number[] = [];
  const fillG: number[] = [];
  const fillBl: number[] = [];

  const allL: number[] = [];
  const allA: number[] = [];
  const allB: number[] = [];
  const allR: number[] = [];
  const allG: number[] = [];
  const allBl: number[] = [];

  let inkCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const alpha = gridAlpha[p];
      if (alpha < 210) continue;

      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const L = gridL[p];
      const la = gridA[p];
      const lb = gridB[p];
      const chroma = Math.hypot(la, lb);

      allL.push(L);
      allA.push(la);
      allB.push(lb);
      allR.push(r);
      allG.push(g);
      allBl.push(b);

      // Reserve pure black outline ink (L < 0.16 and low chroma) so linework stays crisp
      if (L < 0.16 && chroma < 0.04) {
        inkCount++;
        continue;
      }

      // Skip anti-aliased edge pixels sitting right next to transparent edges or black ink
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const nTop = p - w;
        const nBot = p + w;
        const nLeft = p - 1;
        const nRight = p + 1;
        if (
          gridAlpha[nTop] < 210 ||
          gridAlpha[nBot] < 210 ||
          gridAlpha[nLeft] < 210 ||
          gridAlpha[nRight] < 210
        ) {
          continue;
        }
        const maxDiffL = Math.max(
          Math.abs(L - gridL[nTop]),
          Math.abs(L - gridL[nBot]),
          Math.abs(L - gridL[nLeft]),
          Math.abs(L - gridL[nRight])
        );
        // Steep lightness jump = anti-aliased ink outline edge; exclude from cluster centers
        if (maxDiffL > 0.15) continue;
      }

      fillL.push(L);
      fillA.push(la);
      fillB.push(lb);
      fillR.push(r);
      fillG.push(g);
      fillBl.push(b);
    }
  }

  const useAll = fillL.length < Math.max(24, allL.length * 0.08);
  const pL = useAll ? allL : fillL;
  const pA = useAll ? allA : fillA;
  const pB = useAll ? allB : fillB;
  const pR = useAll ? allR : fillR;
  const pG = useAll ? allG : fillG;
  const pBl = useAll ? allBl : fillBl;
  const n = pL.length;

  if (n === 0) return fallback;

  // Deterministic K-Means++ (farthest-point seeding) with k = min(8, n)
  const k = Math.min(maxColors + 2, n);
  const cL = new Float64Array(k);
  const cA = new Float64Array(k);
  const cB = new Float64Array(k);

  // Seed 0: pick a vibrant mid-frequency pixel (or most prominent quantized bucket)
  const buckets = new Map<number, { count: number; idx: number }>();
  for (let i = 0; i < n; i++) {
    const key = ((pR[i] >> 4) << 8) | ((pG[i] >> 4) << 4) | (pBl[i] >> 4);
    const entry = buckets.get(key);
    if (entry) entry.count++;
    else buckets.set(key, { count: 1, idx: i });
  }
  let bestSeed = 0;
  let bestCount = -1;
  for (const entry of buckets.values()) {
    if (entry.count > bestCount) {
      bestCount = entry.count;
      bestSeed = entry.idx;
    }
  }
  cL[0] = pL[bestSeed];
  cA[0] = pA[bestSeed];
  cB[0] = pB[bestSeed];

  const minDistSq = new Float64Array(n);
  minDistSq.fill(Infinity);

  for (let s = 1; s < k; s++) {
    let farthestIdx = 0;
    let farthestVal = -1;
    const prevL = cL[s - 1];
    const prevA = cA[s - 1];
    const prevB = cB[s - 1];
    for (let i = 0; i < n; i++) {
      const d = weightedLabDistSq(pL[i], pA[i], pB[i], prevL, prevA, prevB);
      if (d < minDistSq[i]) minDistSq[i] = d;
      if (minDistSq[i] > farthestVal) {
        farthestVal = minDistSq[i];
        farthestIdx = i;
      }
    }
    cL[s] = pL[farthestIdx];
    cA[s] = pA[farthestIdx];
    cB[s] = pB[farthestIdx];
  }

  // Refine clusters (10 iterations)
  const assign = new Int16Array(n);
  const sumL = new Float64Array(k);
  const sumA = new Float64Array(k);
  const sumB = new Float64Array(k);
  const counts = new Int32Array(k);

  for (let iter = 0; iter < 10; iter++) {
    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);
    counts.fill(0);

    for (let i = 0; i < n; i++) {
      const L = pL[i];
      const a = pA[i];
      const b = pB[i];
      let best = 0;
      let bestD = Infinity;
      for (let j = 0; j < k; j++) {
        const d = weightedLabDistSq(L, a, b, cL[j], cA[j], cB[j]);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      assign[i] = best;
      sumL[best] += L;
      sumA[best] += a;
      sumB[best] += b;
      counts[best]++;
    }

    for (let j = 0; j < k; j++) {
      if (counts[j] > 0) {
        cL[j] = sumL[j] / counts[j];
        cA[j] = sumA[j] / counts[j];
        cB[j] = sumB[j] / counts[j];
      }
    }
  }

  // Merge overly similar clusters (e.g. two adjacent shades of the same beanie or skin)
  interface Cluster {
    L: number;
    a: number;
    b: number;
    count: number;
  }
  const clusters: Cluster[] = [];
  for (let j = 0; j < k; j++) {
    if (counts[j] < Math.max(4, n * 0.008)) continue;
    clusters.push({ L: cL[j], a: cA[j], b: cB[j], count: counts[j] });
  }
  clusters.sort((x, y) => y.count - x.count);

  const merged: Cluster[] = [];
  const MERGE_DIST_SQ = 0.016; // merges light/dark folds of the same object while keeping distinct hues separate
  for (const cl of clusters) {
    let target: Cluster | null = null;
    let bestD = MERGE_DIST_SQ;
    for (const m of merged) {
      const d = weightedLabDistSq(cl.L, cl.a, cl.b, m.L, m.a, m.b);
      if (d < bestD) {
        bestD = d;
        target = m;
      }
    }
    if (target) {
      const total = target.count + cl.count;
      target.L = (target.L * target.count + cl.L * cl.count) / total;
      target.a = (target.a * target.count + cl.a * cl.count) / total;
      target.b = (target.b * target.count + cl.b * cl.count) / total;
      target.count = total;
    } else {
      merged.push({ ...cl });
    }
  }

  // Score clusters so vivid features (beanie, hair, cap, eyes) rank alongside skin/body
  const scored = merged
    .map((m) => {
      const ratio = m.count / n;
      const chroma = Math.hypot(m.a, m.b);
      const score = ratio * (1 + chroma * 4.5);
      return { ...m, ratio, score };
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, maxColors);

  const seenHex = new Set<string>();
  const swatches: ExtractedColorSwatch[] = [];

  for (const m of scored) {
    const [r, g, b] = oklabToRgb(m.L, m.a, m.b);
    const hex = rgbToHex(r, g, b);
    if (seenHex.has(hex)) continue;
    seenHex.add(hex);
    swatches.push({
      hex,
      label: labelOklabColor(m.L, m.a, m.b),
      L: m.L,
      a: m.a,
      b: m.b,
      ratio: m.ratio,
    });
  }

  const result: ExtractedPalette = {
    swatches,
    hasProtectedInk: !useAll && inkCount >= Math.max(8, allL.length * 0.02),
  };

  if (paletteCache.size >= MAX_PALETTE_CACHE) {
    const oldest = paletteCache.keys().next().value;
    if (oldest) paletteCache.delete(oldest);
  }
  paletteCache.set(cacheKey, result);
  return result;
}

// ---------------------------------------------------------------------------
// Shading-Preserving Selective Color Swap
// ---------------------------------------------------------------------------

export function hasActiveColorMap(colorMap?: Record<string, string>): boolean {
  if (!colorMap) return false;
  for (const [src, dst] of Object.entries(colorMap)) {
    if (dst && src.toUpperCase() !== dst.toUpperCase()) return true;
  }
  return false;
}

/**
 * Remaps specific artwork color regions inside a Canvas2D buffer in perceptual
 * OKLab space while keeping untouched regions, shadows, highlights, and dark
 * ink outlines intact.
 */
export function applyColorMapToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: ExtractedPalette,
  colorMap?: Record<string, string>
): void {
  if (!hasActiveColorMap(colorMap) || palette.swatches.length === 0) return;

  interface Anchor {
    sL: number;
    sA: number;
    sB: number;
    dL: number;
    dA: number;
    dB: number;
    remapped: boolean;
  }

  const anchors: Anchor[] = [];
  let anyRemapped = false;

  // Normalize colorMap keys uppercase for safe lookup
  const normMap = new Map<string, string>();
  for (const [k, v] of Object.entries(colorMap!)) {
    if (v) normMap.set(k.toUpperCase(), v.toUpperCase());
  }

  for (const sw of palette.swatches) {
    const targetHex = normMap.get(sw.hex.toUpperCase());
    if (targetHex && targetHex !== sw.hex.toUpperCase()) {
      const [tr, tg, tb] = hexToRgb(targetHex);
      const [tL, tA, tB] = rgbToOklab(tr, tg, tb);
      anchors.push({
        sL: sw.L,
        sA: sw.a,
        sB: sw.b,
        dL: tL - sw.L,
        dA: tA - sw.a,
        dB: tB - sw.b,
        remapped: true,
      });
      anyRemapped = true;
    } else {
      anchors.push({
        sL: sw.L,
        sA: sw.a,
        sB: sw.b,
        dL: 0,
        dA: 0,
        dB: 0,
        remapped: false,
      });
    }
  }

  if (!anyRemapped) return;

  // Protective black ink anchor so crisp outlines never tint when recoloring fills
  if (palette.hasProtectedInk) {
    anchors.push({
      sL: 0.08,
      sA: 0,
      sB: 0,
      dL: 0,
      dA: 0,
      dB: 0,
      remapped: false,
    });
  }

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, width, height);
  } catch {
    return;
  }

  const data = imgData.data;
  const anchorCount = anchors.length;
  const sL = new Float64Array(anchorCount);
  const sA = new Float64Array(anchorCount);
  const sB = new Float64Array(anchorCount);
  const dL = new Float64Array(anchorCount);
  const dA = new Float64Array(anchorCount);
  const dB = new Float64Array(anchorCount);
  const isRemapped = new Uint8Array(anchorCount);

  for (let j = 0; j < anchorCount; j++) {
    sL[j] = anchors[j].sL;
    sA[j] = anchors[j].sA;
    sB[j] = anchors[j].sB;
    dL[j] = anchors[j].dL;
    dA[j] = anchors[j].dA;
    dB[j] = anchors[j].dB;
    isRemapped[j] = anchors[j].remapped ? 1 : 0;
  }

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha < 6) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const [pL, pA, pB] = rgbToOklab(r, g, b);

    // Extra safeguard: keep ultra-dark pure ink pixels untouched
    if (palette.hasProtectedInk && pL < 0.11 && pA * pA + pB * pB < 0.0012) {
      continue;
    }

    let wTotal = 0;
    let wRemapped = 0;
    let accDL = 0;
    let accDA = 0;
    let accDB = 0;

    for (let j = 0; j < anchorCount; j++) {
      const diffL = pL - sL[j];
      const diffA = pA - sA[j];
      const diffB = pB - sB[j];
      const distSq = 0.52 * diffL * diffL + 4.8 * (diffA * diffA + diffB * diffB);
      // Sharp-yet-smooth inverse power falloff (zero jagged edges, zero neighbor bleed)
      const denom = distSq + 0.0003;
      const w = 1 / (denom * denom * Math.sqrt(denom));
      wTotal += w;
      if (isRemapped[j]) {
        wRemapped += w;
        accDL += w * dL[j];
        accDA += w * dA[j];
        accDB += w * dB[j];
      }
    }

    if (wTotal <= 0 || wRemapped / wTotal < 0.015) continue;

    const invW = 1 / wTotal;
    const shiftL = accDL * invW;
    const shiftA = accDA * invW;
    const shiftB = accDB * invW;

    // Preserve shadow & highlight shading contrast while shifting target lightness
    const outL = Math.max(0.03, Math.min(0.985, pL + shiftL));
    const outA = pA + shiftA;
    const outB = pB + shiftB;

    const [nr, ng, nb] = oklabToRgb(outL, outA, outB);
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
  }

  ctx.putImageData(imgData, 0, 0);
}
