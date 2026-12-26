import type { SavedSlap, StickerConfig } from "@/presets/types";
import { findOpaqueBounds, releaseLargeTextCache } from "@/engine/typographyPass";
import { releaseLargePooledCanvases } from "@/engine/substrates";
import { sharedStickerEngine } from "@/engine/webglPipeline";
import { preloadStampsForConfig } from "@/engine/stampRegistry";
import { loadFontsForConfig } from "@/lib/fontLoader";

function slugifyFilename(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "slap228"
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Trims empty transparent padding around a rendered sticker canvas
 * while keeping a crisp margin so exports frame tightly.
 */
function trimTransparentCanvas(
  source: HTMLCanvasElement,
  marginPx = 28
): HTMLCanvasElement {
  const bounds = findOpaqueBounds(source, 1);
  if (!bounds) return source;

  const w = source.width;
  const h = source.height;
  const cropX = Math.max(0, bounds.x - marginPx);
  const cropY = Math.max(0, bounds.y - marginPx);
  const cropW = Math.min(w - cropX, bounds.w + marginPx * 2);
  const cropH = Math.min(h - cropY, bounds.h + marginPx * 2);

  const out = document.createElement("canvas");
  out.width = Math.max(1, cropW);
  out.height = Math.max(1, cropH);
  out
    .getContext("2d")!
    .drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return out;
}

export function renderHighResCanvas(
  config: StickerConfig,
  width = 2100,
  height = 1400,
  lightX = 0.22,
  lightY = 0.25
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  let trimmed: HTMLCanvasElement = canvas;
  try {
    sharedStickerEngine.renderToCanvas(
      canvas,
      config,
      width,
      height,
      lightX,
      lightY
    );
    trimmed = trimTransparentCanvas(canvas, 36);
    return trimmed;
  } finally {
    if (trimmed !== canvas) {
      canvas.width = 1;
      canvas.height = 1;
    }
    releaseLargePooledCanvases();
    releaseLargeTextCache();
    sharedStickerEngine.releaseOversizedBuffer();
  }
}

async function ensureExportAssets(config: StickerConfig) {
  await Promise.all([
    loadFontsForConfig(config),
    preloadStampsForConfig(config),
  ]);
}

export async function exportPng300Dpi(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25
) {
  await ensureExportAssets(config);
  const canvas = renderHighResCanvas(config, 2200, 1460, lightX, lightY);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("PNG export failed");
  triggerDownload(blob, `slap228-${slugifyFilename(config.text)}-300dpi.png`);
}

export async function copyPngToClipboard(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25
): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }
  await ensureExportAssets(config);
  const canvas = renderHighResCanvas(config, 1600, 1080, lightX, lightY);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) return false;
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  return true;
}

export async function exportChatStickerWebP(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25
) {
  await ensureExportAssets(config);
  const trimmed = renderHighResCanvas(config, 1400, 960, lightX, lightY);
  const square = document.createElement("canvas");
  square.width = 512;
  square.height = 512;
  const ctx = square.getContext("2d")!;

  const pad = 20;
  const scale = Math.min(
    (512 - pad * 2) / trimmed.width,
    (512 - pad * 2) / trimmed.height
  );
  const dw = trimmed.width * scale;
  const dh = trimmed.height * scale;
  ctx.drawImage(trimmed, (512 - dw) / 2, (512 - dh) / 2, dw, dh);

  const blob = await new Promise<Blob | null>((resolve) =>
    square.toBlob(resolve, "image/webp", 0.92)
  );
  if (!blob) throw new Error("WebP export failed");
  triggerDownload(blob, `slap228-${slugifyFilename(config.text)}-512px.webp`);
}

