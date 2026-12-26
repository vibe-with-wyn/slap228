"use client";

import { useEffect, useRef, useState } from "react";
import type {
  BackdropType,
  StickerConfig,
  StickerStamp,
} from "@/presets/types";
import {
  renderTypographyPass,
  type ProjectedStampRect,
  type TypographyPassResult,
} from "@/engine/typographyPass";
import { needsShaderPass, sharedStickerEngine } from "@/engine/webglPipeline";
import { loadFontsForConfig } from "@/lib/fontLoader";
import { preloadUploadedStampImage } from "@/engine/stickerLibrary";
import { GuidanceIcon } from "./GuidanceIcon";

export const MAIN_TEXT_LAYER_ID = "__main_text__";

interface StudioCanvasProps {
  config: StickerConfig;
  backdrop: BackdropType;
  lightRef: React.MutableRefObject<{ x: number; y: number }>;
  dockOpen?: boolean;
  sidebarOpen?: boolean;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onChangeStamp: (id: string, patch: Partial<StickerStamp>) => void;
  onChangeMainTextTransform: (patch: {
    textX?: number;
    textY?: number;
    textScale?: number;
    rotation?: number;
  }) => void;
  onDropLibraryItem?: (payload: string, normX: number, normY: number) => void;
  onQuickUploadFile?: (files: FileList) => void;
  onAddQuickText?: () => void;
  onOpenComponents?: () => void;
  onStageClick?: () => void;
}

const BACKDROP_CLASS: Record<BackdropType, string> = {
  mat: "stage-spray",
  paper: "stage-brick",
  pole: "stage-metal",
  laptop: "stage-desk",
};

const STAGE_W = 1200;
const STAGE_H = 800;

type DragMode = "move" | "scale" | "rotate" | "pan";

interface ActiveDrag {
  mode: DragMode;
  targetId: string; // stampId or MAIN_TEXT_LAYER_ID or "__stage__"
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origScale: number;
  origRot: number;
  centerClientX: number;
  centerClientY: number;
  startDist: number;
  startAngle: number;
  fitScale: number;
  canvasW: number;
  canvasH: number;
}

