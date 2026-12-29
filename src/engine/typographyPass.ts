import type { StickerConfig } from "@/presets/types";
import { drawOrnamentLayer, type BBox } from "./ornaments";
import { drawRegisteredStamp } from "./stampRegistry";
import {
  buildSmoothContourCanvas,
  drawCardSubstrate,
  getPooledCanvas,
  isCardSubstrate,
} from "./substrates";

let globalPassSeq = 0;

export interface ProjectedStampRect {
  /** Normalized center X (0..1 of output width) */
  cx: number;
  /** Normalized center Y (0..1 of output height) */
  cy: number;
  /** Normalized square size relative to output height (0..1.5) */
  sizeH: number;
  /** Optional explicit normalized width (0..1 of output width), used for wide text boxes */
  widthW?: number;
  /** Effective fit scale mapping work-space deltas to output pixels */
  fitScale: number;
}

export interface PixelBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RenderPassOptions {
  /** Fast interactive preview mode: downscaled vinyl contour dilation + pooled buffers. Exports always use false. */
  fastPreview?: boolean;
  /** Extra-fast contour & bounds sampling while actively scrubbing sliders. */
  interactiveScrub?: boolean;
  /** True Draw.io free-coordinate mode (Studio): keeps every layer at its exact dropped (x, y) without auto-recentering. */
  freeCanvas?: boolean;
  /** Omit a single layer ("__main_text__" or stamp id) so a GPU overlay can drag it without ghosting. */
  excludeLayerId?: string | null;
  /** Reuse previous pass framing bounds so hiding a dragged layer never shifts the background. */
  lockedBounds?: PixelBounds | null;
}

export interface TextOverlaySnapshot {
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
  /** Exact rendered width/height in stage output pixels (before rotation) */
  outW: number;
  outH: number;
  /** Center offset relative to textRect center in stage output pixels */
  offsetX: number;
  offsetY: number;
}

export interface TypographyPassResult {
  /** Composite sticker artwork (substrate + contour + ornaments + text) */
  compositeCanvas: HTMLCanvasElement;
  /** Clean text face alpha mask for WebGL2 3D height-field chrome/gold normals */
  faceMaskCanvas: HTMLCanvasElement;
  /** Clean substrate vinyl mask for WebGL2 holographic foil modulation */
  substrateMaskCanvas: HTMLCanvasElement;
  /** Bounding box of core text */
  bbox: BBox;
  /** Exact projected screen rect for the main typography layer (null when text is empty) */
  textRect: ProjectedStampRect | null;
  /** Exact projected screen rect per placed StickerStamp id for interactive selection */
  stampRects: Record<string, ProjectedStampRect>;
  /** Exact source bounds used to fit non-card compositions (passed back as lockedBounds during drags) */
  fullBounds: PixelBounds | null;
  /** Exact main text crop & output pixel dims for 1:1 GPU drag overlay */
  textOverlay: TextOverlaySnapshot | null;
  /** Monotonic version id so pooled canvases always trigger fresh WebGL2 uploads */
  passVersion: number;
}

const RANSOM_FONTS = [
  '"Archivo Black", sans-serif',
  '"UnifrakturMaguntia", serif',
  '"Permanent Marker", cursive',
  '"Pirata One", serif',
  '"Dela Gothic One", sans-serif',
  '"Graduate", serif',
];

function deterministicHash(str: string, index: number): number {
  let h = (index + 1) * 374761393;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 668265263);
  }
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * Scans the alpha channel on a compact downscaled proxy canvas to find the
 * exact tight bounding box of all rendered artwork, ornaments, die-cut borders,
 * and drop shadows. Scans ~40x-100x fewer pixels while keeping a generous
 * safety pad so zero pixels ever clip.
 */
export function findOpaqueBounds(
  canvas: HTMLCanvasElement,
  step = 1
): PixelBounds | null {
  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return null;

  const maxDim = Math.max(w, h);
  const scale = maxDim > 320 ? 320 / maxDim : 1;
  const pw = Math.max(1, Math.round(w * scale));
  const ph = Math.max(1, Math.round(h * scale));

  let scanCanvas = canvas;
  if (scale < 1) {
    scanCanvas = getPooledCanvas("bounds-proxy", pw, ph);
    const pCtx = scanCanvas.getContext("2d")!;
    pCtx.imageSmoothingEnabled = true;
    pCtx.imageSmoothingQuality = "low";
    pCtx.drawImage(canvas, 0, 0, pw, ph);
  }

  const ctx = scanCanvas.getContext("2d");
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, pw, ph).data;

  let minX = pw;
  let minY = ph;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < ph; y += step) {
    const rowOffset = y * pw;
    for (let x = 0; x < pw; x += step) {
      if (data[(rowOffset + x) * 4 + 3] > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const inv = 1 / scale;
  const pad = Math.ceil((step + 3) * inv);
  const x0 = Math.max(0, Math.floor(minX * inv) - pad);
  const y0 = Math.max(0, Math.floor(minY * inv) - pad);
  const x1 = Math.min(w, Math.ceil((maxX + 1) * inv) + pad);
  const y1 = Math.min(h, Math.ceil((maxY + 1) * inv) + pad);

  return {
    x: x0,
    y: y0,
    w: Math.max(1, x1 - x0),
    h: Math.max(1, y1 - y0),
  };
}

interface GlyphPlacement {
  char: string;
  x: number;
  y: number;
  width: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  fontOverride?: string;
}

/**
 * Computes auto-fitted typography layout + geometric per-glyph warps
 * centered inside the oversized scratch canvas (workW x workH).
 */
function layoutLines(
  ctx: CanvasRenderingContext2D,
  config: StickerConfig,
  refW: number,
  refH: number,
  workW: number,
  workH: number
): {
  glyphs: GlyphPlacement[];
  fontSize: number;
  bbox: BBox;
} {
  const raw = (config.text || "SLAP228").replace(/\r/g, "");
  const display = config.uppercase ? raw.toUpperCase() : raw;
  let lines = display
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l, i, arr) => l.length > 0 || arr.length === 1);

  // Vertical stacked pole-tag mode (inspo/templates/12.jpg)
  if (config.verticalStack && lines.length === 1) {
    const compact = lines[0].replace(/\s+/g, "");
    if (compact.length > 1) {
      lines = Array.from(compact.slice(0, 10));
    }
  }

  // Auto-stack multi-word phrases into expressive vertical rows (sphere globes & psychedelic stacks)
  if ((config.warp === "sphere" || config.autoStack) && lines.length === 1) {
    const words = lines[0].trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 3) {
      lines = words;
    } else if (words.length > 3) {
      const mid = Math.ceil(words.length / 2);
      lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
    } else if (config.warp === "sphere" && words.length === 1 && words[0].length >= 6) {
      const w0 = words[0];
      const mid = Math.ceil(w0.length / 2);
      lines = [w0.slice(0, mid), w0.slice(mid)];
    }
  }

  const safeLines = lines.length > 0 ? lines : ["SLAP228"];

  const maxTextW = config.verticalStack
    ? refW * 0.24
    : config.warp === "sphere"
      ? refW * 0.46
      : config.autoStack
        ? refW * 0.44
        : refW * 0.58;
  const maxTextH = config.verticalStack
    ? refH * 0.78
    : config.warp === "sphere"
      ? refH * 0.66
      : config.autoStack
        ? refH * 0.64
        : refH * 0.46;

  const refSize = 100;
  ctx.font = `${config.fontWeight} ${refSize}px "${config.fontFamily}", sans-serif`;

  let widestRef = 1;
  for (const line of safeLines) {
    const chars = Array.from(line);
    let lineW = 0;
    for (const ch of chars) {
      lineW += ctx.measureText(ch).width + config.letterSpacing * 0.75;
    }
    if (lineW > widestRef) widestRef = lineW;
  }

  const totalRefH =
    refSize *
    (safeLines.length === 1
      ? 1.05
      : 1 + (safeLines.length - 1) * config.lineHeight);

  const fitScaleW = maxTextW / Math.max(1, widestRef * config.scaleX);
  const fitScaleH = maxTextH / Math.max(1, totalRefH * config.scaleY);
  const fontSize = Math.max(
    36,
    Math.min(220, Math.floor(refSize * Math.min(fitScaleW, fitScaleH)))
  );

  ctx.font = `${config.fontWeight} ${fontSize}px "${config.fontFamily}", sans-serif`;

  const stepY = fontSize * config.lineHeight;
  const totalH = fontSize + (safeLines.length - 1) * stepY;
  const centerX = workW * 0.5;
  const centerY = workH * 0.5;
  const startY = centerY - totalH / 2 + fontSize * 0.5;

  const placements: GlyphPlacement[] = [];
  const warpFactor = config.warpStrength / 100;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  safeLines.forEach((line, lineIdx) => {
    const chars = Array.from(line);
    const spacing = config.letterSpacing * (fontSize / 120);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalLineW =
      widths.reduce((acc, w) => acc + w, 0) +
      Math.max(0, chars.length - 1) * spacing;

    // On Globe (sphere) warp, normalize every row independently to fill the full source width
    // so short top/bottom lines (e.g. "ALL" / "GOOD" / "HOLY") wrap edge-to-edge into a full circle!
    const sphereRowStretch =
      config.warp === "sphere" && config.warpStrength > 10 && totalLineW > 0
        ? Math.max(0.75, Math.min(1.85, (maxTextW / Math.max(0.5, config.scaleX)) / totalLineW))
        : 1;

    const effTotalLineW = totalLineW * sphereRowStretch;
    let cursorX = -effTotalLineW / 2;
    const baseLineY = startY + lineIdx * stepY;

    chars.forEach((ch, idx) => {
      const cw = widths[idx] * sphereRowStretch;
      const gx = cursorX + cw / 2;
      const norm = effTotalLineW > 0 ? gx / (effTotalLineW / 2) : 0;

      let offsetY = 0;
      let angle = 0;
      let gScaleX = 1;
      let gScaleY = 1;

      if (config.warp === "arch" && warpFactor > 0) {
        offsetY = norm * norm * fontSize * 0.52 * warpFactor;
        angle = norm * 0.32 * warpFactor;
      } else if (config.warp === "wave" && warpFactor > 0) {
        offsetY = Math.sin(norm * Math.PI * 1.15) * fontSize * 0.3 * warpFactor;
        angle = Math.cos(norm * Math.PI * 1.15) * 0.18 * warpFactor;
      } else if (config.warp === "flag" && warpFactor > 0) {
        offsetY = Math.sin(norm * Math.PI * 0.85) * fontSize * 0.34 * warpFactor;
        angle = Math.cos(norm * Math.PI * 0.85) * 0.16 * warpFactor;
      } else if (config.warp === "bulge" && warpFactor > 0) {
        const bell = 1 - Math.min(1, norm * norm);
        gScaleY = 1 + bell * 0.32 * warpFactor;
        gScaleX = 1 + bell * 0.1 * warpFactor;
      } else if (config.warp === "slant" && warpFactor > 0) {
        offsetY = -norm * fontSize * 0.22 * warpFactor;
        angle = -0.1 * warpFactor;
      } else if (config.warp === "stretch" && warpFactor > 0) {
        gScaleX = 1 + 0.42 * warpFactor;
        gScaleY = 1 - 0.14 * warpFactor;
      } else if (config.warp === "sphere" && warpFactor > 0) {
        // Row width is pre-normalized by sphereRowStretch so every row fills 100% edge-to-edge
        gScaleX = sphereRowStretch;
      }

      // Psychedelic 3-row middle-word tuck (inspo/templates/21.jpg FEEL / THE / VIBE)
      if (
        config.autoStack &&
        safeLines.length === 3 &&
        lineIdx === 1 &&
        line.length <= 4
      ) {
        gScaleX *= 0.6;
        gScaleY *= 0.56;
      }

      const finalX = centerX + gx * config.scaleX;
      const finalY = baseLineY + offsetY * config.scaleY;

      const fontOverride =
        config.material === "ransom"
          ? RANSOM_FONTS[
              Math.floor(
                deterministicHash(raw, lineIdx * 31 + idx) * RANSOM_FONTS.length
              )
            ]
          : undefined;

      placements.push({
        char: ch,
        x: finalX,
        y: finalY,
        width: cw,
        angle,
        scaleX: gScaleX,
        scaleY: gScaleY,
        fontOverride,
      });

      const halfW = (cw * config.scaleX * gScaleX) / 2;
      const halfH = (fontSize * config.scaleY * gScaleY) / 2;
      minX = Math.min(minX, finalX - halfW);
      maxX = Math.max(maxX, finalX + halfW);
      minY = Math.min(minY, finalY - halfH);
      maxY = Math.max(maxY, finalY + halfH);

      cursorX += cw + spacing * sphereRowStretch;
    });
  });

  if (!Number.isFinite(minX)) {
    minX = workW * 0.35;
    maxX = workW * 0.65;
    minY = workH * 0.35;
    maxY = workH * 0.65;
  }

  return {
    glyphs: placements,
    fontSize,
    bbox: {
      x: minX,
      y: minY,
      w: Math.max(40, maxX - minX),
      h: Math.max(40, maxY - minY),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    },
  };
}

