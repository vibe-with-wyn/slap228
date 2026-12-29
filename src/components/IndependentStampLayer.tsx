"use client";

import { memo, useEffect, useRef } from "react";
import type { StickerStamp } from "@/presets/types";
import {
  buildStampColorFilter,
  drawBuiltInStickerVector,
  getStampImageSrc,
  preloadUploadedStampImage,
} from "@/engine/stickerLibrary";
import {
  applyColorMapToCanvas,
  extractImageColorPalette,
  hasActiveColorMap,
} from "@/engine/colorRemap";
import { drawRawShape, getRawShapeBoxRatio } from "@/engine/rawShapes";
import { drawFreehandStroke } from "@/engine/freehandStroke";
import { drawStyledTextStamp } from "@/engine/styledTextStamp";
import { applyInkEffectToCanvas, drawClippedImage } from "@/engine/imagePrep";
import { loadStickerFont } from "@/lib/fontLoader";
import { WORLD_REF_H, WORLD_REF_W, type WorldBox } from "@/engine/typographyPass";

interface IndependentStampLayerProps {
  stamp: StickerStamp;
  isSelected: boolean;
  isMultiSelected?: boolean;
  suppressShadow?: boolean;
  zIndex: number;
  registerElement: (id: string, el: HTMLDivElement | null) => void;
  onSelect: (id: string, additive?: boolean) => void;
  onDoubleClickText: (id: string, clientX: number, clientY: number) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onStartDrag: (
    e: React.PointerEvent,
    mode: "move" | "scale" | "rotate" | "stretchX" | "stretchY",
    stamp: StickerStamp,
    box: WorldBox
  ) => void;
}

const VECTOR_BASE_PX = 220;
const VECTOR_CANVAS_PAD = 1.24;
const TEXT_BASE_SIZE = 220;
const FX_IMAGE_DIM = 360;

/**
 * Memoized visual renderer for any stamp needing local canvas drawing (vectors,
 * raw shapes, freehand strokes, full-power text layers, OR image cutouts with
 * custom tint/border/colorMap FX). Re-renders ONLY when its own appearance props
 * change — NEVER on drag/scale/rotate!
 */
