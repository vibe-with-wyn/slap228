import type { StickerConfig } from "@/presets/types";

const canvasPool = new Map<string, HTMLCanvasElement>();

/**
 * Reuses a named offscreen scratch canvas to avoid per-frame bitmap allocations
 * and garbage collection spikes across live previews and Studio slider drags.
 */
export function getPooledCanvas(
  key: string,
  width: number,
  height: number
): HTMLCanvasElement {
  let canvas = canvasPool.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvasPool.set(key, canvas);
  }
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.filter = "none";
    ctx.clearRect(0, 0, w, h);
  }
  return canvas;
}

/**
 * Generates a butter-smooth rounded vinyl die-cut contour around any
 * arbitrary alpha silhouette (eliminating spiky CSS/Canvas miter artifacts).
 * Uses pooled scratch canvases and optional preview downscaling (0.5x) for
 * 8x-15x faster interactive previews while keeping exports at full 1.0x scale.
 */
export function buildSmoothContourCanvas(
  sourceCanvas: HTMLCanvasElement,
  radius: number,
  fillColor: string,
  qualityScale = 1
): HTMLCanvasElement {
  const fullW = sourceCanvas.width;
  const fullH = sourceCanvas.height;

  const out = getPooledCanvas("contour-out", fullW, fullH);
  if (radius <= 0) return out;

  const scale = Math.max(0.35, Math.min(1, qualityScale));
  const w = Math.max(1, Math.round(fullW * scale));
  const h = Math.max(1, Math.round(fullH * scale));
  const rScaled = Math.max(2, radius * scale);

  // Downsample source silhouette once when running fast preview dilation
  let src: HTMLCanvasElement = sourceCanvas;
  if (scale < 0.99) {
    src = getPooledCanvas("contour-src-small", w, h);
    const srcCtx = src.getContext("2d")!;
    srcCtx.imageSmoothingEnabled = true;
    srcCtx.imageSmoothingQuality = "medium";
    srcCtx.drawImage(sourceCanvas, 0, 0, w, h);
  }

  // Step 1: Radial dilation onto a pooled work canvas
  const dilated = getPooledCanvas("contour-dilated", w, h);
  const dCtx = dilated.getContext("2d")!;

  // Multi-ring radial stamping guarantees solid fill with zero interior gaps
  const rings = Math.max(2, Math.ceil(rScaled / 8));
  for (let ring = 1; ring <= rings; ring++) {
    const r = (rScaled * ring) / rings;
    const steps = Math.max(16, Math.min(36, Math.ceil(r * 1.85)));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      dCtx.drawImage(src, Math.cos(angle) * r, Math.sin(angle) * r);
    }
  }
  dCtx.drawImage(src, 0, 0);

  // Step 2: Slight blur + crisp alpha threshold for vinyl-plotter curve smoothness
  const smooth = getPooledCanvas("contour-smooth", w, h);
  const sCtx = smooth.getContext("2d")!;
  const blurPx = Math.max(1.8, 2.5 * scale);
  sCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
  sCtx.drawImage(dilated, 0, 0);
  sCtx.filter = "none";

  const imgData = sCtx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const rgb = hexToRgb(fillColor);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a > 75) {
      const outA = a >= 130 ? 255 : Math.round(((a - 75) / 55) * 255);
      data[i] = rgb.r;
      data[i + 1] = rgb.g;
      data[i + 2] = rgb.b;
      data[i + 3] = outA;
    } else {
      data[i + 3] = 0;
    }
  }
  sCtx.putImageData(imgData, 0, 0);

  const outCtx = out.getContext("2d")!;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(smooth, 0, 0, fullW, fullH);

  return out;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders an authentic USPS Label 228 inspired 4x6 postal slap substrate.
 */
