"use client";

import { memo, useEffect, useRef, useState } from "react";
import type {
  BackdropType,
  StickerConfig,
  StickerStamp,
} from "@/presets/types";
import {
  WORLD_REF_H,
  WORLD_REF_W,
  needsFaceBevel,
  renderInfiniteFloatingLayer,
  renderInfiniteWorldPass,
  type InfiniteWorldPassResult,
  type PixelBounds,
  type WorldBox,
} from "@/engine/typographyPass";
import { needsShaderPass, sharedStickerEngine } from "@/engine/webglPipeline";
import { loadFontsForConfig } from "@/lib/fontLoader";
import { ensureStampRendererLoaded } from "@/engine/stampRegistry";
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

const SNAP_THRESHOLD = 0.015;

type DragMode = "move" | "scale" | "rotate" | "pan";

interface ActiveDrag {
  mode: DragMode;
  targetId: string; // stampId or MAIN_TEXT_LAYER_ID or "__stage__"
  engaged: boolean;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origScale: number;
  origRot: number;
  liveX: number;
  liveY: number;
  liveScale: number;
  liveRot: number;
  centerClientX: number;
  centerClientY: number;
  startDist: number;
  startAngle: number;
  effZoom: number;
  box: WorldBox | null;
  overlayOffsetX: number;
  overlayOffsetY: number;
}

/**
 * Fingerprint of every config field that affects the 2D geometry/composite pass.
 * Excludes shader-only uniforms (grit, gritIntensity, chromeGloss within the same
 * bevel state) so scrubbing Grit or Gloss skips 2D rasterization completely.
 */
function getGeometryFingerprint(c: StickerConfig): string {
  return JSON.stringify({
    presetId: c.presetId,
    text: c.text,
    fontFamily: c.fontFamily,
    fontWeight: c.fontWeight,
    uppercase: c.uppercase,
    letterSpacing: c.letterSpacing,
    lineHeight: c.lineHeight,
    scaleX: c.scaleX,
    scaleY: c.scaleY,
    skewX: c.skewX,
    rotation: c.rotation,
    warp: c.warp,
    warpStrength: c.warpStrength,
    material: c.material,
    fillColor: c.fillColor,
    fillColor2: c.fillColor2,
    fillColor3: c.fillColor3,
    outlineColor: c.outlineColor,
    outlineWidth: c.outlineWidth,
    innerHighlight: c.innerHighlight,
    extrudeDepth: c.extrudeDepth,
    extrudeAngle: c.extrudeAngle,
    extrudeColor: c.extrudeColor,
    substrate: c.substrate,
    dieCutColor: c.dieCutColor,
    dieCutWidth: c.dieCutWidth,
    labelAccentColor: c.labelAccentColor,
    labelTopText: c.labelTopText,
    labelSubText: c.labelSubText,
    labelCodeText: c.labelCodeText,
    labelFromText: c.labelFromText,
    labelToText: c.labelToText,
    labelFooterText: c.labelFooterText,
    ornament: c.ornament,
    ornamentColor: c.ornamentColor,
    textX: c.textX,
    textY: c.textY,
    textScale: c.textScale,
    textOpacity: c.textOpacity,
    bevel: needsFaceBevel(c),
    stamps: c.stamps,
  });
}