const StampLocalCanvas = memo(function StampLocalCanvas({
  stamp,
  imageSrc,
}: {
  stamp: StickerStamp;
  imageSrc?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const {
    kind,
    text,
    label,
    fontFamily,
    outlineWidth,
    uppercase,
    letterSpacing,
    lineHeight,
    scaleX,
    scaleY,
    skewX,
    material,
    fillColor2,
    fillColor3,
    forcefieldColor,
    forcefieldWidth,
    extrudeDepth,
    extrudeAngle,
    extrudeColor,
    warp,
    warpStrength,
    innerHighlight,
    shapeType,
    shapeAspectX,
    shapeAspectY,
    fillMode,
    gradientAngle,
    cornerRadius,
    strokeWidth,
    strokeColor,
    brush,
    points,
    strokePaths,
    strokeSize,
    drips,
    seed,
    clipShape,
    inkEffect,
    color,
    accentColor,
    hue,
    saturation,
    brightness,
    contrast,
    tintColor,
    tintStrength,
    borderWidth,
    borderColor,
    colorMap,
    partColors,
  } = stamp;

  useEffect(() => {
    let cancelled = false;

    const paint = (loadedImg?: HTMLImageElement) => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const dpr = 2;

      if (kind === "text") {
        const cssW = Math.round(TEXT_BASE_SIZE * 2.8);
        const cssH = Math.round(TEXT_BASE_SIZE * 1.75);
        if (canvas.width !== cssW * dpr) canvas.width = cssW * dpr;
        if (canvas.height !== cssH * dpr) canvas.height = cssH * dpr;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, (cssW / 2) * dpr, (cssH / 2) * dpr);
        ctx.clearRect(-cssW / 2, -cssH / 2, cssW, cssH);
        drawStyledTextStamp(ctx, stamp, TEXT_BASE_SIZE);
        return;
      }

      if (kind === "shape") {
        const { ax, ay } = getRawShapeBoxRatio(stamp);
        const pad = 1.24;
        const cssW = Math.round(VECTOR_BASE_PX * ax * pad);
        const cssH = Math.round(VECTOR_BASE_PX * ay * pad);
        if (canvas.width !== cssW * dpr) canvas.width = cssW * dpr;
        if (canvas.height !== cssH * dpr) canvas.height = cssH * dpr;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, (cssW / 2) * dpr, (cssH / 2) * dpr);
        ctx.clearRect(-cssW / 2, -cssH / 2, cssW, cssH);
        drawRawShape(ctx, stamp, VECTOR_BASE_PX);
        return;
      }

      if (kind === "stroke") {
        const dim = Math.round(VECTOR_BASE_PX * 1.35);
        const pxDim = Math.round(dim * dpr);
        if (canvas.width !== pxDim) canvas.width = pxDim;
        if (canvas.height !== pxDim) canvas.height = pxDim;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, (dim / 2) * dpr, (dim / 2) * dpr);
        ctx.clearRect(-dim / 2, -dim / 2, dim, dim);
        drawFreehandStroke(ctx, stamp, VECTOR_BASE_PX);
        return;
      }

      const dim = imageSrc
        ? FX_IMAGE_DIM
        : Math.round(VECTOR_BASE_PX * VECTOR_CANVAS_PAD);
      const pxDim = Math.round(dim * dpr);
      if (canvas.width !== pxDim) canvas.width = pxDim;
      if (canvas.height !== pxDim) canvas.height = pxDim;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pxDim, pxDim);

      const borderPx = Math.max(0, (borderWidth ?? 0) * (pxDim / 280));
      const tintAmt = Math.max(0, Math.min(100, tintStrength ?? 0));
      const hasRemap = Boolean(imageSrc && loadedImg && hasActiveColorMap(colorMap));
      const hasInkFx = Boolean(inkEffect && inkEffect !== "none");
      const filterStr = buildStampColorFilter({
        hue,
        saturation,
        brightness,
        contrast,
      });

      const srcBuf = document.createElement("canvas");
      srcBuf.width = pxDim;
      srcBuf.height = pxDim;
      const sCtx = srcBuf.getContext("2d", {
        willReadFrequently: hasRemap || hasInkFx,
      })!;
      sCtx.translate(pxDim / 2, pxDim / 2);

      if (imageSrc && loadedImg) {
        const inner = pxDim - Math.ceil(borderPx * 2 + 24);
        drawClippedImage(sCtx, loadedImg, inner, inner, clipShape);

        if (hasRemap) {
          sCtx.setTransform(1, 0, 0, 1, 0, 0);
          const palette = extractImageColorPalette(loadedImg, imageSrc);
          applyColorMapToCanvas(sCtx, pxDim, pxDim, palette, colorMap);
        }

        if (hasInkFx) {
          sCtx.setTransform(1, 0, 0, 1, 0, 0);
          applyInkEffectToCanvas(
            sCtx,
            pxDim,
            pxDim,
            inkEffect,
            tintColor || "#FD2AB0",
            accentColor || "#090809"
          );
        }
      } else if (!imageSrc) {
        const innerSize = VECTOR_BASE_PX * 0.92 * dpr;
        drawBuiltInStickerVector(
          sCtx,
          kind,
          innerSize,
          color,
          accentColor,
          partColors
        );
        if (hasInkFx) {
          sCtx.setTransform(1, 0, 0, 1, 0, 0);
          applyInkEffectToCanvas(
            sCtx,
            pxDim,
            pxDim,
            inkEffect,
            tintColor || "#FD2AB0",
            accentColor || "#090809"
          );
        }
      }

      if (filterStr !== "none") {
        const fBuf = document.createElement("canvas");
        fBuf.width = pxDim;
        fBuf.height = pxDim;
        const fCtx = fBuf.getContext("2d")!;
        fCtx.filter = filterStr;
        fCtx.drawImage(srcBuf, 0, 0);
        sCtx.setTransform(1, 0, 0, 1, 0, 0);
        sCtx.clearRect(0, 0, pxDim, pxDim);
        sCtx.drawImage(fBuf, 0, 0);
        fBuf.width = 1;
        fBuf.height = 1;
      }

      if (tintAmt > 0 && tintColor) {
        sCtx.setTransform(1, 0, 0, 1, 0, 0);
        sCtx.globalCompositeOperation = "source-atop";
        sCtx.globalAlpha = tintAmt / 100;
        sCtx.fillStyle = tintColor;
        sCtx.fillRect(0, 0, pxDim, pxDim);
        sCtx.globalCompositeOperation = "source-over";
        sCtx.globalAlpha = 1;
      }

      if (borderPx > 0) {
        const borderBuf = document.createElement("canvas");
        borderBuf.width = pxDim;
        borderBuf.height = pxDim;
        const bCtx = borderBuf.getContext("2d")!;
        const steps = Math.max(14, Math.min(24, Math.ceil(borderPx * 1.4)));
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          bCtx.drawImage(srcBuf, Math.cos(a) * borderPx, Math.sin(a) * borderPx);
        }
        bCtx.globalCompositeOperation = "source-in";
        bCtx.fillStyle = borderColor || "#FFFFFF";
        bCtx.fillRect(0, 0, pxDim, pxDim);
        ctx.drawImage(borderBuf, 0, 0);
        borderBuf.width = 1;
        borderBuf.height = 1;
      }

      ctx.drawImage(srcBuf, 0, 0);
      srcBuf.width = 1;
      srcBuf.height = 1;
    };

    if (imageSrc) {
      void preloadUploadedStampImage(imageSrc)
        .then((img) => paint(img))
        .catch(() => null);
    } else if (kind === "text" && fontFamily) {
      paint();
      void loadStickerFont(fontFamily, 700).then(() => paint());
    } else {
      paint();
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    kind,
    imageSrc,
    text,
    label,
    fontFamily,
    outlineWidth,
    uppercase,
    letterSpacing,
    lineHeight,
    scaleX,
    scaleY,
    skewX,
    material,
    fillColor2,
    fillColor3,
    forcefieldColor,
    forcefieldWidth,
    extrudeDepth,
    extrudeAngle,
    extrudeColor,
    warp,
    warpStrength,
    innerHighlight,
    shapeType,
    shapeAspectX,
    shapeAspectY,
    fillMode,
    gradientAngle,
    cornerRadius,
    strokeWidth,
    strokeColor,
    brush,
    points,
    strokePaths,
    strokeSize,
    drips,
    seed,
    clipShape,
    inkEffect,
    color,
    accentColor,
    hue,
    saturation,
    brightness,
    contrast,
    tintColor,
    tintStrength,
    borderWidth,
    borderColor,
    colorMap,
    partColors,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none block h-full w-full"
    />
  );
});

