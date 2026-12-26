"use client";

import { memo, useEffect, useRef } from "react";
import type { StickerStamp } from "@/presets/types";
import {
  drawBuiltInStickerVector,
  getStampImageSrc,
} from "@/engine/stickerLibrary";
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
const VECTOR_CANVAS_PAD = 1.2;
const TEXT_BASE_SIZE = 220;

/**
 * Memoized visual content for a single non-image stamp (built-in vector art or
 * added free-text layer). Re-renders its local <canvas> ONLY when its own art
 * props change, NEVER when dragged, scaled, rotated, flipped, or when any other
 * layer moves or edits.
 */
const StampLocalCanvas = memo(function StampLocalCanvas({
  kind,
  text,
  label,
  fontFamily,
  outlineWidth,
  color,
  accentColor,
}: {
  kind: string;
  text?: string;
  label: string;
  fontFamily?: string;
  outlineWidth?: number;
  color: string;
  accentColor: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const draw = () => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const dpr = 2;

      if (kind === "text") {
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

      const cssDim = Math.round(VECTOR_BASE_PX * VECTOR_CANVAS_PAD);
      if (canvas.width !== cssDim * dpr) canvas.width = cssDim * dpr;
      if (canvas.height !== cssDim * dpr) canvas.height = cssDim * dpr;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, (cssDim / 2) * dpr, (cssDim / 2) * dpr);
      ctx.clearRect(-cssDim / 2, -cssDim / 2, cssDim, cssDim);
      drawBuiltInStickerVector(ctx, kind, VECTOR_BASE_PX, color, accentColor);
    };

    if (kind === "text" && fontFamily) {
      draw();
      void loadStickerFont(fontFamily, 700).then(draw);
    } else {
      draw();
    }

    return () => {
      cancelled = true;
    };
  }, [kind, text, label, fontFamily, outlineWidth, color, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none block h-full w-full"
    />
  );
});

/**
 * Truly independent GPU-positioned layer for any placed sticker, uploaded PNG,
 * or free text block. Dragging, resizing, rotating, or flipping mutates pure
 * GPU CSS transforms with ZERO re-renders of the base template or main text.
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

  const visualW =
    stamp.kind === "text"
      ? drawSize * 2.4
      : imageSrc
        ? drawSize
        : drawSize * VECTOR_CANVAS_PAD;
  const visualH =
    stamp.kind === "text"
      ? drawSize * 1.45
      : imageSrc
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
          transform: flipTransform
            ? `translate(-50%, -50%) ${flipTransform}`
            : "translate(-50%, -50%)",
        }}
        className="pointer-events-none absolute top-1/2 left-1/2 flex items-center justify-center"
      >
        {imageSrc ? (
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
            text={stamp.text}
            label={stamp.label}
            fontFamily={stamp.fontFamily}
            outlineWidth={stamp.outlineWidth}
            color={stamp.color}
            accentColor={stamp.accentColor}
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