export async function exportCutReadySvg(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25
) {
  await ensureExportAssets(config);
  const trimmed = renderHighResCanvas(config, 1800, 1200, lightX, lightY);
  const pngDataUrl = trimmed.toDataURL("image/png");
  const w = trimmed.width;
  const h = trimmed.height;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <title>Slap228 Sticker: ${config.text.replace(/[<>&"]/g, "")}</title>
  <image href="${pngDataUrl}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />
</svg>`;

  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  triggerDownload(blob, `slap228-${slugifyFilename(config.text)}.svg`);
}

/**
 * Generates a compact WebP preview thumbnail (~15-25 KB) for fast localStorage
 * tray persistence. Print Sheet PDF exports re-render typography slaps at high-res PNG.
 */
export function renderThumbnailDataUrl(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25
): string {
  const canvas = document.createElement("canvas");
  sharedStickerEngine.renderToCanvas(canvas, config, 560, 380, lightX, lightY, {
    fastPreview: true,
  });
  const trimmed = trimTransparentCanvas(canvas, 16);
  const webp = trimmed.toDataURL("image/webp", 0.88);
  return webp.startsWith("data:image/webp")
    ? webp
    : trimmed.toDataURL("image/png");
}

async function dataUrlToPngBytes(dataUrl: string): Promise<Uint8Array> {
  if (dataUrl.startsWith("data:image/png")) {
    const res = await fetch(dataUrl);
    return new Uint8Array(await res.arrayBuffer());
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Image decode failed"));
    el.src = dataUrl;
  });
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext("2d")!.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("PNG conversion failed");
  return new Uint8Array(await blob.arrayBuffer());
}

export type SheetPaperFormat = "a4" | "letter" | "label228";

export interface PrintSheetOptions {
  paper: SheetPaperFormat;
  columns: number;
  rows: number;
  showCutGuides: boolean;
}

const PAPER_POINTS: Record<SheetPaperFormat, [number, number]> = {
  a4: [595.28, 841.89], // 210 x 297 mm
  letter: [612, 792], // 8.5 x 11 in
  label228: [432, 288], // 6 x 4 in landscape postal label
};

export async function exportPrintSheetPdf(
  slaps: SavedSlap[],
  opts: PrintSheetOptions
) {
  if (slaps.length === 0) throw new Error("Add at least one slap to the tray");

  // Lazy-load pdf-lib (~416 KB raw) ONLY when the user actually exports a PDF
  const { PDFDocument, rgb } = await import("pdf-lib");

  const pdf = await PDFDocument.create();
  const [pageW, pageH] = PAPER_POINTS[opts.paper];
  const page = pdf.addPage([pageW, pageH]);

  const margin = opts.paper === "label228" ? 14 : 32;
  const cols = opts.paper === "label228" ? 1 : Math.max(1, opts.columns);
  const rows = opts.paper === "label228" ? 1 : Math.max(1, opts.rows);
  const gap = opts.paper === "label228" ? 0 : 16;

  const usableW = pageW - margin * 2 - gap * (cols - 1);
  const usableH = pageH - margin * 2 - gap * (rows - 1);
  const cellW = usableW / cols;
  const cellH = usableH / rows;

  const totalSlots = cols * rows;

  // Cache embedded images by slap id; re-render typography slaps at full high-res PNG
  const embeddedMap = new Map<string, Awaited<ReturnType<typeof pdf.embedPng>>>();
  for (const s of slaps) {
    let bytes: Uint8Array;
    if (s.config && s.presetId !== "diecut-tool") {
      await loadFontsForConfig(s.config);
      const hiRes = renderHighResCanvas(s.config, 1600, 1080);
      const blob = await new Promise<Blob | null>((r) =>
        hiRes.toBlob(r, "image/png")
      );
      if (!blob) throw new Error("High-res render failed");
      bytes = new Uint8Array(await blob.arrayBuffer());
    } else {
      bytes = await dataUrlToPngBytes(s.dataUrl);
    }
    const img = await pdf.embedPng(bytes);
    embeddedMap.set(s.id, img);
  }

  for (let i = 0; i < totalSlots; i++) {
    const slap = slaps[i % slaps.length];
    const img = embeddedMap.get(slap.id);
    if (!img) continue;

    const col = i % cols;
    const row = Math.floor(i / cols);
    const cellX = margin + col * (cellW + gap);
    const cellY = pageH - margin - (row + 1) * cellH - row * gap;

    const imgScale = Math.min(
      (cellW - 8) / img.width,
      (cellH - 8) / img.height
    );
    const dw = img.width * imgScale;
    const dh = img.height * imgScale;

    page.drawImage(img, {
      x: cellX + (cellW - dw) / 2,
      y: cellY + (cellH - dh) / 2,
      width: dw,
      height: dh,
    });

    if (opts.showCutGuides && opts.paper !== "label228") {
      page.drawRectangle({
        x: cellX,
        y: cellY,
        width: cellW,
        height: cellH,
        borderColor: rgb(0.75, 0.74, 0.7),
        borderWidth: 0.6,
        borderDashArray: [4, 4],
      });
    }
  }

  const pdfBytes = await pdf.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], {
    type: "application/pdf",
  });
  triggerDownload(blob, `slap228-sheet-${opts.paper}.pdf`);
}