/**
 * Truly independent GPU-positioned layer for any placed sticker, raw shape,
 * freehand stroke, uploaded PNG, or full-power text block. Dragging, resizing,
 * rotating, or flipping runs on GPU with ZERO re-renders of sibling layers.
 */
export const IndependentStampLayer = memo(function IndependentStampLayer({
  stamp,
  isSelected,
  isMultiSelected = false,
  suppressShadow = false,
  zIndex,
  registerElement,
  onSelect,
  onDoubleClickText,
  onContextMenu,
  onStartDrag,
}: IndependentStampLayerProps) {
  if (stamp.hidden) return null;

  const cx = stamp.x * WORLD_REF_W;
  const cy = stamp.y * WORLD_REF_H;
  const drawSize = Math.max(36, stamp.scale * WORLD_REF_H);

  let boxW = Math.max(44, drawSize);
  let boxH = Math.max(44, drawSize);
  let visualW = drawSize * VECTOR_CANVAS_PAD;
  let visualH = drawSize * VECTOR_CANVAS_PAD;

  const isRawCanvasKind =
    stamp.kind === "text" || stamp.kind === "shape" || stamp.kind === "stroke";
  const imageSrc = isRawCanvasKind ? undefined : getStampImageSrc(stamp);

  if (stamp.kind === "text") {
    boxH = Math.max(48, drawSize);
    boxW = Math.max(130, drawSize * 1.9);
    visualW = drawSize * 2.8;
    visualH = drawSize * 1.75;
  } else if (stamp.kind === "shape") {
    const { ax, ay } = getRawShapeBoxRatio(stamp);
    boxW = Math.max(44, drawSize * ax);
    boxH = Math.max(44, drawSize * ay);
    visualW = drawSize * ax * 1.24;
    visualH = drawSize * ay * 1.24;
  } else if (stamp.kind === "stroke") {
    boxW = Math.max(44, drawSize);
    boxH = Math.max(44, drawSize);
    visualW = drawSize * 1.35;
    visualH = drawSize * 1.35;
  }

  const box: WorldBox = { cx, cy, w: boxW, h: boxH };
  const opacity = Math.max(0.05, Math.min(1, stamp.opacity ?? 1));
  const flipTransform =
    stamp.flipX || stamp.flipY
      ? `scale(${stamp.flipX ? -1 : 1}, ${stamp.flipY ? -1 : 1})`
      : undefined;

  const needsCanvasFx =
    Boolean(imageSrc) &&
    (hasActiveColorMap(stamp.colorMap) ||
      Boolean(stamp.clipShape && stamp.clipShape !== "none") ||
      Boolean(stamp.inkEffect && stamp.inkEffect !== "none") ||
      (stamp.tintStrength ?? 0) > 0 ||
      (stamp.borderWidth ?? 0) > 0);
  const imgColorFilter =
    imageSrc && !needsCanvasFx ? buildStampColorFilter(stamp) : "none";

  if (imageSrc && !needsCanvasFx) {
    visualW = drawSize;
    visualH = drawSize;
  }

  const shadowFilter =
    stamp.shadow && !suppressShadow
      ? "drop-shadow(0 8px 14px rgba(0, 0, 0, 0.48))"
      : "";
  const combinedFilter =
    [imgColorFilter !== "none" ? imgColorFilter : "", shadowFilter]
      .filter(Boolean)
      .join(" ") || undefined;

  const isLocked = Boolean(stamp.locked);

  return (
    <div
      data-layer-id={stamp.id}
      ref={(el) => registerElement(stamp.id, el)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(stamp.id, e.shiftKey);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (stamp.kind === "text" && !isLocked) {
          onDoubleClickText(stamp.id, e.clientX, e.clientY);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect(stamp.id, false);
        onContextMenu(stamp.id, e.clientX, e.clientY);
      }}
      onPointerDown={(e) => {
        if (e.shiftKey) {
          e.stopPropagation();
          return;
        }
        if (isLocked) {
          e.stopPropagation();
          onSelect(stamp.id, false);
          return;
        }
        onStartDrag(e, "move", stamp, box);
      }}
      style={{
        left: `${cx}px`,
        top: `${cy}px`,
        width: `${boxW}px`,
        height: `${boxH}px`,
        zIndex,
        transform: `translate3d(-50%, -50%, 0) rotate(${stamp.rotation}deg)`,
        touchAction: "none",
      }}
      title={
        isLocked
          ? `${stamp.label} (locked)`
          : stamp.kind === "text"
            ? "Drag anywhere. Double-click to rewrite. Right-click for controls."
            : `Drag ${stamp.label} anywhere. Right-click for controls.`
      }
      className={`absolute rounded-[6px] transition-[border-color] ${
        isLocked
          ? "cursor-default"
          : "cursor-grab active:cursor-grabbing"
      } ${
        isSelected
          ? isLocked
            ? "border-[1.5px] border-dashed border-amber-400/90 bg-amber-400/[0.04]"
            : "border-[1.5px] border-pink-vivid bg-pink-vivid/[0.04]"
          : "border border-transparent hover:border-white/35"
      }`}
    >
      {/* Visual Artwork (independently GPU-composited) */}
      <div
        style={{
          width: `${visualW}px`,
          height: `${visualH}px`,
          opacity,
          filter: combinedFilter,
          transform: flipTransform
            ? `translate(-50%, -50%) ${flipTransform}`
            : "translate(-50%, -50%)",
        }}
        className="pointer-events-none absolute top-1/2 left-1/2 flex items-center justify-center"
      >
        {imageSrc && !needsCanvasFx ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageSrc}
            alt={stamp.label}
            draggable={false}
            decoding="async"
            className="h-full w-full object-contain select-none"
          />
        ) : (
          <StampLocalCanvas
            stamp={stamp}
            imageSrc={needsCanvasFx ? imageSrc : undefined}
          />
        )}
      </div>

      {isSelected && !isLocked && !isMultiSelected ? (
        <>
          <button
            type="button"
            aria-label="Rotate component"
            onPointerDown={(e) => onStartDrag(e, "rotate", stamp, box)}
            className="absolute -top-7 sm:-top-6 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-pink-228 shadow cursor-crosshair after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
          />
          <span className="pointer-events-none absolute -top-3 sm:-top-2 left-1/2 -translate-x-1/2 h-3 sm:h-2 w-[1.5px] bg-pink-vivid" />
          <button
            type="button"
            aria-label="Resize component"
            onPointerDown={(e) => onStartDrag(e, "scale", stamp, box)}
            className="absolute -bottom-2 -right-2 h-4 w-4 rounded-[4px] border border-white bg-pink-228 shadow cursor-nwse-resize after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
          />
          {stamp.kind === "shape" ? (
            <>
              <button
                type="button"
                aria-label="Stretch width"
                title="Drag to stretch width"
                onPointerDown={(e) => onStartDrag(e, "stretchX", stamp, box)}
                className="absolute top-1/2 -right-2 -translate-y-1/2 h-5 w-2.5 rounded-full border border-white bg-pink-228 shadow cursor-ew-resize after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
              />
              <button
                type="button"
                aria-label="Stretch height"
                title="Drag to stretch height"
                onPointerDown={(e) => onStartDrag(e, "stretchY", stamp, box)}
                className="absolute -bottom-2 left-1/2 -translate-x-1/2 h-2.5 w-5 rounded-full border border-white bg-pink-228 shadow cursor-ns-resize after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
              />
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
});
