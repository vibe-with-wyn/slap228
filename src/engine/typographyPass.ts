import type { StickerConfig } from "@/presets/types";
import { drawOrnamentLayer, type BBox } from "./ornaments";
import {
  buildSmoothContourCanvas,
  drawEggshellSubstrate,
  drawLabel228Substrate,
} from "./substrates";

export interface TypographyPassResult {
  /** Composite sticker artwork (substrate + contour + ornaments + text) */
  compositeCanvas: HTMLCanvasElement;
  /** Clean text face alpha mask for WebGL2 3D height-field chrome/gold normals */
  faceMaskCanvas: HTMLCanvasElement;
  /** Clean substrate vinyl mask for WebGL2 holographic foil modulation */
  substrateMaskCanvas: HTMLCanvasElement;
  /** Bounding box of core text */
  bbox: BBox;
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
 * Scans the alpha channel to find the exact tight bounding box of all rendered
 * artwork, ornaments, die-cut borders, and drop shadows so nothing ever clips.
 */
export function findOpaqueBounds(
  canvas: HTMLCanvasElement,
  step = 2
): PixelBounds | null {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += step) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x += step) {
      if (data[(rowOffset + x) * 4 + 3] > 6) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const pad = step + 2;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w, maxX + pad + 1);
  const y1 = Math.min(h, maxY + pad + 1);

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

/**
 * Clip-proof Stage 1 + Stage 2 pipeline:
 * 1. Renders typography, extrusion, ornaments, and die-cut borders onto an
 *    oversized scratch canvas so zero pixels ever touch an edge.
 * 2. Measures the exact opaque bounding box of the finished artwork.
 * 3. Uniformly auto-fits all three WebGL2 layers into the target frame
 *    (or strictly inside the Label 228 / Eggshell writing zone).
 */
export function renderTypographyPass(
  config: StickerConfig,
  width: number,
  height: number
): TypographyPassResult {
  // Oversized scratch buffer (1.75x) guarantees drips, crowns, cybersigil wings,
  // warps, 3D blocks, and thick die-cut contours never clip at the edge.
  const workW = Math.round(width * 1.75);
  const workH = Math.round(height * 1.75);

  const workArtCanvas = document.createElement("canvas");
  workArtCanvas.width = workW;
  workArtCanvas.height = workH;
  const artCtx = workArtCanvas.getContext("2d")!;

  const workFaceCanvas = document.createElement("canvas");
  workFaceCanvas.width = workW;
  workFaceCanvas.height = workH;
  const faceCtx = workFaceCanvas.getContext("2d")!;

  const layout = layoutLines(artCtx, config, width, height, workW, workH);
  const { glyphs, fontSize, bbox } = layout;

  const rotRad = (config.rotation * Math.PI) / 180;
  const applyGlobalRotation = (ctx: CanvasRenderingContext2D) => {
    ctx.translate(bbox.cx, bbox.cy);
    ctx.rotate(rotRad);
    ctx.translate(-bbox.cx, -bbox.cy);
  };

  const scaleFactor = width / 1000;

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

      for (let step = extrudeSteps; step >= 1; step--) {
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
      const hiCanvas = document.createElement("canvas");
      hiCanvas.width = workW;
      hiCanvas.height = workH;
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

  if (config.material !== "ransom") {
    faceCtx.save();
    applyGlobalRotation(faceCtx);
    faceCtx.fillStyle = "#FFFFFF";
    drawGlyphSet(faceCtx, glyphs, fontSize, config, "fill");
    faceCtx.restore();
  }

  // Final output canvases at exact target dimensions
  const compositeCanvas = document.createElement("canvas");
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const compCtx = compositeCanvas.getContext("2d")!;

  const faceMaskCanvas = document.createElement("canvas");
  faceMaskCanvas.width = width;
  faceMaskCanvas.height = height;
  const outFaceCtx = faceMaskCanvas.getContext("2d")!;

  const substrateMaskCanvas = document.createElement("canvas");
  substrateMaskCanvas.width = width;
  substrateMaskCanvas.height = height;
  const subMaskCtx = substrateMaskCanvas.getContext("2d")!;

  if (config.substrate === "label228" || config.substrate === "eggshell") {
    // Draw authentic card substrate cleanly inside target frame
    if (config.substrate === "label228") {
      drawLabel228Substrate(compCtx, width, height, config);
    } else {
      drawEggshellSubstrate(compCtx, width, height, config);
    }
    subMaskCtx.drawImage(compositeCanvas, 0, 0);

    // Measure exact artwork + ornament bounds and fit strictly inside writing belly
    const artBounds = findOpaqueBounds(workArtCanvas, 2);
    if (artBounds) {
      const bellyX = width * 0.14;
      const bellyY = height * (config.substrate === "label228" ? 0.34 : 0.36);
      const bellyW = width * 0.72;
      const bellyH = height * (config.substrate === "label228" ? 0.46 : 0.44);

      blitFitted(compCtx, workArtCanvas, artBounds, bellyX, bellyY, bellyW, bellyH, 1.15);
      blitFitted(outFaceCtx, workFaceCanvas, artBounds, bellyX, bellyY, bellyW, bellyH, 1.15);
    }
  } else {
    // Build vinyl die-cut contour & peel shadow on the oversized scratch buffer first
    const workComposite = document.createElement("canvas");
    workComposite.width = workW;
    workComposite.height = workH;
    const wCompCtx = workComposite.getContext("2d")!;

    const workSubMask = document.createElement("canvas");
    workSubMask.width = workW;
    workSubMask.height = workH;
    const wSubCtx = workSubMask.getContext("2d")!;

    const dieCutPx = Math.round(config.dieCutWidth * scaleFactor);

    if (config.substrate === "diecut" || config.substrate === "holo") {
      const contour = buildSmoothContourCanvas(
        workArtCanvas,
        Math.max(10, dieCutPx),
        config.dieCutColor || "#FFFFFF"
      );

      wCompCtx.save();
      wCompCtx.shadowColor = "rgba(0, 0, 0, 0.32)";
      wCompCtx.shadowBlur = Math.round(width * 0.022);
      wCompCtx.shadowOffsetY = Math.round(height * 0.012);
      wCompCtx.drawImage(contour, 0, 0);
      wCompCtx.restore();

      wSubCtx.drawImage(contour, 0, 0);
      wCompCtx.drawImage(workArtCanvas, 0, 0);
    } else {
      wCompCtx.drawImage(workArtCanvas, 0, 0);
      wSubCtx.drawImage(workArtCanvas, 0, 0);
    }

    // Measure full outer bounds (including vinyl border, ornaments, shadow) and fit with guaranteed safe margin
    const fullBounds = findOpaqueBounds(workComposite, 2);
    if (fullBounds) {
      const marginX = width * 0.055;
      const marginY = height * 0.065;
      const safeW = width - marginX * 2;
      const safeH = height - marginY * 2;

      blitFitted(compCtx, workComposite, fullBounds, marginX, marginY, safeW, safeH, 1.18);
      blitFitted(outFaceCtx, workFaceCanvas, fullBounds, marginX, marginY, safeW, safeH, 1.18);
      blitFitted(subMaskCtx, workSubMask, fullBounds, marginX, marginY, safeW, safeH, 1.18);
    }
  }

  return {
    compositeCanvas,
    faceMaskCanvas,
    substrateMaskCanvas,
    bbox,
  };
}