export const StudioCanvas = memo(function StudioCanvas({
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
  const worldOriginRef = useRef<HTMLDivElement | null>(null);
  const emptyUploadRef = useRef<HTMLInputElement | null>(null);
  const floatingLayerRef = useRef<HTMLDivElement | null>(null);
  const floatingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapVRef = useRef<HTMLDivElement | null>(null);
  const snapHRef = useRef<HTMLDivElement | null>(null);
  const hitboxRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const passRef = useRef<InfiniteWorldPassResult | null>(null);
  const configRef = useRef<StickerConfig>(config);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);
  const lastGeomKeyRef = useRef<string>("");
  const lastEditTimeRef = useRef<number>(0);

  // Free infinite Draw.io pan & zoom viewport state (pure GPU CSS transform, 0 raster cost)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [stageReady, setStageReady] = useState(false);
  const stageReadyRef = useRef(false);
  const [loadingHint, setLoadingHint] = useState<string | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const [worldRect, setWorldRect] = useState<PixelBounds | null>(null);
  const [textWorldBox, setTextWorldBox] = useState<WorldBox | null>(null);
  const [stampWorldBoxes, setStampWorldBoxes] = useState<
    Record<string, WorldBox>
  >({});
  const [dragOver, setDragOver] = useState(false);

  const dockScale = dockOpen ? 0.76 : 1;
  const dockOffsetY = dockOpen ? -105 : 0;
  const effZoom = zoom * dockScale;
  const effZoomRef = useRef(effZoom);
  useEffect(() => {
    effZoomRef.current = effZoom;
  }, [effZoom]);

  const hideFloatingOverlay = () => {
    if (floatingLayerRef.current) {
      floatingLayerRef.current.style.opacity = "0";
    }
    if (snapVRef.current) snapVRef.current.style.opacity = "0";
    if (snapHRef.current) snapHRef.current.style.opacity = "0";
  };

  useEffect(() => {
    configRef.current = config;
    let cancelled = false;
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const geomKey = getGeometryFingerprint(config);
    const shaderOnlyChange =
      passRef.current !== null &&
      geomKey === lastGeomKeyRef.current &&
      passRef.current.worldRect !== null;

    // Fast path: Grit / Gloss slider changes reuse existing GPU textures directly (<0.3ms)
    if (shaderOnlyChange && canvasRef.current && passRef.current) {
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        passRef.current.compositeCanvas,
        passRef.current.faceMaskCanvas,
        passRef.current.substrateMaskCanvas,
        config,
        passRef.current.canvasW,
        passRef.current.canvasH,
        lightRef.current.x,
        lightRef.current.y,
        passRef.current.passVersion
      );
      return;
    }

    const now = performance.now();
    const rapidScrub = now - lastEditTimeRef.current < 95 && stageReadyRef.current;
    lastEditTimeRef.current = now;

    // Only surface the corner loading badge if fonts/images take >140ms (zero flicker on cached hits)
    const loadingTimer = window.setTimeout(() => {
      if (!cancelled) {
        setLoadingHint(
          config.stamps?.some((s) => s.kind === "upload")
            ? "Preparing artwork..."
            : "Loading font..."
        );
      }
    }, 140);

    const runRender = (interactiveScrub: boolean) => {
      if (cancelled || !canvasRef.current) return;
      const pass = renderInfiniteWorldPass(config, { interactiveScrub });
      passRef.current = pass;
      lastGeomKeyRef.current = geomKey;
      setWorldRect(pass.worldRect);
      setTextWorldBox(pass.textWorldBox);
      setStampWorldBoxes(pass.stampWorldBoxes);

      if (pass.worldRect) {
        sharedStickerEngine.shadePassToCanvas(
          canvasRef.current,
          pass.compositeCanvas,
          pass.faceMaskCanvas,
          pass.substrateMaskCanvas,
          config,
          pass.canvasW,
          pass.canvasH,
          lightRef.current.x,
          lightRef.current.y,
          pass.passVersion
        );
      } else {
        const ctx = canvasRef.current.getContext("2d");
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }

      // Clear any GPU drag overlay right after the fresh settled canvas paints (zero flicker)
      hideFloatingOverlay();
      stageReadyRef.current = true;
      setStageReady(true);
      setLoadingHint(null);
    };

    const stampJobs: Promise<unknown>[] = [];
    if (config.stamps && config.stamps.length > 0) {
      stampJobs.push(ensureStampRendererLoaded());
      for (const s of config.stamps) {
        if (s.kind === "upload" && s.customSrc) {
          stampJobs.push(preloadUploadedStampImage(s.customSrc).catch(() => null));
        }
      }
    }

    Promise.all([loadFontsForConfig(config), ...stampJobs]).finally(() => {
      window.clearTimeout(loadingTimer);
      if (cancelled) return;
      if (rapidScrub) {
        requestAnimationFrame(() => runRender(true));
        settleTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            requestAnimationFrame(() => runRender(false));
          }
        }, 120);
      } else {
        requestAnimationFrame(() => runRender(false));
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(loadingTimer);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [config, lightRef]);

  // Smooth wheel zoom on the infinite Draw.io stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0012;
      setZoom((z) => Math.max(0.25, Math.min(3.0, +(z * (1 + delta)).toFixed(3))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Zero-React-render GPU drag, resize, rotate, and infinite center snap guides
  useEffect(() => {
    const engageFloatingDrag = (drag: ActiveDrag) => {
      drag.engaged = true;
      if (
        !canvasRef.current ||
        !floatingCanvasRef.current ||
        !floatingLayerRef.current ||
        !drag.box
      ) {
        return;
      }

      const currentPass = passRef.current;

      // 1. Draw ONLY the dragged layer ONCE onto the floating GPU overlay canvas
      const snap = renderInfiniteFloatingLayer(
        floatingCanvasRef.current,
        configRef.current,
        drag.targetId,
        currentPass?.textOverlay ?? null
      );

      if (snap) {
        const fl = floatingLayerRef.current;
        drag.overlayOffsetX = snap.offsetX;
        drag.overlayOffsetY = snap.offsetY;
        fl.style.left = `${drag.box.cx}px`;
        fl.style.top = `${drag.box.cy}px`;
        fl.style.width = `${snap.outW}px`;
        fl.style.height = `${snap.outH}px`;
        fl.style.transform = `translate3d(-50%, -50%, 0) rotate(${drag.origRot}deg) translate3d(${drag.overlayOffsetX}px, ${drag.overlayOffsetY}px, 0)`;
        fl.style.opacity = "1";
      }

      // 2. Render background ONCE without the dragged layer, locked to exact worldRect (zero shift)
      const bgPass = renderInfiniteWorldPass(configRef.current, {
        interactiveScrub: true,
        excludeLayerId: drag.targetId,
        lockedWorldRect: currentPass?.worldRect ?? null,
      });
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        bgPass.compositeCanvas,
        bgPass.faceMaskCanvas,
        bgPass.substrateMaskCanvas,
        configRef.current,
        bgPass.canvasW,
        bgPass.canvasH,
        lightRef.current.x,
        lightRef.current.y,
        bgPass.passVersion
      );
    };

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

      const movedPx = Math.hypot(
        e.clientX - drag.startClientX,
        e.clientY - drag.startClientY
      );
      if (!drag.engaged) {
        if (movedPx < 2.5) return;
        engageFloatingDrag(drag);
      }

      const isMain = drag.targetId === MAIN_TEXT_LAYER_ID;
      let nextX = drag.liveX;
      let nextY = drag.liveY;
      let nextScale = drag.liveScale;
      let nextRot = drag.liveRot;

      if (drag.mode === "move") {
        // Truly infinite, unclamped world-space movement at any zoom level
        const dx =
          (e.clientX - drag.startClientX) / (drag.effZoom * WORLD_REF_W);
        const dy =
          (e.clientY - drag.startClientY) / (drag.effZoom * WORLD_REF_H);
        nextX = drag.origX + dx;
        nextY = drag.origY + dy;

        // Magnetic center snap guides (hold Alt to freely position without snap)
        let snappedX = false;
        let snappedY = false;
        if (!e.altKey) {
          if (Math.abs(nextX) < SNAP_THRESHOLD) {
            nextX = 0;
            snappedX = true;
          }
          if (Math.abs(nextY) < SNAP_THRESHOLD) {
            nextY = 0;
            snappedY = true;
          }
        }
        if (snapVRef.current) {
          snapVRef.current.style.opacity = snappedX ? "1" : "0";
        }
        if (snapHRef.current) {
          snapHRef.current.style.opacity = snappedY ? "1" : "0";
        }
      } else if (drag.mode === "scale") {
        const dist = Math.hypot(
          e.clientX - drag.centerClientX,
          e.clientY - drag.centerClientY
        );
        const ratio = dist / Math.max(isMain ? 16 : 12, drag.startDist);
        nextScale = isMain
          ? Math.max(0.25, Math.min(2.2, drag.origScale * ratio))
          : Math.max(0.12, Math.min(1.8, drag.origScale * ratio));
      } else if (drag.mode === "rotate") {
        const angle =
          (Math.atan2(
            e.clientY - drag.centerClientY,
            e.clientX - drag.centerClientX
          ) *
            180) /
          Math.PI;
        let rawRot = drag.origRot + (angle - drag.startAngle);
        while (rawRot > 180) rawRot -= 360;
        while (rawRot < -180) rawRot += 360;
        if (!e.altKey && Math.abs(rawRot) < 3) rawRot = 0;
        nextRot = isMain
          ? Math.max(-45, Math.min(45, Math.round(rawRot)))
          : Math.round(rawRot);
      }

      drag.liveX = nextX;
      drag.liveY = nextY;
      drag.liveScale = nextScale;
      drag.liveRot = nextRot;

      // Pure GPU compositor transform in exact world CSS pixels (0 React renders, 0 clipping)
      const tx = (nextX - drag.origX) * WORLD_REF_W;
      const ty = (nextY - drag.origY) * WORLD_REF_H;
      const sRatio = nextScale / Math.max(0.01, drag.origScale);

      if (floatingLayerRef.current) {
        floatingLayerRef.current.style.transform = `translate3d(calc(-50% + ${tx}px), calc(-50% + ${ty}px), 0) rotate(${nextRot}deg) scale(${sRatio}) translate3d(${drag.overlayOffsetX}px, ${drag.overlayOffsetY}px, 0)`;
      }

      const boxEl = hitboxRefs.current[drag.targetId];
      if (boxEl) {
        boxEl.style.transform = `translate3d(calc(-50% + ${tx}px), calc(-50% + ${ty}px), 0) rotate(${nextRot}deg) scale(${sRatio})`;
      }
    };

    const onWindowPointerUp = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      setIsPanning(false);

      if (snapVRef.current) snapVRef.current.style.opacity = "0";
      if (snapHRef.current) snapHRef.current.style.opacity = "0";

      if (!drag || drag.mode === "pan" || !drag.engaged) return;

      const boxEl = hitboxRefs.current[drag.targetId];
      if (boxEl) {
        boxEl.style.transform = `translate(-50%, -50%) rotate(${drag.liveRot}deg)`;
      }

      const changed =
        Math.abs(drag.liveX - drag.origX) > 0.0005 ||
        Math.abs(drag.liveY - drag.origY) > 0.0005 ||
        Math.abs(drag.liveScale - drag.origScale) > 0.0005 ||
        drag.liveRot !== drag.origRot;

      if (!changed) {
        if (passRef.current && canvasRef.current && passRef.current.worldRect) {
          sharedStickerEngine.shadePassToCanvas(
            canvasRef.current,
            passRef.current.compositeCanvas,
            passRef.current.faceMaskCanvas,
            passRef.current.substrateMaskCanvas,
            configRef.current,
            passRef.current.canvasW,
            passRef.current.canvasH,
            lightRef.current.x,
            lightRef.current.y,
            passRef.current.passVersion
          );
        }
        hideFloatingOverlay();
        return;
      }

      // Single clean commit on pointerup -> stays at exact dropped infinite world position
      if (drag.targetId === MAIN_TEXT_LAYER_ID) {
        onChangeMainTextTransform({
          textX: drag.liveX,
          textY: drag.liveY,
          textScale: drag.liveScale,
          rotation: drag.liveRot,
        });
      } else {
        onChangeStamp(drag.targetId, {
          x: drag.liveX,
          y: drag.liveY,
          scale: drag.liveScale,
          rotation: drag.liveRot,
        });
      }
    };

    window.addEventListener("pointermove", onWindowPointerMove);
    window.addEventListener("pointerup", onWindowPointerUp);
    window.addEventListener("pointercancel", onWindowPointerUp);
    return () => {
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", onWindowPointerUp);
      window.removeEventListener("pointercancel", onWindowPointerUp);
    };
  }, [onChangeStamp, onChangeMainTextTransform, lightRef]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) return;
    if (!passRef.current || !canvasRef.current || !passRef.current.worldRect) return;
    if (!needsShaderPass(configRef.current)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    lightRef.current = { x: nx, y: ny };

    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (!passRef.current || !canvasRef.current || !passRef.current.worldRect) return;
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        passRef.current.compositeCanvas,
        passRef.current.faceMaskCanvas,
        passRef.current.substrateMaskCanvas,
        configRef.current,
        passRef.current.canvasW,
        passRef.current.canvasH,
        lightRef.current.x,
        lightRef.current.y,
        passRef.current.passVersion
      );
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startStagePan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    setIsPanning(true);
    dragRef.current = {
      mode: "pan",
      targetId: "__stage__",
      engaged: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      origScale: 1,
      origRot: 0,
      liveX: pan.x,
      liveY: pan.y,
      liveScale: 1,
      liveRot: 0,
      centerClientX: 0,
      centerClientY: 0,
      startDist: 1,
      startAngle: 0,
      effZoom: effZoomRef.current,
      box: null,
      overlayOffsetX: 0,
      overlayOffsetY: 0,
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
    box: WorldBox
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const originEl = worldOriginRef.current;
    if (!originEl) return;
    onSelectLayer(targetId);

    const originRect = originEl.getBoundingClientRect();
    const z = effZoomRef.current;
    const centerClientX = originRect.left + box.cx * z;
    const centerClientY = originRect.top + box.cy * z;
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
      engaged: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX,
      origY,
      origScale,
      origRot,
      liveX: origX,
      liveY: origY,
      liveScale: origScale,
      liveRot: origRot,
      centerClientX,
      centerClientY,
      startDist,
      startAngle,
      effZoom: z,
      box,
      overlayOffsetX: 0,
      overlayOffsetY: 0,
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
    const originEl = worldOriginRef.current;
    if (!originEl) {
      onDropLibraryItem(payload, 0, -0.18);
      return;
    }
    const originRect = originEl.getBoundingClientRect();
    const z = effZoomRef.current;
    const nx = (e.clientX - originRect.left) / (z * WORLD_REF_W);
    const ny = (e.clientY - originRect.top) / (z * WORLD_REF_H);
    onDropLibraryItem(payload, nx, ny);
  };

  const stamps = config.stamps ?? [];
  const isEmptyCanvas =
    config.text.trim().length === 0 &&
    stamps.length === 0 &&
    config.substrate === "diecut";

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
      style={{
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
      className={`relative flex flex-1 w-full items-center justify-center overflow-hidden select-none pb-20 pt-16 px-6 transition-[padding] duration-200 ${
        isPanning ? "cursor-grabbing" : "cursor-default"
      } ${sidebarOpen ? "xl:pl-[316px]" : ""} ${
        dragOver ? "ring-2 ring-inset ring-pink-vivid/60" : ""
      } ${BACKDROP_CLASS[backdrop]}`}
    >
      {/* True Infinite Draw.io World Origin (ZERO container box, ZERO border, ZERO clipping wall) */}
      <div
        ref={worldOriginRef}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y + dockOffsetY}px, 0) scale(${effZoom})`,
        }}
        className={`relative z-10 h-0 w-0 overflow-visible will-change-transform ${
          isPanning ? "" : "transition-transform duration-150 ease-out"
        }`}
      >
        {/* Dynamic Tight-Fit Artwork Canvas (floats freely at exact worldRect, never clips) */}
        <canvas
          ref={canvasRef}
          style={
            worldRect
              ? {
                  left: `${worldRect.x}px`,
                  top: `${worldRect.y}px`,
                  width: `${worldRect.w}px`,
                  height: `${worldRect.h}px`,
                }
              : { width: 0, height: 0, opacity: 0 }
          }
          className={`pointer-events-none absolute block max-w-none transition-opacity duration-200 ${
            stageReady && worldRect ? "opacity-100" : "opacity-0"
          }`}
          aria-label={`Sticker canvas: ${config.text || "Blank canvas"}`}
        />

        {/* Infinite Magnetic Center Snap Guides (GPU opacity-only, 0 React renders during drag) */}
        <div
          ref={snapVRef}
          style={{ opacity: 0, left: 0, top: "-4000px", height: "8000px" }}
          className="pointer-events-none absolute w-[1px] -translate-x-1/2 bg-pink-vivid/80 shadow-[0_0_8px_rgba(253,42,176,0.65)] transition-opacity duration-75"
        />
        <div
          ref={snapHRef}
          style={{ opacity: 0, top: 0, left: "-4000px", width: "8000px" }}
          className="pointer-events-none absolute h-[1px] -translate-y-1/2 bg-pink-vivid/80 shadow-[0_0_8px_rgba(253,42,176,0.65)] transition-opacity duration-75"
        />

        {/* GPU-Composited Floating Drag Layer (glides anywhere in infinite space at 120fps) */}
        <div
          ref={floatingLayerRef}
          style={{ opacity: 0 }}
          className="pointer-events-none absolute z-10 will-change-transform"
        >
          <canvas
            ref={floatingCanvasRef}
            className="block h-full w-full drop-shadow-[0_10px_20px_rgba(0,0,0,0.4)]"
          />
        </div>

        {/* Subtle non-blocking initial skeleton while Studio's first font/canvas mounts */}
        {!stageReady && !isEmptyCanvas ? (
          <div className="pointer-events-none absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2">
            <div className="h-44 w-72 sm:h-52 sm:w-96 rounded-[14px] border border-white/10 bg-white/[0.03] animate-pulse flex items-center justify-center">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ash-dark">
                {loadingHint ?? "Pressing canvas..."}
              </span>
            </div>
          </div>
        ) : null}

        {/* Blank Canvas Empty State Guide (centered at infinite world origin 0,0) */}
        {isEmptyCanvas ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-[340px]"
          >
            <div className="relative flex flex-col items-center rounded-[12px] border border-dashed border-white/20 bg-spray/75 px-6 py-7 text-center backdrop-blur-sm">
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
        {textWorldBox ? (
          <div
            ref={(el) => {
              hitboxRefs.current[MAIN_TEXT_LAYER_ID] = el;
            }}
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
                textWorldBox
              )
            }
            style={{
              left: `${textWorldBox.cx}px`,
              top: `${textWorldBox.cy}px`,
              width: `${textWorldBox.w}px`,
              height: `${textWorldBox.h}px`,
              transform: `translate(-50%, -50%) rotate(${config.rotation}deg)`,
              touchAction: "none",
            }}
            title="Drag to move text layer (Arrows to nudge, Alt to bypass center snap)"
            className={`absolute z-20 cursor-grab active:cursor-grabbing rounded-[6px] transition-[border-color] will-change-transform ${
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
                      textWorldBox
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
                      textWorldBox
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
          const box = stampWorldBoxes[stamp.id];
          if (!box) return null;
          const isSelected = selectedLayerId === stamp.id;

          return (
            <div
              key={stamp.id}
              ref={(el) => {
                hitboxRefs.current[stamp.id] = el;
              }}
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
                  box
                )
              }
              style={{
                left: `${box.cx}px`,
                top: `${box.cy}px`,
                width: `${box.w}px`,
                height: `${box.h}px`,
                transform: `translate(-50%, -50%) rotate(${stamp.rotation}deg)`,
                touchAction: "none",
              }}
              title={`Drag to move ${stamp.label} (Arrows to nudge, Alt to bypass snap)`}
              className={`absolute z-20 cursor-grab active:cursor-grabbing rounded-[6px] transition-[border-color] will-change-transform ${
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
                        box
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
                        box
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

      {/* Subtle non-blocking loading indicator during async font / upload decode */}
      {loadingHint && stageReady ? (
        <div
          role="status"
          aria-live="polite"
          className="anim-fade pointer-events-none fixed bottom-22 right-4 z-30 flex items-center gap-2 rounded-[8px] spray-dock px-3 py-1.5 font-mono text-[11px] text-wall"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-pink-vivid animate-pulse" />
          <span>{loadingHint}</span>
        </div>
      ) : null}

      {/* Draw.io Bottom-Right Zoom & Pan Reset Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed bottom-4 right-4 z-30 hidden sm:flex items-center gap-0.5 rounded-[10px] spray-dock p-1 font-mono text-[11px]"
      >
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))}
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
          onClick={() => setZoom((z) => Math.min(3.0, +(z + 0.15).toFixed(2)))}
          className="press-btn flex h-7 w-7 items-center justify-center rounded-[6px] text-ash-dark hover:bg-spray-hover hover:text-wall"
        >
          +
        </button>
      </div>
    </div>
  );
});
