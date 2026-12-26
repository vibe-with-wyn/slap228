import type { SavedSlap, StickerConfig } from "@/presets/types";
import { findOpaqueBounds, releaseLargeTextCache } from "@/engine/typographyPass";
import { releaseLargePooledCanvases } from "@/engine/substrates";
import { sharedStickerEngine } from "@/engine/webglPipeline";
import { preloadStampsForConfig } from "@/engine/stampRegistry";
import { loadFontsForConfig } from "@/lib/fontLoader";

export type ExportProgressCallback = (percent: number, stage: string) => void;

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => window.setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function slugifyTag(text: string, fallback = "untagged"): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  return cleaned || fallback;
}

export function buildSlapFilename(
  rawName: string,
  cutTag: string,
  ext: string,
  fallback = "untagged"
): string {
  const slug = slugifyTag(rawName, fallback);
  const tag = slugifyTag(cutTag, "press");
  return `slap228-${slug}-${tag}.${ext}`;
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
  lightY = 0.25,
  onProgress?: ExportProgressCallback
) {
  onProgress?.(14, "Grabbing your fonts and art...");
  await ensureExportAssets(config);
  await yieldFrame();

  onProgress?.(46, "Pressing 300 DPI vinyl...");
  await yieldFrame();
  const canvas = renderHighResCanvas(config, 2000, 1340, lightX, lightY);

  onProgress?.(80, "Baking a clean PNG...");
  await yieldFrame();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  canvas.width = 1;
  canvas.height = 1;
  if (!blob) throw new Error("PNG export failed");

  onProgress?.(100, "PNG bagged.");
  triggerDownload(
    blob,
    buildSlapFilename(config.text, "fresh-cut-300dpi", "png")
  );
}

/**
 * Copies a crisp transparent PNG to the system clipboard.
 * Calls navigator.clipboard.write SYNCHRONOUSLY inside the user's click gesture
 * using a Promise<Blob> inside ClipboardItem so Chrome, Brave, Edge, and Safari
 * never reject with NotAllowedError after async rendering/encoding.
 */
export async function copyPngToClipboard(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25,
  onProgress?: ExportProgressCallback
): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }

  const buildPngBlob = async (): Promise<Blob> => {
    onProgress?.(16, "Grabbing your fonts and art...");
    await ensureExportAssets(config);
    await yieldFrame();

    onProgress?.(50, "Cutting a fresh PNG for your clipboard...");
    await yieldFrame();
    const canvas = renderHighResCanvas(config, 1500, 1000, lightX, lightY);

    onProgress?.(82, "Baking a clean PNG...");
    await yieldFrame();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    canvas.width = 1;
    canvas.height = 1;
    if (!blob) throw new Error("PNG clipboard encode failed");

    onProgress?.(100, "In your clipboard.");
    return blob;
  };

  try {
    const item = new ClipboardItem({ "image/png": buildPngBlob() });
    await navigator.clipboard.write([item]);
    return true;
  } catch (err) {
    if (err instanceof TypeError) {
      const blob = await buildPngBlob();
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      return true;
    }
    throw err;
  }
}

export async function exportChatStickerWebP(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25,
  onProgress?: ExportProgressCallback
) {
  onProgress?.(15, "Grabbing your fonts and art...");
  await ensureExportAssets(config);
  await yieldFrame();

  onProgress?.(48, "Sizing your 512px chat slap...");
  await yieldFrame();
  const trimmed = renderHighResCanvas(config, 1200, 820, lightX, lightY);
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
  trimmed.width = 1;
  trimmed.height = 1;

  onProgress?.(82, "Squishing into crisp WebP...");
  await yieldFrame();
  const blob = await new Promise<Blob | null>((resolve) =>
    square.toBlob(resolve, "image/webp", 0.92)
  );
  square.width = 1;
  square.height = 1;
  if (!blob) throw new Error("WebP export failed");

  onProgress?.(100, "WebP packed.");
  triggerDownload(
    blob,
    buildSlapFilename(config.text, "chat-slap-512", "webp")
  );
}