function drawGlyphSet(
  ctx: CanvasRenderingContext2D,
  glyphs: GlyphPlacement[],
  fontSize: number,
  config: StickerConfig,
  mode: "fill" | "stroke" | "extrude",
  offsetX = 0,
  offsetY = 0
) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.miterLimit = 2;

  const skewRad = (config.skewX * Math.PI) / 180;
  const skewTan = Math.tan(skewRad);

  for (const g of glyphs) {
    if (g.char === " ") continue;
    ctx.save();
    ctx.translate(g.x + offsetX, g.y + offsetY);
    ctx.rotate(g.angle);
    ctx.transform(1, 0, skewTan, 1, 0, 0);
    ctx.scale(config.scaleX * g.scaleX, config.scaleY * g.scaleY);

    ctx.font = g.fontOverride
      ? `700 ${fontSize}px ${g.fontOverride}`
      : `${config.fontWeight} ${fontSize}px "${config.fontFamily}", sans-serif`;

    if (mode === "stroke") {
      ctx.strokeText(g.char, 0, 0);
    } else {
      ctx.fillText(g.char, 0, 0);
    }
    ctx.restore();
  }
}

function drawRansomBlocks(
  ctx: CanvasRenderingContext2D,
  glyphs: GlyphPlacement[],
  fontSize: number,
  config: StickerConfig
) {
  const palette = [
    { bg: "#111113", fg: "#F6F4EE" },
    { bg: "#FAF8F3", fg: "#111113" },
    { bg: config.fillColor2 || "#DF2927", fg: "#FAF8F3" },
    { bg: "#1E1E24", fg: "#D8FF2A" },
  ];

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  glyphs.forEach((g, idx) => {
    if (g.char === " ") return;
    const h1 = deterministicHash(config.text, idx * 7 + 1);
    const h2 = deterministicHash(config.text, idx * 13 + 3);
    const theme = palette[idx % palette.length];
    const tilt = (h1 - 0.5) * 0.22;
    const padX = fontSize * (0.16 + h2 * 0.08);
    const padY = fontSize * (0.12 + h1 * 0.08);
    const bw = Math.max(fontSize * 0.62, g.width) + padX * 2;
    const bh = fontSize * 1.05 + padY * 2;

    ctx.save();
    ctx.translate(g.x, g.y + (h2 - 0.5) * fontSize * 0.12);
    ctx.rotate(tilt);

    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillRect(-bw / 2 + 4, -bh / 2 + 5, bw, bh);

    ctx.fillStyle = theme.bg;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.strokeStyle = "#111113";
    ctx.lineWidth = Math.max(2, config.outlineWidth * 0.45);
    ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

    ctx.fillStyle = theme.fg;
    ctx.font = `700 ${Math.round(fontSize * (0.88 + h1 * 0.16))}px ${
      g.fontOverride || '"Archivo Black", sans-serif'
    }`;
    ctx.fillText(g.char, 0, fontSize * 0.03);
    ctx.restore();
  });
}

function createFillStyle(
  ctx: CanvasRenderingContext2D,
  config: StickerConfig,
  bbox: BBox
): string | CanvasGradient {
  if (config.material === "solid") {
    return config.fillColor;
  }
  if (config.material === "airbrush") {
    const grad = ctx.createLinearGradient(
      bbox.x,
      bbox.y,
      bbox.x,
      bbox.y + bbox.h
    );
    grad.addColorStop(0, config.fillColor);
    grad.addColorStop(0.55, config.fillColor2);
    grad.addColorStop(1, config.fillColor3);
    return grad;
  }
  if (config.material === "chrome") {
    const grad = ctx.createLinearGradient(
      bbox.x,
      bbox.y,
      bbox.x,
      bbox.y + bbox.h
    );
    grad.addColorStop(0, "#FFFFFF");
    grad.addColorStop(0.28, "#C7D2E8");
    grad.addColorStop(0.49, "#1E2538");
    grad.addColorStop(0.54, "#EFF5FF");
    grad.addColorStop(0.82, "#7C8AA6");
    grad.addColorStop(1, "#E5ECF9");
    return grad;
  }
  if (config.material === "gold") {
    const grad = ctx.createLinearGradient(
      bbox.x,
      bbox.y,
      bbox.x,
      bbox.y + bbox.h
    );
    grad.addColorStop(0, "#FFF9D6");
    grad.addColorStop(0.32, "#FFD24C");
    grad.addColorStop(0.5, "#693B04");
    grad.addColorStop(0.58, "#FFE680");
    grad.addColorStop(0.85, "#B8720C");
    grad.addColorStop(1, "#FFF2B2");
    return grad;
  }
  if (config.material === "holoInk") {
    const grad = ctx.createLinearGradient(
      bbox.x,
      bbox.y,
      bbox.x + bbox.w,
      bbox.y + bbox.h
    );
    grad.addColorStop(0, config.fillColor || "#FF71CE");
    grad.addColorStop(0.35, config.fillColor2 || "#01CDFE");
    grad.addColorStop(0.7, config.fillColor3 || "#B967FF");
    grad.addColorStop(1, "#05FFA1");
    return grad;
  }

  const grad =
    config.gradientDirection === "horizontal"
      ? ctx.createLinearGradient(bbox.x, bbox.y, bbox.x + bbox.w, bbox.y)
      : ctx.createLinearGradient(bbox.x, bbox.y, bbox.x, bbox.y + bbox.h);
  grad.addColorStop(0, config.fillColor);
  grad.addColorStop(1, config.fillColor2);
  return grad;
}

let foilPatternCanvas: HTMLCanvasElement | null = null;
function getFoilNoiseCanvas(): HTMLCanvasElement {
  if (foilPatternCanvas) return foilPatternCanvas;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let s = 1337;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = next() > 0.52 ? 255 : next() > 0.25 ? 165 : 65;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 95;
  }
  ctx.putImageData(img, 0, 0);
  foilPatternCanvas = c;
  return c;
}

/**
 * True pixel-accurate circular psychedelic disc warp (Envelope Distort -> Circle).
 * Projects a tightly bounded typography bitmap column-by-column onto a true circle
 * so GOOD VIBES ONLY (#22), SILENT DISCO (#23), and HOLY SHIT (#24) form razor-sharp
 * circular orbs with optional radial perspective 3D extrusion.
 */
function applyCircularSphereWarp(
  srcCanvas: HTMLCanvasElement,
  dstCanvas: HTMLCanvasElement,
  workW: number,
  workH: number,
  refW: number,
  refH: number,
  config: StickerConfig,
  scaleFactor: number,
  interactiveScrub = false
): BBox | null {
  const sb = findOpaqueBounds(srcCanvas, interactiveScrub ? 3 : 1);
  if (!sb || sb.w < 4 || sb.h < 4) return null;

  const diameter = Math.round(Math.min(refW, refH) * 0.72);
  const r = diameter / 2;
  const cx = workW * 0.5;
  const cy = workH * 0.5;

  const circleFace = getPooledCanvas("sphere-circle-face", workW, workH);
  const cfCtx = circleFace.getContext("2d")!;
  cfCtx.imageSmoothingEnabled = true;
  cfCtx.imageSmoothingQuality = interactiveScrub ? "medium" : "high";

  const warpAmt = Math.max(0.25, Math.min(1, config.warpStrength / 100));
  const slicePx = interactiveScrub
    ? 5
    : Math.max(2, Math.round(diameter / 260));
  const halfPi = Math.PI / 2;

  for (let dx = -r + 1; dx < r - 1; dx += slicePx) {
    const nx = Math.max(-0.992, Math.min(0.992, (dx + slicePx * 0.5) / r));
    const chordFrac = Math.sqrt(Math.max(0.015, 1 - nx * nx));
    const targetH = diameter * (1 - warpAmt + warpAmt * chordFrac);

    // Blend spherical arcsin horizontal bulge with linear x so edges curve cleanly around globe
    const curvedNx = Math.asin(nx) / halfPi;
    const mapNx = nx * (1 - warpAmt * 0.55) + curvedNx * (warpAmt * 0.55);
    const sx0 = sb.x + (mapNx * 0.5 + 0.5) * sb.w;
    const swSlice = Math.max(1.2, (slicePx / diameter) * sb.w * 1.12);

    // Subtle S-wave equator lift for 2-line retro globes (#23 SILENT DISCO / #24 HOLY SHIT)
    const waveShift =
      config.sphereExtrude ? -Math.sin(nx * Math.PI * 0.75) * r * 0.045 : 0;

    cfCtx.drawImage(
      srcCanvas,
      Math.max(sb.x, Math.min(sb.x + sb.w - swSlice, sx0 - swSlice * 0.5)),
      sb.y,
      swSlice,
      sb.h,
      cx + dx,
      cy - targetH / 2 + waveShift,
      slicePx + 0.65,
      targetH
    );
  }

  const dstCtx = dstCanvas.getContext("2d")!;
  dstCtx.setTransform(1, 0, 0, 1, 0, 0);
  dstCtx.clearRect(0, 0, workW, workH);

  // Optional radial inward 3D tunnel extrusion (inspo/templates/23.jpg & 24.jpg)
  if (config.sphereExtrude && config.extrudeDepth > 0) {
    const steps = interactiveScrub
      ? Math.min(7, Math.max(5, Math.round(config.extrudeDepth * scaleFactor * 0.45)))
      : Math.min(18, Math.max(8, Math.round(config.extrudeDepth * scaleFactor * 0.95)));
    const tintDark = getPooledCanvas("sphere-ext-dark", workW, workH);
    const tdCtx = tintDark.getContext("2d")!;
    tdCtx.drawImage(circleFace, 0, 0);
    tdCtx.globalCompositeOperation = "source-in";
    tdCtx.fillStyle = config.extrudeColor || "#D92600";
    tdCtx.fillRect(0, 0, workW, workH);
    tdCtx.globalCompositeOperation = "source-over";

    // Deeper core shadow tint for authentic 3D depth shading
    const tintDeep = getPooledCanvas("sphere-ext-deep", workW, workH);
    const tdpCtx = tintDeep.getContext("2d")!;
    tdpCtx.drawImage(circleFace, 0, 0);
    tdpCtx.globalCompositeOperation = "source-in";
    tdpCtx.fillStyle = config.outlineColor || "#5A0A00";
    tdpCtx.fillRect(0, 0, workW, workH);
    tdpCtx.globalCompositeOperation = "source-over";

    const ang = (config.extrudeAngle * Math.PI) / 180;
    const dirX = Math.cos(ang);
    const dirY = Math.sin(ang);

    for (let i = steps; i >= 1; i--) {
      const t = i / steps; // 1 = deepest back, 0 = front face
      const sc = 1 - t * 0.14;
      const ox = dirX * t * r * 0.08;
      const oy = dirY * t * r * 0.12;
      dstCtx.save();
      dstCtx.translate(cx + ox, cy + oy);
      dstCtx.scale(sc, sc);
      dstCtx.translate(-cx, -cy);
      dstCtx.drawImage(tintDark, 0, 0);
      if (t > 0.35) {
        dstCtx.globalAlpha = Math.min(0.65, (t - 0.35) * 0.95);
        dstCtx.drawImage(tintDeep, 0, 0);
      }
      dstCtx.restore();
    }
  }

  // Stamp razor-sharp front circular face cleanly on top
  dstCtx.drawImage(circleFace, 0, 0);

  return {
    x: cx - r,
    y: cy - r,
    w: diameter,
    h: diameter,
    cx,
    cy,
  };
}

/**
 * Draws a source region (srcBounds) cleanly centered and uniformly fitted
 * inside a destination rectangle (destX, destY, destW, destH).
 */
