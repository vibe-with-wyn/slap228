import type { StickerConfig, SubstrateType } from "@/presets/types";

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

export function isCardSubstrate(sub: SubstrateType): boolean {
  return (
    sub === "label228" ||
    sub === "eggshell" ||
    sub === "patch-orbit" ||
    sub === "corp-oval" ||
    sub === "demo-cd" ||
    sub === "prism-plate" ||
    sub === "street-plate" ||
    sub === "cloud-puff"
  );
}

/**
 * Draws evenly spaced characters curved along a circular or elliptical arc.
 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  bottom: boolean,
  spreadRad: number
) {
  const clean = text.trim();
  if (!clean) return;
  const chars = Array.from(clean);
  const count = chars.length;
  const maxStep = 0.085;
  const totalSpan = Math.min(spreadRad, Math.max(0.18, (count - 1) * maxStep));
  const startAngle = bottom ? Math.PI / 2 + totalSpan / 2 : -Math.PI / 2 - totalSpan / 2;
  const step = count > 1 ? totalSpan / (count - 1) : 0;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  chars.forEach((ch, i) => {
    const angle = bottom ? startAngle - i * step : startAngle + i * step;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    // Tangent rotation on ellipse
    const tx = -Math.sin(angle) * rx;
    const ty = Math.cos(angle) * ry;
    let rot = Math.atan2(ty, tx);
    if (bottom) rot += Math.PI;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });

  ctx.restore();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Aerospace circular mission patch (inspired by Hrld Vicada CDO 9000 slap).
 */
export function drawPatchOrbitSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const r = Math.min(width, height) * 0.415;
  const navy = config.labelAccentColor || "#132D63";
  const swoosh = config.ornamentColor || "#DC2626";
  const topText = (config.labelTopText ?? "STREET ARCHIVE").toUpperCase();
  const subText = (config.labelSubText ?? "ALL CITY 9000").toUpperCase();

  ctx.save();

  // White die-cut rim + drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(r * 0.08);
  ctx.shadowOffsetY = Math.round(r * 0.04);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.055, 0, Math.PI * 2);
  ctx.fillStyle = "#F8F7F2";
  ctx.fill();
  ctx.restore();

  // Main space circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = navy;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.018);
  ctx.strokeStyle = "rgba(7, 15, 36, 0.72)";
  ctx.stroke();

  // Tilted fine orbital ellipse
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.78, r * 0.43, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "#F8F7F2";
  ctx.lineWidth = Math.max(1.8, r * 0.019);
  ctx.stroke();
  ctx.restore();

  // Constellation dots + 2 tiny 5-point stars
  ctx.fillStyle = "#F8F7F2";
  const dots = [
    [-0.56, -0.36, 0.015],
    [-0.38, -0.52, 0.012],
    [0.46, -0.4, 0.015],
    [0.35, 0.47, 0.014],
    [-0.36, 0.52, 0.013],
  ];
  for (const [dx, dy, dr] of dots) {
    ctx.beginPath();
    ctx.arc(cx + r * dx, cy + r * dy, Math.max(1.5, r * dr), 0, Math.PI * 2);
    ctx.fill();
  }
  drawFivePointStar(ctx, cx - r * 0.23, cy - r * 0.44, r * 0.044, r * 0.019);
  drawFivePointStar(ctx, cx + r * 0.52, cy + r * 0.36, r * 0.044, r * 0.019);

  // Aerospace red chevron swoosh sweeping across center
  ctx.fillStyle = swoosh;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.94, cy + r * 0.36);
  ctx.bezierCurveTo(
    cx - r * 0.55,
    cy + r * 0.22,
    cx + r * 0.05,
    cy - r * 0.16,
    cx + r * 0.72,
    cy - r * 0.63
  );
  ctx.bezierCurveTo(
    cx + r * 0.77,
    cy - r * 0.66,
    cx + r * 0.8,
    cy - r * 0.62,
    cx + r * 0.75,
    cy - r * 0.56
  );
  ctx.bezierCurveTo(
    cx + r * 0.27,
    cy - r * 0.05,
    cx - r * 0.22,
    cy + r * 0.28,
    cx - r * 0.86,
    cy + r * 0.46
  );
  ctx.bezierCurveTo(
    cx - r * 0.94,
    cy + r * 0.48,
    cx - r * 0.99,
    cy + r * 0.39,
    cx - r * 0.94,
    cy + r * 0.36
  );
  ctx.closePath();
  ctx.fill();

  // Secondary chevron leg
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.11, cy - r * 0.19);
  ctx.lineTo(cx + r * 0.63, cy + r * 0.37);
  ctx.lineTo(cx + r * 0.48, cy + r * 0.4);
  ctx.lineTo(cx - r * 0.18, cy - r * 0.12);
  ctx.closePath();
  ctx.fill();

  // Curved top & bottom perimeter text
  ctx.fillStyle = "#E2E8F0";
  ctx.font = `700 ${Math.max(10, Math.round(r * 0.095))}px "IBM Plex Mono", sans-serif`;
  drawArcText(ctx, topText, cx, cy, r * 0.84, r * 0.84, false, 1.15);
  drawArcText(ctx, subText, cx, cy, r * 0.84, r * 0.84, true, 1.05);

  ctx.restore();
}

