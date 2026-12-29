import type { ClipShapeType, InkEffectType } from "@/presets/types";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [253, 42, 176];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Traces a centered clip shape path inside (-w/2..w/2, -h/2..h/2).
 */
export function buildClipMaskPath(
  ctx: CanvasRenderingContext2D,
  shape: Exclude<ClipShapeType, "none">,
  w: number,
  h: number
) {
  const hw = w / 2;
  const hh = h / 2;
  ctx.beginPath();

  switch (shape) {
    case "circle": {
      const r = Math.min(hw, hh);
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case "oval": {
      ctx.ellipse(0, 0, hw, hh * 0.78, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case "rounded": {
      const r = Math.min(hw, hh) * 0.28;
      ctx.roundRect(-hw, -hh, w, h, r);
      break;
    }
    case "starburst": {
      const spikes = 16;
      const rad = Math.min(hw, hh);
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const mult = i % 2 === 0 ? 1.0 : 0.78;
        const px = Math.cos(a) * rad * mult;
        const py = Math.sin(a) * rad * mult;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case "jagged": {
      const pts = [
        [0.0, -1.0], [0.22, -0.7], [0.55, -0.92], [0.6, -0.54],
        [0.98, -0.54], [0.76, -0.14], [1.0, 0.2], [0.72, 0.44],
        [0.86, 0.86], [0.42, 0.68], [0.16, 0.98], [-0.08, 0.72],
        [-0.45, 0.94], [-0.54, 0.56], [-0.95, 0.62], [-0.74, 0.16],
        [-1.0, -0.18], [-0.66, -0.4], [-0.84, -0.82], [-0.36, -0.64],
      ];
      pts.forEach(([nx, ny], idx) => {
        if (idx === 0) ctx.moveTo(nx * hw, ny * hh);
        else ctx.lineTo(nx * hw, ny * hh);
      });
      ctx.closePath();
      break;
    }
  }
}

/**
 * Draws an image centered at (0, 0), optionally cover-cropped and clipped to a
 * sticker shape mask (circle, oval, rounded card, starburst, jagged boom).
 */
export function drawClippedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxW: number,
  boxH: number,
  clipShape?: ClipShapeType
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (!clipShape || clipShape === "none") {
    const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dw = ratio >= 1 ? boxW : boxH * ratio;
    const dh = ratio >= 1 ? boxW / ratio : boxH;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    return;
  }

  ctx.save();
  buildClipMaskPath(ctx, clipShape, boxW, boxH);
  ctx.clip();

  // Cover-fit image so the shape mask is completely filled with zero gaps
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = boxW / Math.max(1, boxH);
  let dw = boxW;
  let dh = boxH;
  if (imgRatio > boxRatio) {
    dh = boxH;
    dw = boxH * imgRatio;
  } else {
    dw = boxW;
    dh = boxW / imgRatio;
  }
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

/**
 * Applies a per-layer street ink filter (Xerox photocopier, screen-print Halftone,
 * or 2-color Duotone risograph) directly onto an offscreen RGBA canvas while
 * keeping transparent alpha cutouts completely intact.
 */
export function applyInkEffectToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  effect: InkEffectType | undefined,
  primaryHex = "#FD2AB0",
  inkHex = "#090809"
) {
  if (!effect || effect === "none") return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  if (effect === "xerox") {
    // High-contrast zine photocopier threshold with crisp deterministic paper grain
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = data[i + 3];
        if (a < 16) continue;
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        // Fast deterministic hash noise (-26..26) for gritty toner speckle
        const n = (((x * 374761393 + y * 668265263) ^ (x * y * 1274126177)) >>> 24) / 255;
        const v = luma + (n - 0.5) * 54;
        if (v < 126) {
          data[i] = 14;
          data[i + 1] = 13;
          data[i + 2] = 16;
        } else {
          data[i] = 247;
          data[i + 1] = 244;
          data[i + 2] = 236;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  if (effect === "duotone") {
    const [pr, pg, pb] = hexToRgb(primaryHex || "#FD2AB0");
    const [ir, ig, ib] = hexToRgb(inkHex || "#090809");
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue;
      const luma = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      // S-curve contrast punch
      const t = Math.max(0, Math.min(1, (luma - 0.14) / 0.72));
      if (t < 0.55) {
        const k = t / 0.55;
        data[i] = Math.round(ir + (pr - ir) * k);
        data[i + 1] = Math.round(ig + (pg - ig) * k);
        data[i + 2] = Math.round(ib + (pb - ib) * k);
      } else {
        const k = (t - 0.55) / 0.45;
        data[i] = Math.round(pr + (250 - pr) * k);
        data[i + 1] = Math.round(pg + (248 - pg) * k);
        data[i + 2] = Math.round(pb + (243 - pb) * k);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  if (effect === "halftone") {
    // Screen-print newsprint dots inside existing opaque silhouette
    const cell = Math.max(5, Math.round(Math.min(w, h) / 44));
    const [ir, ig, ib] = hexToRgb(inkHex || "#090809");
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const oCtx = out.getContext("2d")!;

    // Fill warm newsprint paper strictly inside original alpha silhouette
    const paperData = oCtx.createImageData(w, h);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a > 0) {
        paperData.data[i] = 248;
        paperData.data[i + 1] = 245;
        paperData.data[i + 2] = 238;
        paperData.data[i + 3] = a;
      }
    }
    oCtx.putImageData(paperData, 0, 0);

    // Stamp halftone ink dots clipped to the silhouette
    oCtx.save();
    oCtx.globalCompositeOperation = "source-atop";
    oCtx.fillStyle = `rgb(${ir}, ${ig}, ${ib})`;
    for (let cy = Math.floor(cell / 2); cy < h; cy += cell) {
      const rowOffset = (Math.floor(cy / cell) % 2) * (cell / 2);
      for (let cx = Math.floor(cell / 2) - cell; cx < w + cell; cx += cell) {
        const sx = Math.max(0, Math.min(w - 1, Math.round(cx + rowOffset)));
        const sy = Math.max(0, Math.min(h - 1, cy));
        const idx = (sy * w + sx) * 4;
        if (data[idx + 3] < 24) continue;
        const luma =
          (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) /
          255;
        const darkness = 1 - luma;
        if (darkness < 0.08) continue;
        const dotR = Math.min(cell * 0.62, Math.sqrt(darkness) * cell * 0.56);
        oCtx.beginPath();
        oCtx.arc(cx + rowOffset, cy, dotR, 0, Math.PI * 2);
        oCtx.fill();
      }
    }
    oCtx.restore();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(out, 0, 0);
    out.width = 1;
    out.height = 1;
  }
}

/**
 * 1-click client-side edge background remover for uploaded photos & logos.
 * Samples corner pixels to detect solid backdrop color (white, black, colored),
 * runs a fast typed-array BFS flood-fill from image edges, softens the 1px fringe,
 * and crops tightly to a transparent WebP/PNG data URL.
 */
export function removeSolidBackground(
  src: string,
  tolerance = 42
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Collect opaque corner samples to pick dominant backdrop color
        const corners = [
          [0, 0],
          [w - 1, 0],
          [0, h - 1],
          [w - 1, h - 1],
          [Math.floor(w / 2), 0],
          [Math.floor(w / 2), h - 1],
        ];
        let bgR = 255;
        let bgG = 255;
        let bgB = 255;
        let opaqueCorners = 0;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        for (const [cx, cy] of corners) {
          const i = (cy * w + cx) * 4;
          if (data[i + 3] > 200) {
            sumR += data[i];
            sumG += data[i + 1];
            sumB += data[i + 2];
            opaqueCorners++;
          }
        }
        if (opaqueCorners === 0) {
          // Image already has transparent corners
          resolve(src);
          return;
        }
        bgR = Math.round(sumR / opaqueCorners);
        bgG = Math.round(sumG / opaqueCorners);
        bgB = Math.round(sumB / opaqueCorners);

        const tolSq = tolerance * tolerance * 3;
        const softTolSq = (tolerance + 26) * (tolerance + 26) * 3;
        const visited = new Uint8Array(w * h);
        const bgMask = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const matchesBg = (idx: number, limitSq: number) => {
          const p = idx * 4;
          if (data[p + 3] < 24) return true;
          const dr = data[p] - bgR;
          const dg = data[p + 1] - bgG;
          const db = data[p + 2] - bgB;
          return dr * dr + dg * dg + db * db <= limitSq;
        };

        const enqueue = (x: number, y: number) => {
          const idx = y * w + x;
          if (visited[idx]) return;
          if (!matchesBg(idx, tolSq)) return;
          visited[idx] = 1;
          bgMask[idx] = 1;
          queue[tail++] = idx;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (head < tail) {
          const idx = queue[head++];
          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) enqueue(x - 1, y);
          if (x < w - 1) enqueue(x + 1, y);
          if (y > 0) enqueue(x, y - 1);
          if (y < h - 1) enqueue(x, y + 1);
        }

        // Clear background pixels & soften 1px anti-aliased edge
        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const p = idx * 4;
            if (bgMask[idx]) {
              data[p + 3] = 0;
              continue;
            }
            // Check if bordering background for clean feathering
            const nearBg =
              (x > 0 && bgMask[idx - 1]) ||
              (x < w - 1 && bgMask[idx + 1]) ||
              (y > 0 && bgMask[idx - w]) ||
              (y < h - 1 && bgMask[idx + w]);
            if (nearBg && matchesBg(idx, softTolSq)) {
              const dr = data[p] - bgR;
              const dg = data[p + 1] - bgG;
              const db = data[p + 2] - bgB;
              const distSq = dr * dr + dg * dg + db * db;
              const k = Math.max(
                0,
                Math.min(1, (distSq - tolSq) / Math.max(1, softTolSq - tolSq))
              );
              data[p + 3] = Math.round(data[p + 3] * k);
            }
            if (data[p + 3] > 10) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX < minX || maxY < minY) {
          resolve(src);
          return;
        }

        ctx.putImageData(imgData, 0, 0);

        // Trim tightly with a 6px breathing pad
        const pad = 6;
        const cw = maxX - minX + 1 + pad * 2;
        const ch = maxY - minY + 1 + pad * 2;
        const trimmed = document.createElement("canvas");
        trimmed.width = cw;
        trimmed.height = ch;
        trimmed
          .getContext("2d")!
          .drawImage(
            canvas,
            minX,
            minY,
            maxX - minX + 1,
            maxY - minY + 1,
            pad,
            pad,
            maxX - minX + 1,
            maxY - minY + 1
          );
        const resultUrl = trimmed.toDataURL("image/png");
        canvas.width = 1;
        canvas.height = 1;
        trimmed.width = 1;
        trimmed.height = 1;
        resolve(resultUrl);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = reject;
    img.src = src;
  });
}