function blitFitted(
  targetCtx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  srcBounds: PixelBounds,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  maxUpscale = 1.2
) {
  const scale = Math.min(
    maxUpscale,
    destW / srcBounds.w,
    destH / srcBounds.h
  );
  const drawW = srcBounds.w * scale;
  const drawH = srcBounds.h * scale;
  const dx = destX + (destW - drawW) / 2;
  const dy = destY + (destH - drawH) / 2;
  targetCtx.imageSmoothingEnabled = true;
  targetCtx.imageSmoothingQuality = "high";
  targetCtx.drawImage(
    sourceCanvas,
    srcBounds.x,
    srcBounds.y,
    srcBounds.w,
    srcBounds.h,
    dx,
    dy,
    drawW,
    drawH
  );
}

export function needsFaceBevel(config: StickerConfig): boolean {
  if (config.material === "ransom") return false;
  return (
    config.material === "chrome" ||
    config.material === "gold" ||
    config.material === "holoInk" ||
    config.chromeGloss > 35
  );
}

interface CachedTextLayer {
  key: string;
  workW: number;
  workH: number;
  bbox: BBox;
  tightBounds: PixelBounds | null;
  artCanvas: HTMLCanvasElement;
  faceCanvas: HTMLCanvasElement | null;
}

let cachedTextLayer: CachedTextLayer | null = null;

/**
 * Releases oversized scratch text-layer bitmaps allocated during 300 DPI
 * exports so preview sessions do not hold hundreds of megabytes in memory.
 */
export function releaseLargeTextCache(maxKeepPx = 2200): void {
  if (!cachedTextLayer) return;
  if (
    cachedTextLayer.artCanvas.width > maxKeepPx ||
    cachedTextLayer.artCanvas.height > maxKeepPx
  ) {
    cachedTextLayer.artCanvas.width = 1;
    cachedTextLayer.artCanvas.height = 1;
    if (cachedTextLayer.faceCanvas) {
      cachedTextLayer.faceCanvas.width = 1;
      cachedTextLayer.faceCanvas.height = 1;
    }
    cachedTextLayer = null;
  }
}

function buildTextCacheKey(
  config: StickerConfig,
  width: number,
  height: number,
  fastPreview: boolean,
  bevelActive: boolean,
  interactiveScrub = false
): string {
  const fontLoaded =
    typeof document !== "undefined" && document.fonts
      ? document.fonts.check(`${config.fontWeight} 48px "${config.fontFamily}"`)
        ? 1
        : 0
      : 1;
  return [
    config.text,
    config.fontFamily,
    config.fontWeight,
    config.uppercase ? 1 : 0,
    config.letterSpacing,
    config.lineHeight,
    config.scaleX,
    config.scaleY,
    config.skewX,
    config.warp,
    config.warpStrength,
    config.material,
    config.fillColor,
    config.fillColor2,
    config.fillColor3,
    config.outlineColor,
    config.outlineWidth,
    config.innerHighlight ? 1 : 0,
    config.highlightStyle ?? "classic",
    config.gradientDirection ?? "vertical",
    config.hollowFill ? 1 : 0,
    config.forcefieldColor ?? "",
    config.forcefieldWidth ?? 0,
    config.forcefieldOuterInk ?? "",
    config.extrudeOutline ? 1 : 0,
    config.hardOffsetShadow
      ? `${config.hardOffsetShadow.dx},${config.hardOffsetShadow.dy},${config.hardOffsetShadow.color}`
      : "",
    config.glowColor ?? "",
    config.verticalStack ? 1 : 0,
    config.autoStack ? 1 : 0,
    config.sphereExtrude ? 1 : 0,
    config.extrudeDepth,
    config.extrudeAngle,
    config.extrudeColor,
    config.ornament,
    config.ornamentColor,
    width,
    height,
    fastPreview ? 1 : 0,
    bevelActive ? 1 : 0,
    interactiveScrub ? 1 : 0,
    fontLoaded,
  ].join("|");
}

function getOrRenderTextLayer(
  config: StickerConfig,
  width: number,
  height: number,
  workW: number,
  workH: number,
  fastPreview: boolean,
  bevelActive: boolean,
  interactiveScrub = false
): CachedTextLayer {
  const key = buildTextCacheKey(
    config,
    width,
    height,
    fastPreview,
    bevelActive,
    interactiveScrub
  );
  if (cachedTextLayer && cachedTextLayer.key === key) {
    return cachedTextLayer;
  }

  const artCanvas = cachedTextLayer?.artCanvas ?? document.createElement("canvas");
  if (artCanvas.width !== workW) artCanvas.width = workW;
  if (artCanvas.height !== workH) artCanvas.height = workH;
  const artCtx = artCanvas.getContext("2d")!;
  artCtx.setTransform(1, 0, 0, 1, 0, 0);
  artCtx.globalCompositeOperation = "source-over";
  artCtx.globalAlpha = 1;
  artCtx.filter = "none";
  artCtx.clearRect(0, 0, workW, workH);

  let faceCanvas: HTMLCanvasElement | null = null;
  if (bevelActive && config.material !== "ransom") {
    faceCanvas = cachedTextLayer?.faceCanvas ?? document.createElement("canvas");
    if (faceCanvas.width !== workW) faceCanvas.width = workW;
    if (faceCanvas.height !== workH) faceCanvas.height = workH;
    const fCtx = faceCanvas.getContext("2d")!;
    fCtx.setTransform(1, 0, 0, 1, 0, 0);
    fCtx.globalCompositeOperation = "source-over";
    fCtx.globalAlpha = 1;
    fCtx.filter = "none";
    fCtx.clearRect(0, 0, workW, workH);
  }

  const layout = layoutLines(artCtx, config, width, height, workW, workH);
  const { glyphs, fontSize } = layout;
  let { bbox } = layout;
  const scaleFactor = width / 1000;

  const isTrueSphere = config.warp === "sphere" && config.warpStrength > 10;

  drawOrnamentLayer(
    artCtx,
    config.ornament,
    config.ornamentColor,
    config.outlineColor,
    bbox,
    config.text,
    "back"
  );

  if (config.material === "ransom") {
    drawRansomBlocks(artCtx, glyphs, fontSize, config);
  } else {
    // 1. Optional razor-thin dark outer border around the forcefield (inspo/templates/1.jpg)
    const ffW = (config.forcefieldWidth ?? 0) * scaleFactor;
    const extrudeStepsAll = isTrueSphere && config.sphereExtrude ? 0 : Math.round(config.extrudeDepth * scaleFactor);
    const extAng = (config.extrudeAngle * Math.PI) / 180;
    const extDx = Math.cos(extAng);
    const extDy = Math.sin(extAng);

    if (config.forcefieldColor && ffW > 0) {
      const baseStroke = config.outlineWidth * scaleFactor * 1.5;
      if (config.forcefieldOuterInk) {
        artCtx.strokeStyle = config.forcefieldOuterInk;
        artCtx.lineWidth = baseStroke + ffW * 2 + Math.max(4, 5 * scaleFactor);
        drawGlyphSet(artCtx, glyphs, fontSize, config, "stroke");
        if (extrudeStepsAll > 0) {
          drawGlyphSet(
            artCtx,
            glyphs,
            fontSize,
            config,
            "stroke",
            extDx * extrudeStepsAll,
            extDy * extrudeStepsAll
          );
        }
      }
      artCtx.strokeStyle = config.forcefieldColor;
      artCtx.lineWidth = baseStroke + ffW * 2;
      drawGlyphSet(artCtx, glyphs, fontSize, config, "stroke");
      if (extrudeStepsAll > 0) {
        drawGlyphSet(
          artCtx,
          glyphs,
          fontSize,
          config,
          "stroke",
          extDx * extrudeStepsAll,
          extDy * extrudeStepsAll
        );
      }
    }

    // 2. Single crisp hard-offset shadow copy behind handstyle tags (inspo #11 SENSEI & #12 DECODE)
    if (config.hardOffsetShadow) {
      const hs = config.hardOffsetShadow;
      artCtx.fillStyle = hs.color;
      drawGlyphSet(
        artCtx,
        glyphs,
        fontSize,
        config,
        "fill",
        hs.dx * scaleFactor,
        hs.dy * scaleFactor
      );
    }

    // 3. Stepped 3D extrusion (with optional crisp black outer silhouette outline for colored throw-up 3D!)
    if (extrudeStepsAll > 0) {
      const stride =
        interactiveScrub && extrudeStepsAll > 6
          ? 3
          : fastPreview && extrudeStepsAll > 10
            ? 2
            : 1;
      if (config.extrudeOutline && config.outlineWidth > 0) {
        artCtx.strokeStyle = config.outlineColor;
        artCtx.lineWidth = config.outlineWidth * scaleFactor * 1.5;
        for (let step = extrudeStepsAll; step >= 1; step -= stride) {
          drawGlyphSet(
            artCtx,
            glyphs,
            fontSize,
            config,
            "stroke",
            extDx * step,
            extDy * step
          );
        }
      }

      artCtx.fillStyle = config.extrudeColor;
      artCtx.strokeStyle = config.extrudeColor;
      artCtx.lineWidth = config.extrudeOutline
        ? 0
        : Math.max(0, config.outlineWidth * scaleFactor * 1.45);

      for (let step = extrudeStepsAll; step >= 1; step -= stride) {
        const ox = extDx * step;
        const oy = extDy * step;
        if (!config.extrudeOutline && config.outlineWidth > 0) {
          drawGlyphSet(artCtx, glyphs, fontSize, config, "stroke", ox, oy);
        }
        drawGlyphSet(artCtx, glyphs, fontSize, config, "fill", ox, oy);
      }
    }

    // 4. Primary ink outline
    if (config.outlineWidth > 0) {
      artCtx.strokeStyle = config.outlineColor;
      artCtx.lineWidth = config.outlineWidth * scaleFactor * 1.5;
      drawGlyphSet(artCtx, glyphs, fontSize, config, "stroke");
    }

    // 5. Airbrush glow aura halo
    if (config.material === "airbrush" && !config.hollowFill) {
      artCtx.save();
      artCtx.shadowColor = config.glowColor || config.fillColor;
      const isThinScratch = config.ornament === "crown-only";
      artCtx.shadowBlur = Math.round((isThinScratch ? 14 : config.glowColor ? 24 : 30) * scaleFactor);
      artCtx.fillStyle = createFillStyle(artCtx, config, bbox);
      drawGlyphSet(artCtx, glyphs, fontSize, config, "fill");
      if (config.glowColor && !isThinScratch) {
        drawGlyphSet(artCtx, glyphs, fontSize, config, "fill");
      }
      artCtx.restore();
    }

    // 6. Face fill + specialized interior shading / highlights / texture passes
    if (!config.hollowFill) {
      const hStyle = config.highlightStyle ?? (config.innerHighlight ? "classic" : undefined);

      if (hStyle && hStyle !== "classic") {
        // Render face into isolated buffer so interior highlights/bevels/foil stay 100% inside glyphs!
        const faceBuf = getPooledCanvas("typo-face-styled", workW, workH);
        const fbCtx = faceBuf.getContext("2d")!;
        fbCtx.fillStyle = createFillStyle(fbCtx, config, bbox);
        drawGlyphSet(fbCtx, glyphs, fontSize, config, "fill");

        if (hStyle === "foil-silver") {
          // Grainy hammered NYC metallic silver spray paint texture (inspo/templates/14.jpg RUTKUS)
          fbCtx.save();
          fbCtx.globalCompositeOperation = "source-atop";
          const pat = fbCtx.createPattern(getFoilNoiseCanvas(), "repeat");
          if (pat) {
            fbCtx.fillStyle = pat;
            fbCtx.fillRect(0, 0, workW, workH);
          }
          fbCtx.restore();
        } else if (hStyle === "cel-mint") {
          // Darker cel-shaded bottom-left inner shadow + bright glossy white upper-right jelly pills (inspo #13)
          const shBuf = getPooledCanvas("typo-work-hi", workW, workH);
          const shCtx = shBuf.getContext("2d")!;
          shCtx.fillStyle = "#487B75";
          drawGlyphSet(shCtx, glyphs, fontSize, config, "fill");
          shCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(shCtx, glyphs, fontSize, config, "fill", 7 * scaleFactor, -10 * scaleFactor);
          fbCtx.save();
          fbCtx.globalCompositeOperation = "source-atop";
          fbCtx.globalAlpha = 0.85;
          fbCtx.drawImage(shBuf, 0, 0);

          // Crisp inset white jelly-shine pills
          const hiBuf = getPooledCanvas("typo-work-hi2", workW, workH);
          const hiCtx = hiBuf.getContext("2d")!;
          hiCtx.fillStyle = "#FFFFFF";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill", -4 * scaleFactor, 4 * scaleFactor);
          hiCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill", -11 * scaleFactor, 12 * scaleFactor);
          fbCtx.globalAlpha = 0.92;
          fbCtx.drawImage(hiBuf, 0, 0);
          fbCtx.restore();
        } else if (hStyle === "pencil-bevel") {
          // Deep crimson inner bevel + subtle grain + cream-white inset highlight (inspo #7 GOSH.)
          const bevBuf = getPooledCanvas("typo-work-hi", workW, workH);
          const bevCtx = bevBuf.getContext("2d")!;
          bevCtx.fillStyle = "#DC0E4E";
          drawGlyphSet(bevCtx, glyphs, fontSize, config, "fill");
          bevCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(bevCtx, glyphs, fontSize, config, "fill", -9 * scaleFactor, -8 * scaleFactor);
          fbCtx.save();
          fbCtx.globalCompositeOperation = "source-atop";
          fbCtx.globalAlpha = 0.92;
          fbCtx.drawImage(bevBuf, 0, 0);

          const pat = fbCtx.createPattern(getFoilNoiseCanvas(), "repeat");
          if (pat) {
            fbCtx.globalAlpha = 0.25;
            fbCtx.fillStyle = pat;
            fbCtx.fillRect(0, 0, workW, workH);
          }

          const hiBuf = getPooledCanvas("typo-work-hi2", workW, workH);
          const hiCtx = hiBuf.getContext("2d")!;
          hiCtx.fillStyle = "#FFF5F7";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill", 4 * scaleFactor, 4 * scaleFactor);
          hiCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill", 12 * scaleFactor, 12 * scaleFactor);
          fbCtx.globalAlpha = 0.85;
          fbCtx.drawImage(hiBuf, 0, 0);
          fbCtx.restore();
        } else if (hStyle === "gloss-pills") {
          // Crisp bright white inset curve highlights (inspo #1 SOSS, #2 SNOCK, #3 SPLASH, #20 DAMN!)
          const hiBuf = getPooledCanvas("typo-work-hi", workW, workH);
          const hiCtx = hiBuf.getContext("2d")!;
          hiCtx.fillStyle = "#FFFFFF";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill", -3.5 * scaleFactor, 3.5 * scaleFactor);
          hiCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill", -10 * scaleFactor, 10 * scaleFactor);
          fbCtx.save();
          fbCtx.globalCompositeOperation = "source-atop";
          fbCtx.globalAlpha = 0.9;
          fbCtx.drawImage(hiBuf, 0, 0);
          fbCtx.restore();
        } else if (hStyle === "balloon-crease") {
          // Iconic curved black cartoon-balloon inner crease lines (inspo #19 DAMN!)
          const crBuf = getPooledCanvas("typo-work-hi", workW, workH);
          const crCtx = crBuf.getContext("2d")!;
          crCtx.fillStyle = "#090809";
          drawGlyphSet(crCtx, glyphs, fontSize, config, "fill", -6 * scaleFactor, 6 * scaleFactor);
          crCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(crCtx, glyphs, fontSize, config, "fill", -14 * scaleFactor, 12 * scaleFactor);
          // Inset cleanly from outer contour so black crease arcs float inside the cream face
          const insetMask = getPooledCanvas("typo-work-hi2", workW, workH);
          const imCtx = insetMask.getContext("2d")!;
          imCtx.fillStyle = "#000000";
          drawGlyphSet(imCtx, glyphs, fontSize, config, "fill");
          imCtx.globalCompositeOperation = "destination-out";
          imCtx.strokeStyle = "#000000";
          imCtx.lineWidth = Math.max(7, 11 * scaleFactor);
          drawGlyphSet(imCtx, glyphs, fontSize, config, "stroke");

          crCtx.globalCompositeOperation = "destination-in";
          crCtx.drawImage(insetMask, 0, 0);

          fbCtx.save();
          fbCtx.globalCompositeOperation = "source-atop";
          fbCtx.globalAlpha = 1.0;
          fbCtx.drawImage(crBuf, 0, 0);
          fbCtx.restore();
        }

        artCtx.drawImage(faceBuf, 0, 0);
      } else {
        artCtx.fillStyle = createFillStyle(artCtx, config, bbox);
        drawGlyphSet(artCtx, glyphs, fontSize, config, "fill");

        if (config.innerHighlight) {
          const hiCanvas = getPooledCanvas("typo-work-hi", workW, workH);
          const hiCtx = hiCanvas.getContext("2d")!;

          hiCtx.fillStyle = "#FFFFFF";
          drawGlyphSet(hiCtx, glyphs, fontSize, config, "fill");
          hiCtx.globalCompositeOperation = "destination-out";
          drawGlyphSet(
            hiCtx,
            glyphs,
            fontSize,
            config,
            "fill",
            5 * scaleFactor,
            7 * scaleFactor
          );

          artCtx.save();
          artCtx.globalAlpha = 0.55;
          artCtx.drawImage(hiCanvas, 0, 0);
          artCtx.restore();
        }
      }
    }
  }

  // 7. True Circular Envelope Distortion for Globe (sphere) templates (#22, #23, #24)
  if (isTrueSphere && config.material !== "ransom") {
    const preSphere = getPooledCanvas("sphere-src-copy", workW, workH);
    preSphere.getContext("2d")!.drawImage(artCanvas, 0, 0);
    const sphereBox = applyCircularSphereWarp(
      preSphere,
      artCanvas,
      workW,
      workH,
      width,
      height,
      config,
      scaleFactor,
      interactiveScrub
    );
    if (sphereBox) bbox = sphereBox;
  }

  // Front ornaments (also duplicate soft offset if hardOffsetShadow is active, e.g. #11 SENSEI)
  if (config.hardOffsetShadow && config.ornament !== "none") {
    artCtx.save();
    artCtx.translate(
      config.hardOffsetShadow.dx * scaleFactor,
      config.hardOffsetShadow.dy * scaleFactor
    );
    drawOrnamentLayer(
      artCtx,
      config.ornament,
      config.hardOffsetShadow.color,
      config.hardOffsetShadow.color,
      bbox,
      config.text,
      "front"
    );
    artCtx.restore();
  }

  drawOrnamentLayer(
    artCtx,
    config.ornament,
    config.ornamentColor,
    config.outlineColor,
    bbox,
    config.text,
    "front"
  );

  if (faceCanvas) {
    const faceCtx = faceCanvas.getContext("2d")!;
    faceCtx.fillStyle = "#FF0000";
    drawGlyphSet(faceCtx, glyphs, fontSize, config, "fill");
  }

  const tightBounds = findOpaqueBounds(
    artCanvas,
    interactiveScrub ? 3 : fastPreview ? 2 : 1
  );

  cachedTextLayer = {
    key,
    workW,
    workH,
    bbox,
    tightBounds,
    artCanvas,
    faceCanvas,
  };
  return cachedTextLayer;
}