export function drawLabel228Substrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const padX = width * 0.08;
  const padY = height * 0.09;
  const cardW = width - padX * 2;
  const cardH = height - padY * 2;
  const radius = Math.round(Math.min(cardW, cardH) * 0.032);
  const accent = config.labelAccentColor || "#DF2927";
  const topTitle = (config.labelTopText ?? "PRIORITY SLAP 228").toUpperCase();
  const codeText = (config.labelCodeText ?? "LABEL 228").toUpperCase();
  const fromText = config.labelFromText ?? "FROM:";
  const toText = config.labelToText ?? "TO:";
  const footerText = (
    config.labelFooterText ?? "PRIORITY LABEL 228"
  ).toUpperCase();

  ctx.save();

  // Subtle physical sticker elevation shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(width * 0.025);
  ctx.shadowOffsetY = Math.round(height * 0.014);
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, radius);
  ctx.fillStyle = "#FAF8F3";
  ctx.fill();
  ctx.restore();

  // Clip interior to rounded label shape
  ctx.save();
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, radius);
  ctx.clip();

  // Paper stock base
  ctx.fillStyle = "#FAF8F3";
  ctx.fillRect(padX, padY, cardW, cardH);

  // Outer red shipping border frame
  const inset = Math.round(cardW * 0.022);
  const innerX = padX + inset;
  const innerY = padY + inset;
  const innerW = cardW - inset * 2;
  const innerH = cardH - inset * 2;

  // Top Priority Red banner
  const headerH = Math.round(innerH * 0.2);
  ctx.fillStyle = accent;
  ctx.fillRect(innerX, innerY, innerW, headerH);

  // White double-stripe accent line
  ctx.fillStyle = "#FAF8F3";
  ctx.fillRect(innerX, innerY + headerH - Math.round(headerH * 0.14), innerW, Math.max(2, Math.round(headerH * 0.045)));

  // Header typography (left banner clamped cleanly so it never collides with serial stamp)
  ctx.fillStyle = "#FAF8F3";
  if (topTitle.trim().length > 0) {
    ctx.font = `900 ${Math.round(headerH * 0.39)}px "Archivo", "Arial Black", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      topTitle,
      innerX + innerW * 0.032,
      innerY + headerH * 0.44,
      codeText.trim().length > 0 ? innerW * 0.58 : innerW * 0.92
    );
  }

  // Right postal form code
  if (codeText.trim().length > 0) {
    ctx.font = `600 ${Math.round(headerH * 0.19)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(
      codeText,
      innerX + innerW * 0.968,
      innerY + headerH * 0.44,
      innerW * 0.34
    );
  }

  // Crisp inner postal frame border
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(3, Math.round(cardW * 0.005));
  ctx.strokeRect(innerX, innerY, innerW, innerH);

  // Clean customizable FROM / TO lines in upper-left of writing zone
  const writeTop = innerY + headerH + innerH * 0.04;
  ctx.fillStyle = "rgba(17, 17, 19, 0.52)";
  ctx.font = `600 ${Math.max(11, Math.round(cardH * 0.022))}px "IBM Plex Mono", monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  if (fromText.trim().length > 0) {
    ctx.fillText(fromText, innerX + innerW * 0.035, writeTop, innerW * 0.55);
  }
  if (toText.trim().length > 0) {
    ctx.fillText(
      toText,
      innerX + innerW * 0.035,
      writeTop + cardH * 0.036,
      innerW * 0.55
    );
  }

  // Faint horizontal ruling lines only when a prompt label ends with ":"
  ctx.strokeStyle = "rgba(17, 17, 19, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (fromText.trim().endsWith(":")) {
    const labelW = ctx.measureText(fromText).width;
    const startX = Math.min(innerX + innerW * 0.42, innerX + innerW * 0.035 + labelW + 8);
    ctx.moveTo(startX, writeTop + cardH * 0.026);
    ctx.lineTo(innerX + innerW * 0.44, writeTop + cardH * 0.026);
  }
  if (toText.trim().endsWith(":")) {
    const labelW = ctx.measureText(toText).width;
    const startX = Math.min(innerX + innerW * 0.42, innerX + innerW * 0.035 + labelW + 8);
    ctx.moveTo(startX, writeTop + cardH * 0.062);
    ctx.lineTo(innerX + innerW * 0.44, writeTop + cardH * 0.062);
  }
  ctx.stroke();

  // Bottom thermal footer bar
  const footerY = innerY + innerH - Math.round(innerH * 0.085);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY);
  ctx.lineTo(innerX + innerW, footerY);
  ctx.stroke();

  if (footerText.trim().length > 0) {
    ctx.fillStyle = accent;
    ctx.font = `700 ${Math.max(10, Math.round(cardH * 0.02))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      footerText,
      innerX + innerW * 0.03,
      footerY + innerH * 0.044,
      innerW * 0.66
    );
  }

  // Faux mini postal bars bottom-right
  const barX = innerX + innerW * 0.72;
  const barW = innerW * 0.25;
  const barY = footerY + innerH * 0.018;
  const barH = innerH * 0.05;
  ctx.fillStyle = "#111113";
  for (let bx = 0; bx < barW; bx += 7) {
    const bw = (bx % 14 === 0) ? 4 : 2;
    ctx.fillRect(barX + bx, barY, bw, barH);
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Renders a classic "HELLO MY NAME IS" / Eggshell destructible vinyl slap.
 */
export function drawEggshellSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const padX = width * 0.09;
  const padY = height * 0.1;
  const cardW = width - padX * 2;
  const cardH = height - padY * 2;
  const radius = Math.round(Math.min(cardW, cardH) * 0.065);
  const accent = config.labelAccentColor || "#DF2927";
  const rawTop = (config.labelTopText ?? "HELLO").toUpperCase();
  const hasExplicitSub = config.labelSubText !== undefined;
  let topWord = rawTop;
  let subWords = hasExplicitSub ? (config.labelSubText ?? "").toUpperCase() : "";
  if (!hasExplicitSub) {
    const words = rawTop.split(" ").filter(Boolean);
    topWord = words[0] || "";
    subWords = words.slice(1).join(" ");
  }

  ctx.save();

  // Soft peel drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(width * 0.025);
  ctx.shadowOffsetY = Math.round(height * 0.014);
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, radius);
  ctx.fillStyle = "#FAF8F3";
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, radius);
  ctx.clip();

  // Full accent base
  ctx.fillStyle = accent;
  ctx.fillRect(padX, padY, cardW, cardH);

  // Customizable "HELLO" + "MY NAME IS" header text
  const headerH = Math.round(cardH * 0.27);
  ctx.fillStyle = "#FAF8F3";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const hasTop = topWord.trim().length > 0;
  const hasSub = subWords.trim().length > 0;

  if (hasTop) {
    ctx.font = `900 ${Math.round(headerH * (hasSub ? 0.54 : 0.62))}px "Archivo", "Arial Black", sans-serif`;
    ctx.fillText(
      topWord,
      padX + cardW / 2,
      padY + headerH * (hasSub ? 0.42 : 0.52),
      cardW * 0.9
    );
  }

  if (hasSub) {
    ctx.font = `700 ${Math.round(headerH * 0.22)}px "Archivo", sans-serif`;
    ctx.fillText(
      subWords,
      padX + cardW / 2,
      padY + headerH * (hasTop ? 0.8 : 0.52),
      cardW * 0.9
    );
  }

  // White matte writable belly
  const bellyInset = Math.round(cardW * 0.024);
  const bellyY = padY + headerH;
  const bellyH = cardH - headerH - Math.round(cardH * 0.08);
  ctx.fillStyle = "#FAF8F3";
  ctx.fillRect(padX + bellyInset, bellyY, cardW - bellyInset * 2, bellyH);

  // Subtle destructible eggshell vinyl micro-crackle lines across edges
  ctx.strokeStyle = "rgba(17, 17, 19, 0.055)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const sx = padX + (cardW / 14) * i;
    ctx.moveTo(sx, padY);
    ctx.lineTo(sx + cardH * 0.12, padY + cardH);
  }
  ctx.stroke();

  // Clean bottom band without promo watermark
  ctx.restore();
  ctx.restore();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0");
  const num = parseInt(full.slice(0, 6), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}