/**
 * Y2K pink corporate-bootleg globe oval (inspired by Hrld Vicada Lab U Lab Corp).
 */
export function drawCorpOvalSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const rx = Math.min(width * 0.43, height * 0.56);
  const ry = rx * 0.72;
  const fill = config.labelAccentColor || "#F3A2C6";
  const ink = "#141413";
  const topText = (config.labelTopText ?? "STREET PRESS CORP").toUpperCase();
  const subText = (config.labelSubText ?? "WORLDWIDE 228").toUpperCase();
  const codeText = (config.labelCodeText ?? "7665").toUpperCase();
  const badgeMark = (config.labelFooterText ?? "S").toUpperCase().slice(0, 2);

  ctx.save();

  // Crisp white vinyl rim + peel drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(rx * 0.07);
  ctx.shadowOffsetY = Math.round(ry * 0.045);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.045, ry * 1.055, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#F9FAFB";
  ctx.fill();
  ctx.restore();

  // Main pink oval
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2, rx * 0.019);
  ctx.strokeStyle = ink;
  ctx.stroke();

  // Inner oval track
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.825, ry * 0.77, 0, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.8, rx * 0.017);
  ctx.stroke();

  // Wireframe latitude/longitude globe
  const gx = rx * 0.52;
  const gy = ry * 0.665;
  ctx.lineWidth = Math.max(1.5, rx * 0.014);
  ctx.beginPath();
  ctx.ellipse(cx, cy, gx, gy, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy, gx * 0.5, gy, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy - gy);
  ctx.lineTo(cx, cy + gy);
  ctx.moveTo(cx - gx * 0.9, cy - gy * 0.37);
  ctx.quadraticCurveTo(cx, cy - gy * 0.18, cx + gx * 0.9, cy - gy * 0.37);
  ctx.moveTo(cx - gx * 0.9, cy + gy * 0.37);
  ctx.quadraticCurveTo(cx, cy + gy * 0.18, cx + gx * 0.9, cy + gy * 0.37);
  ctx.stroke();

  // Center horizontal banner strip for user's live tag
  const barW = rx * 1.15;
  const barH = ry * 0.32;
  ctx.fillStyle = fill;
  ctx.fillRect(cx - barW / 2, cy - barH / 2, barW, barH);
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.8, rx * 0.015);
  ctx.strokeRect(cx - barW / 2, cy - barH / 2, barW, barH);

  // Curved top company name along outer perimeter ring
  ctx.fillStyle = ink;
  ctx.font = `800 ${Math.max(10, Math.round(ry * 0.115))}px "Archivo Black", "Arial Black", sans-serif`;
  drawArcText(ctx, topText, cx, cy, rx * 0.915, ry * 0.885, false, 1.55);

  // Subtle sub-stamp below banner
  if (subText.trim().length > 0) {
    const subW = rx * 0.62;
    const subH = ry * 0.21;
    const subY = cy + ry * 0.35;
    ctx.fillStyle = fill;
    ctx.fillRect(cx - subW / 2, subY - subH / 2, subW, subH);
    ctx.fillStyle = ink;
    ctx.font = `800 ${Math.max(9, Math.round(ry * 0.088))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(subText, cx, subY, subW * 0.95);
  }

  // Bottom black rounded pill badge
  if (codeText.trim().length > 0) {
    const pw = rx * 0.46;
    const ph = ry * 0.2;
    const px = cx - pw / 2;
    const py = cy + ry * 0.72;
    drawRoundedRectPath(ctx, px, py, pw, ph, ph / 2);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.font = `800 ${Math.max(10, Math.round(ph * 0.64))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(codeText, cx, py + ph * 0.52, pw * 0.85);
  }

  // Small bottom-left monogram circle
  if (badgeMark.trim().length > 0) {
    const mr = ry * 0.105;
    const mx = cx - rx * 0.73;
    const my = cy + ry * 0.52;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.5, rx * 0.014);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = `900 ${Math.max(9, Math.round(mr * 1.1))}px "Archivo Black", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeMark, mx, my + mr * 0.05);
  }

  ctx.restore();
}

/**
 * Iridescent CD-R bootleg disc (inspired by Hrld Vicada Demo Hologram CD).
 */
export function drawDemoCdSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const r = Math.min(width, height) * 0.42;
  const subText = (config.labelSubText ?? "SIDE A // 98 MIX").toUpperCase();
  const codeText = (config.labelCodeText ?? "CD-R 80MIN").toUpperCase();

  ctx.save();

  // Base metallic polycarbonate disc with drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(r * 0.08);
  ctx.shadowOffsetY = Math.round(r * 0.04);
  const baseGrad = ctx.createLinearGradient(cx - r * 0.7, cy - r, cx + r * 0.7, cy + r);
  baseGrad.addColorStop(0, "#94A3B8");
  baseGrad.addColorStop(0.3, "#2DD4BF");
  baseGrad.addColorStop(0.55, "#38BDF8");
  baseGrad.addColorStop(0.8, "#A7F3D0");
  baseGrad.addColorStop(1, "#64748B");
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = baseGrad;
  ctx.fill();
  ctx.restore();

  // Clipped radial rainbow spectrum wedges
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const wedges: [number, number, string, number][] = [
    [-2.4, -1.75, "#22C55E", 0.52],
    [-1.75, -1.2, "#A5F3FC", 0.62],
    [-1.2, -0.45, "#6366F1", 0.46],
    [-0.45, 0.08, "#EC4899", 0.38],
    [0.08, 0.72, "#FFFFFF", 0.44],
    [0.72, 1.45, "#2DD4BF", 0.52],
    [1.45, 2.25, "#818CF8", 0.44],
    [2.25, 2.95, "#FFFFFF", 0.4],
    [2.95, 3.9, "#0EA5E9", 0.4],
  ];
  for (const [a0, a1, col, alpha] of wedges) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r * 1.15, a0, a1);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Concentric data track rings
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = Math.max(1, r * 0.01);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(11, 12, 14, 0.25)";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer rim highlight
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = Math.max(2, r * 0.018);
  ctx.stroke();

  // Polycarbonate clamping hub rings
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.325, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(226, 232, 240, 0.58)";
  ctx.fill();
  ctx.strokeStyle = "#64748B";
  ctx.lineWidth = Math.max(1.4, r * 0.013);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.215, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = Math.max(1.2, r * 0.01);
  ctx.stroke();

  // Punched real transparent spindle hole in the center
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.138, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.138, 0, Math.PI * 2);
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.8, r * 0.016);
  ctx.stroke();

  // Curved Sharpie-style tracklist text along lower arc & side code
  ctx.fillStyle = "#0B0C0E";
  ctx.font = `700 ${Math.max(11, Math.round(r * 0.105))}px "IBM Plex Mono", monospace`;
  drawArcText(ctx, subText, cx, cy, r * 0.72, r * 0.72, true, 1.35);

  if (codeText.trim().length > 0) {
    ctx.font = `600 ${Math.max(9, Math.round(r * 0.072))}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = "rgba(11, 12, 14, 0.72)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(codeText, cx, cy + r * 0.4, r * 0.64);
  }

  ctx.restore();
}