/**
 * Renders ONLY a single layer ("__main_text__" or a StickerStamp id) into a
 * tight floating canvas once at drag start so pointermove glides via pure GPU CSS transforms.
 */
export function renderFloatingLayerCanvas(
  targetCanvas: HTMLCanvasElement,
  config: StickerConfig,
  layerId: string,
  stageW: number,
  stageH: number,
  proj: ProjectedStampRect,
  textOverlay: TextOverlaySnapshot | null,
  freeCanvas = false
): { outW: number; outH: number; offsetX: number; offsetY: number } | null {
  if (layerId === "__main_text__") {
    if (!textOverlay || config.text.trim().length === 0) return null;
    const workScale = freeCanvas ? 2.0 : 2.3;
    const workW = Math.round(stageW * workScale);
    const workH = Math.round(stageH * workScale);
    const textLayer = getOrRenderTextLayer(
      config,
      stageW,
      stageH,
      workW,
      workH,
      true,
      needsFaceBevel(config)
    );
    const outW = Math.max(2, Math.round(textOverlay.outW));
    const outH = Math.max(2, Math.round(textOverlay.outH));
    if (targetCanvas.width !== outW) targetCanvas.width = outW;
    if (targetCanvas.height !== outH) targetCanvas.height = outH;
    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, outW, outH);
    ctx.globalAlpha = Math.max(0.1, Math.min(1, config.textOpacity ?? 1));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      textLayer.artCanvas,
      textOverlay.srcX,
      textOverlay.srcY,
      textOverlay.srcW,
      textOverlay.srcH,
      0,
      0,
      outW,
      outH
    );
    return {
      outW: textOverlay.outW,
      outH: textOverlay.outH,
      offsetX: textOverlay.offsetX,
      offsetY: textOverlay.offsetY,
    };
  }

  const stamp = (config.stamps ?? []).find((s) => s.id === layerId);
  if (!stamp) return null;

  const effScale = Math.max(0.2, proj.fitScale);
  const drawSize = Math.max(36, stamp.scale * stageH * effScale);
  const outW =
    stamp.kind === "text"
      ? Math.max(120, Math.ceil(drawSize * 3.4))
      : Math.max(64, Math.ceil(drawSize * 1.45));
  const outH = Math.max(64, Math.ceil(drawSize * 1.45));

  if (targetCanvas.width !== outW) targetCanvas.width = outW;
  if (targetCanvas.height !== outH) targetCanvas.height = outH;
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, outW, outH);
  drawRegisteredStamp(
    ctx,
    { ...stamp, x: 0, y: 0, rotation: 0 },
    outW / 2,
    outH / 2,
    stageW * effScale,
    stageH * effScale
  );

  return { outW, outH, offsetX: 0, offsetY: 0 };
}

/**
 * Clip-proof Stage 1 + Stage 2 pipeline with 3-stage layer caching:
 * 1. Caches unrotated main typography + extrusion + ornaments separately from stamps.
 * 2. Composites transforms, stamps, and die-cut borders onto pooled scratch canvases.
 * 3. Uniformly auto-fits all three WebGL2 layers into the target frame, packing
 *    both sharp face alpha (R) and pre-smoothed 3D bevel height (G) into faceMaskCanvas.
 */
