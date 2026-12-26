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

export interface RenderPassOptions {
  /** Fast interactive preview mode: half-res vinyl contour dilation + pooled buffers. Exports always use false. */
  fastPreview?: boolean;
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
  /** Monotonic version id so pooled canvases always trigger fresh WebGL2 uploads */
  passVersion: number;
}

interface PixelBounds {
  x: number;
  y: number;
  w: number;
  h: number;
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
  const lines = display
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l, i, arr) => l.length > 0 || arr.length === 1);

  const safeLines = lines.length > 0 ? lines : ["SLAP228"];

  const maxTextW = refW * 0.7;
  const maxTextH = refH * 0.52;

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

    let cursorX = -totalLineW / 2;
    const baseLineY = startY + lineIdx * stepY;

    chars.forEach((ch, idx) => {
      const cw = widths[idx];
      const gx = cursorX + cw / 2;
      const norm = totalLineW > 0 ? gx / (totalLineW / 2) : 0;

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

      cursorX += cw + spacing;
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

  const grad = ctx.createLinearGradient(
    bbox.x,
    bbox.y,
    bbox.x,
    bbox.y + bbox.h
  );
  grad.addColorStop(0, config.fillColor);
  grad.addColorStop(1, config.fillColor2);
  return grad;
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

function needsFaceBevel(config: StickerConfig): boolean {
  if (config.material === "ransom") return false;
  return (
    config.material === "chrome" ||
    config.material === "gold" ||
    config.material === "holoInk" ||
    config.chromeGloss > 35
  );
}

/**
 * Clip-proof Stage 1 + Stage 2 pipeline:
 * 1. Renders typography, extrusion, ornaments, and die-cut borders onto pooled
 *    oversized scratch canvases so zero pixels ever touch an edge.
 * 2. Measures the exact opaque bounding box via a compact downscaled proxy.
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
  const bevelActive = needsFaceBevel(config);

  const workW = Math.round(width * 1.75);
  const workH = Math.round(height * 1.75);

  const workArtCanvas = getPooledCanvas("typo-work-art", workW, workH);
  const artCtx = workArtCanvas.getContext("2d")!;

  const workFaceCanvas = bevelActive
    ? getPooledCanvas("typo-work-face", workW, workH)
    : null;
  const faceCtx = workFaceCanvas ? workFaceCanvas.getContext("2d")! : null;

  const hasMainText = config.text.trim().length > 0;
  const layout = layoutLines(artCtx, config, width, height, workW, workH);
  const { glyphs, fontSize, bbox } = layout;

  const scaleFactor = width / 1000;
  const stamps = config.stamps ?? [];
  const isCard = isCardSubstrate(config.substrate);
  const textOffX = isCard ? 0 : (config.textX ?? 0) * width;
  const textOffY = isCard ? 0 : (config.textY ?? 0) * height;
  const textScale = Math.max(0.25, Math.min(2.2, config.textScale ?? 1));

  const rotRad = (config.rotation * Math.PI) / 180;
  const applyGlobalRotation = (ctx: CanvasRenderingContext2D) => {
    ctx.translate(bbox.cx + textOffX, bbox.cy + textOffY);
    ctx.rotate(rotRad);
    if (!isCard) ctx.scale(textScale, textScale);
    ctx.translate(-bbox.cx, -bbox.cy);
  };

  // Non-card substrates draw back stamps directly on workArtCanvas so they
  // inherit the unified vinyl die-cut contour seamlessly.
  if (!isCard && stamps.length > 0) {
    for (const stamp of stamps) {
      if (stamp.layer === "back") {
        drawRegisteredStamp(artCtx, stamp, workW * 0.5, workH * 0.5, width, height);
      }
    }
  }

  if (hasMainText) {
    artCtx.save();
    applyGlobalRotation(artCtx);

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
    const extrudeSteps = Math.round(config.extrudeDepth * scaleFactor);
    if (extrudeSteps > 0) {
      const ang = (config.extrudeAngle * Math.PI) / 180;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);

      artCtx.fillStyle = config.extrudeColor;
      artCtx.strokeStyle = config.extrudeColor;
      artCtx.lineWidth = Math.max(0, config.outlineWidth * scaleFactor * 1.45);

      const stride = fastPreview && extrudeSteps > 10 ? 2 : 1;
      for (let step = extrudeSteps; step >= 1; step -= stride) {
        const ox = dx * step;
        const oy = dy * step;
        if (config.outlineWidth > 0) {
          drawGlyphSet(artCtx, glyphs, fontSize, config, "stroke", ox, oy);
        }
        drawGlyphSet(artCtx, glyphs, fontSize, config, "fill", ox, oy);
      }
    }

    if (config.outlineWidth > 0) {
      artCtx.strokeStyle = config.outlineColor;
      artCtx.lineWidth = config.outlineWidth * scaleFactor * 1.5;
      drawGlyphSet(artCtx, glyphs, fontSize, config, "stroke");
    }

    if (config.material === "airbrush") {
      artCtx.save();
      artCtx.shadowColor = config.fillColor;
      artCtx.shadowBlur = Math.round(28 * scaleFactor);
      artCtx.fillStyle = createFillStyle(artCtx, config, bbox);
      drawGlyphSet(artCtx, glyphs, fontSize, config, "fill");
      artCtx.restore();
    }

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

  drawOrnamentLayer(
    artCtx,
    config.ornament,
    config.ornamentColor,
    config.outlineColor,
    bbox,
    config.text,
    "front"
  );

    artCtx.restore();
  }

  if (!isCard && stamps.length > 0) {
    for (const stamp of stamps) {
      if (stamp.layer === "front") {
        drawRegisteredStamp(artCtx, stamp, workW * 0.5, workH * 0.5, width, height);
      }
    }
  }

  if (hasMainText && faceCtx && config.material !== "ransom") {
    faceCtx.save();
    applyGlobalRotation(faceCtx);
    faceCtx.fillStyle = "#FF0000";
    drawGlyphSet(faceCtx, glyphs, fontSize, config, "fill");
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

  if (isCard) {
    const belly = drawCardSubstrate(compCtx, width, height, config);
    if (needSubMask) {
      substrateMaskCanvas.getContext("2d")!.drawImage(compositeCanvas, 0, 0);
    }

    for (const stamp of stamps) {
      if (stamp.layer === "back") {
        drawRegisteredStamp(compCtx, stamp, width * 0.5, height * 0.5, width, height);
      }
    }

    const artBounds = hasMainText ? findOpaqueBounds(workArtCanvas) : null;
    if (artBounds) {
      const cardTextOffX = (config.textX ?? 0) * width;
      const cardTextOffY = (config.textY ?? 0) * height;
      const scaledW = belly.w * textScale;
      const scaledH = belly.h * textScale;
      const destX = belly.x + (belly.w - scaledW) / 2 + cardTextOffX;
      const destY = belly.y + (belly.h - scaledH) / 2 + cardTextOffY;

      blitFitted(
        compCtx,
        workArtCanvas,
        artBounds,
        destX,
        destY,
        scaledW,
        scaledH,
        1.15 * textScale
      );
      writePackedFaceMask(
        artBounds,
        destX,
        destY,
        scaledW,
        scaledH,
        1.15 * textScale
      );
      textRect = {
        cx: (destX + scaledW / 2) / width,
        cy: (destY + scaledH / 2) / height,
        sizeH: scaledH / height,
        widthW: scaledW / width,
        fitScale: 1,
      };
    }

    for (const stamp of stamps) {
      if (stamp.layer === "front") {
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

    if (config.substrate === "diecut" || config.substrate === "holo") {
      const contour = buildSmoothContourCanvas(
        workArtCanvas,
        Math.max(10, dieCutPx),
        config.dieCutColor || "#FFFFFF",
        fastPreview ? 0.65 : 1
      );

      wCompCtx.save();
      wCompCtx.shadowColor = "rgba(0, 0, 0, 0.32)";
      wCompCtx.shadowBlur = Math.round(width * 0.022);
      wCompCtx.shadowOffsetY = Math.round(height * 0.012);
      wCompCtx.drawImage(contour, 0, 0);
      wCompCtx.restore();

      if (wSubCtx) wSubCtx.drawImage(contour, 0, 0);
      wCompCtx.drawImage(workArtCanvas, 0, 0);
    } else {
      wCompCtx.drawImage(workArtCanvas, 0, 0);
      if (wSubCtx) wSubCtx.drawImage(workArtCanvas, 0, 0);
    }

    const fullBounds = findOpaqueBounds(workComposite);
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

  return {
    compositeCanvas,
    faceMaskCanvas,
    substrateMaskCanvas,
    bbox,
    textRect,
    stampRects,
    passVersion: ++globalPassSeq,
  };
}
