"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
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
import { isCardSubstrate } from "@/engine/substrates";
import { needsShaderPass, sharedStickerEngine } from "@/engine/webglPipeline";
import { areFontsLoadedForConfig, loadFontsForConfig } from "@/lib/fontLoader";
import {
  areStampsLoadedForConfig,
  preloadStampsForConfig,
} from "@/engine/stampRegistry";
import { GuidanceIcon, type GuidanceIconName } from "./GuidanceIcon";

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
  onChangeMainText: (text: string) => void;
  onChangeMainTextTransform: (patch: {
    textX?: number;
    textY?: number;
    textScale?: number;
    rotation?: number;
    textOpacity?: number;
  }) => void;
  onDeleteMainText?: () => void;
  onDuplicateMainText?: () => void;
  onDuplicateStamp?: (id: string) => void;
  onDeleteStamp?: (id: string) => void;
  onMoveStampOrder?: (id: string, dir: "up" | "down") => void;
  onUnlockDieCut?: () => void;
  onOpenPanel?: (panel: "text" | "style" | "finish" | "accents") => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onResetBlank?: () => void;
  onDropLibraryItem?: (payload: string, normX: number, normY: number) => void;
  onQuickUploadFile?: (files: FileList) => void;
  onAddQuickText?: () => void;
  onOpenComponents?: () => void;
  onStageClick?: () => void;
}

type ContextMenuState =
  | { kind: "main-text"; x: number; y: number }
  | { kind: "stamp"; stampId: string; x: number; y: number }
  | { kind: "card"; x: number; y: number }
  | { kind: "stage"; x: number; y: number };