export function renderTypographyPass(
  config: StickerConfig,
  width: number,
  height: number,
  options: RenderPassOptions = {}
): TypographyPassResult {
  const fastPreview = options.fastPreview ?? false;
  const interactiveScrub = options.interactiveScrub ?? false;
  const freeCanvas = options.freeCanvas ?? false;
  const excludeLayerId = options.excludeLayerId ?? null;
  const lockedBounds = options.lockedBounds ?? null;
  const bevelActive = needsFaceBevel(config);

  // Generous bleed padding while avoiding wasteful 5000px+ empty scratch canvases on 300 DPI export
  const workScale = freeCanvas ? 2.0 : 1.75;
  const workW = Math.round(width * workScale);
  const workH = Math.round(height * workScale);

  const workArtCanvas = getPooledCanvas("typo-work-art", workW, workH);
  const artCtx = workArtCanvas.getContext("2d")!;

  const workFaceCanvas = bevelActive
    ? getPooledCanvas("typo-work-face", workW, workH)
    : null;
  const faceCtx = workFaceCanvas ? workFaceCanvas.getContext("2d")! : null;

  const hasMainText = config.text.trim().length > 0;
  const drawMainText = hasMainText && excludeLayerId !== "__main_text__";

  const textLayer = hasMainText
    ? getOrRenderTextLayer(
        config,
        width,
        height,
        workW,
        workH,
        fastPreview,
        bevelActive,
        interactiveScrub
      )
    : null;

  const bbox: BBox = textLayer
    ? textLayer.bbox
    : {
        x: workW * 0.35,
        y: workH * 0.35,
        w: workW * 0.3,
        h: workH * 0.3,
        cx: workW * 0.5,
        cy: workH * 0.5,
      };

  const scaleFactor = width / 1000;
  const stamps = config.stamps ?? [];
  const isCard = isCardSubstrate(config.substrate);

  // On export/gallery (!freeCanvas), auto-shift all non-card layers by their group centroid
  // so compositions dragged far off-origin on the infinite Studio canvas never clip when exported.
  let exportShiftX = 0;
  let exportShiftY = 0;
  if (!freeCanvas && !isCard) {
    let minLx = Infinity;
    let maxLx = -Infinity;
    let minLy = Infinity;
    let maxLy = -Infinity;
    if (hasMainText) {
      const tx = config.textX ?? 0;
      const ty = config.textY ?? 0;
      minLx = Math.min(minLx, tx);
      maxLx = Math.max(maxLx, tx);
      minLy = Math.min(minLy, ty);
      maxLy = Math.max(maxLy, ty);
    }
    for (const s of stamps) {
      minLx = Math.min(minLx, s.x);
      maxLx = Math.max(maxLx, s.x);
      minLy = Math.min(minLy, s.y);
      maxLy = Math.max(maxLy, s.y);
    }
    if (Number.isFinite(minLx)) {
      exportShiftX = -((minLx + maxLx) / 2);
      exportShiftY = -((minLy + maxLy) / 2);
    }
  }

  const textOffX = isCard ? 0 : ((config.textX ?? 0) + exportShiftX) * width;
  const textOffY = isCard ? 0 : ((config.textY ?? 0) + exportShiftY) * height;
  const textScale = Math.max(0.25, Math.min(2.2, config.textScale ?? 1));
  const textOpacity = Math.max(0.1, Math.min(1, config.textOpacity ?? 1));

  const rotRad = (config.rotation * Math.PI) / 180;
  const applyGlobalRotation = (ctx: CanvasRenderingContext2D) => {
    ctx.translate(bbox.cx + textOffX, bbox.cy + textOffY);
    ctx.rotate(rotRad);
    if (!isCard) ctx.scale(textScale, textScale);
    ctx.translate(-bbox.cx, -bbox.cy);
  };

  const hasCombinedDieCut =
    !isCard &&
    (config.substrate === "diecut" || config.substrate === "holo") &&
    config.dieCutWidth > 0;

  // Non-card substrates draw back stamps directly on workArtCanvas so they
  // inherit the unified vinyl die-cut contour seamlessly. Strip per-stamp
  // drop shadows when combined die-cut is active so ink sits flush on vinyl
  // and shadows never bloat into a fuzzy white contour halo.
  if (!isCard && stamps.length > 0) {
    for (const stamp of stamps) {
      if (stamp.layer === "back" && stamp.id !== excludeLayerId) {
        const shifted =
          exportShiftX !== 0 || exportShiftY !== 0 || hasCombinedDieCut
            ? {
                ...stamp,
                x: stamp.x + exportShiftX,
                y: stamp.y + exportShiftY,
                shadow: hasCombinedDieCut ? false : stamp.shadow,
              }
            : stamp;
        drawRegisteredStamp(artCtx, shifted, workW * 0.5, workH * 0.5, width, height);
      }
    }
  }

  if (drawMainText && textLayer) {
    artCtx.save();
    applyGlobalRotation(artCtx);
    if (textOpacity < 0.999) {
      artCtx.globalAlpha = textOpacity;
    }
    artCtx.drawImage(textLayer.artCanvas, 0, 0);
    artCtx.restore();
  }

  if (!isCard && stamps.length > 0) {
    for (const stamp of stamps) {
      if (stamp.layer === "front" && stamp.id !== excludeLayerId) {
        const shifted =
          exportShiftX !== 0 || exportShiftY !== 0 || hasCombinedDieCut
            ? {
                ...stamp,
                x: stamp.x + exportShiftX,
                y: stamp.y + exportShiftY,
                shadow: hasCombinedDieCut ? false : stamp.shadow,
              }
            : stamp;
        drawRegisteredStamp(artCtx, shifted, workW * 0.5, workH * 0.5, width, height);
      }
    }
  }

  if (drawMainText && faceCtx && textLayer?.faceCanvas) {
    faceCtx.save();
    applyGlobalRotation(faceCtx);
    faceCtx.drawImage(textLayer.faceCanvas, 0, 0);
    faceCtx.restore();
  }

  // Reuse pooled output canvases in fastPreview mode (0 bytes GC churn per frame);
  // exports (fastPreview=false) keep dedicated unshared canvases.
  const compositeCanvas = fastPreview
    ? getPooledCanvas("typo-out-comp", width, height)
    : (() => {
        const c = document.createElement("canvas");
        c.width = width;
        c.height = height;
        return c;
      })();
  const compCtx = compositeCanvas.getContext("2d")!;

  const faceW = bevelActive ? width : 1;
  const faceH = bevelActive ? height : 1;
  const faceMaskCanvas = fastPreview
    ? getPooledCanvas("typo-out-face", faceW, faceH)
    : (() => {
        const c = document.createElement("canvas");
        c.width = faceW;
        c.height = faceH;
        return c;
      })();

  const needSubMask = config.substrate === "holo";
  const subW = needSubMask ? width : 1;
  const subH = needSubMask ? height : 1;
  const substrateMaskCanvas = fastPreview
    ? getPooledCanvas("typo-out-sub", subW, subH)
    : (() => {
        const c = document.createElement("canvas");
        c.width = subW;
        c.height = subH;
        return c;
      })();

  /**
   * Packs crisp face alpha into RED and pre-smoothed 3D bevel height into GREEN
   * on an opaque black base (zero premultiplied alpha loss, 4-tap GPU bevel normal).
   */
  const writePackedFaceMask = (
    srcBounds: PixelBounds,
    destX: number,
    destY: number,
    destW: number,
    destH: number,
    maxUpscale: number
  ) => {
    if (!bevelActive || !workFaceCanvas) return;
    const outFaceCtx = faceMaskCanvas.getContext("2d")!;
    const greenTmp = getPooledCanvas("typo-face-green", width, height);
    const gCtx = greenTmp.getContext("2d")!;
    blitFitted(gCtx, workFaceCanvas, srcBounds, destX, destY, destW, destH, maxUpscale);
    gCtx.globalCompositeOperation = "source-in";
    gCtx.fillStyle = "#00FF00";
    gCtx.fillRect(0, 0, width, height);
    gCtx.globalCompositeOperation = "source-over";

    outFaceCtx.fillStyle = "#000000";
    outFaceCtx.fillRect(0, 0, width, height);

    const bevelBlur = Math.max(4, Math.round(13 * scaleFactor));
    outFaceCtx.save();
    outFaceCtx.filter = `blur(${bevelBlur}px)`;
    outFaceCtx.drawImage(greenTmp, 0, 0);
    outFaceCtx.restore();

    outFaceCtx.save();
    outFaceCtx.globalCompositeOperation = "lighter";
    blitFitted(outFaceCtx, workFaceCanvas, srcBounds, destX, destY, destW, destH, maxUpscale);
    outFaceCtx.restore();
  };

  const stampRects: Record<string, ProjectedStampRect> = {};
  let textRect: ProjectedStampRect | null = null;
  let resolvedFullBounds: PixelBounds | null = null;
  let textOverlay: TextOverlaySnapshot | null = null;

  if (isCard) {
    const bgX = (config.bgX ?? 0) * width;
    const bgY = (config.bgY ?? 0) * height;
    const bgScale = Math.max(0.3, Math.min(2.2, config.bgScale ?? 1));
    const bgRotRad = ((config.bgRotation ?? 0) * Math.PI) / 180;
    const bgOpacity = Math.max(0.15, Math.min(1, config.bgOpacity ?? 1));

    const hasBgTransform =
      Math.abs(bgX) > 0.5 ||
      Math.abs(bgY) > 0.5 ||
      Math.abs(bgScale - 1) > 0.005 ||
      Math.abs(bgRotRad) > 0.001 ||
      bgOpacity < 0.999;

    let belly: { x: number; y: number; w: number; h: number };
    if (hasBgTransform) {
      compCtx.save();
      compCtx.translate(width / 2 + bgX, height / 2 + bgY);
      compCtx.rotate(bgRotRad);
      compCtx.scale(bgScale, bgScale);
      compCtx.translate(-width / 2, -height / 2);
      if (bgOpacity < 0.999) compCtx.globalAlpha = bgOpacity;
      belly = drawCardSubstrate(compCtx, width, height, config);
      compCtx.restore();
    } else {
      belly = drawCardSubstrate(compCtx, width, height, config);
    }

    if (needSubMask) {
      substrateMaskCanvas.getContext("2d")!.drawImage(compositeCanvas, 0, 0);
    }

    for (const stamp of stamps) {
      if (stamp.layer === "back" && stamp.id !== excludeLayerId) {
        drawRegisteredStamp(compCtx, stamp, width * 0.5, height * 0.5, width, height);
      }
    }

    const artBounds =
      drawMainText && belly.w > 0 && belly.h > 0
        ? findOpaqueBounds(workArtCanvas, fastPreview ? 2 : 1)
        : null;
    if (artBounds) {
      const cardTextOffX = (config.textX ?? 0) * width;
      const cardTextOffY = (config.textY ?? 0) * height;
      const scaledW = belly.w * textScale;
      const scaledH = belly.h * textScale;
      const destX = belly.x + (belly.w - scaledW) / 2 + cardTextOffX;
      const destY = belly.y + (belly.h - scaledH) / 2 + cardTextOffY;

      const cardMaxUp =
        config.substrate === "vinyl-square" || config.bleedOverSubstrate
          ? 2.1 * textScale
          : 1.15 * textScale;

      blitFitted(
        compCtx,
        workArtCanvas,
        artBounds,
        destX,
        destY,
        scaledW,
        scaledH,
        cardMaxUp
      );
      writePackedFaceMask(
        artBounds,
        destX,
        destY,
        scaledW,
        scaledH,
        cardMaxUp
      );
      textRect = {
        cx: (destX + scaledW / 2) / width,
        cy: (destY + scaledH / 2) / height,
        sizeH: scaledH / height,
        widthW: scaledW / width,
        fitScale: 1,
      };

      if (textLayer?.tightBounds) {
        const tb = textLayer.tightBounds;
        const cardScale = Math.min(
          1.15 * textScale,
          scaledW / tb.w,
          scaledH / tb.h
        );
        textOverlay = {
          srcX: tb.x,
          srcY: tb.y,
          srcW: tb.w,
          srcH: tb.h,
          outW: tb.w * cardScale,
          outH: tb.h * cardScale,
          offsetX: 0,
          offsetY: 0,
        };
      }
    }

    for (const stamp of stamps) {
      if (stamp.layer === "front" && stamp.id !== excludeLayerId) {
        drawRegisteredStamp(compCtx, stamp, width * 0.5, height * 0.5, width, height);
      }
      stampRects[stamp.id] = {
        cx: 0.5 + stamp.x,
        cy: 0.5 + stamp.y,
        sizeH: stamp.scale,
        fitScale: 1,
      };
    }
  } else {
    const workComposite = getPooledCanvas("typo-work-comp", workW, workH);
    const wCompCtx = workComposite.getContext("2d")!;

    const workSubMask = needSubMask
      ? getPooledCanvas("typo-work-sub", workW, workH)
      : null;
    const wSubCtx = workSubMask ? workSubMask.getContext("2d")! : null;

    const dieCutPx = Math.round(config.dieCutWidth * scaleFactor);

    if ((config.substrate === "diecut" || config.substrate === "holo") && dieCutPx > 0) {
      const contourQuality = interactiveScrub ? 0.42 : fastPreview ? 0.55 : 0.72;
      // Tight-crop around opaque artwork before radial contour dilation so 300 DPI
      // exports process ~10x fewer empty transparent pixels at full sharpness!
      const artTight = findOpaqueBounds(workArtCanvas, fastPreview ? 2 : 1);
      if (artTight) {
        const cropPad = dieCutPx + 24;
        const cx0 = Math.max(0, artTight.x - cropPad);
        const cy0 = Math.max(0, artTight.y - cropPad);
        const cw = Math.min(workW - cx0, artTight.w + cropPad * 2);
        const ch = Math.min(workH - cy0, artTight.h + cropPad * 2);

        const tightSrc = getPooledCanvas("typo-contour-crop", cw, ch);
        tightSrc
          .getContext("2d")!
          .drawImage(workArtCanvas, cx0, cy0, cw, ch, 0, 0, cw, ch);

        const contour = buildSmoothContourCanvas(
          tightSrc,
          dieCutPx,
          config.dieCutColor || "#FFFFFF",
          contourQuality
        );

        if (interactiveScrub) {
          wCompCtx.drawImage(contour, cx0, cy0);
        } else {
          wCompCtx.save();
          wCompCtx.shadowColor = "rgba(0, 0, 0, 0.32)";
          wCompCtx.shadowBlur = Math.round(width * 0.022);
          wCompCtx.shadowOffsetY = Math.round(height * 0.012);
          wCompCtx.drawImage(contour, cx0, cy0);
          wCompCtx.restore();
        }

        if (wSubCtx) wSubCtx.drawImage(contour, cx0, cy0);
      }
      wCompCtx.drawImage(workArtCanvas, 0, 0);
    } else {
      wCompCtx.drawImage(workArtCanvas, 0, 0);
      if (wSubCtx) wSubCtx.drawImage(workArtCanvas, 0, 0);
    }

    if (freeCanvas) {
      // True Draw.io free-coordinate mode: 1:1 fixed viewport, ZERO auto-recentering, ZERO snap-back
      const viewX = Math.round((workW - width) / 2);
      const viewY = Math.round((workH - height) / 2);
      const viewBounds: PixelBounds = { x: viewX, y: viewY, w: width, h: height };
      resolvedFullBounds = viewBounds;

      compCtx.imageSmoothingEnabled = true;
      compCtx.imageSmoothingQuality = "high";
      compCtx.drawImage(
        workComposite,
        viewX,
        viewY,
        width,
        height,
        0,
        0,
        width,
        height
      );

      writePackedFaceMask(viewBounds, 0, 0, width, height, 1);

      if (needSubMask && workSubMask) {
        const subCtx = substrateMaskCanvas.getContext("2d")!;
        subCtx.drawImage(
          workSubMask,
          viewX,
          viewY,
          width,
          height,
          0,
          0,
          width,
          height
        );
      }

      if (hasMainText) {
        const twx = bbox.cx + textOffX;
        const twy = bbox.cy + textOffY;
        textRect = {
          cx: (twx - viewX) / width,
          cy: (twy - viewY) / height,
          sizeH: (bbox.h * textScale) / height,
          widthW: (bbox.w * textScale) / width,
          fitScale: 1,
        };

        if (textLayer?.tightBounds) {
          const tb = textLayer.tightBounds;
          const tbCenterX = tb.x + tb.w / 2;
          const tbCenterY = tb.y + tb.h / 2;
          textOverlay = {
            srcX: tb.x,
            srcY: tb.y,
            srcW: tb.w,
            srcH: tb.h,
            outW: tb.w * textScale,
            outH: tb.h * textScale,
            offsetX: (tbCenterX - bbox.cx) * textScale,
            offsetY: (tbCenterY - bbox.cy) * textScale,
          };
        }
      }

      for (const stamp of stamps) {
        const wx = workW * 0.5 + stamp.x * width;
        const wy = workH * 0.5 + stamp.y * height;
        stampRects[stamp.id] = {
          cx: (wx - viewX) / width,
          cy: (wy - viewY) / height,
          sizeH: stamp.scale,
          fitScale: 1,
        };
      }
    } else {
      const fullBounds =
        lockedBounds ??
        findOpaqueBounds(workComposite, fastPreview ? 2 : 1);
      resolvedFullBounds = fullBounds;

      if (fullBounds) {
        const marginX = width * 0.055;
        const marginY = height * 0.065;
        const safeW = width - marginX * 2;
        const safeH = height - marginY * 2;
        const fitScale = Math.min(
          safeW / fullBounds.w,
          safeH / fullBounds.h,
          1.18
        );
        const drawW = fullBounds.w * fitScale;
        const drawH = fullBounds.h * fitScale;
        const dx = marginX + (safeW - drawW) / 2;
        const dy = marginY + (safeH - drawH) / 2;

        blitFitted(compCtx, workComposite, fullBounds, marginX, marginY, safeW, safeH, 1.18);
        writePackedFaceMask(fullBounds, marginX, marginY, safeW, safeH, 1.18);
        if (needSubMask && workSubMask) {
          blitFitted(
            substrateMaskCanvas.getContext("2d")!,
            workSubMask,
            fullBounds,
            marginX,
            marginY,
            safeW,
            safeH,
            1.18
          );
        }

        if (hasMainText) {
          const twx = bbox.cx + textOffX;
          const twy = bbox.cy + textOffY;
          const outTx = dx + (twx - fullBounds.x) * fitScale;
          const outTy = dy + (twy - fullBounds.y) * fitScale;
          textRect = {
            cx: outTx / width,
            cy: outTy / height,
            sizeH: (bbox.h * textScale * fitScale) / height,
            widthW: (bbox.w * textScale * fitScale) / width,
            fitScale,
          };

          if (textLayer?.tightBounds) {
            const tb = textLayer.tightBounds;
            const totalScale = textScale * fitScale;
            const tbCenterX = tb.x + tb.w / 2;
            const tbCenterY = tb.y + tb.h / 2;
            textOverlay = {
              srcX: tb.x,
              srcY: tb.y,
              srcW: tb.w,
              srcH: tb.h,
              outW: tb.w * totalScale,
              outH: tb.h * totalScale,
              offsetX: (tbCenterX - bbox.cx) * totalScale,
              offsetY: (tbCenterY - bbox.cy) * totalScale,
            };
          }
        }

        for (const stamp of stamps) {
          const wx = workW * 0.5 + stamp.x * width;
          const wy = workH * 0.5 + stamp.y * height;
          const outX = dx + (wx - fullBounds.x) * fitScale;
          const outY = dy + (wy - fullBounds.y) * fitScale;
          stampRects[stamp.id] = {
            cx: outX / width,
            cy: outY / height,
            sizeH: (stamp.scale * height * fitScale) / height,
            fitScale,
          };
        }
      }
    }
  }

  return {
    compositeCanvas,
    faceMaskCanvas,
    substrateMaskCanvas,
    bbox,
    textRect,
    stampRects,
    fullBounds: resolvedFullBounds,
    textOverlay,
    passVersion: ++globalPassSeq,
  };
}

