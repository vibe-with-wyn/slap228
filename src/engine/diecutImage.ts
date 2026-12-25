import type { GritType, StickerConfig, SubstrateType } from "@/presets/types";
import {
  buildSmoothContourCanvas,
  drawEggshellSubstrate,
  drawLabel228Substrate,
} from "./substrates";
import { findOpaqueBounds } from "./typographyPass";
import { sharedStickerEngine } from "./webglPipeline";

export interface DieCutImageOptions {
  substrate: SubstrateType;
  dieCutColor: string;
  dieCutWidth: number;
  labelAccentColor: string;
  labelTopText: string;
  grit: GritType;
  gritIntensity: number;
  paddingScale: number;
}

export function renderDieCutImageToCanvas(
  target: HTMLCanvasElement,
  img: HTMLImageElement,
  opts: DieCutImageOptions,
  width: number,
  height: number,
  lightX = 0.2,
  lightY = 0.25
) {
  const workW = Math.round(width * 1.45);
  const workH = Math.round(height * 1.45);

  const workArt = document.createElement("canvas");
  workArt.width = workW;
  workArt.height = workH;
  const artCtx = workArt.getContext("2d")!;

  const isCard = opts.substrate === "label228" || opts.substrate === "eggshell";
  const maxW = width * (isCard ? 0.68 : opts.paddingScale);
  const maxH = height * (isCard ? 0.44 : opts.paddingScale);
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  artCtx.drawImage(
    img,
    (workW - drawW) / 2,
    (workH - drawH) / 2,
    drawW,
    drawH
  );

  const compositeCanvas = document.createElement("canvas");
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const compCtx = compositeCanvas.getContext("2d")!;

  const subMaskCanvas = document.createElement("canvas");
  subMaskCanvas.width = width;
  subMaskCanvas.height = height;
  const subCtx = subMaskCanvas.getContext("2d")!;

  const emptyFaceCanvas = document.createElement("canvas");
  emptyFaceCanvas.width = width;
  emptyFaceCanvas.height = height;

  const stubConfig: StickerConfig = {
    presetId: "diecut-tool",
    text: "",
    fontFamily: "Geist",
    fontWeight: 700,
    uppercase: true,
    letterSpacing: 0,
    lineHeight: 1,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    rotation: 0,
    warp: "none",
    warpStrength: 0,
    material: "solid",
    fillColor: "#111113",
    fillColor2: "#111113",
    fillColor3: "#111113",
    outlineColor: "#111113",
    outlineWidth: 0,
    innerHighlight: false,
    extrudeDepth: 0,
    extrudeAngle: 135,
    extrudeColor: "#111113",
    substrate: opts.substrate,
    dieCutColor: opts.dieCutColor,
    dieCutWidth: opts.dieCutWidth,
    labelAccentColor: opts.labelAccentColor,
    labelTopText: opts.labelTopText,
    ornament: "none",
    ornamentColor: "#111113",
    grit: opts.grit,
    gritIntensity: opts.gritIntensity,
    chromeGloss: 30,
  };

  const diePx = Math.round(opts.dieCutWidth * (width / 1000));

  if (opts.substrate === "label228" || opts.substrate === "eggshell") {
    if (opts.substrate === "label228") {
      drawLabel228Substrate(compCtx, width, height, stubConfig);
    } else {
      drawEggshellSubstrate(compCtx, width, height, stubConfig);
    }
    subCtx.drawImage(compositeCanvas, 0, 0);

    const bounds = findOpaqueBounds(workArt, 2);
    if (bounds) {
      const bx = width * 0.14;
      const by = height * (opts.substrate === "label228" ? 0.34 : 0.36);
      const bw = width * 0.72;
      const bh = height * (opts.substrate === "label228" ? 0.46 : 0.44);
      const fit = Math.min(bw / bounds.w, bh / bounds.h);
      const fw = bounds.w * fit;
      const fh = bounds.h * fit;
      compCtx.drawImage(
        workArt,
        bounds.x,
        bounds.y,
        bounds.w,
        bounds.h,
        bx + (bw - fw) / 2,
        by + (bh - fh) / 2,
        fw,
        fh
      );
    }
  } else {
    const workComp = document.createElement("canvas");
    workComp.width = workW;
    workComp.height = workH;
    const wCompCtx = workComp.getContext("2d")!;

    const workSub = document.createElement("canvas");
    workSub.width = workW;
    workSub.height = workH;
    const wSubCtx = workSub.getContext("2d")!;

    if (opts.substrate === "diecut" || opts.substrate === "holo") {
      const contour = buildSmoothContourCanvas(
        workArt,
        Math.max(8, diePx),
        opts.dieCutColor
      );
      wCompCtx.save();
      wCompCtx.shadowColor = "rgba(0, 0, 0, 0.3)";
      wCompCtx.shadowBlur = Math.round(width * 0.02);
      wCompCtx.shadowOffsetY = Math.round(height * 0.012);
      wCompCtx.drawImage(contour, 0, 0);
      wCompCtx.restore();

      wSubCtx.drawImage(contour, 0, 0);
      wCompCtx.drawImage(workArt, 0, 0);
    } else {
      wCompCtx.drawImage(workArt, 0, 0);
      wSubCtx.drawImage(workArt, 0, 0);
    }

    const fullBounds = findOpaqueBounds(workComp, 2);
    if (fullBounds) {
      const mx = width * 0.06;
      const my = height * 0.06;
      const sw = width - mx * 2;
      const sh = height - my * 2;
      const fit = Math.min(1.15, sw / fullBounds.w, sh / fullBounds.h);
      const fw = fullBounds.w * fit;
      const fh = fullBounds.h * fit;
      const dx = mx + (sw - fw) / 2;
      const dy = my + (sh - fh) / 2;
      compCtx.drawImage(
        workComp,
        fullBounds.x,
        fullBounds.y,
        fullBounds.w,
        fullBounds.h,
        dx,
        dy,
        fw,
        fh
      );
      subCtx.drawImage(
        workSub,
        fullBounds.x,
        fullBounds.y,
        fullBounds.w,
        fullBounds.h,
        dx,
        dy,
        fw,
        fh
      );
    }
  }

  sharedStickerEngine.shadePassToCanvas(
    target,
    compositeCanvas,
    emptyFaceCanvas,
    subMaskCanvas,
    stubConfig,
    width,
    height,
    lightX,
    lightY
  );
}