/**
 * Stepped two-tier holographic rainbow foil ribbon (inspired by Hrld Vicada Lost Forever).
 */
export function drawPrismPlateSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const boxW = Math.min(width * 0.84, height * 1.56);
  const topH = boxW * 0.235;
  const botH = boxW * 0.145;
  const totalH = topH + botH;
  const left = (width - boxW) / 2;
  const top = (height - totalH) / 2;
  const inset = boxW * 0.135;
  const subText = (config.labelSubText ?? "ARCHIVE TAPE 03").toUpperCase();

  const traceRibbon = () => {
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left + boxW, top);
    ctx.lineTo(left + boxW, top + topH);
    ctx.lineTo(left + boxW - inset, top + topH);
    ctx.lineTo(left + boxW - inset, top + totalH);
    ctx.lineTo(left + inset, top + totalH);
    ctx.lineTo(left + inset, top + topH);
    ctx.lineTo(left, top + topH);
    ctx.closePath();
  };

  ctx.save();

  // Thick white vinyl outer cutline + drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(width * 0.022);
  ctx.shadowOffsetY = Math.round(height * 0.012);
  traceRibbon();
  ctx.fillStyle = "#F8F7F2";
  ctx.strokeStyle = "#F8F7F2";
  ctx.lineWidth = Math.max(12, boxW * 0.044);
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.fill();
  ctx.restore();

  // Rainbow foil gradient fill
  const foil = ctx.createLinearGradient(left, top, left + boxW, top + totalH);
  foil.addColorStop(0, "#94A3B8");
  foil.addColorStop(0.25, "#67E8F9");
  foil.addColorStop(0.5, "#FDE047");
  foil.addColorStop(0.75, "#F472B6");
  foil.addColorStop(1, "#CBD5E1");

  ctx.save();
  traceRibbon();
  ctx.fillStyle = foil;
  ctx.fill();
  ctx.clip();

  // Deterministic prism glitter flecks
  const fleckColors = ["#FFFFFF", "#67E8F9", "#FDE047", "#F472B6", "#86EFAC"];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 90; i++) {
    const fx = left + rand() * boxW;
    const fy = top + rand() * totalH;
    const fr = Math.max(1.2, (0.8 + rand() * 1.8) * (boxW / 320));
    ctx.fillStyle = fleckColors[i % fleckColors.length];
    ctx.globalAlpha = 0.45 + rand() * 0.48;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Three crisp horizontal prism bands across the lower tab
  const bandH = botH / 3;
  ctx.fillStyle = "rgba(14, 165, 233, 0.72)";
  ctx.fillRect(left + inset, top + topH, boxW - inset * 2, bandH);
  ctx.fillStyle = "rgba(236, 72, 153, 0.72)";
  ctx.fillRect(left + inset, top + topH + bandH, boxW - inset * 2, bandH);
  ctx.fillStyle = "rgba(245, 158, 11, 0.78)";
  ctx.fillRect(left + inset, top + topH + bandH * 2, boxW - inset * 2, bandH + 2);
  ctx.restore();

  // Heavy black ribbon border
  traceRibbon();
  ctx.strokeStyle = "#111214";
  ctx.lineWidth = Math.max(3, boxW * 0.013);
  ctx.lineJoin = "round";
  ctx.stroke();

  // Bold gold-with-black-shadow sub-caption inside lower tab
  if (subText.trim().length > 0) {
    const subSize = Math.max(12, Math.round(botH * 0.46));
    const subCx = left + boxW / 2;
    const subCy = top + topH + botH * 0.53;
    ctx.font = `900 ${subSize}px "Archivo Black", "Arial Black", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "#111214";
    ctx.lineWidth = Math.max(4, subSize * 0.24);
    ctx.strokeText(subText, subCx + 2, subCy + 2, boxW - inset * 2 - 20);
    ctx.fillStyle = "#111214";
    ctx.fillText(subText, subCx + 2, subCy + 2, boxW - inset * 2 - 20);

    ctx.strokeStyle = "#111214";
    ctx.lineWidth = Math.max(2, subSize * 0.1);
    ctx.strokeText(subText, subCx, subCy, boxW - inset * 2 - 20);
    ctx.fillStyle = "#FDE047";
    ctx.fillText(subText, subCx, subCy, boxW - inset * 2 - 20);
  }

  ctx.restore();
}

/**
 * Crisp off-white double-bordered street license plate (inspired by Hrld Vicada Di Na Ikaw).
 */
export function drawStreetPlateSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const cardW = Math.min(width * 0.84, height * 1.56);
  const cardH = cardW * 0.46;
  const padX = (width - cardW) / 2;
  const padY = (height - cardH) / 2;
  const outerR = Math.round(cardH * 0.075);
  const inset = Math.round(cardH * 0.065);
  const subText = (config.labelSubText ?? "SIDE A // CUT 01").toUpperCase();
  const paper = config.labelAccentColor && config.labelAccentColor !== "#DF2927"
    ? config.labelAccentColor
    : "#F3F2EC";

  ctx.save();

  // Soft peel drop shadow + outer paper plate
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
  ctx.shadowBlur = Math.round(width * 0.024);
  ctx.shadowOffsetY = Math.round(height * 0.013);
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, outerR);
  ctx.fillStyle = paper;
  ctx.fill();
  ctx.restore();

  // Subtle hairline outer edge
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, outerR);
  ctx.strokeStyle = "rgba(11, 12, 14, 0.35)";
  ctx.lineWidth = Math.max(1.2, cardW * 0.003);
  ctx.stroke();

  // Thick black inner keyline border
  drawRoundedRectPath(
    ctx,
    padX + inset,
    padY + inset,
    cardW - inset * 2,
    cardH - inset * 2,
    Math.max(4, outerR * 0.72)
  );
  ctx.strokeStyle = "#111214";
  ctx.lineWidth = Math.max(3, cardW * 0.011);
  ctx.stroke();

  // Wide-tracked mono sub-caption at bottom
  if (subText.trim().length > 0) {
    const tracked = subText.split("").join(" ");
    ctx.fillStyle = "#111214";
    ctx.font = `700 ${Math.max(11, Math.round(cardH * 0.092))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tracked, padX + cardW / 2, padY + cardH * 0.8, cardW * 0.82);
  }

  ctx.restore();
}