/** Reference world dimensions (3:2) mapping normalized StickerConfig offsets to CSS world pixels */
export const WORLD_REF_W = 900;
export const WORLD_REF_H = 600;

export interface WorldBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

export interface InfiniteWorldPassOptions {
  interactiveScrub?: boolean;
  excludeLayerId?: string | null;
  lockedWorldRect?: PixelBounds | null;
}

export interface InfiniteWorldPassResult {
  compositeCanvas: HTMLCanvasElement;
  faceMaskCanvas: HTMLCanvasElement;
  substrateMaskCanvas: HTMLCanvasElement;
  canvasW: number;
  canvasH: number;
  /** Exact CSS pixel rect inside the infinite world origin (null when canvas is completely empty) */
  worldRect: PixelBounds | null;
  textWorldBox: WorldBox | null;
  stampWorldBoxes: Record<string, WorldBox>;
  textOverlay: TextOverlaySnapshot | null;
  passVersion: number;
}

/**
 * Renders ONLY a single dragged layer into a tight floating canvas sized in exact
 * world CSS pixels so the infinite Studio canvas drags at 120fps with 0 container walls.
 */
export function renderInfiniteFloatingLayer(
  targetCanvas: HTMLCanvasElement,
  config: StickerConfig,
  layerId: string,
  textOverlay: TextOverlaySnapshot | null
): { outW: number; outH: number; offsetX: number; offsetY: number } | null {
  const dpr = 1.5;
  if (layerId === "__main_text__") {
    if (!textOverlay || config.text.trim().length === 0) return null;
    const workW = Math.round(WORLD_REF_W * 1.85);
    const workH = Math.round(WORLD_REF_H * 1.85);
    const textLayer = getOrRenderTextLayer(
      config,
      WORLD_REF_W,
      WORLD_REF_H,
      workW,
      workH,
      true,
      needsFaceBevel(config)
    );
    const pxW = Math.max(2, Math.round(textOverlay.outW * dpr));
    const pxH = Math.max(2, Math.round(textOverlay.outH * dpr));
    if (targetCanvas.width !== pxW) targetCanvas.width = pxW;
    if (targetCanvas.height !== pxH) targetCanvas.height = pxH;
    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pxW, pxH);
    ctx.globalAlpha = Math.max(0.1, Math.min(1, config.textOpacity ?? 1));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      textLayer.artCanvas,
      textOverlay.srcX,
      textOverlay.srcY,
      textOverlay.srcW,
      textOverlay.srcH,
      0,
      0,
      pxW,
      pxH
    );
    return {
      outW: textOverlay.outW,
      outH: textOverlay.outH,
      offsetX: textOverlay.offsetX,
      offsetY: textOverlay.offsetY,
    };
  }

  const stamp = (config.stamps ?? []).find((s) => s.id === layerId);
  if (!stamp) return null;

  const drawSize = Math.max(36, stamp.scale * WORLD_REF_H);
  const outW =
    stamp.kind === "text"
      ? Math.max(120, Math.ceil(drawSize * 3.4))
      : Math.max(64, Math.ceil(drawSize * 1.45));
  const outH = Math.max(64, Math.ceil(drawSize * 1.45));

  const pxW = Math.round(outW * dpr);
  const pxH = Math.round(outH * dpr);
  if (targetCanvas.width !== pxW) targetCanvas.width = pxW;
  if (targetCanvas.height !== pxH) targetCanvas.height = pxH;
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, outW, outH);
  drawRegisteredStamp(
    ctx,
    { ...stamp, x: 0, y: 0, rotation: 0 },
    outW / 2,
    outH / 2,
    WORLD_REF_W,
    WORLD_REF_H
  );

  return { outW, outH, offsetX: 0, offsetY: 0 };
}

/**
 * Infinite Draw.io-style world-space renderer for StudioCanvas:
 * - Zero fixed container box and zero clipping walls anywhere in infinite space.
 * - Dynamically sizes and positions the backing <canvas> strictly around the
 *   active layers (saving 3x GPU memory vs a large empty fixed frame).
 * - Never auto-recenters or snaps back on drop.
 */