export async function exportCutReadySvg(
  config: StickerConfig,
  lightX = 0.22,
  lightY = 0.25,
  onProgress?: ExportProgressCallback
) {
  onProgress?.(15, "Grabbing your fonts and art...");
  await ensureExportAssets(config);
  await yieldFrame();

  onProgress?.(50, "Drawing the clean cutline...");
  await yieldFrame();
  const trimmed = renderHighResCanvas(config, 1650, 1100, lightX, lightY);

  onProgress?.(82, "Wrapping it up in SVG...");
  await yieldFrame();
  const pngDataUrl = trimmed.toDataURL("image/png");
  const w = trimmed.width;
  const h = trimmed.height;
  trimmed.width = 1;
  trimmed.height = 1;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <title>Slap228 Sticker: ${config.text.replace(/[<>&"]/g, "")}</title>
  <image href="${pngDataUrl}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />
</svg>`;

  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  onProgress?.(100, "SVG bagged.");
  triggerDownload(blob, buildSlapFilename(config.text, "plotter-cut", "svg"));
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
  const result = webp.startsWith("data:image/webp")
    ? webp
    : trimmed.toDataURL("image/png");
  if (trimmed !== canvas) {
    canvas.width = 1;
    canvas.height = 1;
  }
  trimmed.width = 1;
  trimmed.height = 1;
  return result;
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
  c.width = 1;
  c.height = 1;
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
  opts: PrintSheetOptions,
  onProgress?: ExportProgressCallback
) {
  if (slaps.length === 0) throw new Error("Add at least one slap to the tray");

  onProgress?.(8, "Warming up the PDF press...");
  await yieldFrame();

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

  // Only render the unique slaps that actually appear on this sheet
  const neededSlaps = slaps.slice(0, Math.min(slaps.length, totalSlots));
  const embeddedMap = new Map<
    string,
    Awaited<ReturnType<typeof pdf.embedPng>>
  >();

  // 300 DPI cell target: 1200x820 is crisp for 3.5-inch sheet slots and 4x faster per slap
  const slapRenderW = opts.paper === "label228" ? 1500 : 1200;
  const slapRenderH = opts.paper === "label228" ? 1000 : 820;

  for (let idx = 0; idx < neededSlaps.length; idx++) {
    const s = neededSlaps[idx];
    const pct = 15 + Math.round(((idx + 0.3) / neededSlaps.length) * 65);
    onProgress?.(
      pct,
      `Inking slap ${idx + 1} of ${neededSlaps.length}...`
    );
    await yieldFrame();

    let bytes: Uint8Array;
    if (s.config && s.presetId !== "diecut-tool") {
      await ensureExportAssets(s.config);
      const hiRes = renderHighResCanvas(s.config, slapRenderW, slapRenderH);
      const blob = await new Promise<Blob | null>((r) =>
        hiRes.toBlob(r, "image/png")
      );
      hiRes.width = 1;
      hiRes.height = 1;
      if (!blob) throw new Error("High-res render failed");
      bytes = new Uint8Array(await blob.arrayBuffer());
    } else {
      bytes = await dataUrlToPngBytes(s.dataUrl);
    }
    const img = await pdf.embedPng(bytes);
    embeddedMap.set(s.id, img);
  }

  onProgress?.(86, `Lining up the ${opts.paper.toUpperCase()} grid...`);
  await yieldFrame();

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

  onProgress?.(95, "Binding the PDF...");
  await yieldFrame();

  const pdfBytes = await pdf.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], {
    type: "application/pdf",
  });

  onProgress?.(100, "Sheet bagged.");
  const sheetSpec =
    opts.paper === "label228"
      ? "label228"
      : `${opts.paper}-${cols}x${rows}`;
  triggerDownload(blob, buildSlapFilename("print-run", sheetSpec, "pdf"));
}
