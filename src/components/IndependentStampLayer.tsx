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
import { loadStickerFont } from "@/lib/fontLoader";
import { WORLD_REF_H, WORLD_REF_W, type WorldBox } from "@/engine/typographyPass";

interface IndependentStampLayerProps {
  stamp: StickerStamp;
  isSelected: boolean;
  zIndex: number;
  registerElement: (id: string, el: HTMLDivElement | null) => void;
  onSelect: (id: string) => void;
  onDoubleClickText: (id: string, clientX: number, clientY: number) => void;
  onContextMenu: (id: string, clientX: number, clientY: number) => void;
  onStartDrag: (
    e: React.PointerEvent,
    mode: "move" | "scale" | "rotate",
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
 * free text layers, OR image cutouts with custom tint/border FX). Re-renders
 * ONLY when its own appearance props change, NEVER on drag/scale/rotate!
 */
const StampLocalCanvas = memo(function StampLocalCanvas({
  kind,
  imageSrc,
  text,
  label,
  fontFamily,
  outlineWidth,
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
}: {
  kind: string;
  imageSrc?: string;
  text?: string;
  label: string;
  fontFamily?: string;
  outlineWidth?: number;
  color: string;
  accentColor: string;
  hue?: number;
  saturation?: number;
  brightness?: number;
  contrast?: number;
  tintColor?: string;
  tintStrength?: number;
  borderWidth?: number;
  borderColor?: string;
  colorMap?: Record<string, string>;
  partColors?: Record<string, string>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    const paint = (loadedImg?: HTMLImageElement) => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;

      if (kind === "text") {
        const dpr = 2;
        const content = (text ?? label ?? "TAG").trim();
        const fam = fontFamily || "Archivo Black";
        const lines = content.length > 0 ? content.split("\n") : ["TAG"];
        const fontSize = Math.max(18, Math.round(TEXT_BASE_SIZE * 0.42));
        const lineStep = fontSize * 0.96;
        const strokeW = Math.max(0, (outlineWidth ?? 10) * (TEXT_BASE_SIZE / 220));
        const cssW = Math.round(TEXT_BASE_SIZE * 2.4);
        const cssH = Math.round(TEXT_BASE_SIZE * 1.45);

        if (canvas.width !== cssW * dpr) canvas.width = cssW * dpr;
        if (canvas.height !== cssH * dpr) canvas.height = cssH * dpr;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, (cssW / 2) * dpr, (cssH / 2) * dpr);
        ctx.clearRect(-cssW / 2, -cssH / 2, cssW, cssH);

        if (content.length === 0) return;

        ctx.font = `700 ${fontSize}px "${fam}", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineCap = "round";

        const startY = -((lines.length - 1) * lineStep) / 2;
        lines.forEach((line, idx) => {
          const ly = startY + idx * lineStep;
          if (strokeW > 0) {
            ctx.strokeStyle = accentColor || "#090809";
            ctx.lineWidth = strokeW * 2;
            ctx.strokeText(line, 0, ly);
          }
          ctx.fillStyle = color || "#FFFFFF";
          ctx.fillText(line, 0, ly);
        });
        return;
      }

      const dpr = 2;
      const dim = imageSrc ? FX_IMAGE_DIM : Math.round(VECTOR_BASE_PX * VECTOR_CANVAS_PAD);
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
      const filterStr = buildStampColorFilter({
        hue,
        saturation,
        brightness,
        contrast,
      });

      const srcBuf = document.createElement("canvas");
      srcBuf.width = pxDim;
      srcBuf.height = pxDim;
      const sCtx = srcBuf.getContext("2d", { willReadFrequently: hasRemap })!;
      sCtx.translate(pxDim / 2, pxDim / 2);

      if (imageSrc && loadedImg) {
        const inner = pxDim - Math.ceil(borderPx * 2 + 24);
        const ratio = loadedImg.naturalWidth / Math.max(1, loadedImg.naturalHeight);
        const dw = ratio >= 1 ? inner : inner * ratio;
        const dh = ratio >= 1 ? inner / ratio : inner;
        sCtx.imageSmoothingEnabled = true;
        sCtx.imageSmoothingQuality = "high";
        sCtx.drawImage(loadedImg, -dw / 2, -dh / 2, dw, dh);

        if (hasRemap) {
          sCtx.setTransform(1, 0, 0, 1, 0, 0);
          const palette = extractImageColorPalette(loadedImg, imageSrc);
          applyColorMapToCanvas(sCtx, pxDim, pxDim, palette, colorMap);
        }
      } else if (!imageSrc) {
        const innerSize = (VECTOR_BASE_PX * 0.92) * dpr;
        drawBuiltInStickerVector(
          sCtx,
          kind,
          innerSize,
          color,
          accentColor,
          partColors
        );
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
  }, [
    kind,
    imageSrc,
    text,
    label,
    fontFamily,
    outlineWidth,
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
 * Truly independent GPU-positioned layer for any placed sticker, uploaded PNG,
 * or free text block. Dragging, resizing, rotating, flipping, or adjusting CSS
 * color filters runs on GPU with ZERO re-renders of the template or main text.
 */
export const IndependentStampLayer = memo(function IndependentStampLayer({
  stamp,
  isSelected,
  zIndex,
  registerElement,
  onSelect,
  onDoubleClickText,
  onContextMenu,
  onStartDrag,
}: IndependentStampLayerProps) {
  const cx = stamp.x * WORLD_REF_W;
  const cy = stamp.y * WORLD_REF_H;
  const drawSize = Math.max(36, stamp.scale * WORLD_REF_H);
  const boxH = Math.max(44, drawSize);
  const boxW = stamp.kind === "text" ? Math.max(120, boxH * 1.65) : boxH;
  const box: WorldBox = { cx, cy, w: boxW, h: boxH };

  const imageSrc = stamp.kind === "text" ? undefined : getStampImageSrc(stamp);
  const opacity = Math.max(0.05, Math.min(1, stamp.opacity ?? 1));
  const flipTransform =
    stamp.flipX || stamp.flipY
      ? `scale(${stamp.flipX ? -1 : 1}, ${stamp.flipY ? -1 : 1})`
      : undefined;

  const needsCanvasFx =
    Boolean(imageSrc) &&
    (hasActiveColorMap(stamp.colorMap) ||
      (stamp.tintStrength ?? 0) > 0 ||
      (stamp.borderWidth ?? 0) > 0);
  const imgColorFilter =
    imageSrc && !needsCanvasFx ? buildStampColorFilter(stamp) : "none";

  const shadowFilter = stamp.shadow
    ? "drop-shadow(0 8px 14px rgba(0, 0, 0, 0.48))"
    : "";
  const combinedFilter =
    [imgColorFilter !== "none" ? imgColorFilter : "", shadowFilter]
      .filter(Boolean)
      .join(" ") || undefined;

  const visualW =
    stamp.kind === "text"
      ? drawSize * 2.4
      : imageSrc && !needsCanvasFx
        ? drawSize
        : drawSize * VECTOR_CANVAS_PAD;
  const visualH =
    stamp.kind === "text"
      ? drawSize * 1.45
      : imageSrc && !needsCanvasFx
        ? drawSize
        : drawSize * VECTOR_CANVAS_PAD;

  return (
    <div
      data-layer-id={stamp.id}
      ref={(el) => registerElement(stamp.id, el)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(stamp.id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (stamp.kind === "text") {
          onDoubleClickText(stamp.id, e.clientX, e.clientY);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelect(stamp.id);
        onContextMenu(stamp.id, e.clientX, e.clientY);
      }}
      onPointerDown={(e) => onStartDrag(e, "move", stamp, box)}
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
        stamp.kind === "text"
          ? "Drag it anywhere. Double-click to rewrite. Right-click for controls."
          : `Drag ${stamp.label} anywhere. Right-click for controls.`
      }
      className={`absolute cursor-grab active:cursor-grabbing rounded-[6px] transition-[border-color] will-change-transform ${
        isSelected
          ? "border-[1.5px] border-pink-vivid bg-pink-vivid/[0.04]"
          : "border border-transparent hover:border-white/35"
      }`}
    >
      {/* Visual Artwork (independently GPU-composited, zero parent canvas coupling) */}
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
            kind={stamp.kind}
            imageSrc={needsCanvasFx ? imageSrc : undefined}
            text={stamp.text}
            label={stamp.label}
            fontFamily={stamp.fontFamily}
            outlineWidth={stamp.outlineWidth}
            color={stamp.color}
            accentColor={stamp.accentColor}
            hue={stamp.hue}
            saturation={stamp.saturation}
            brightness={stamp.brightness}
            contrast={stamp.contrast}
            tintColor={stamp.tintColor}
            tintStrength={stamp.tintStrength}
            borderWidth={stamp.borderWidth}
            borderColor={stamp.borderColor}
            colorMap={stamp.colorMap}
            partColors={stamp.partColors}
          />
        )}
      </div>

      {isSelected ? (
        <>
          <button
            type="button"
            aria-label="Rotate sticker"
            onPointerDown={(e) => onStartDrag(e, "rotate", stamp, box)}
            className="absolute -top-6 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-pink-228 shadow cursor-crosshair"
          />
          <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 h-2 w-[1.5px] bg-pink-vivid" />
          <button
            type="button"
            aria-label="Resize sticker"
            onPointerDown={(e) => onStartDrag(e, "scale", stamp, box)}
            className="absolute -bottom-2 -right-2 h-4 w-4 rounded-[4px] border border-white bg-pink-228 shadow cursor-nwse-resize"
          />
        </>
      ) : null}
    </div>
  );
});
