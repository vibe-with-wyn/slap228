import type { StickerConfig } from "@/presets/types";

/**
 * Generates a butter-smooth rounded vinyl die-cut contour around any
 * arbitrary alpha silhouette (eliminating spiky CSS/Canvas miter artifacts).
 */
export function buildSmoothContourCanvas(
  sourceCanvas: HTMLCanvasElement,
  radius: number,
  fillColor: string
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  // Step 1: Radial dilation onto a work canvas
  const dilated = document.createElement("canvas");
  dilated.width = w;
  dilated.height = h;
  const dCtx = dilated.getContext("2d")!;

  if (radius <= 0) return dilated;

  // Multi-ring radial stamping guarantees solid fill with zero interior gaps
  const rings = Math.max(2, Math.ceil(radius / 10));
  for (let ring = 1; ring <= rings; ring++) {
    const r = (radius * ring) / rings;
    const steps = Math.max(16, Math.min(48, Math.ceil(r * 1.9)));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      dCtx.drawImage(
        sourceCanvas,
        Math.cos(angle) * r,
        Math.sin(angle) * r
      );
    }
  }
  dCtx.drawImage(sourceCanvas, 0, 0);

  // Step 2: Slight blur + crisp alpha threshold for vinyl-plotter curve smoothness
  const smooth = document.createElement("canvas");
  smooth.width = w;
  smooth.height = h;
  const sCtx = smooth.getContext("2d")!;
  sCtx.filter = "blur(2.5px)";
  sCtx.drawImage(dilated, 0, 0);
  sCtx.filter = "none";

  const imgData = sCtx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Parse hex fill color
  const rgb = hexToRgb(fillColor);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a > 75) {
      // Smooth anti-aliased edge ramp between 75 and 130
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

  return smooth;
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
  const topTitle = (config.labelTopText || "PRIORITY SLAP 228").toUpperCase();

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
  ctx.font = `900 ${Math.round(headerH * 0.39)}px "Archivo", "Arial Black", sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    topTitle,
    innerX + innerW * 0.032,
    innerY + headerH * 0.44,
    innerW * 0.58
  );

  // Right postal form code
  ctx.font = `600 ${Math.round(headerH * 0.19)}px "IBM Plex Mono", monospace`;
  ctx.textAlign = "right";
  ctx.fillText(
    "LABEL 228",
    innerX + innerW * 0.968,
    innerY + headerH * 0.44,
    innerW * 0.34
  );

  // Crisp inner postal frame border
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(3, Math.round(cardW * 0.005));
  ctx.strokeRect(innerX, innerY, innerW, innerH);

  // Clean blank TO / FROM ruling lines in upper-left of writing zone
  const writeTop = innerY + headerH + innerH * 0.04;
  ctx.fillStyle = "rgba(17, 17, 19, 0.42)";
  ctx.font = `600 ${Math.max(11, Math.round(cardH * 0.022))}px "IBM Plex Mono", monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("FROM:", innerX + innerW * 0.035, writeTop);
  ctx.fillText("TO:", innerX + innerW * 0.035, writeTop + cardH * 0.036);

  // Faint horizontal ruling lines
  ctx.strokeStyle = "rgba(17, 17, 19, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX + innerW * 0.12, writeTop + cardH * 0.026);
  ctx.lineTo(innerX + innerW * 0.44, writeTop + cardH * 0.026);
  ctx.moveTo(innerX + innerW * 0.09, writeTop + cardH * 0.062);
  ctx.lineTo(innerX + innerW * 0.44, writeTop + cardH * 0.062);
  ctx.stroke();

  // Bottom thermal footer bar
  const footerY = innerY + innerH - Math.round(innerH * 0.085);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY);
  ctx.lineTo(innerX + innerW, footerY);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = `700 ${Math.max(10, Math.round(cardH * 0.02))}px "IBM Plex Mono", monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("PRIORITY LABEL 228", innerX + innerW * 0.03, footerY + innerH * 0.044);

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
  const topTitle = (config.labelTopText || "HELLO MY NAME IS").toUpperCase();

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

  // Large "HELLO" + "my name is" header text
  const headerH = Math.round(cardH * 0.27);
  ctx.fillStyle = "#FAF8F3";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const words = topTitle.split(" ");
  const topWord = words[0] || "HELLO";
  const subWords = words.slice(1).join(" ") || "MY NAME IS";

  ctx.font = `900 ${Math.round(headerH * 0.54)}px "Archivo", "Arial Black", sans-serif`;
  ctx.fillText(topWord, padX + cardW / 2, padY + headerH * 0.42);

  ctx.font = `700 ${Math.round(headerH * 0.22)}px "Archivo", sans-serif`;
  ctx.fillText(subWords, padX + cardW / 2, padY + headerH * 0.8);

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