export function StudioCanvas({
  config,
  backdrop,
  lightRef,
  dockOpen = false,
  sidebarOpen = false,
  selectedLayerId,
  onSelectLayer,
  onChangeStamp,
  onChangeMainTextTransform,
  onDropLibraryItem,
  onQuickUploadFile,
  onAddQuickText,
  onOpenComponents,
  onStageClick,
}: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const emptyUploadRef = useRef<HTMLInputElement | null>(null);
  const passRef = useRef<TypographyPassResult | null>(null);
  const configRef = useRef<StickerConfig>(config);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);

  // Free Draw.io pan & zoom viewport state (pure GPU CSS transform, 0 raster cost)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const [stampRects, setStampRects] = useState<
    Record<string, ProjectedStampRect>
  >({});
  const [textRect, setTextRect] = useState<ProjectedStampRect | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    configRef.current = config;
    let cancelled = false;

    const runRender = () => {
      if (cancelled || !canvasRef.current) return;
      const pass = renderTypographyPass(config, STAGE_W, STAGE_H, {
        fastPreview: true,
      });
      passRef.current = pass;
      setStampRects(pass.stampRects);
      setTextRect(pass.textRect);
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        pass.compositeCanvas,
        pass.faceMaskCanvas,
        pass.substrateMaskCanvas,
        config,
        STAGE_W,
        STAGE_H,
        lightRef.current.x,
        lightRef.current.y
      );
    };

    const uploadPromises = (config.stamps ?? [])
      .filter((s) => s.kind === "upload" && s.customSrc)
      .map((s) => preloadUploadedStampImage(s.customSrc!).catch(() => null));

    Promise.all([loadFontsForConfig(config), ...uploadPromises]).finally(() => {
      if (!cancelled) requestAnimationFrame(runRender);
    });

    return () => {
      cancelled = true;
    };
  }, [config, lightRef]);

  // Smooth wheel zoom on the free Draw.io stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0012;
      setZoom((z) => Math.max(0.4, Math.min(2.6, +(z * (1 + delta)).toFixed(3))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      e.preventDefault();

      if (drag.mode === "pan") {
        setPan({
          x: drag.origX + (e.clientX - drag.startClientX),
          y: drag.origY + (e.clientY - drag.startClientY),
        });
        return;
      }

      if (drag.targetId === MAIN_TEXT_LAYER_ID) {
        if (drag.mode === "move") {
          const dx =
            (e.clientX - drag.startClientX) /
            (drag.canvasW * Math.max(0.35, drag.fitScale));
          const dy =
            (e.clientY - drag.startClientY) /
            (drag.canvasH * Math.max(0.35, drag.fitScale));
          onChangeMainTextTransform({
            textX: Math.max(-0.55, Math.min(0.55, drag.origX + dx)),
            textY: Math.max(-0.55, Math.min(0.55, drag.origY + dy)),
          });
        } else if (drag.mode === "scale") {
          const dist = Math.hypot(
            e.clientX - drag.centerClientX,
            e.clientY - drag.centerClientY
          );
          const ratio = dist / Math.max(16, drag.startDist);
          onChangeMainTextTransform({
            textScale: Math.max(0.25, Math.min(2.0, drag.origScale * ratio)),
          });
        } else if (drag.mode === "rotate") {
          const angle =
            (Math.atan2(
              e.clientY - drag.centerClientY,
              e.clientX - drag.centerClientX
            ) *
              180) /
            Math.PI;
          let next = drag.origRot + (angle - drag.startAngle);
          while (next > 180) next -= 360;
          while (next < -180) next += 360;
          onChangeMainTextTransform({
            rotation: Math.max(-45, Math.min(45, Math.round(next))),
          });
        }
        return;
      }

      if (drag.mode === "move") {
        const dx =
          (e.clientX - drag.startClientX) /
          (drag.canvasW * Math.max(0.35, drag.fitScale));
        const dy =
          (e.clientY - drag.startClientY) /
          (drag.canvasH * Math.max(0.35, drag.fitScale));
        onChangeStamp(drag.targetId, {
          x: Math.max(-0.62, Math.min(0.62, drag.origX + dx)),
          y: Math.max(-0.62, Math.min(0.62, drag.origY + dy)),
        });
      } else if (drag.mode === "scale") {
        const dist = Math.hypot(
          e.clientX - drag.centerClientX,
          e.clientY - drag.centerClientY
        );
        const ratio = dist / Math.max(12, drag.startDist);
        onChangeStamp(drag.targetId, {
          scale: Math.max(0.12, Math.min(1.5, drag.origScale * ratio)),
        });
      } else if (drag.mode === "rotate") {
        const angle =
          (Math.atan2(
            e.clientY - drag.centerClientY,
            e.clientX - drag.centerClientX
          ) *
            180) /
          Math.PI;
        let next = drag.origRot + (angle - drag.startAngle);
        while (next > 180) next -= 360;
        while (next < -180) next += 360;
        onChangeStamp(drag.targetId, { rotation: Math.round(next) });
      }
    };

    const onWindowPointerUp = () => {
      dragRef.current = null;
      setIsPanning(false);
    };

    window.addEventListener("pointermove", onWindowPointerMove);
    window.addEventListener("pointerup", onWindowPointerUp);
    return () => {
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", onWindowPointerUp);
    };
  }, [onChangeStamp, onChangeMainTextTransform]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) return;
    if (!passRef.current || !canvasRef.current) return;
    if (!needsShaderPass(configRef.current)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    lightRef.current = { x: nx, y: ny };

    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (!passRef.current || !canvasRef.current) return;
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        passRef.current.compositeCanvas,
        passRef.current.faceMaskCanvas,
        passRef.current.substrateMaskCanvas,
        configRef.current,
        STAGE_W,
        STAGE_H,
        lightRef.current.x,
        lightRef.current.y
      );
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startStagePan = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only pan when dragging the empty stage background (or middle click)
    if (e.button !== 0 && e.button !== 1) return;
    setIsPanning(true);
    dragRef.current = {
      mode: "pan",
      targetId: "__stage__",
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      origScale: 1,
      origRot: 0,
      centerClientX: 0,
      centerClientY: 0,
      startDist: 1,
      startAngle: 0,
      fitScale: 1,
      canvasW: 1,
      canvasH: 1,
    };
  };

  const startLayerDrag = (
    e: React.PointerEvent,
    mode: Exclude<DragMode, "pan">,
    targetId: string,
    origX: number,
    origY: number,
    origScale: number,
    origRot: number,
    proj: ProjectedStampRect
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box) return;
    onSelectLayer(targetId);

    const centerClientX = box.left + proj.cx * box.width;
    const centerClientY = box.top + proj.cy * box.height;
    const startDist = Math.hypot(
      e.clientX - centerClientX,
      e.clientY - centerClientY
    );
    const startAngle =
      (Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX) * 180) /
      Math.PI;

    dragRef.current = {
      mode,
      targetId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX,
      origY,
      origScale,
      origRot,
      centerClientX,
      centerClientY,
      startDist,
      startAngle,
      fitScale: proj.fitScale,
      canvasW: box.width,
      canvasH: box.height,
    };
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (
      e.dataTransfer.types.includes("application/x-slap228-stamp") ||
      e.dataTransfer.types.includes("Files")
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!dragOver) setDragOver(true);
    }
  };

  const handleDragLeave = () => {
    if (dragOver) setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && onQuickUploadFile) {
      onQuickUploadFile(e.dataTransfer.files);
      return;
    }
    const payload = e.dataTransfer.getData("application/x-slap228-stamp");
    if (!payload || !onDropLibraryItem) return;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box) {
      onDropLibraryItem(payload, 0, -0.18);
      return;
    }
    const nx = Math.max(
      -0.5,
      Math.min(0.5, (e.clientX - box.left) / box.width - 0.5)
    );
    const ny = Math.max(
      -0.5,
      Math.min(0.5, (e.clientY - box.top) / box.height - 0.5)
    );
    onDropLibraryItem(payload, nx, ny);
  };

  const stamps = config.stamps ?? [];
  const isEmptyCanvas =
    config.text.trim().length === 0 &&
    stamps.length === 0 &&
    config.substrate === "diecut";

  const dockScale = dockOpen ? 0.72 : 1;
  const dockOffsetY = dockOpen ? -110 : 0;

  return (
    <div
      ref={stageRef}
      onPointerDown={startStagePan}
      onClick={() => {
        onSelectLayer(null);
        onStageClick?.();
      }}
      onPointerMove={handlePointerMove}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex flex-1 w-full items-center justify-center overflow-hidden select-none pb-20 pt-16 px-6 transition-[padding] duration-200 ${
        isPanning ? "cursor-grabbing" : "cursor-default"
      } ${sidebarOpen ? "xl:pl-[316px]" : ""} ${BACKDROP_CLASS[backdrop]}`}
    >
      {/* Free Draw.io Pannable + Zoomable Artboard */}
      <div
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y + dockOffsetY}px, 0) scale(${
            zoom * dockScale
          })`,
        }}
        className={`relative z-10 aspect-[3/2] w-full max-w-[90vw] lg:max-w-[920px] max-h-[70vh] flex items-center justify-center will-change-transform ${
          isPanning ? "" : "transition-transform duration-150 ease-out"
        }`}
      >
        <canvas
          ref={canvasRef}
          className={`h-full w-full object-contain rounded-[10px] ${
            dragOver
              ? "ring-2 ring-pink-vivid/75 ring-offset-2 ring-offset-spray-stage"
              : ""
          }`}
          aria-label={`Sticker canvas: ${config.text || "Blank canvas"}`}
        />

        {/* Blank Canvas Empty State Guide (when user starts with empty canvas) */}
        {isEmptyCanvas ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 flex items-center justify-center"
          >
            <div className="relative flex max-w-sm flex-col items-center rounded-[12px] border border-dashed border-white/20 bg-spray/70 px-6 py-7 text-center backdrop-blur-sm">
              {/* Hairline crop marks */}
              <span className="pointer-events-none absolute top-2 left-2 h-2.5 w-2.5 border-t border-l border-pink-vivid/70" />
              <span className="pointer-events-none absolute top-2 right-2 h-2.5 w-2.5 border-t border-r border-pink-vivid/70" />
              <span className="pointer-events-none absolute bottom-2 left-2 h-2.5 w-2.5 border-b border-l border-pink-vivid/70" />
              <span className="pointer-events-none absolute bottom-2 right-2 h-2.5 w-2.5 border-b border-r border-pink-vivid/70" />

              <p className="font-display lowercase text-[26px] leading-none text-wall">
                blank canvas
              </p>
              <p className="mt-2 font-mono text-[11px] text-ash-dark">
                Drop stickers, upload PNG/SVG art, or add text layers anywhere.
              </p>

              <input
                ref={emptyUploadRef}
                type="file"
                accept="image/png,image/webp,image/svg+xml,image/jpeg"
                multiple
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0 && onQuickUploadFile) {
                    onQuickUploadFile(e.target.files);
                  }
                  e.target.value = "";
                }}
                className="hidden"
              />

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onAddQuickText?.()}
                  className="press-btn inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-pink-228 px-3 text-[12px] font-medium text-white hover:bg-pink-vivid"
                >
                  <GuidanceIcon name="pen" size={13} />
                  <span>Add text</span>
                </button>
                <button
                  type="button"
                  onClick={() => emptyUploadRef.current?.click()}
                  className="press-btn inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-hairline-dark bg-spray px-3 text-[12px] font-medium text-wall hover:border-pink-vivid"
                >
                  <GuidanceIcon name="up-arrow" size={13} />
                  <span>Upload art</span>
                </button>
                {!sidebarOpen ? (
                  <button
                    type="button"
                    onClick={() => onOpenComponents?.()}
                    className="press-btn inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-hairline-dark bg-spray px-3 text-[12px] font-medium text-wall hover:border-pink-vivid"
                  >
                    <GuidanceIcon name="gallery" size={13} />
                    <span>Components</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Free-Edit Hitbox for Main Typography Layer */}
        {textRect ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) =>
              startLayerDrag(
                e,
                "move",
                MAIN_TEXT_LAYER_ID,
                config.textX ?? 0,
                config.textY ?? 0,
                config.textScale ?? 1,
                config.rotation,
                textRect
              )
            }
            style={{
              left: `${textRect.cx * 100}%`,
              top: `${textRect.cy * 100}%`,
              width: `${Math.max(14, (textRect.widthW ?? 0.5) * 100)}%`,
              height: `${Math.max(12, textRect.sizeH * 100)}%`,
              transform: `translate(-50%, -50%) rotate(${config.rotation}deg)`,
              touchAction: "none",
            }}
            title="Drag to move text layer"
            className={`absolute cursor-grab active:cursor-grabbing rounded-[6px] transition-[border-color] ${
              selectedLayerId === MAIN_TEXT_LAYER_ID
                ? "border-[1.5px] border-pink-vivid bg-pink-vivid/[0.04]"
                : "border border-transparent hover:border-white/25"
            }`}
          >
            {selectedLayerId === MAIN_TEXT_LAYER_ID ? (
              <>
                <button
                  type="button"
                  aria-label="Rotate text layer"
                  onPointerDown={(e) =>
                    startLayerDrag(
                      e,
                      "rotate",
                      MAIN_TEXT_LAYER_ID,
                      config.textX ?? 0,
                      config.textY ?? 0,
                      config.textScale ?? 1,
                      config.rotation,
                      textRect
                    )
                  }
                  className="absolute -top-6 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-pink-228 shadow cursor-crosshair"
                />
                <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 h-2 w-[1.5px] bg-pink-vivid" />
                <button
                  type="button"
                  aria-label="Resize text layer"
                  onPointerDown={(e) =>
                    startLayerDrag(
                      e,
                      "scale",
                      MAIN_TEXT_LAYER_ID,
                      config.textX ?? 0,
                      config.textY ?? 0,
                      config.textScale ?? 1,
                      config.rotation,
                      textRect
                    )
                  }
                  className="absolute -bottom-2 -right-2 h-4 w-4 rounded-[4px] border border-white bg-pink-228 shadow cursor-nwse-resize"
                />
              </>
            ) : null}
          </div>
        ) : null}

        {/* Free-Edit Hitboxes for Every Placed Sticker, Text Block, and Upload */}
        {stamps.map((stamp) => {
          const proj = stampRects[stamp.id];
          if (!proj) return null;
          const isSelected = selectedLayerId === stamp.id;
          const pctW =
            stamp.kind === "text"
              ? Math.max(18, proj.sizeH * 1.15 * 100)
              : Math.max(8, proj.sizeH * (STAGE_H / STAGE_W) * 100);
          const pctH = Math.max(10, proj.sizeH * 100);

          return (
            <div
              key={stamp.id}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) =>
                startLayerDrag(
                  e,
                  "move",
                  stamp.id,
                  stamp.x,
                  stamp.y,
                  stamp.scale,
                  stamp.rotation,
                  proj
                )
              }
              style={{
                left: `${proj.cx * 100}%`,
                top: `${proj.cy * 100}%`,
                width: `${pctW}%`,
                height: `${pctH}%`,
                transform: `translate(-50%, -50%) rotate(${stamp.rotation}deg)`,
                touchAction: "none",
              }}
              title={`Drag to move ${stamp.label}`}
              className={`absolute cursor-grab active:cursor-grabbing rounded-[6px] transition-[border-color] ${
                isSelected
                  ? "border-[1.5px] border-pink-vivid bg-pink-vivid/[0.04]"
                  : "border border-transparent hover:border-white/35"
              }`}
            >
              {isSelected ? (
                <>
                  <button
                    type="button"
                    aria-label="Rotate sticker"
                    onPointerDown={(e) =>
                      startLayerDrag(
                        e,
                        "rotate",
                        stamp.id,
                        stamp.x,
                        stamp.y,
                        stamp.scale,
                        stamp.rotation,
                        proj
                      )
                    }
                    className="absolute -top-6 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-pink-228 shadow cursor-crosshair"
                  />
                  <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 h-2 w-[1.5px] bg-pink-vivid" />
                  <button
                    type="button"
                    aria-label="Resize sticker"
                    onPointerDown={(e) =>
                      startLayerDrag(
                        e,
                        "scale",
                        stamp.id,
                        stamp.x,
                        stamp.y,
                        stamp.scale,
                        stamp.rotation,
                        proj
                      )
                    }
                    className="absolute -bottom-2 -right-2 h-4 w-4 rounded-[4px] border border-white bg-pink-228 shadow cursor-nwse-resize"
                  />
                </>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Draw.io Bottom-Right Zoom & Pan Reset Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed bottom-4 right-4 z-30 hidden sm:flex items-center gap-0.5 rounded-[10px] spray-dock p-1 font-mono text-[11px]"
      >
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
          className="press-btn flex h-7 w-7 items-center justify-center rounded-[6px] text-ash-dark hover:bg-spray-hover hover:text-wall"
        >
          -
        </button>
        <button
          type="button"
          aria-label="Reset zoom and pan"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="press-btn h-7 rounded-[6px] px-2 text-wall hover:bg-spray-hover"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)))}
          className="press-btn flex h-7 w-7 items-center justify-center rounded-[6px] text-ash-dark hover:bg-spray-hover hover:text-wall"
        >
          +
        </button>
      </div>
    </div>
  );
}