export function renderInfiniteWorldPass(
  config: StickerConfig,
  options: InfiniteWorldPassOptions = {}
): InfiniteWorldPassResult {
  const interactiveScrub = options.interactiveScrub ?? false;
  const excludeLayerId = options.excludeLayerId ?? null;
  const lockedWorldRect = options.lockedWorldRect ?? null;
  const bevelActive = needsFaceBevel(config);

  const hasMainText = config.text.trim().length > 0;
  const drawMainText = hasMainText && excludeLayerId !== "__main_text__";
  const stamps = config.stamps ?? [];
  const isCard = isCardSubstrate(config.substrate);
  const textScale = Math.max(0.25, Math.min(2.2, config.textScale ?? 1));
  const textOpacity = Math.max(0.1, Math.min(1, config.textOpacity ?? 1));
  const rotRad = (config.rotation * Math.PI) / 180;

  const workW = Math.round(WORLD_REF_W * 1.85);
  const workH = Math.round(WORLD_REF_H * 1.85);
  const textLayer = hasMainText
    ? getOrRenderTextLayer(
        config,
        WORLD_REF_W,
        WORLD_REF_H,
        workW,
        workH,
        true,
        bevelActive,
        interactiveScrub
      )
    : null;

  const textOffX = (config.textX ?? 0) * WORLD_REF_W;
  const textOffY = (config.textY ?? 0) * WORLD_REF_H;

  // Estimate card belly offset for card substrates before drawing
  let cardBellyWorld = {
    x: -WORLD_REF_W * 0.36,
    y: -WORLD_REF_H * 0.34,
    w: WORLD_REF_W * 0.72,
    h: WORLD_REF_H * 0.68,
  };
  if (isCard) {
    const probe = getPooledCanvas("world-card-probe", 16, 16);
    const belly = drawCardSubstrate(
      probe.getContext("2d")!,
      WORLD_REF_W,
      WORLD_REF_H,
      config
    );
    cardBellyWorld = {
      x: belly.x - WORLD_REF_W / 2,
      y: belly.y - WORLD_REF_H / 2,
      w: belly.w,
      h: belly.h,
    };
  }

  // 1. Compute analytical infinite world bounding box of all visible artwork
  let worldRect: PixelBounds | null = lockedWorldRect;
  if (!worldRect) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    if (isCard) {
      minX = Math.min(minX, -WORLD_REF_W / 2);
      maxX = Math.max(maxX, WORLD_REF_W / 2);
      minY = Math.min(minY, -WORLD_REF_H / 2);
      maxY = Math.max(maxY, WORLD_REF_H / 2);
    }

    if (drawMainText && textLayer) {
      const tb = textLayer.tightBounds ?? {
        x: textLayer.bbox.x,
        y: textLayer.bbox.y,
        w: textLayer.bbox.w,
        h: textLayer.bbox.h,
      };
      if (isCard) {
        const sw = cardBellyWorld.w * textScale;
        const sh = cardBellyWorld.h * textScale;
        const cx = cardBellyWorld.x + cardBellyWorld.w / 2 + textOffX;
        const cy = cardBellyWorld.y + cardBellyWorld.h / 2 + textOffY;
        const r = Math.hypot(sw / 2, sh / 2);
        minX = Math.min(minX, cx - r);
        maxX = Math.max(maxX, cx + r);
        minY = Math.min(minY, cy - r);
        maxY = Math.max(maxY, cy + r);
      } else {
        const tbCx = tb.x + tb.w / 2;
        const tbCy = tb.y + tb.h / 2;
        const offCx = (tbCx - textLayer.bbox.cx) * textScale;
        const offCy = (tbCy - textLayer.bbox.cy) * textScale;
        const cos = Math.cos(rotRad);
        const sin = Math.sin(rotRad);
        const worldCx = textOffX + offCx * cos - offCy * sin;
        const worldCy = textOffY + offCx * sin + offCy * cos;
        const hw = (Math.abs(cos) * tb.w + Math.abs(sin) * tb.h) * 0.5 * textScale;
        const hh = (Math.abs(sin) * tb.w + Math.abs(cos) * tb.h) * 0.5 * textScale;
        minX = Math.min(minX, worldCx - hw);
        maxX = Math.max(maxX, worldCx + hw);
        minY = Math.min(minY, worldCy - hh);
        maxY = Math.max(maxY, worldCy + hh);
      }
    }

    for (const stamp of stamps) {
      if (stamp.id === excludeLayerId || stamp.hidden) continue;
      const cx = stamp.x * WORLD_REF_W;
      const cy = stamp.y * WORLD_REF_H;
      const size = Math.max(36, stamp.scale * WORLD_REF_H);
      const hw =
        stamp.kind === "text"
          ? size * 2.1
          : stamp.kind === "shape"
            ? size * Math.max(0.85, (stamp.shapeAspectX ?? 1.5) * 0.72)
            : size * 0.85;
      const hh =
        stamp.kind === "shape"
          ? size * Math.max(0.85, (stamp.shapeAspectY ?? 1) * 0.72)
          : size * 0.85;
      const r = Math.hypot(hw, hh);
      minX = Math.min(minX, cx - r);
      maxX = Math.max(maxX, cx + r);
      minY = Math.min(minY, cy - r);
      maxY = Math.max(maxY, cy + r);
    }

    if (Number.isFinite(minX)) {
      const pad = Math.max(56, Math.round(config.dieCutWidth * 1.45 + 42));
      worldRect = {
        x: Math.floor(minX - pad),
        y: Math.floor(minY - pad),
        w: Math.max(64, Math.ceil(maxX - minX + pad * 2)),
        h: Math.max(64, Math.ceil(maxY - minY + pad * 2)),
      };
    }
  }

  // Empty blank canvas fast return
  if (!worldRect) {
    return {
      compositeCanvas: getPooledCanvas("world-out-comp", 2, 2),
      faceMaskCanvas: getPooledCanvas("world-out-face", 1, 1),
      substrateMaskCanvas: getPooledCanvas("world-out-sub", 1, 1),
      canvasW: 2,
      canvasH: 2,
      worldRect: null,
      textWorldBox: null,
      stampWorldBoxes: {},
      textOverlay: null,
      passVersion: ++globalPassSeq,
    };
  }

  const maxDim = interactiveScrub ? 900 : 1760;
  const targetDpr = interactiveScrub ? 0.9 : 1.45;
  const dprScale = Math.min(
    targetDpr,
    maxDim / Math.max(1, worldRect.w, worldRect.h)
  );
  const canvasW = Math.max(2, Math.round(worldRect.w * dprScale));
  const canvasH = Math.max(2, Math.round(worldRect.h * dprScale));

  const compositeCanvas = getPooledCanvas("world-out-comp", canvasW, canvasH);
  const compCtx = compositeCanvas.getContext("2d")!;

  const faceW = bevelActive ? canvasW : 1;
  const faceH = bevelActive ? canvasH : 1;
  const faceMaskCanvas = getPooledCanvas("world-out-face", faceW, faceH);

  const needSubMask = config.substrate === "holo";
  const subW = needSubMask ? canvasW : 1;
  const subH = needSubMask ? canvasH : 1;
  const substrateMaskCanvas = getPooledCanvas("world-out-sub", subW, subH);

  const rawFaceCanvas = bevelActive
    ? getPooledCanvas("world-raw-face", canvasW, canvasH)
    : null;
  const rawFaceCtx = rawFaceCanvas ? rawFaceCanvas.getContext("2d")! : null;

  const packFaceMask = () => {
    if (!bevelActive || !rawFaceCanvas) return;
    const outFaceCtx = faceMaskCanvas.getContext("2d")!;
    const greenTmp = getPooledCanvas("world-face-green", canvasW, canvasH);
    const gCtx = greenTmp.getContext("2d")!;
    gCtx.drawImage(rawFaceCanvas, 0, 0);
    gCtx.globalCompositeOperation = "source-in";
    gCtx.fillStyle = "#00FF00";
    gCtx.fillRect(0, 0, canvasW, canvasH);
    gCtx.globalCompositeOperation = "source-over";

    outFaceCtx.fillStyle = "#000000";
    outFaceCtx.fillRect(0, 0, canvasW, canvasH);

    const bevelBlur = Math.max(3, Math.round(11 * dprScale));
    outFaceCtx.save();
    outFaceCtx.filter = `blur(${bevelBlur}px)`;
    outFaceCtx.drawImage(greenTmp, 0, 0);
    outFaceCtx.restore();

    outFaceCtx.save();
    outFaceCtx.globalCompositeOperation = "lighter";
    outFaceCtx.drawImage(rawFaceCanvas, 0, 0);
    outFaceCtx.restore();
  };

  let textWorldBox: WorldBox | null = null;
  let textOverlay: TextOverlaySnapshot | null = null;
  const stampWorldBoxes: Record<string, WorldBox> = {};

  const setupWorldTransform = (ctx: CanvasRenderingContext2D) => {
    ctx.setTransform(dprScale, 0, 0, dprScale, -worldRect!.x * dprScale, -worldRect!.y * dprScale);
  };

  if (isCard) {
    setupWorldTransform(compCtx);
    compCtx.save();
    compCtx.translate(-WORLD_REF_W / 2, -WORLD_REF_H / 2);
    const belly = drawCardSubstrate(compCtx, WORLD_REF_W, WORLD_REF_H, config);
    compCtx.restore();

    if (needSubMask) {
      substrateMaskCanvas.getContext("2d")!.drawImage(compositeCanvas, 0, 0);
    }

    for (const stamp of stamps) {
      if (stamp.layer === "back" && stamp.id !== excludeLayerId) {
        drawRegisteredStamp(compCtx, stamp, 0, 0, WORLD_REF_W, WORLD_REF_H);
      }
    }

    if (hasMainText && textLayer && belly.w > 0 && belly.h > 0) {
      const tb = textLayer.tightBounds ?? {
        x: textLayer.bbox.x,
        y: textLayer.bbox.y,
        w: textLayer.bbox.w,
        h: textLayer.bbox.h,
      };
      const scaledW = belly.w * textScale;
      const scaledH = belly.h * textScale;
      const cx = belly.x - WORLD_REF_W / 2 + belly.w / 2 + textOffX;
      const cy = belly.y - WORLD_REF_H / 2 + belly.h / 2 + textOffY;
      const cardMaxUp =
        config.substrate === "vinyl-square" || config.bleedOverSubstrate
          ? 2.1 * textScale
          : 1.15 * textScale;
      const fit = Math.min(cardMaxUp, scaledW / tb.w, scaledH / tb.h);
      const drawW = tb.w * fit;
      const drawH = tb.h * fit;

      if (drawMainText) {
        compCtx.save();
        compCtx.translate(cx, cy);
        compCtx.rotate(rotRad);
        if (textOpacity < 0.999) compCtx.globalAlpha = textOpacity;
        compCtx.imageSmoothingEnabled = true;
        compCtx.imageSmoothingQuality = "high";
        compCtx.drawImage(
          textLayer.artCanvas,
          tb.x,
          tb.y,
          tb.w,
          tb.h,
          -drawW / 2,
          -drawH / 2,
          drawW,
          drawH
        );
        compCtx.restore();

        if (rawFaceCtx && textLayer.faceCanvas) {
          setupWorldTransform(rawFaceCtx);
          rawFaceCtx.save();
          rawFaceCtx.translate(cx, cy);
          rawFaceCtx.rotate(rotRad);
          rawFaceCtx.drawImage(
            textLayer.faceCanvas,
            tb.x,
            tb.y,
            tb.w,
            tb.h,
            -drawW / 2,
            -drawH / 2,
            drawW,
            drawH
          );
          rawFaceCtx.restore();
          packFaceMask();
        }
      }

      textWorldBox = {
        cx,
        cy,
        w: Math.max(80, drawW),
        h: Math.max(56, drawH),
      };
      textOverlay = {
        srcX: tb.x,
        srcY: tb.y,
        srcW: tb.w,
        srcH: tb.h,
        outW: drawW,
        outH: drawH,
        offsetX: 0,
        offsetY: 0,
      };
    }

    for (const stamp of stamps) {
      if (stamp.layer === "front" && stamp.id !== excludeLayerId) {
        drawRegisteredStamp(compCtx, stamp, 0, 0, WORLD_REF_W, WORLD_REF_H);
      }
      const sz = Math.max(44, stamp.scale * WORLD_REF_H);
      stampWorldBoxes[stamp.id] = {
        cx: stamp.x * WORLD_REF_W,
        cy: stamp.y * WORLD_REF_H,
        w: stamp.kind === "text" ? Math.max(120, sz * 1.65) : sz,
        h: sz,
      };
    }
  } else {
    const artCanvas = getPooledCanvas("world-art", canvasW, canvasH);
    const artCtx = artCanvas.getContext("2d")!;
    setupWorldTransform(artCtx);

    const hasWorldDieCut =
      (config.substrate === "diecut" || config.substrate === "holo") &&
      config.dieCutWidth > 0;

    for (const stamp of stamps) {
      if (stamp.layer === "back" && stamp.id !== excludeLayerId) {
        drawRegisteredStamp(
          artCtx,
          hasWorldDieCut ? { ...stamp, shadow: false } : stamp,
          0,
          0,
          WORLD_REF_W,
          WORLD_REF_H
        );
      }
    }

    if (drawMainText && textLayer) {
      artCtx.save();
      artCtx.translate(textOffX, textOffY);
      artCtx.rotate(rotRad);
      artCtx.scale(textScale, textScale);
      if (textOpacity < 0.999) artCtx.globalAlpha = textOpacity;
      artCtx.drawImage(
        textLayer.artCanvas,
        -textLayer.bbox.cx,
        -textLayer.bbox.cy
      );
      artCtx.restore();

      if (rawFaceCtx && textLayer.faceCanvas) {
        setupWorldTransform(rawFaceCtx);
        rawFaceCtx.save();
        rawFaceCtx.translate(textOffX, textOffY);
        rawFaceCtx.rotate(rotRad);
        rawFaceCtx.scale(textScale, textScale);
        rawFaceCtx.drawImage(
          textLayer.faceCanvas,
          -textLayer.bbox.cx,
          -textLayer.bbox.cy
        );
        rawFaceCtx.restore();
        packFaceMask();
      }
    }

    for (const stamp of stamps) {
      if (stamp.layer === "front" && stamp.id !== excludeLayerId) {
        drawRegisteredStamp(
          artCtx,
          hasWorldDieCut ? { ...stamp, shadow: false } : stamp,
          0,
          0,
          WORLD_REF_W,
          WORLD_REF_H
        );
      }
    }

    const dieCutPx = Math.round(config.dieCutWidth * (WORLD_REF_W / 1000) * dprScale);
    if ((config.substrate === "diecut" || config.substrate === "holo") && dieCutPx > 0) {
      const contourQuality = interactiveScrub ? 0.45 : 0.65;
      const contour = buildSmoothContourCanvas(
        artCanvas,
        dieCutPx,
        config.dieCutColor || "#FFFFFF",
        contourQuality
      );

      if (interactiveScrub) {
        compCtx.drawImage(contour, 0, 0);
      } else {
        compCtx.save();
        compCtx.shadowColor = "rgba(0, 0, 0, 0.34)";
        compCtx.shadowBlur = Math.round(20 * dprScale);
        compCtx.shadowOffsetY = Math.round(10 * dprScale);
        compCtx.drawImage(contour, 0, 0);
        compCtx.restore();
      }

      if (needSubMask) {
        substrateMaskCanvas.getContext("2d")!.drawImage(contour, 0, 0);
      }
      compCtx.drawImage(artCanvas, 0, 0);
    } else {
      compCtx.drawImage(artCanvas, 0, 0);
      if (needSubMask) {
        substrateMaskCanvas.getContext("2d")!.drawImage(artCanvas, 0, 0);
      }
    }

    if (hasMainText && textLayer) {
      textWorldBox = {
        cx: textOffX,
        cy: textOffY,
        w: Math.max(80, textLayer.bbox.w * textScale),
        h: Math.max(56, textLayer.bbox.h * textScale),
      };
      if (textLayer.tightBounds) {
        const tb = textLayer.tightBounds;
        const tbCx = tb.x + tb.w / 2;
        const tbCy = tb.y + tb.h / 2;
        textOverlay = {
          srcX: tb.x,
          srcY: tb.y,
          srcW: tb.w,
          srcH: tb.h,
          outW: tb.w * textScale,
          outH: tb.h * textScale,
          offsetX: (tbCx - textLayer.bbox.cx) * textScale,
          offsetY: (tbCy - textLayer.bbox.cy) * textScale,
        };
      }
    }

    for (const stamp of stamps) {
      const sz = Math.max(44, stamp.scale * WORLD_REF_H);
      stampWorldBoxes[stamp.id] = {
        cx: stamp.x * WORLD_REF_W,
        cy: stamp.y * WORLD_REF_H,
        w: stamp.kind === "text" ? Math.max(120, sz * 1.65) : sz,
        h: sz,
      };
    }
  }

  return {
    compositeCanvas,
    faceMaskCanvas,
    substrateMaskCanvas,
    canvasW,
    canvasH,
    worldRect,
    textWorldBox,
    stampWorldBoxes,
    textOverlay,
    passVersion: ++globalPassSeq,
  };
}