interface InlineEditState {
  targetId: string; // MAIN_TEXT_LAYER_ID or stamp.id
  clientX: number;
  clientY: number;
  originalText: string;
  draft: string;
  multiline: boolean;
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
 * Fast primitive fingerprint of every config field that affects the 2D geometry
 * pass (zero JSON.stringify allocation per slider tick). Excludes shader-only
 * uniforms (grit, gritIntensity, chromeGloss within the same bevel state) so
 * scrubbing Grit or Gloss skips 2D rasterization completely.
 */
function getGeometryFingerprint(c: StickerConfig): string {
  const hs = c.hardOffsetShadow
    ? `${c.hardOffsetShadow.dx},${c.hardOffsetShadow.dy},${c.hardOffsetShadow.color}`
    : "";
  let stampsSig = "";
  const stamps = c.stamps;
  if (stamps && stamps.length > 0) {
    const parts: string[] = [];
    for (let i = 0; i < stamps.length; i++) {
      const s = stamps[i];
      parts.push(
        `${s.id}:${s.kind}:${s.x}:${s.y}:${s.scale}:${s.rotation}:${s.color}:${s.accentColor}:${s.layer}:${s.flipX ? 1 : 0}:${s.flipY ? 1 : 0}:${s.opacity ?? 1}:${s.text ?? ""}:${s.fontFamily ?? ""}:${s.outlineWidth ?? 0}:${s.customSrc ? s.customSrc.length : 0}`
      );
    }
    stampsSig = parts.join(";");
  }

  return [
    c.presetId,
    c.text,
    c.fontFamily,
    c.fontWeight,
    c.uppercase ? 1 : 0,
    c.letterSpacing,
    c.lineHeight,
    c.scaleX,
    c.scaleY,
    c.skewX,
    c.rotation,
    c.warp,
    c.warpStrength,
    c.material,
    c.fillColor,
    c.fillColor2,
    c.fillColor3,
    c.outlineColor,
    c.outlineWidth,
    c.innerHighlight ? 1 : 0,
    c.highlightStyle ?? "",
    c.gradientDirection ?? "",
    c.hollowFill ? 1 : 0,
    c.forcefieldColor ?? "",
    c.forcefieldWidth ?? 0,
    c.forcefieldOuterInk ?? "",
    c.extrudeOutline ? 1 : 0,
    hs,
    c.glowColor ?? "",
    c.verticalStack ? 1 : 0,
    c.autoStack ? 1 : 0,
    c.sphereExtrude ? 1 : 0,
    c.bleedOverSubstrate ? 1 : 0,
    c.extrudeDepth,
    c.extrudeAngle,
    c.extrudeColor,
    c.substrate,
    c.dieCutColor,
    c.dieCutWidth,
    c.labelAccentColor,
    c.labelTopText,
    c.labelSubText ?? "",
    c.labelCodeText ?? "",
    c.labelFromText ?? "",
    c.labelToText ?? "",
    c.labelFooterText ?? "",
    c.ornament,
    c.ornamentColor,
    c.textX ?? 0,
    c.textY ?? 0,
    c.textScale ?? 1,
    c.textOpacity ?? 1,
    needsFaceBevel(c) ? 1 : 0,
    stampsSig,
  ].join("|");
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
  onChangeMainText,
  onChangeMainTextTransform,
  onDeleteMainText,
  onDuplicateMainText,
  onDuplicateStamp,
  onDeleteStamp,
  onMoveStampOrder,
  onUnlockDieCut,
  onOpenPanel,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onResetBlank,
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
  const inlineInputRef = useRef<HTMLTextAreaElement | null>(null);

  const passRef = useRef<InfiniteWorldPassResult | null>(null);
  const configRef = useRef<StickerConfig>(config);
  const rafRef = useRef<number | null>(null);
  const renderRafRef = useRef<number | null>(null);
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
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [inlineEdit, setInlineEdit] = useState<InlineEditState | null>(null);
  const inlineEditRef = useRef<InlineEditState | null>(null);
  useEffect(() => {
    inlineEditRef.current = inlineEdit;
  }, [inlineEdit]);

  const openInlineEditor = useCallback(
    (targetId: string, anchorClientX?: number, anchorClientY?: number) => {
      setContextMenu(null);
      const originEl = worldOriginRef.current;
      const originRect = originEl?.getBoundingClientRect();
      const z = effZoomRef.current;

      let cx = anchorClientX ?? window.innerWidth / 2;
      let cy = anchorClientY ?? window.innerHeight / 2;

      if (targetId === MAIN_TEXT_LAYER_ID) {
        onSelectLayer(MAIN_TEXT_LAYER_ID);
        if (originRect && textWorldBox) {
          cx = originRect.left + textWorldBox.cx * z;
          // Anchor cleanly BELOW the text box so the user watches the live sticker update unobstructed
          cy = originRect.top + (textWorldBox.cy + textWorldBox.h / 2) * z + 18;
        }
        const cur = configRef.current.text;
        setInlineEdit({
          targetId: MAIN_TEXT_LAYER_ID,
          clientX: cx,
          clientY: cy,
          originalText: cur,
          draft: cur,
          multiline: true,
        });
        return;
      }

      const stamp = (configRef.current.stamps ?? []).find(
        (s) => s.id === targetId && s.kind === "text"
      );
      if (!stamp) return;
      onSelectLayer(stamp.id);
      const box = stampWorldBoxes[stamp.id];
      if (originRect && box) {
        cx = originRect.left + box.cx * z;
        cy = originRect.top + (box.cy + box.h / 2) * z + 18;
      }
      const cur = stamp.text ?? stamp.label ?? "";
      setInlineEdit({
        targetId: stamp.id,
        clientX: cx,
        clientY: cy,
        originalText: cur,
        draft: cur,
        multiline: false,
      });
    },
    [onSelectLayer, textWorldBox, stampWorldBoxes]
  );

  const commitInlineEdit = useCallback(() => {
    setInlineEdit(null);
  }, []);

  const cancelInlineEdit = useCallback(() => {
    const cur = inlineEditRef.current;
    setInlineEdit(null);
    if (!cur) return;
    if (cur.targetId === MAIN_TEXT_LAYER_ID) {
      onChangeMainText(cur.originalText);
    } else {
      onChangeStamp(cur.targetId, {
        text: cur.originalText,
        label: cur.originalText.trim().slice(0, 22) || "Text",
      });
    }
  }, [onChangeMainText, onChangeStamp]);

  const handleInlineDraftChange = useCallback(
    (nextVal: string) => {
      const cur = inlineEditRef.current;
      if (!cur) return;
      if (cur.targetId === MAIN_TEXT_LAYER_ID) {
        setInlineEdit({ ...cur, draft: nextVal });
        onChangeMainText(nextVal);
      } else {
        const single = nextVal.replace(/\r?\n/g, " ");
        setInlineEdit({ ...cur, draft: single });
        onChangeStamp(cur.targetId, {
          text: single,
          label: single.trim().slice(0, 22) || "Text",
        });
      }
    },
    [onChangeMainText, onChangeStamp]
  );

  // Auto-focus and select all text whenever inline editor opens
  useEffect(() => {
    if (!inlineEdit) return;
    const id = requestAnimationFrame(() => {
      const el = inlineInputRef.current;
      if (el) {
        el.focus();
        el.select();
      }
    });
    return () => cancelAnimationFrame(id);
  }, [inlineEdit?.targetId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dismiss context menu cleanly on Escape, scroll, or window resize/blur
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [contextMenu]);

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
    const rapidScrub = now - lastEditTimeRef.current < 150 && stageReadyRef.current;
    lastEditTimeRef.current = now;

    if (renderRafRef.current !== null) {
      cancelAnimationFrame(renderRafRef.current);
      renderRafRef.current = null;
    }

    const runRender = (interactiveScrub: boolean) => {
      renderRafRef.current = null;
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

    const scheduleRender = () => {
      if (cancelled) return;
      if (rapidScrub) {
        renderRafRef.current = requestAnimationFrame(() => runRender(true));
        settleTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            renderRafRef.current = requestAnimationFrame(() => runRender(false));
          }
        }, 110);
      } else {
        renderRafRef.current = requestAnimationFrame(() => runRender(false));
      }
    };