/**
 * Scalloped pink cloud silhouette with glossy white puff bank (inspired by Hrld Vicada Clouds).
 */
export function drawCloudPuffSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
) {
  const bw = Math.min(width * 0.86, height * 1.48);
  const bh = bw * (172 / 320);
  const ox = (width - bw) / 2;
  const oy = (height - bh) / 2;
  const sx = bw / 320;
  const sy = bh / 172;
  const fill = config.labelAccentColor || "#F3A2C6";
  const subText = (config.labelSubText ?? "DREAMIN IN THE CLOUDS").toUpperCase();

  const traceCloud = (scale = 1) => {
    const px = (x: number) => ox + (160 + (x - 160) * scale) * sx;
    const py = (y: number) => oy + (86 + (y - 86) * scale) * sy;
    ctx.beginPath();
    ctx.moveTo(px(26), py(74));
    ctx.bezierCurveTo(px(12), py(48), px(32), py(18), px(62), py(26));
    ctx.bezierCurveTo(px(78), py(6), px(118), py(8), px(132), py(26));
    ctx.bezierCurveTo(px(150), py(10), px(194), py(12), px(208), py(28));
    ctx.bezierCurveTo(px(228), py(16), px(266), py(26), px(270), py(52));
    ctx.bezierCurveTo(px(300), py(52), px(316), py(84), px(294), py(108));
    ctx.bezierCurveTo(px(302), py(136), px(276), py(154), px(244), py(148));
    ctx.bezierCurveTo(px(232), py(164), px(202), py(165), px(186), py(156));
    ctx.bezierCurveTo(px(172), py(165), px(144), py(165), px(130), py(156));
    ctx.bezierCurveTo(px(110), py(165), px(82), py(164), px(68), py(148));
    ctx.bezierCurveTo(px(38), py(154), px(16), py(136), px(20), py(108));
    ctx.bezierCurveTo(px(6), py(96), px(8), py(78), px(26), py(74));
    ctx.closePath();
  };

  ctx.save();

  // Outer blush rim + drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
  ctx.shadowBlur = Math.round(width * 0.022);
  ctx.shadowOffsetY = Math.round(height * 0.012);
  traceCloud(1);
  ctx.fillStyle = "#FCE7F3";
  ctx.fill();
  ctx.restore();

  traceCloud(1);
  ctx.strokeStyle = "#141413";
  ctx.lineWidth = Math.max(2, bw * 0.009);
  ctx.lineJoin = "round";
  ctx.stroke();

  // Inner pink cloud body
  traceCloud(0.95);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "#141413";
  ctx.lineWidth = Math.max(1.8, bw * 0.007);
  ctx.stroke();

  // Glossy puff-cloud bubbles along lower horizon
  const puffs: [number, number, number][] = [
    [46, 100, 20],
    [81, 95, 16],
    [104, 108, 14],
    [126, 94, 21],
    [164, 101, 18],
    [195, 106, 15],
    [226, 97, 21],
    [258, 103, 16],
    [278, 92, 13],
  ];
  for (const [cx0, cy0, cr] of puffs) {
    const px = ox + cx0 * sx;
    const py = oy + cy0 * sy;
    const pr = cr * sx;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = "#E5E7EB";
    ctx.fill();
    ctx.strokeStyle = "#141413";
    ctx.lineWidth = Math.max(1.6, bw * 0.0065);
    ctx.stroke();

    // Soft glossy highlight bubble
    ctx.beginPath();
    ctx.ellipse(
      px - pr * 0.28,
      py - pr * 0.28,
      pr * 0.32,
      pr * 0.18,
      -0.35,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fill();
  }

  // Micro-caption cleanly nested in the lower pink pocket below puff bank
  if (subText.trim().length > 0) {
    ctx.fillStyle = "#141413";
    ctx.font = `800 ${Math.max(9, Math.round(bh * 0.056))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(subText, ox + bw * 0.5, oy + bh * 0.805, bw * 0.62);
  }

  ctx.restore();
}

/**
 * Draws any card/badge substrate and returns the exact safe bounding box
 * where live typography + ornaments should be auto-fitted.
 */
export function drawCardSubstrate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: StickerConfig
): { x: number; y: number; w: number; h: number } {
  if (config.substrate === "label228") {
    drawLabel228Substrate(ctx, width, height, config);
    return {
      x: width * 0.14,
      y: height * 0.34,
      w: width * 0.72,
      h: height * 0.46,
    };
  }
  if (config.substrate === "eggshell") {
    drawEggshellSubstrate(ctx, width, height, config);
    return {
      x: width * 0.14,
      y: height * 0.36,
      w: width * 0.72,
      h: height * 0.44,
    };
  }
  if (config.substrate === "patch-orbit") {
    drawPatchOrbitSubstrate(ctx, width, height, config);
    const r = Math.min(width, height) * 0.415;
    return {
      x: width * 0.5 - r * 0.84,
      y: height * 0.5 - r * 0.28,
      w: r * 1.68,
      h: r * 0.56,
    };
  }
  if (config.substrate === "corp-oval") {
    drawCorpOvalSubstrate(ctx, width, height, config);
    const rx = Math.min(width * 0.43, height * 0.56);
    const ry = rx * 0.72;
    return {
      x: width * 0.5 - rx * 0.53,
      y: height * 0.5 - ry * 0.125,
      w: rx * 1.06,
      h: ry * 0.25,
    };
  }
  if (config.substrate === "demo-cd") {
    drawDemoCdSubstrate(ctx, width, height, config);
    const r = Math.min(width, height) * 0.42;
    return {
      x: width * 0.5 - r * 0.72,
      y: height * 0.5 - r * 0.78,
      w: r * 1.44,
      h: r * 0.38,
    };
  }
  if (config.substrate === "prism-plate") {
    drawPrismPlateSubstrate(ctx, width, height, config);
    const boxW = Math.min(width * 0.84, height * 1.56);
    const topH = boxW * 0.235;
    const totalH = topH + boxW * 0.145;
    const left = (width - boxW) / 2;
    const top = (height - totalH) / 2;
    return {
      x: left + boxW * 0.06,
      y: top + topH * 0.14,
      w: boxW * 0.88,
      h: topH * 0.72,
    };
  }
  if (config.substrate === "street-plate") {
    drawStreetPlateSubstrate(ctx, width, height, config);
    const cardW = Math.min(width * 0.84, height * 1.56);
    const cardH = cardW * 0.46;
    const padX = (width - cardW) / 2;
    const padY = (height - cardH) / 2;
    return {
      x: padX + cardW * 0.08,
      y: padY + cardH * 0.14,
      w: cardW * 0.84,
      h: cardH * 0.5,
    };
  }
  // cloud-puff
  drawCloudPuffSubstrate(ctx, width, height, config);
  const bw = Math.min(width * 0.86, height * 1.48);
  const bh = bw * (172 / 320);
  const ox = (width - bw) / 2;
  const oy = (height - bh) / 2;
  return {
    x: ox + bw * 0.175,
    y: oy + bh * 0.18,
    w: bw * 0.63,
    h: bh * 0.30,
  };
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