export interface BaseTemplatePassResult {
  compositeCanvas: HTMLCanvasElement;
  faceMaskCanvas: HTMLCanvasElement;
  substrateMaskCanvas: HTMLCanvasElement;
  canvasW: number;
  canvasH: number;
  worldRect: PixelBounds;
  /** Tight CSS bounding box of the visible card shape at bgX=0, bgY=0, bgScale=1 */
  visualBox: { cx: number; cy: number; w: number; h: number };
  bellyWorld: { cx: number; cy: number; w: number; h: number };
  passVersion: number;
}

/**
 * Renders ONLY the card substrate base template into its own independent canvas
 * so dragging, resizing, rotating, or editing text/stamps NEVER re-renders or
 * moves the template underneath.
 */
export function renderBaseTemplateLayer(
  config: StickerConfig
): BaseTemplatePassResult | null {
  if (!isCardSubstrate(config.substrate)) return null;

  const pad = 44;
  const worldW = WORLD_REF_W + pad * 2;
  const worldH = WORLD_REF_H + pad * 2;
  const dpr = 1.45;
  const canvasW = Math.round(worldW * dpr);
  const canvasH = Math.round(worldH * dpr);

  const compositeCanvas = getPooledCanvas("layer-base-comp", canvasW, canvasH);
  const compCtx = compositeCanvas.getContext("2d")!;
  compCtx.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
  const belly = drawCardSubstrate(compCtx, WORLD_REF_W, WORLD_REF_H, config);

  const tight = findOpaqueBounds(compositeCanvas, 2);
  const worldX0 = -WORLD_REF_W / 2 - pad;
  const worldY0 = -WORLD_REF_H / 2 - pad;
  const visualBox = tight
    ? {
        cx: worldX0 + (tight.x + tight.w / 2) / dpr,
        cy: worldY0 + (tight.y + tight.h / 2) / dpr,
        w: Math.max(80, tight.w / dpr),
        h: Math.max(80, tight.h / dpr),
      }
    : {
        cx: 0,
        cy: 0,
        w: WORLD_REF_W * 0.84,
        h: WORLD_REF_H * 0.84,
      };

  const faceMaskCanvas = getPooledCanvas("layer-base-face", 1, 1);
  const needSubMask = config.substrate === "holo";
  const substrateMaskCanvas = getPooledCanvas(
    "layer-base-sub",
    needSubMask ? canvasW : 1,
    needSubMask ? canvasH : 1
  );
  if (needSubMask) {
    substrateMaskCanvas.getContext("2d")!.drawImage(compositeCanvas, 0, 0);
  }

  return {
    compositeCanvas,
    faceMaskCanvas,
    substrateMaskCanvas,
    canvasW,
    canvasH,
    worldRect: {
      x: worldX0,
      y: worldY0,
      w: worldW,
      h: worldH,
    },
    visualBox,
    bellyWorld: {
      cx: belly.x - WORLD_REF_W / 2 + belly.w / 2,
      cy: belly.y - WORLD_REF_H / 2 + belly.h / 2,
      w: belly.w,
      h: belly.h,
    },
    passVersion: ++globalPassSeq,
  };
}

export interface MainTextLayerPassResult {
  compositeCanvas: HTMLCanvasElement;
  faceMaskCanvas: HTMLCanvasElement;
  substrateMaskCanvas: HTMLCanvasElement;
  canvasW: number;
  canvasH: number;
  /** Default anchor center in world CSS pixels when textX = 0, textY = 0 */
  anchorCx: number;
  anchorCy: number;
  /** CSS display dimensions of the tight-fit text canvas (at textScale = 1) */
  cssW: number;
  cssH: number;
  /** Offset of canvas center relative to hitbox center (at textScale = 1) */
  canvasOffsetX: number;
  canvasOffsetY: number;
  /** Selection hitbox dimensions at textScale = 1 */
  boxW: number;
  boxH: number;
  passVersion: number;
}

/**
 * Renders ONLY the Main Typography layer (plus its own die-cut contour when not
 * on a card substrate) at canonical rotation=0, scale=1, opacity=1.
 * Position (textX/textY), scale (textScale), rotation, and opacity are applied
 * purely via GPU CSS transforms in StudioCanvas -> 0.0ms canvas re-render on drag!
 */
export function renderMainTextLayerPass(
  config: StickerConfig,
  bellyWorld: { cx: number; cy: number; w: number; h: number } | null,
  options: { interactiveScrub?: boolean } = {}
): MainTextLayerPassResult | null {
  if (config.text.trim().length === 0) return null;
  const isCard = isCardSubstrate(config.substrate);
  if (isCard && (!bellyWorld || bellyWorld.w <= 0 || bellyWorld.h <= 0)) {
    return null;
  }

  const interactiveScrub = options.interactiveScrub ?? false;
  const bevelActive = needsFaceBevel(config);
  const workW = Math.round(WORLD_REF_W * 1.85);
  const workH = Math.round(WORLD_REF_H * 1.85);

  const textLayer = getOrRenderTextLayer(
    config,
    WORLD_REF_W,
    WORLD_REF_H,
    workW,
    workH,
    true,
    bevelActive,
    interactiveScrub
  );

  const tb = textLayer.tightBounds ?? {
    x: textLayer.bbox.x,
    y: textLayer.bbox.y,
    w: textLayer.bbox.w,
    h: textLayer.bbox.h,
  };

  let anchorCx = 0;
  let anchorCy = 0;
  let cssW = tb.w;
  let cssH = tb.h;
  let canvasOffsetX = 0;
  let canvasOffsetY = 0;
  let boxW = Math.max(80, textLayer.bbox.w);
  let boxH = Math.max(56, textLayer.bbox.h);
  let padCss = 0;
  let drawW = tb.w;
  let drawH = tb.h;

  if (isCard && bellyWorld) {
    const cardMaxUp =
      config.substrate === "vinyl-square" || config.bleedOverSubstrate
        ? 2.1
        : 1.15;
    const fit = Math.min(cardMaxUp, bellyWorld.w / tb.w, bellyWorld.h / tb.h);
    drawW = tb.w * fit;
    drawH = tb.h * fit;
    padCss = 8;
    cssW = drawW + padCss * 2;
    cssH = drawH + padCss * 2;
    anchorCx = bellyWorld.cx;
    anchorCy = bellyWorld.cy;
    boxW = Math.max(80, drawW);
    boxH = Math.max(56, drawH);
  } else {
    padCss = Math.max(36, Math.round(config.dieCutWidth * 1.45 + 26));
    drawW = tb.w;
    drawH = tb.h;
    cssW = tb.w + padCss * 2;
    cssH = tb.h + padCss * 2;
    canvasOffsetX = tb.x + tb.w / 2 - textLayer.bbox.cx;
    canvasOffsetY = tb.y + tb.h / 2 - textLayer.bbox.cy;
  }

  const maxDim = interactiveScrub ? 900 : 1680;
  const targetDpr = interactiveScrub ? 0.9 : 1.55;
  const dprScale = Math.min(targetDpr, maxDim / Math.max(1, cssW, cssH));
  const canvasW = Math.max(2, Math.round(cssW * dprScale));
  const canvasH = Math.max(2, Math.round(cssH * dprScale));

  const artCanvas = getPooledCanvas("layer-text-art", canvasW, canvasH);
  const artCtx = artCanvas.getContext("2d")!;
  artCtx.imageSmoothingEnabled = true;
  artCtx.imageSmoothingQuality = interactiveScrub ? "medium" : "high";
  artCtx.drawImage(
    textLayer.artCanvas,
    tb.x,
    tb.y,
    tb.w,
    tb.h,
    padCss * dprScale,
    padCss * dprScale,
    drawW * dprScale,
    drawH * dprScale
  );

  const compositeCanvas = getPooledCanvas("layer-text-comp", canvasW, canvasH);
  const compCtx = compositeCanvas.getContext("2d")!;

  const needSubMask = !isCard && config.substrate === "holo";
  const substrateMaskCanvas = getPooledCanvas(
    "layer-text-sub",
    needSubMask ? canvasW : 1,
    needSubMask ? canvasH : 1
  );

  const dieCutPx = Math.round(
    config.dieCutWidth * (WORLD_REF_W / 1000) * dprScale
  );
  if (
    !isCard &&
    (config.substrate === "diecut" || config.substrate === "holo") &&
    dieCutPx > 0
  ) {
    const contourQuality = interactiveScrub ? 0.45 : 0.65;
    const contour = buildSmoothContourCanvas(
      artCanvas,
      dieCutPx,
      config.dieCutColor || "#FFFFFF",
      contourQuality
    );
    if (interactiveScrub) {
      compCtx.drawImage(contour, 0, 0);
    } else {
      compCtx.save();
      compCtx.shadowColor = "rgba(0, 0, 0, 0.34)";
      compCtx.shadowBlur = Math.round(20 * dprScale);
      compCtx.shadowOffsetY = Math.round(10 * dprScale);
      compCtx.drawImage(contour, 0, 0);
      compCtx.restore();
    }
    if (needSubMask) {
      substrateMaskCanvas.getContext("2d")!.drawImage(contour, 0, 0);
    }
    compCtx.drawImage(artCanvas, 0, 0);
  } else {
    compCtx.drawImage(artCanvas, 0, 0);
    if (needSubMask) {
      substrateMaskCanvas.getContext("2d")!.drawImage(artCanvas, 0, 0);
    }
  }

  const faceMaskCanvas = getPooledCanvas(
    "layer-text-face",
    bevelActive ? canvasW : 1,
    bevelActive ? canvasH : 1
  );
  if (bevelActive && textLayer.faceCanvas) {
    const rawFace = getPooledCanvas("layer-text-rawface", canvasW, canvasH);
    const rfCtx = rawFace.getContext("2d")!;
    rfCtx.drawImage(
      textLayer.faceCanvas,
      tb.x,
      tb.y,
      tb.w,
      tb.h,
      padCss * dprScale,
      padCss * dprScale,
      drawW * dprScale,
      drawH * dprScale
    );

    const greenTmp = getPooledCanvas("layer-text-green", canvasW, canvasH);
    const gCtx = greenTmp.getContext("2d")!;
    gCtx.drawImage(rawFace, 0, 0);
    gCtx.globalCompositeOperation = "source-in";
    gCtx.fillStyle = "#00FF00";
    gCtx.fillRect(0, 0, canvasW, canvasH);
    gCtx.globalCompositeOperation = "source-over";

    const outFaceCtx = faceMaskCanvas.getContext("2d")!;
    outFaceCtx.fillStyle = "#000000";
    outFaceCtx.fillRect(0, 0, canvasW, canvasH);

    const bevelBlur = Math.max(3, Math.round(11 * dprScale));
    outFaceCtx.save();
    outFaceCtx.filter = `blur(${bevelBlur}px)`;
    outFaceCtx.drawImage(greenTmp, 0, 0);
    outFaceCtx.restore();

    outFaceCtx.save();
    outFaceCtx.globalCompositeOperation = "lighter";
    outFaceCtx.drawImage(rawFace, 0, 0);
    outFaceCtx.restore();
  }

  return {
    compositeCanvas,
    faceMaskCanvas,
    substrateMaskCanvas,
    canvasW,
    canvasH,
    anchorCx,
    anchorCy,
    cssW,
    cssH,
    canvasOffsetX,
    canvasOffsetY,
    boxW,
    boxH,
    passVersion: ++globalPassSeq,
  };
}