    // Synchronous cache-hit fast path: skip Promise.all & timer churn when font + stamps are ready
    const assetsReady =
      areFontsLoadedForConfig(config) && areStampsLoadedForConfig(config);

    let loadingTimer: number | null = null;
    if (assetsReady) {
      scheduleRender();
    } else {
      // Only surface the corner loading badge if fonts/images take >140ms (zero flicker on cached hits)
      loadingTimer = window.setTimeout(() => {
        if (!cancelled) {
          setLoadingHint(
            config.stamps?.some((s) => s.kind === "upload")
              ? "Preparing artwork..."
              : "Loading font..."
          );
        }
      }, 140);

      Promise.all([
        loadFontsForConfig(config),
        preloadStampsForConfig(config),
      ]).finally(() => {
        if (loadingTimer !== null) window.clearTimeout(loadingTimer);
        scheduleRender();
      });
    }

    return () => {
      cancelled = true;
      if (loadingTimer !== null) window.clearTimeout(loadingTimer);
      if (renderRafRef.current !== null) {
        cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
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
      setContextMenu(null);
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
    setContextMenu(null);
    if (inlineEdit) commitInlineEdit();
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
    // Only primary left button initiates drag/resize/rotate; right-click opens context menu cleanly
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setContextMenu(null);
    if (inlineEdit && inlineEdit.targetId !== targetId) {
      commitInlineEdit();
    }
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
  const isCard = isCardSubstrate(config.substrate);
  const isEmptyCanvas =
    config.text.trim().length === 0 &&
    stamps.length === 0 &&
    config.substrate === "diecut";

  const openContextMenuAt = (state: ContextMenuState) => {
    if (inlineEdit) commitInlineEdit();
    setContextMenu(state);
  };

  const contextStamp =
    contextMenu?.kind === "stamp"
      ? stamps.find((s) => s.id === contextMenu.stampId) ?? null
      : null;
  const contextStampIdx = contextStamp
    ? stamps.findIndex((s) => s.id === contextStamp.id)
    : -1;

  // Viewport-clamped geometry for context menu & inline text editor
  const menuW = 248;
  const menuEstH =
    contextMenu?.kind === "stamp"
      ? 356
      : contextMenu?.kind === "main-text"
        ? 290
        : 240;
  const clampedMenuX =
    contextMenu && typeof window !== "undefined"
      ? Math.max(12, Math.min(contextMenu.x, window.innerWidth - menuW - 12))
      : 0;
  const clampedMenuY =
    contextMenu && typeof window !== "undefined"
      ? Math.max(64, Math.min(contextMenu.y, window.innerHeight - menuEstH - 12))
      : 0;

  const editorW = 304;
  const editorEstH = inlineEdit?.multiline ? 136 : 100;
  const clampedEditorX =
    inlineEdit && typeof window !== "undefined"
      ? Math.max(
          16,
          Math.min(inlineEdit.clientX - editorW / 2, window.innerWidth - editorW - 16)
        )
      : 0;
  const clampedEditorY =
    inlineEdit && typeof window !== "undefined"
      ? Math.max(
          72,
          Math.min(inlineEdit.clientY, window.innerHeight - editorEstH - 88)
        )
      : 0;

  const renderMenuButton = (
    label: string,
    icon: GuidanceIconName,
    onClick: () => void,
    opts?: { shortcut?: string; destructive?: boolean; disabled?: boolean }
  ) => (
    <button
      key={label}
      type="button"
      role="menuitem"
      disabled={opts?.disabled}
      onClick={(e) => {
        e.stopPropagation();
        setContextMenu(null);
        onClick();
      }}
      className={`flex w-full items-center justify-between gap-3 rounded-[6px] px-2.5 py-1.5 text-left text-[12px] font-medium whitespace-nowrap transition-colors duration-100 disabled:pointer-events-none disabled:opacity-35 ${
        opts?.destructive
          ? "text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
          : "text-wall hover:bg-pink-228 hover:text-white"
      }`}
    >
      <span className="flex items-center gap-2">
        <GuidanceIcon name={icon} size={14} className="shrink-0 opacity-85" />
        <span>{label}</span>
      </span>
      {opts?.shortcut ? (
        <span className="shrink-0 font-mono text-[10px] opacity-60">{opts.shortcut}</span>
      ) : null}
    </button>
  );

  return (
    <div
      ref={stageRef}
      onPointerDown={startStagePan}
      onClick={() => {
        setContextMenu(null);
        if (inlineEdit) commitInlineEdit();
        onSelectLayer(null);
        onStageClick?.();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        openContextMenuAt({ kind: "stage", x: e.clientX, y: e.clientY });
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

        {/* Card Substrate Interactive Hitbox (supports right-click on card & double-click on Daisy Ring) */}
        {isCard ? (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setContextMenu(null);
              if (inlineEdit) commitInlineEdit();
              onSelectLayer(
                config.substrate === "daisy-ring" ? MAIN_TEXT_LAYER_ID : null
              );
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (
                config.substrate === "daisy-ring" ||
                config.text.trim().length === 0
              ) {
                openInlineEditor(MAIN_TEXT_LAYER_ID, e.clientX, e.clientY);
              } else {
                onOpenPanel?.("text");
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openContextMenuAt(
                config.substrate === "daisy-ring"
                  ? { kind: "main-text", x: e.clientX, y: e.clientY }
                  : { kind: "card", x: e.clientX, y: e.clientY }
              );
            }}
            style={{
              left: "0px",
              top: "0px",
              width: `${WORLD_REF_W * 0.84}px`,
              height: `${WORLD_REF_H * 0.86}px`,
              transform: "translate(-50%, -50%)",
            }}
            title={
              config.substrate === "daisy-ring"
                ? "Double-click to edit curved ring text · Right-click for menu"
                : "Double-click to edit card labels · Right-click for menu"
            }
            className="absolute z-[15] cursor-default rounded-[12px]"
          />
        ) : null}

        {/* Free-Edit Hitbox for Main Typography Layer */}
        {textWorldBox ? (
          <div
            data-layer-id={MAIN_TEXT_LAYER_ID}
            ref={(el) => {
              hitboxRefs.current[MAIN_TEXT_LAYER_ID] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              setContextMenu(null);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              openInlineEditor(MAIN_TEXT_LAYER_ID, e.clientX, e.clientY);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onSelectLayer(MAIN_TEXT_LAYER_ID);
              openContextMenuAt({
                kind: "main-text",
                x: e.clientX,
                y: e.clientY,
              });
            }}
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
            title="Drag to move · Double-click to edit text · Right-click for menu"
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
              data-layer-id={stamp.id}
              ref={(el) => {
                hitboxRefs.current[stamp.id] = el;
              }}
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (stamp.kind === "text") {
                  openInlineEditor(stamp.id, e.clientX, e.clientY);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelectLayer(stamp.id);
                openContextMenuAt({
                  kind: "stamp",
                  stampId: stamp.id,
                  x: e.clientX,
                  y: e.clientY,
                });
              }}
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
              title={
                stamp.kind === "text"
                  ? "Drag to move · Double-click to edit text · Right-click for menu"
                  : `Drag to move ${stamp.label} · Right-click for menu`
              }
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

      {/* Inline Double-Click Floating Text Editor */}
      {inlineEdit ? (
        <div
          role="dialog"
          aria-label="Edit sticker text"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          style={{
            left: `${clampedEditorX}px`,
            top: `${clampedEditorY}px`,
            width: `${editorW}px`,
          }}
          className="anim-fade fixed z-50 rounded-[10px] border border-pink-vivid/75 bg-[#121115] p-2.5 shadow-[0_20px_48px_rgba(0,0,0,0.72)]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-pink-vivid">
              {inlineEdit.targetId === MAIN_TEXT_LAYER_ID
                ? "Edit Sticker Text"
                : "Edit Text Layer"}
            </span>
            <div className="flex items-center gap-1">
              {isCard && inlineEdit.targetId === MAIN_TEXT_LAYER_ID ? (
                <button
                  type="button"
                  onClick={() => {
                    commitInlineEdit();
                    onOpenPanel?.("text");
                  }}
                  className="rounded-[5px] px-1.5 py-0.5 font-mono text-[10px] text-ash-dark hover:bg-spray-hover hover:text-wall"
                >
                  Card labels
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Cancel edit"
                onClick={cancelInlineEdit}
                className="flex h-5 w-5 items-center justify-center rounded-[5px] text-ash-dark hover:bg-spray-hover hover:text-wall"
              >
                <GuidanceIcon name="remove-x-cross" size={11} />
              </button>
            </div>
          </div>

          <textarea
            ref={inlineInputRef}
            rows={inlineEdit.multiline ? 2 : 1}
            maxLength={inlineEdit.multiline ? 42 : 28}
            value={inlineEdit.draft}
            onChange={(e) => handleInlineDraftChange(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") {
                e.preventDefault();
                cancelInlineEdit();
                return;
              }
              if (
                e.key === "Enter" &&
                (!inlineEdit.multiline || e.ctrlKey || e.metaKey)
              ) {
                e.preventDefault();
                commitInlineEdit();
              }
            }}
            placeholder="Type your tag..."
            className="w-full resize-none rounded-[7px] border border-hairline-dark bg-spray px-2.5 py-2 font-mono text-[13px] text-wall placeholder:text-ash-dark/45 focus:border-pink-vivid focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] text-ash-dark">
              {inlineEdit.multiline
                ? "Enter newline · Ctrl+Enter done"
                : "Enter done · Esc cancel"}
            </span>
            <button
              type="button"
              onClick={commitInlineEdit}
              className="press-btn rounded-[6px] bg-pink-228 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-pink-vivid"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}

      {/* Custom Right-Click Context Menu */}
      {contextMenu ? (
        <div
          role="menu"
          aria-label="Canvas context menu"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            left: `${clampedMenuX}px`,
            top: `${clampedMenuY}px`,
            width: `${menuW}px`,
          }}
          className="anim-fade fixed z-50 rounded-[10px] border border-white/15 bg-[#121115] p-1.5 shadow-[0_20px_48px_rgba(0,0,0,0.72)]"
        >
          {contextMenu.kind === "main-text" ? (
            <>
              {renderMenuButton(
                "Edit text",
                "pen",
                () => openInlineEditor(MAIN_TEXT_LAYER_ID, contextMenu.x, contextMenu.y),
                { shortcut: "Dbl-click" }
              )}
              {renderMenuButton("Style & font", "tools", () =>
                onOpenPanel?.("style")
              )}
              {onDuplicateMainText
                ? renderMenuButton(
                    "Duplicate as text layer",
                    "more-add-plus",
                    onDuplicateMainText,
                    { shortcut: "Ctrl+D" }
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {renderMenuButton("Center on canvas", "gallery", () =>
                onChangeMainTextTransform({ textX: 0, textY: 0 })
              )}
              {renderMenuButton("Reset transform", "recycling", () =>
                onChangeMainTextTransform({
                  textX: 0,
                  textY: 0,
                  textScale: 1,
                  rotation: 0,
                  textOpacity: 1,
                })
              )}
              {isCard && onUnlockDieCut
                ? renderMenuButton(
                    "Switch to free die-cut",
                    "card",
                    onUnlockDieCut
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {onDeleteMainText
                ? renderMenuButton("Delete text", "bin", onDeleteMainText, {
                    shortcut: "Del",
                    destructive: true,
                  })
                : null}
            </>
          ) : null}

          {contextMenu.kind === "stamp" && contextStamp ? (
            <>
              {contextStamp.kind === "text"
                ? renderMenuButton(
                    "Edit text",
                    "pen",
                    () =>
                      openInlineEditor(
                        contextStamp.id,
                        contextMenu.x,
                        contextMenu.y
                      ),
                    { shortcut: "Dbl-click" }
                  )
                : null}
              {onDuplicateStamp
                ? renderMenuButton(
                    "Duplicate",
                    "more-add-plus",
                    () => onDuplicateStamp(contextStamp.id),
                    { shortcut: "Ctrl+D" }
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {renderMenuButton(
                contextStamp.layer === "front" ? "Send behind text" : "Bring in front of text",
                contextStamp.layer === "front" ? "down-arrow" : "up-arrow",
                () =>
                  onChangeStamp(contextStamp.id, {
                    layer: contextStamp.layer === "front" ? "back" : "front",
                  })
              )}
              {onMoveStampOrder
                ? renderMenuButton(
                    "Move forward",
                    "up-arrow",
                    () => onMoveStampOrder(contextStamp.id, "up"),
                    { disabled: contextStampIdx >= stamps.length - 1 }
                  )
                : null}
              {onMoveStampOrder
                ? renderMenuButton(
                    "Move backward",
                    "down-arrow",
                    () => onMoveStampOrder(contextStamp.id, "down"),
                    { disabled: contextStampIdx <= 0 }
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {renderMenuButton("Flip horizontal", "right-arrow", () =>
                onChangeStamp(contextStamp.id, { flipX: !contextStamp.flipX })
              )}
              {renderMenuButton("Flip vertical", "down-arrow", () =>
                onChangeStamp(contextStamp.id, { flipY: !contextStamp.flipY })
              )}
              {renderMenuButton("Center on canvas", "gallery", () =>
                onChangeStamp(contextStamp.id, { x: 0, y: 0 })
              )}
              {renderMenuButton("Reset angle & size", "recycling", () =>
                onChangeStamp(contextStamp.id, {
                  rotation: 0,
                  scale: 0.36,
                  opacity: 1,
                })
              )}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {onDeleteStamp
                ? renderMenuButton(
                    "Delete layer",
                    "bin",
                    () => onDeleteStamp(contextStamp.id),
                    { shortcut: "Del", destructive: true }
                  )
                : null}
            </>
          ) : null}

          {contextMenu.kind === "card" ? (
            <>
              {renderMenuButton(
                "Edit text",
                "pen",
                () =>
                  openInlineEditor(
                    MAIN_TEXT_LAYER_ID,
                    contextMenu.x,
                    contextMenu.y
                  ),
                { shortcut: "Dbl-click" }
              )}
              {renderMenuButton("Edit card labels", "card", () =>
                onOpenPanel?.("text")
              )}
              {onUnlockDieCut
                ? renderMenuButton(
                    "Switch to free die-cut",
                    "tools",
                    onUnlockDieCut
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {onAddQuickText
                ? renderMenuButton("Add text layer", "more-add-plus", onAddQuickText)
                : null}
              {onOpenComponents
                ? renderMenuButton("Components & stickers", "gallery", onOpenComponents)
                : null}
              {onResetBlank ? (
                <>
                  <div className="my-1 h-[1px] bg-hairline-dark" />
                  {renderMenuButton("Clear to blank canvas", "bin", onResetBlank, {
                    destructive: true,
                  })}
                </>
              ) : null}
            </>
          ) : null}

          {contextMenu.kind === "stage" ? (
            <>
              {onAddQuickText
                ? renderMenuButton("Add text layer", "pen", onAddQuickText)
                : null}
              {onOpenComponents
                ? renderMenuButton("Components & stickers", "gallery", onOpenComponents)
                : null}
              {renderMenuButton(
                "Reset zoom & center",
                "recycling",
                () => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                },
                { shortcut: `${Math.round(zoom * 100)}%` }
              )}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {onUndo
                ? renderMenuButton("Undo", "left-angle-arrow", onUndo, {
                    shortcut: "Ctrl+Z",
                    disabled: !canUndo,
                  })
                : null}
              {onRedo
                ? renderMenuButton("Redo", "right-arrow", onRedo, {
                    shortcut: "Ctrl+Y",
                    disabled: !canRedo,
                  })
                : null}
              {!isEmptyCanvas && onResetBlank ? (
                <>
                  <div className="my-1 h-[1px] bg-hairline-dark" />
                  {renderMenuButton("Clear canvas", "bin", onResetBlank, {
                    destructive: true,
                  })}
                </>
              ) : null}
            </>
          ) : null}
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
