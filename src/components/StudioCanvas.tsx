"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  BackdropType,
  BrushType,
  StickerConfig,
  StickerStamp,
} from "@/presets/types";
import {
  drawLivePreviewStroke,
  mergeStrokeIntoStamp,
  normalizeRawStrokeToStamp,
} from "@/engine/freehandStroke";
import {
  WORLD_REF_H,
  WORLD_REF_W,
  needsFaceBevel,
  renderBaseTemplateLayer,
  renderMainTextLayerPass,
  type BaseTemplatePassResult,
  type MainTextLayerPassResult,
  type PixelBounds,
  type WorldBox,
} from "@/engine/typographyPass";
import {
  buildSmoothContourCanvas,
  getPooledCanvas,
  getSubstrateSubtextZones,
  isCardSubstrate,
  splitDaisyRingText,
  type SubtextFieldKey,
  type SubtextZone,
} from "@/engine/substrates";
import {
  drawRegisteredStamp,
  ensureStampRendererLoaded,
} from "@/engine/stampRegistry";
import { getRawShapeBoxRatio } from "@/engine/rawShapes";
import { needsShaderPass, sharedStickerEngine } from "@/engine/webglPipeline";
import { areFontsLoadedForConfig, loadFontsForConfig } from "@/lib/fontLoader";
import { GuidanceIcon, type GuidanceIconName } from "./GuidanceIcon";
import { IndependentStampLayer } from "./IndependentStampLayer";

export const MAIN_TEXT_LAYER_ID = "__main_text__";
export const BASE_TEMPLATE_LAYER_ID = "__base_template__";

interface StudioCanvasProps {
  config: StickerConfig;
  backdrop: BackdropType;
  lightRef: React.MutableRefObject<{ x: number; y: number }>;
  dockOpen?: boolean;
  sidebarOpen?: boolean;
  inspectorOpen?: boolean;
  drawTool?: "select" | "pan" | BrushType;
  onSelectDrawTool?: (tool: "select" | "pan" | BrushType) => void;
  drawColor?: string;
  drawSize?: number;
  drawDrips?: boolean;
  drawGroupStrokes?: boolean;
  activeTagId?: string | null;
  onCommitStroke?: (stamp: StickerStamp) => void;
  onMergeStroke?: (targetId: string, updated: StickerStamp) => void;
  onDeleteBaseTemplate?: () => void;
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  onSelectLayer: (id: string | null, additive?: boolean) => void;
  onSelectLayers?: (ids: string[]) => void;
  onMoveMultipleStamps?: (updates: Record<string, { x: number; y: number }>) => void;
  onChangeStamp: (id: string, patch: Partial<StickerStamp>) => void;
  onChangeMainText: (text: string) => void;
  onChangeMainTextTransform: (patch: {
    textX?: number;
    textY?: number;
    textScale?: number;
    rotation?: number;
    textOpacity?: number;
  }) => void;
  onChangeBaseTransform?: (patch: {
    bgX?: number;
    bgY?: number;
    bgScale?: number;
    bgRotation?: number;
    bgOpacity?: number;
  }) => void;
  onChangeLabelFields?: (patch: Partial<StickerConfig>) => void;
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
  | { kind: "card"; subtextZone?: SubtextZone; x: number; y: number }
  | { kind: "stage"; x: number; y: number };

interface InlineEditState {
  targetId: string; // MAIN_TEXT_LAYER_ID, stamp.id, or `subtext:${field}`
  subtextField?: SubtextFieldKey;
  subtextLabel?: string;
  placeholder?: string;
  maxLength?: number;
  clientX: number;
  clientY: number;
  originalText: string;
  draft: string;
  multiline: boolean;
}

interface BaseTemplateLayoutMeta {
  worldRect: PixelBounds;
  visualBox: { cx: number; cy: number; w: number; h: number };
}

interface MainTextLayoutMeta {
  anchorCx: number;
  anchorCy: number;
  cssW: number;
  cssH: number;
  canvasOffsetX: number;
  canvasOffsetY: number;
  boxW: number;
  boxH: number;
}

const BACKDROP_CLASS: Record<BackdropType, string> = {
  mat: "stage-spray",
  paper: "stage-paper-light",
  pole: "stage-metal",
  laptop: "stage-desk",
};

const SNAP_THRESHOLD = 0.015;

function getIdealViewportZoom(viewportW: number): number {
  if (viewportW >= 1420) return 1;
  if (viewportW >= 1280) {
    // Both side drawers open at xl (1280-1419px): keep wide 228 cards framed with clean margins
    return Math.max(0.8, Math.min(0.96, +((viewportW - 640) / 760).toFixed(2)));
  }
  if (viewportW >= 820) return 1;
  if (viewportW >= 768) return 0.9;
  return Math.max(0.4, Math.min(0.88, +((viewportW - 40) / 740).toFixed(2)));
}

type DragMode =
  | "move"
  | "scale"
  | "rotate"
  | "stretchX"
  | "stretchY"
  | "pan"
  | "marquee";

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
  origAspectX?: number;
  origAspectY?: number;
  liveX: number;
  liveY: number;
  liveScale: number;
  liveRot: number;
  liveAspectX?: number;
  liveAspectY?: number;
  centerClientX: number;
  centerClientY: number;
  startDist: number;
  startAngle: number;
  effZoom: number;
  multiGroup?: { id: string; origX: number; origY: number; rot: number }[];
}

/**
 * Fingerprint for ONLY the independent Base Template (card substrate) layer.
 * Excludes text transforms (textX/textY/textScale/rotation/textOpacity), stamps,
 * and non-card text styling so dragging text or stamps NEVER re-renders the card.
 */
function getBaseTemplateFingerprint(c: StickerConfig): string {
  if (!isCardSubstrate(c.substrate)) return "";
  const isDaisy = c.substrate === "daisy-ring";
  return [
    c.substrate,
    c.labelAccentColor,
    c.labelSecondaryColor ?? "",
    c.labelInkColor ?? "",
    c.labelBorderColor ?? "",
    c.labelBorderWidth ?? 0,
    c.labelRadius ?? "",
    c.labelTopText,
    c.labelSubText ?? "",
    c.labelCodeText ?? "",
    c.labelFromText ?? "",
    c.labelToText ?? "",
    c.labelFooterText ?? "",
    c.dieCutColor,
    c.bleedOverSubstrate ? 1 : 0,
    isDaisy ? c.text : "",
    isDaisy ? (c.uppercase ? 1 : 0) : "",
    isDaisy ? c.fillColor : "",
    isDaisy ? c.outlineColor : "",
    isDaisy ? c.fontFamily : "",
  ].join("|");
}

/**
 * Fingerprint for ONLY the independent Main Typography layer.
 * Deliberately EXCLUDES textX, textY, textScale, rotation, textOpacity, stamps,
 * and shader-only uniforms (grit/gritIntensity/chromeGloss within bevel state)
 * so dragging, resizing, rotating text or moving stickers causes ZERO canvas re-render!
 */
function getMainTextFingerprint(c: StickerConfig): string {
  if (c.text.trim().length === 0 || c.substrate === "daisy-ring") return "";
  const hs = c.hardOffsetShadow
    ? `${c.hardOffsetShadow.dx},${c.hardOffsetShadow.dy},${c.hardOffsetShadow.color}`
    : "";
  return [
    c.text,
    c.fontFamily,
    c.fontWeight,
    c.uppercase ? 1 : 0,
    c.letterSpacing,
    c.lineHeight,
    c.scaleX,
    c.scaleY,
    c.skewX,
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
    c.ornament,
    c.ornamentColor,
    needsFaceBevel(c) ? 1 : 0,
  ].join("|");
}

function getShaderUniformFingerprint(c: StickerConfig): string {
  return `${c.material}|${c.substrate}|${c.grit}|${c.gritIntensity}|${c.chromeGloss}`;
}

export const StudioCanvas = memo(function StudioCanvas({
  config,
  backdrop,
  lightRef,
  dockOpen = false,
  sidebarOpen = false,
  inspectorOpen = false,
  drawTool = "select",
  onSelectDrawTool,
  drawColor = "#FD2AB0",
  drawSize = 14,
  drawDrips = true,
  drawGroupStrokes = true,
  activeTagId = null,
  onCommitStroke,
  onMergeStroke,
  onDeleteBaseTemplate,
  selectedLayerId,
  selectedLayerIds = [],
  onSelectLayer,
  onSelectLayers,
  onMoveMultipleStamps,
  onChangeStamp,
  onChangeMainText,
  onChangeMainTextTransform,
  onChangeBaseTransform,
  onChangeLabelFields,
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
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainTextCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldOriginRef = useRef<HTMLDivElement | null>(null);
  const emptyUploadRef = useRef<HTMLInputElement | null>(null);
  const snapVRef = useRef<HTMLDivElement | null>(null);
  const snapHRef = useRef<HTMLDivElement | null>(null);
  const layerElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inlineInputRef = useRef<HTMLTextAreaElement | null>(null);

  const basePassRef = useRef<BaseTemplatePassResult | null>(null);
  const bellyWorldRef = useRef<{
    cx: number;
    cy: number;
    w: number;
    h: number;
  } | null>(null);
  const mainTextPassRef = useRef<MainTextLayerPassResult | null>(null);

  const configRef = useRef<StickerConfig>(config);
  const rafRef = useRef<number | null>(null);
  const mainRenderRafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);

  const lastBaseKeyRef = useRef<string>("__init__");
  const lastMainTextKeyRef = useRef<string>("__init__");
  const lastShaderKeyRef = useRef<string>("__init__");
  const lastEditTimeRef = useRef<number>(0);

  // Free infinite Draw.io pan & zoom viewport state (pure GPU CSS transform, 0 raster cost)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [mobileSheetLiftY, setMobileSheetLiftY] = useState(0);
  const [stageReady, setStageReady] = useState(false);
  const stageReadyRef = useRef(false);
  const [loadingHint, setLoadingHint] = useState<string | null>(null);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const pinchCooldownUntilRef = useRef(0);
  const lastStageTapRef = useRef<{ time: number; x: number; y: number } | null>(
    null
  );
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    startMidX: number;
    startMidY: number;
    originStartX: number;
    originStartY: number;
    liveZoom: number;
    livePanX: number;
    livePanY: number;
  } | null>(null);

  useEffect(() => {
    panRef.current = pan;
    zoomRef.current = zoom;
  }, [pan, zoom]);

  // Block native browser multi-touch pinch-zoom & iOS Safari gesture zoom while Studio is open
  // so headers, toolbars, and Fit buttons NEVER zoom off-screen or trap the user.
  useEffect(() => {
    const preventMultiTouchZoom = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    const preventSafariGesture = (e: Event) => {
      e.preventDefault();
    };
    document.addEventListener("touchstart", preventMultiTouchZoom, {
      passive: false,
    });
    document.addEventListener("touchmove", preventMultiTouchZoom, {
      passive: false,
    });
    document.addEventListener("gesturestart", preventSafariGesture, {
      passive: false,
    });
    document.addEventListener("gesturechange", preventSafariGesture, {
      passive: false,
    });
    document.addEventListener("gestureend", preventSafariGesture, {
      passive: false,
    });
    return () => {
      document.removeEventListener("touchstart", preventMultiTouchZoom);
      document.removeEventListener("touchmove", preventMultiTouchZoom);
      document.removeEventListener("gesturestart", preventSafariGesture);
      document.removeEventListener("gesturechange", preventSafariGesture);
      document.removeEventListener("gestureend", preventSafariGesture);
    };
  }, []);

  // Auto-fit initial zoom on narrow phones so stickers never clip off-screen
  useEffect(() => {
    const syncViewport = (applyZoom: boolean) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsMobileViewport(w < 640);
      setMobileSheetLiftY(w < 640 ? -Math.round(h * 0.21) : 0);
      if (applyZoom) {
        const ideal = getIdealViewportZoom(w);
        if (ideal !== 1) setZoom(ideal);
      }
    };
    const raf = window.requestAnimationFrame(() => syncViewport(true));
    const onResize = () => syncViewport(false);
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const [baseMeta, setBaseMeta] = useState<BaseTemplateLayoutMeta | null>(null);
  const [mainMeta, setMainMeta] = useState<MainTextLayoutMeta | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [inlineEdit, setInlineEdit] = useState<InlineEditState | null>(null);
  const inlineEditRef = useRef<InlineEditState | null>(null);
  useEffect(() => {
    inlineEditRef.current = inlineEdit;
  }, [inlineEdit]);

  const isCard = isCardSubstrate(config.substrate);
  const textScale = Math.max(0.25, Math.min(2.2, config.textScale ?? 1));
  const textOpacity = Math.max(0.1, Math.min(1, config.textOpacity ?? 1));
  const bgScale = Math.max(0.3, Math.min(2.2, config.bgScale ?? 1));
  const bgRotation = config.bgRotation ?? 0;
  const bgOpacity = Math.max(0.15, Math.min(1, config.bgOpacity ?? 1));

  // Computed live template background world box (moves/scales/rotates purely in GPU CSS)
  const baseWorldBox = useMemo<WorldBox | null>(
    () =>
      isCard && baseMeta
        ? {
            cx: baseMeta.visualBox.cx + (config.bgX ?? 0) * WORLD_REF_W,
            cy: baseMeta.visualBox.cy + (config.bgY ?? 0) * WORLD_REF_H,
            w: baseMeta.visualBox.w * bgScale,
            h: baseMeta.visualBox.h * bgScale,
          }
        : null,
    [isCard, baseMeta, config.bgX, config.bgY, bgScale]
  );

  // Computed live main text world box (updates instantaneously on pure CSS transforms)
  const textWorldBox = useMemo<WorldBox | null>(
    () =>
      mainMeta
        ? {
            cx: mainMeta.anchorCx + (config.textX ?? 0) * WORLD_REF_W,
            cy: mainMeta.anchorCy + (config.textY ?? 0) * WORLD_REF_H,
            w: mainMeta.boxW * textScale,
            h: mainMeta.boxH * textScale,
          }
        : null,
    [mainMeta, config.textX, config.textY, textScale]
  );

  const dockScale = dockOpen ? 0.76 : 1;
  const dockScaleRef = useRef(dockScale);
  const mobileSheetOpen = isMobileViewport && (sidebarOpen || inspectorOpen);
  const dockOffsetY = dockOpen
    ? -105
    : mobileSheetOpen
      ? mobileSheetLiftY
      : 0;
  const dockOffsetYRef = useRef(dockOffsetY);
  const effZoom = zoom * dockScale;
  const effZoomRef = useRef(effZoom);
  useEffect(() => {
    dockScaleRef.current = dockScale;
    dockOffsetYRef.current = dockOffsetY;
    effZoomRef.current = effZoom;
  }, [dockScale, dockOffsetY, effZoom]);

  const registerLayerElement = useCallback(
    (id: string, el: HTMLDivElement | null) => {
      layerElRefs.current[id] = el;
    },
    []
  );

  // Exact double-clickable sub-text hitboxes inside the template background layer
  const subtextZones: SubtextZone[] =
    isCard && baseMeta
      ? getSubstrateSubtextZones(config, WORLD_REF_W, WORLD_REF_H)
      : [];

  const openSubtextEditor = useCallback(
    (zone: SubtextZone, anchorClientX: number, anchorClientY: number) => {
      setContextMenu(null);
      onSelectLayer(BASE_TEMPLATE_LAYER_ID);
      setInlineEdit({
        targetId: `subtext:${zone.field}`,
        subtextField: zone.field,
        subtextLabel: zone.label,
        placeholder: zone.placeholder,
        maxLength: zone.maxLength,
        clientX: anchorClientX,
        clientY: anchorClientY + 18,
        originalText: zone.value,
        draft: zone.value,
        multiline: false,
      });
    },
    [onSelectLayer]
  );

  const applySubtextValue = useCallback(
    (field: SubtextFieldKey, nextVal: string) => {
      const cfg = configRef.current;
      if (field === "daisyTop" || field === "daisyBottom") {
        const cur = splitDaisyRingText(cfg);
        const top = field === "daisyTop" ? nextVal : cur.topArc;
        const bot = field === "daisyBottom" ? nextVal : cur.bottomArc;
        onChangeLabelFields?.({
          text: `${top}\n${bot}`,
          labelTopText: top,
          labelSubText: bot,
        });
        return;
      }
      if (cfg.substrate === "eggshell") {
        // Always persist both fields explicitly so clearing one never falls back to splitting labelTopText
        const rawTop = cfg.labelTopText ?? "HELLO";
        const curTop =
          cfg.labelSubText !== undefined
            ? rawTop
            : rawTop.split(" ").filter(Boolean)[0] ?? "";
        const curSub =
          cfg.labelSubText !== undefined
            ? cfg.labelSubText
            : rawTop.split(" ").filter(Boolean).slice(1).join(" ");
        onChangeLabelFields?.({
          labelTopText: field === "labelTopText" ? nextVal : curTop,
          labelSubText: field === "labelSubText" ? nextVal : curSub,
        });
        return;
      }
      onChangeLabelFields?.({ [field]: nextVal } as Partial<StickerConfig>);
    },
    [onChangeLabelFields]
  );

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
        if (originRect && mainMeta) {
          const tCx = mainMeta.anchorCx + (configRef.current.textX ?? 0) * WORLD_REF_W;
          const tCy = mainMeta.anchorCy + (configRef.current.textY ?? 0) * WORLD_REF_H;
          const tScale = Math.max(0.25, Math.min(2.2, configRef.current.textScale ?? 1));
          cx = originRect.left + tCx * z;
          cy = originRect.top + (tCy + (mainMeta.boxH * tScale) / 2) * z + 18;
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
      if (originRect) {
        const sCx = stamp.x * WORLD_REF_W;
        const sCy = stamp.y * WORLD_REF_H;
        const sH = Math.max(44, stamp.scale * WORLD_REF_H);
        cx = originRect.left + sCx * z;
        cy = originRect.top + (sCy + sH / 2) * z + 18;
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
    [onSelectLayer, mainMeta]
  );

  const commitInlineEdit = useCallback(() => {
    const cur = inlineEditRef.current;
    setInlineEdit(null);
    // Protect templates from ever being cleared to empty text
    if (
      cur &&
      cur.targetId === MAIN_TEXT_LAYER_ID &&
      configRef.current.presetId !== "blank" &&
      cur.draft.trim().length === 0
    ) {
      onChangeMainText(cur.originalText);
    }
  }, [onChangeMainText]);

  const cancelInlineEdit = useCallback(() => {
    const cur = inlineEditRef.current;
    setInlineEdit(null);
    if (!cur) return;
    if (cur.subtextField) {
      applySubtextValue(cur.subtextField, cur.originalText);
    } else if (cur.targetId === MAIN_TEXT_LAYER_ID) {
      onChangeMainText(cur.originalText);
    } else {
      onChangeStamp(cur.targetId, {
        text: cur.originalText,
        label: cur.originalText.trim().slice(0, 22) || "Text",
      });
    }
  }, [applySubtextValue, onChangeMainText, onChangeStamp]);

  const handleInlineDraftChange = useCallback(
    (nextVal: string) => {
      const cur = inlineEditRef.current;
      if (!cur) return;
      if (cur.subtextField) {
        const single = nextVal.replace(/\r?\n/g, " ");
        setInlineEdit({ ...cur, draft: single });
        applySubtextValue(cur.subtextField, single);
      } else if (cur.targetId === MAIN_TEXT_LAYER_ID) {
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
    [applySubtextValue, onChangeMainText, onChangeStamp]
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

  // =========================================================================
  // INDEPENDENT LAYER 1: BASE TEMPLATE / CARD SUBSTRATE RENDER EFFECT
  // Never re-runs when dragging/scaling/rotating text or moving/editing stamps!
  // =========================================================================
  const baseKey = getBaseTemplateFingerprint(config);
  const shaderKey = getShaderUniformFingerprint(config);

  useEffect(() => {
    configRef.current = config;
    const baseChanged = baseKey !== lastBaseKeyRef.current;
    const shaderChanged = shaderKey !== lastShaderKeyRef.current;
    if (!baseChanged && !shaderChanged) return;

    const shadeBase = (pass: BaseTemplatePassResult) => {
      if (!baseCanvasRef.current) return;
      // Card base only needs shader pass for grit or holo substrate
      const baseShaderConfig: StickerConfig = {
        ...config,
        material: "solid",
        chromeGloss: 0,
      };
      sharedStickerEngine.shadePassToCanvas(
        baseCanvasRef.current,
        pass.compositeCanvas,
        pass.faceMaskCanvas,
        pass.substrateMaskCanvas,
        baseShaderConfig,
        pass.canvasW,
        pass.canvasH,
        lightRef.current.x,
        lightRef.current.y,
        pass.passVersion
      );
    };

    if (!baseChanged && basePassRef.current) {
      shadeBase(basePassRef.current);
      return;
    }

    lastBaseKeyRef.current = baseKey;
    if (!baseKey) {
      basePassRef.current = null;
      bellyWorldRef.current = null;
      setBaseMeta(null);
      if (baseCanvasRef.current) {
        const ctx = baseCanvasRef.current.getContext("2d");
        ctx?.clearRect(
          0,
          0,
          baseCanvasRef.current.width,
          baseCanvasRef.current.height
        );
      }
      return;
    }

    let cancelled = false;
    const renderBase = () => {
      if (cancelled) return;
      const pass = renderBaseTemplateLayer(config);
      basePassRef.current = pass;
      bellyWorldRef.current = pass?.bellyWorld ?? null;
      setBaseMeta(
        pass ? { worldRect: pass.worldRect, visualBox: pass.visualBox } : null
      );
      if (pass) {
        shadeBase(pass);
        stageReadyRef.current = true;
        setStageReady(true);
      }
    };

    renderBase();
    if (config.substrate === "daisy-ring" && !areFontsLoadedForConfig(config)) {
      void loadFontsForConfig(config).then(renderBase);
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey, shaderKey, lightRef]);

  // =========================================================================
  // INDEPENDENT LAYER 2: MAIN TEXT LAYER RENDER EFFECT
  // Completely decoupled from textX, textY, textScale, rotation, textOpacity,
  // and all placed stamps -> 0.0ms re-render when dragging or resizing text!
  // =========================================================================
  const mainTextKey = getMainTextFingerprint(config);

  useEffect(() => {
    configRef.current = config;
    let cancelled = false;
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const textChanged = mainTextKey !== lastMainTextKeyRef.current;
    const shaderChanged = shaderKey !== lastShaderKeyRef.current;
    lastShaderKeyRef.current = shaderKey;

    if (!textChanged && !shaderChanged) return;

    // Fast shader-only path (Grit / Gloss scrub): reuses GPU textures (<0.3ms)
    if (!textChanged && mainTextPassRef.current && mainTextCanvasRef.current) {
      sharedStickerEngine.shadePassToCanvas(
        mainTextCanvasRef.current,
        mainTextPassRef.current.compositeCanvas,
        mainTextPassRef.current.faceMaskCanvas,
        mainTextPassRef.current.substrateMaskCanvas,
        config,
        mainTextPassRef.current.canvasW,
        mainTextPassRef.current.canvasH,
        lightRef.current.x,
        lightRef.current.y,
        mainTextPassRef.current.passVersion
      );
      return;
    }

    if (!mainTextKey) {
      lastMainTextKeyRef.current = "";
      mainTextPassRef.current = null;
      setMainMeta(null);
      if (mainTextCanvasRef.current) {
        const ctx = mainTextCanvasRef.current.getContext("2d");
        ctx?.clearRect(
          0,
          0,
          mainTextCanvasRef.current.width,
          mainTextCanvasRef.current.height
        );
      }
      stageReadyRef.current = true;
      setStageReady(true);
      setLoadingHint(null);
      return;
    }

    const now = performance.now();
    const rapidScrub =
      now - lastEditTimeRef.current < 150 && stageReadyRef.current;
    lastEditTimeRef.current = now;

    if (mainRenderRafRef.current !== null) {
      cancelAnimationFrame(mainRenderRafRef.current);
      mainRenderRafRef.current = null;
    }

    const runRender = (interactiveScrub: boolean) => {
      mainRenderRafRef.current = null;
      if (cancelled || !mainTextCanvasRef.current) return;

      const pass = renderMainTextLayerPass(config, bellyWorldRef.current, {
        interactiveScrub,
      });
      mainTextPassRef.current = pass;
      lastMainTextKeyRef.current = mainTextKey;

      if (pass) {
        setMainMeta({
          anchorCx: pass.anchorCx,
          anchorCy: pass.anchorCy,
          cssW: pass.cssW,
          cssH: pass.cssH,
          canvasOffsetX: pass.canvasOffsetX,
          canvasOffsetY: pass.canvasOffsetY,
          boxW: pass.boxW,
          boxH: pass.boxH,
        });
        sharedStickerEngine.shadePassToCanvas(
          mainTextCanvasRef.current,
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
        setMainMeta(null);
      }

      stageReadyRef.current = true;
      setStageReady(true);
      setLoadingHint(null);
    };

    const scheduleRender = () => {
      if (cancelled) return;
      if (rapidScrub) {
        mainRenderRafRef.current = requestAnimationFrame(() => runRender(true));
        settleTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            mainRenderRafRef.current = requestAnimationFrame(() =>
              runRender(false)
            );
          }
        }, 110);
      } else {
        mainRenderRafRef.current = requestAnimationFrame(() =>
          runRender(false)
        );
      }
    };

    // Synchronous cache-hit fast path when font is already loaded
    let loadingTimer: number | null = null;
    if (areFontsLoadedForConfig(config)) {
      scheduleRender();
    } else {
      loadingTimer = window.setTimeout(() => {
        if (!cancelled) setLoadingHint("Pulling font...");
      }, 140);
      loadFontsForConfig(config).finally(() => {
        if (loadingTimer !== null) window.clearTimeout(loadingTimer);
        scheduleRender();
      });
    }

    return () => {
      cancelled = true;
      if (loadingTimer !== null) window.clearTimeout(loadingTimer);
      if (mainRenderRafRef.current !== null) {
        cancelAnimationFrame(mainRenderRafRef.current);
        mainRenderRafRef.current = null;
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainTextKey, shaderKey, lightRef]);

  // Keep configRef fresh even on pure transform/stamp changes that skip canvas effects
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  // Spacebar hold-to-pan + marquee box (direct DOM ref, 0 React renders/frame) + live combined die-cut preview
  const spacePanRef = useRef(false);
  const [spacePanActive, setSpacePanActive] = useState(false);
  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const [isDraggingLayer, setIsDraggingLayer] = useState(false);
  const dieCutPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const suppressNextStageClickRef = useRef(false);
  const selectedIdsRef = useRef<string[]>(selectedLayerIds);
  useEffect(() => {
    selectedIdsRef.current = selectedLayerIds;
  }, [selectedLayerIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      spacePanRef.current = true;
      setSpacePanActive(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      spacePanRef.current = false;
      setSpacePanActive(false);
    };
    const onBlur = () => {
      spacePanRef.current = false;
      setSpacePanActive(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Debounced live combined Die-Cut vinyl border underlay for multi-layer & raw builds
  const showCombinedDieCut =
    config.dieCutWidth > 0 &&
    !isCard &&
    (config.substrate === "diecut" || config.substrate === "holo") &&
    (config.stamps ?? []).some((s) => !s.hidden);

  useEffect(() => {
    if (!showCombinedDieCut) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void ensureStampRendererLoaded().then(() => {
        if (cancelled) return;
        const outCanvas = dieCutPreviewRef.current;
        if (!outCanvas) return;
        // High-clarity scale + shadow-free silhouette -> razor-crisp vinyl cutline (zero blurry halo)
        const scale = 0.85;
        const padW = 240;
        const padH = 200;
        const worldFullW = WORLD_REF_W + padW * 2;
        const worldFullH = WORLD_REF_H + padH * 2;
        const sw = Math.round(worldFullW * scale);
        const sh = Math.round(worldFullH * scale);

        const sil = getPooledCanvas("live-diecut-sil", sw, sh);
        const sCtx = sil.getContext("2d");
        if (!sCtx) return;

        const cx = sw / 2;
        const cy = sh / 2;
        const refW = WORLD_REF_W * scale;
        const refH = WORLD_REF_H * scale;

        const list = config.stamps ?? [];
        for (const st of list) {
          if (st.hidden || st.layer !== "back") continue;
          drawRegisteredStamp(sCtx, { ...st, shadow: false }, cx, cy, refW, refH);
        }
        if (mainTextCanvasRef.current && mainMeta && config.text.trim().length > 0) {
          sCtx.save();
          const tx = cx + (config.textX ?? 0) * refW;
          const ty = cy + (config.textY ?? 0) * refH;
          sCtx.translate(tx, ty);
          sCtx.rotate((config.rotation * Math.PI) / 180);
          const mw = mainMeta.cssW * textScale * scale;
          const mh = mainMeta.cssH * textScale * scale;
          sCtx.drawImage(
            mainTextCanvasRef.current,
            mainMeta.canvasOffsetX * textScale * scale - mw / 2,
            mainMeta.canvasOffsetY * textScale * scale - mh / 2,
            mw,
            mh
          );
          sCtx.restore();
        }
        for (const st of list) {
          if (st.hidden || st.layer === "back") continue;
          drawRegisteredStamp(sCtx, { ...st, shadow: false }, cx, cy, refW, refH);
        }

        // Match 300 DPI export die-cut width 1:1 and use crisp GPU source-in dilation
        const dieCutRadius = Math.max(
          2,
          config.dieCutWidth * (WORLD_REF_W / 1000) * scale
        );
        const contour = buildSmoothContourCanvas(
          sil,
          dieCutRadius,
          config.dieCutColor || "#FFFFFF",
          0.95
        );

        if (outCanvas.width !== sw) outCanvas.width = sw;
        if (outCanvas.height !== sh) outCanvas.height = sh;
        const oCtx = outCanvas.getContext("2d");
        if (oCtx) {
          oCtx.clearRect(0, 0, sw, sh);
          oCtx.drawImage(contour, 0, 0, sw, sh);
        }
      });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    showCombinedDieCut,
    config.stamps,
    config.dieCutWidth,
    config.dieCutColor,
    config.substrate,
    config.text,
    config.textX,
    config.textY,
    config.rotation,
    textScale,
    mainMeta,
  ]);

  // Smooth wheel zoom toward the mouse cursor on the infinite Draw.io stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setContextMenu(null);
      const rect = el.getBoundingClientRect();
      const originEl = worldOriginRef.current;
      const originRect = originEl?.getBoundingClientRect();
      const delta = -e.deltaY * 0.0012;
      setZoom((prevZ) => {
        const nextZ = Math.max(
          0.25,
          Math.min(3.0, +(prevZ * (1 + delta)).toFixed(3))
        );
        if (originRect && Math.abs(nextZ - prevZ) > 0.0005) {
          const factor = nextZ / prevZ;
          const dx = e.clientX - originRect.left;
          const dy = e.clientY - originRect.top;
          if (rect.width > 0 && rect.height > 0) {
            setPan((p) => ({
              x: p.x - dx * (factor - 1),
              y: p.y - dy * (factor - 1),
            }));
          }
        }
        return nextZ;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // =========================================================================
  // PURE GPU LAYER DRAG / SCALE / ROTATE (0 canvas re-renders during drag OR on drop!)
  // =========================================================================
  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      // Multi-touch two-finger pinch-to-zoom & simultaneous pan (0 React renders/frame)
      if (e.pointerType === "touch" && activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
        });
        const pinch = pinchRef.current;
        if (pinch && activeTouchesRef.current.size >= 2) {
          e.preventDefault();
          const pts = Array.from(activeTouchesRef.current.values());
          const dist = Math.max(
            12,
            Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
          );
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          const ratio = dist / Math.max(12, pinch.startDist);
          const maxPinchZoom = window.innerWidth < 640 ? 2.2 : 3.0;
          const nextZoom = Math.max(
            0.28,
            Math.min(maxPinchZoom, +(pinch.startZoom * ratio).toFixed(3))
          );
          const appliedFactor = nextZoom / Math.max(0.05, pinch.startZoom);
          const dxFromOrigin = pinch.startMidX - pinch.originStartX;
          const dyFromOrigin = pinch.startMidY - pinch.originStartY;
          const maxPanX = Math.max(window.innerWidth * 0.75, 420 * nextZoom);
          const maxPanY = Math.max(window.innerHeight * 0.75, 420 * nextZoom);
          const nextPanX = Math.max(
            -maxPanX,
            Math.min(
              maxPanX,
              pinch.startPanX +
                (midX - pinch.startMidX) -
                dxFromOrigin * (appliedFactor - 1)
            )
          );
          const nextPanY = Math.max(
            -maxPanY,
            Math.min(
              maxPanY,
              pinch.startPanY +
                (midY - pinch.startMidY) -
                dyFromOrigin * (appliedFactor - 1)
            )
          );
          pinch.liveZoom = nextZoom;
          pinch.livePanX = nextPanX;
          pinch.livePanY = nextPanY;
          if (worldOriginRef.current) {
            worldOriginRef.current.style.transform = `translate3d(${nextPanX}px, ${nextPanY + dockOffsetYRef.current}px, 0) scale(${nextZoom * dockScaleRef.current})`;
          }
          if (stageRef.current) {
            stageRef.current.style.backgroundPosition = `${nextPanX}px ${nextPanY}px`;
          }
          return;
        }
      }

      const drag = dragRef.current;
      if (!drag) return;
      e.preventDefault();

      if (drag.mode === "pan") {
        const curZ = effZoomRef.current || 1;
        const maxPanX = Math.max(window.innerWidth * 0.85, 520 * curZ);
        const maxPanY = Math.max(window.innerHeight * 0.85, 520 * curZ);
        const nextPanX = Math.max(
          -maxPanX,
          Math.min(maxPanX, drag.origX + (e.clientX - drag.startClientX))
        );
        const nextPanY = Math.max(
          -maxPanY,
          Math.min(maxPanY, drag.origY + (e.clientY - drag.startClientY))
        );
        drag.liveX = nextPanX;
        drag.liveY = nextPanY;
        if (worldOriginRef.current) {
          worldOriginRef.current.style.transform = `translate3d(${nextPanX}px, ${nextPanY + dockOffsetYRef.current}px, 0) scale(${effZoomRef.current})`;
        }
        if (stageRef.current) {
          stageRef.current.style.backgroundPosition = `${nextPanX}px ${nextPanY}px`;
        }
        return;
      }

      if (drag.mode === "marquee") {
        const stageEl = stageRef.current;
        if (!stageEl) return;
        const rect = stageEl.getBoundingClientRect();
        const x1 = drag.startClientX - rect.left;
        const y1 = drag.startClientY - rect.top;
        const x2 = e.clientX - rect.left;
        const y2 = e.clientY - rect.top;
        if (!drag.engaged && Math.hypot(x2 - x1, y2 - y1) < 5) return;
        drag.engaged = true;
        const boxEl = marqueeRef.current;
        if (boxEl) {
          const mx = Math.min(x1, x2);
          const my = Math.min(y1, y2);
          boxEl.style.display = "block";
          boxEl.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
          boxEl.style.width = `${Math.abs(x2 - x1)}px`;
          boxEl.style.height = `${Math.abs(y2 - y1)}px`;
        }
        return;
      }

      const movedPx = Math.hypot(
        e.clientX - drag.startClientX,
        e.clientY - drag.startClientY
      );
      if (!drag.engaged) {
        if (movedPx < 2.5) return;
        drag.engaged = true;
        setIsDraggingLayer(true);
      }

      const isMain = drag.targetId === MAIN_TEXT_LAYER_ID;
      const isBase = drag.targetId === BASE_TEMPLATE_LAYER_ID;
      let nextX = drag.liveX;
      let nextY = drag.liveY;
      let nextScale = drag.liveScale;
      let nextRot = drag.liveRot;
      let nextAx = drag.liveAspectX ?? 1;
      let nextAy = drag.liveAspectY ?? 1;

      if (drag.mode === "move") {
        const dx =
          (e.clientX - drag.startClientX) / (drag.effZoom * WORLD_REF_W);
        const dy =
          (e.clientY - drag.startClientY) / (drag.effZoom * WORLD_REF_H);
        nextX = drag.origX + dx;
        nextY = drag.origY + dy;

        let snappedX: number | null = null;
        let snappedY: number | null = null;
        if (!e.altKey) {
          // Smart Snap: canvas center (0, 0) + every other visible layer center
          const cur = configRef.current;
          const xTargets: number[] = [0];
          const yTargets: number[] = [0];
          const movingSet = new Set(
            drag.multiGroup
              ? drag.multiGroup.map((m) => m.id)
              : [drag.targetId]
          );
          if (!movingSet.has(MAIN_TEXT_LAYER_ID) && cur.text.trim().length > 0) {
            xTargets.push(cur.textX ?? 0);
            yTargets.push(cur.textY ?? 0);
          }
          if (!movingSet.has(BASE_TEMPLATE_LAYER_ID) && isCardSubstrate(cur.substrate)) {
            xTargets.push(cur.bgX ?? 0);
            yTargets.push(cur.bgY ?? 0);
          }
          for (const st of cur.stamps ?? []) {
            if (st.hidden || movingSet.has(st.id)) continue;
            xTargets.push(st.x);
            yTargets.push(st.y);
          }

          let bestDx = SNAP_THRESHOLD;
          for (const txTarget of xTargets) {
            const diff = Math.abs(nextX - txTarget);
            if (diff < bestDx) {
              bestDx = diff;
              snappedX = txTarget;
            }
          }
          let bestDy = SNAP_THRESHOLD;
          for (const tyTarget of yTargets) {
            const diff = Math.abs(nextY - tyTarget);
            if (diff < bestDy) {
              bestDy = diff;
              snappedY = tyTarget;
            }
          }
          if (snappedX !== null) nextX = snappedX;
          if (snappedY !== null) nextY = snappedY;
        }
        if (snapVRef.current) {
          snapVRef.current.style.opacity = snappedX !== null ? "1" : "0";
          if (snappedX !== null) {
            snapVRef.current.style.left = `${snappedX * WORLD_REF_W}px`;
          }
        }
        if (snapHRef.current) {
          snapHRef.current.style.opacity = snappedY !== null ? "1" : "0";
          if (snappedY !== null) {
            snapHRef.current.style.top = `${snappedY * WORLD_REF_H}px`;
          }
        }
      } else if (drag.mode === "scale") {
        const dist = Math.hypot(
          e.clientX - drag.centerClientX,
          e.clientY - drag.centerClientY
        );
        const ratio = dist / Math.max(isMain || isBase ? 16 : 12, drag.startDist);
        nextScale = isMain
          ? Math.max(0.25, Math.min(2.2, drag.origScale * ratio))
          : isBase
            ? Math.max(0.3, Math.min(2.2, drag.origScale * ratio))
            : Math.max(0.12, Math.min(1.8, drag.origScale * ratio));
      } else if (drag.mode === "stretchX" || drag.mode === "stretchY") {
        const rad = (drag.origRot * Math.PI) / 180;
        const vx = e.clientX - drag.centerClientX;
        const vy = e.clientY - drag.centerClientY;
        if (drag.mode === "stretchX") {
          const localDist = Math.abs(vx * Math.cos(rad) + vy * Math.sin(rad));
          const ratio = localDist / Math.max(12, drag.startDist);
          nextAx = Math.max(
            0.4,
            Math.min(2.6, +((drag.origAspectX ?? 1) * ratio).toFixed(3))
          );
        } else {
          const localDist = Math.abs(-vx * Math.sin(rad) + vy * Math.cos(rad));
          const ratio = localDist / Math.max(12, drag.startDist);
          nextAy = Math.max(
            0.4,
            Math.min(2.0, +((drag.origAspectY ?? 1) * ratio).toFixed(3))
          );
        }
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
        if (!e.altKey) {
          for (const snapDeg of [0, 90, -90, 180, -180]) {
            if (Math.abs(rawRot - snapDeg) < 3) {
              rawRot = snapDeg;
              break;
            }
          }
        }
        nextRot = Math.round(rawRot);
      }

      drag.liveX = nextX;
      drag.liveY = nextY;
      drag.liveScale = nextScale;
      drag.liveRot = nextRot;
      drag.liveAspectX = nextAx;
      drag.liveAspectY = nextAy;

      const tx = (nextX - drag.origX) * WORLD_REF_W;
      const ty = (nextY - drag.origY) * WORLD_REF_H;

      // Multi-select synchronized GPU move
      if (drag.mode === "move" && drag.multiGroup && drag.multiGroup.length > 1) {
        for (const item of drag.multiGroup) {
          const el = layerElRefs.current[item.id];
          if (el) {
            el.style.willChange = "transform";
            el.style.transform = `translate3d(calc(-50% + ${tx}px), calc(-50% + ${ty}px), 0) rotate(${item.rot}deg)`;
          }
        }
        return;
      }

      // Single pure GPU compositor transform on ONLY the dragged independent layer
      const sRatio = nextScale / Math.max(0.01, drag.origScale);
      const sxRatio =
        drag.mode === "stretchX"
          ? nextAx / Math.max(0.1, drag.origAspectX ?? 1)
          : sRatio;
      const syRatio =
        drag.mode === "stretchY"
          ? nextAy / Math.max(0.1, drag.origAspectY ?? 1)
          : sRatio;
      const layerEl = layerElRefs.current[drag.targetId];
      if (layerEl) {
        layerEl.style.willChange = "transform";
        layerEl.style.transform = `translate3d(calc(-50% + ${tx}px), calc(-50% + ${ty}px), 0) rotate(${nextRot}deg) scale(${sxRatio}, ${syRatio})`;
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        activeTouchesRef.current.delete(e.pointerId);
        const pinch = pinchRef.current;
        if (pinch && activeTouchesRef.current.size < 2) {
          pinchRef.current = null;
          pinchCooldownUntilRef.current = Date.now() + 240;
          setIsPanning(false);
          setZoom(pinch.liveZoom);
          setPan({ x: pinch.livePanX, y: pinch.livePanY });
          suppressNextStageClickRef.current = true;
          return;
        }
      }

      const drag = dragRef.current;
      dragRef.current = null;
      setIsPanning(false);
      setIsDraggingLayer(false);

      if (snapVRef.current) snapVRef.current.style.opacity = "0";
      if (snapHRef.current) snapHRef.current.style.opacity = "0";

      if (!drag) return;

      if (drag.mode === "marquee") {
        if (marqueeRef.current) {
          marqueeRef.current.style.display = "none";
        }
        if (drag.engaged && onSelectLayers) {
          suppressNextStageClickRef.current = true;
          const left = Math.min(drag.startClientX, e.clientX);
          const right = Math.max(drag.startClientX, e.clientX);
          const top = Math.min(drag.startClientY, e.clientY);
          const bottom = Math.max(drag.startClientY, e.clientY);
          const hits: string[] = [];
          for (const st of configRef.current.stamps ?? []) {
            if (st.hidden || st.locked) continue;
            const el = layerElRefs.current[st.id];
            if (!el) continue;
            const r = el.getBoundingClientRect();
            if (
              r.right >= left &&
              r.left <= right &&
              r.bottom >= top &&
              r.top <= bottom
            ) {
              hits.push(st.id);
            }
          }
          onSelectLayers(hits);
        }
        return;
      }

      if (drag.mode === "pan") {
        if (
          Math.abs(drag.liveX - drag.origX) > 0.5 ||
          Math.abs(drag.liveY - drag.origY) > 0.5
        ) {
          setPan({ x: drag.liveX, y: drag.liveY });
        }
        return;
      }

      if (!drag.engaged) return;

      if (drag.mode === "move" && drag.multiGroup && drag.multiGroup.length > 1) {
        const dx = drag.liveX - drag.origX;
        const dy = drag.liveY - drag.origY;
        const updates: Record<string, { x: number; y: number }> = {};
        for (const item of drag.multiGroup) {
          const el = layerElRefs.current[item.id];
          if (el) {
            el.style.willChange = "";
            el.style.transform = `translate3d(-50%, -50%, 0) rotate(${item.rot}deg)`;
          }
          updates[item.id] = { x: item.origX + dx, y: item.origY + dy };
        }
        if (Math.abs(dx) > 0.0005 || Math.abs(dy) > 0.0005) {
          onMoveMultipleStamps?.(updates);
        }
        return;
      }

      const layerEl = layerElRefs.current[drag.targetId];
      if (layerEl) {
        layerEl.style.willChange = "";
        layerEl.style.transform = `translate3d(-50%, -50%, 0) rotate(${drag.liveRot}deg)`;
      }

      if (drag.mode === "stretchX" || drag.mode === "stretchY") {
        onChangeStamp(drag.targetId, {
          shapeAspectX: drag.liveAspectX,
          shapeAspectY: drag.liveAspectY,
        });
        return;
      }

      const changed =
        Math.abs(drag.liveX - drag.origX) > 0.0005 ||
        Math.abs(drag.liveY - drag.origY) > 0.0005 ||
        Math.abs(drag.liveScale - drag.origScale) > 0.0005 ||
        drag.liveRot !== drag.origRot;

      if (!changed) return;

      // Single clean state commit -> updates ONLY CSS position/size, ZERO canvas re-render!
      if (drag.targetId === MAIN_TEXT_LAYER_ID) {
        onChangeMainTextTransform({
          textX: drag.liveX,
          textY: drag.liveY,
          textScale: drag.liveScale,
          rotation: drag.liveRot,
        });
      } else if (drag.targetId === BASE_TEMPLATE_LAYER_ID) {
        onChangeBaseTransform?.({
          bgX: drag.liveX,
          bgY: drag.liveY,
          bgScale: drag.liveScale,
          bgRotation: drag.liveRot,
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
  }, [
    onChangeStamp,
    onChangeMainTextTransform,
    onChangeBaseTransform,
    onSelectLayers,
    onMoveMultipleStamps,
  ]);

  // Pointer-reactive light tilt for Chrome / Gold / Holo shaders (never touches non-shader layers)
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) return;
    if (!needsShaderPass(configRef.current)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    lightRef.current = { x: nx, y: ny };

    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const cur = configRef.current;
      if (mainTextPassRef.current && mainTextCanvasRef.current) {
        sharedStickerEngine.shadePassToCanvas(
          mainTextCanvasRef.current,
          mainTextPassRef.current.compositeCanvas,
          mainTextPassRef.current.faceMaskCanvas,
          mainTextPassRef.current.substrateMaskCanvas,
          cur,
          mainTextPassRef.current.canvasW,
          mainTextPassRef.current.canvasH,
          lightRef.current.x,
          lightRef.current.y,
          mainTextPassRef.current.passVersion
        );
      }
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Capture-phase touch tracker: sees BOTH fingers even when Finger 1 starts directly on a sticker!
  const handleStagePointerDownCapture = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.pointerType !== "touch") return;
    activeTouchesRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
    });
    if (activeTouchesRef.current.size >= 2) {
      // Cancel any in-flight single-finger layer drag and restore its inline transform cleanly
      const activeDrag = dragRef.current;
      if (activeDrag) {
        dragRef.current = null;
        setIsDraggingLayer(false);
        if (snapVRef.current) snapVRef.current.style.opacity = "0";
        if (snapHRef.current) snapHRef.current.style.opacity = "0";
        if (activeDrag.multiGroup) {
          for (const item of activeDrag.multiGroup) {
            const el = layerElRefs.current[item.id];
            if (el) {
              el.style.willChange = "";
              el.style.transform = `translate3d(-50%, -50%, 0) rotate(${item.rot}deg)`;
            }
          }
        } else if (activeDrag.targetId !== "__stage__") {
          const el = layerElRefs.current[activeDrag.targetId];
          if (el) {
            el.style.willChange = "";
            el.style.transform = `translate3d(-50%, -50%, 0) rotate(${activeDrag.origRot}deg)`;
          }
        }
      }
      if (marqueeRef.current) marqueeRef.current.style.display = "none";
      const pts = Array.from(activeTouchesRef.current.values());
      const startDist = Math.max(
        12,
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      );
      const startMidX = (pts[0].x + pts[1].x) / 2;
      const startMidY = (pts[0].y + pts[1].y) / 2;
      const originRect = worldOriginRef.current?.getBoundingClientRect();
      setIsPanning(true);
      pinchRef.current = {
        startDist,
        startZoom: zoomRef.current,
        startPanX: panRef.current.x,
        startPanY: panRef.current.y,
        startMidX,
        startMidY,
        originStartX: originRect ? originRect.left : startMidX,
        originStartY: originRect ? originRect.top : startMidY,
        liveZoom: zoomRef.current,
        livePanX: panRef.current.x,
        livePanY: panRef.current.y,
      };
    }
  };

  const startStagePan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      pinchRef.current ||
      activeTouchesRef.current.size >= 2 ||
      Date.now() < pinchCooldownUntilRef.current
    ) {
      return;
    }

    if (e.button !== 0 && e.button !== 1) return;
    setContextMenu(null);
    if (inlineEdit) commitInlineEdit();
    // On phones in Select mode, dragging empty stage pans naturally instead of marquee-blocking
    const shouldPan =
      e.button === 1 ||
      drawTool === "pan" ||
      spacePanRef.current ||
      (e.pointerType === "touch" && window.innerWidth < 640);

    if (shouldPan) {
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
      };
      return;
    }

    // In Select mode, left-dragging empty board draws a Draw.io multi-select marquee
    dragRef.current = {
      mode: "marquee",
      targetId: "__stage__",
      engaged: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: 0,
      origY: 0,
      origScale: 1,
      origRot: 0,
      liveX: 0,
      liveY: 0,
      liveScale: 1,
      liveRot: 0,
      centerClientX: 0,
      centerClientY: 0,
      startDist: 1,
      startAngle: 0,
      effZoom: effZoomRef.current,
    };
  };

  const startLayerDrag = useCallback(
    (
      e: React.PointerEvent,
      mode: Exclude<DragMode, "pan" | "marquee">,
      targetId: string,
      origX: number,
      origY: number,
      origScale: number,
      origRot: number,
      box: WorldBox,
      aspect?: { ax: number; ay: number }
    ) => {
      if (e.button !== 0) return;
      if (drawTool === "pan" || spacePanRef.current) return;
      if (
        pinchRef.current ||
        activeTouchesRef.current.size >= 2 ||
        Date.now() < pinchCooldownUntilRef.current
      ) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      setContextMenu(null);
      if (inlineEditRef.current && inlineEditRef.current.targetId !== targetId) {
        commitInlineEdit();
      }
      const originEl = worldOriginRef.current;
      if (!originEl) return;

      const curSelected = selectedIdsRef.current;
      const inMulti =
        mode === "move" &&
        curSelected.length > 1 &&
        curSelected.includes(targetId);

      if (!inMulti) {
        onSelectLayer(targetId, false);
      }

      const originRect = originEl.getBoundingClientRect();
      const z = effZoomRef.current;
      const centerClientX = originRect.left + box.cx * z;
      const centerClientY = originRect.top + box.cy * z;
      const rad = (origRot * Math.PI) / 180;
      const vx = e.clientX - centerClientX;
      const vy = e.clientY - centerClientY;
      const startDist =
        mode === "stretchX"
          ? Math.max(12, Math.abs(vx * Math.cos(rad) + vy * Math.sin(rad)))
          : mode === "stretchY"
            ? Math.max(12, Math.abs(-vx * Math.sin(rad) + vy * Math.cos(rad)))
            : Math.hypot(vx, vy);
      const startAngle = (Math.atan2(vy, vx) * 180) / Math.PI;

      const multiGroup = inMulti
        ? (configRef.current.stamps ?? [])
            .filter((s) => curSelected.includes(s.id) && !s.locked && !s.hidden)
            .map((s) => ({
              id: s.id,
              origX: s.x,
              origY: s.y,
              rot: s.rotation,
            }))
        : undefined;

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
        origAspectX: aspect?.ax,
        origAspectY: aspect?.ay,
        liveX: origX,
        liveY: origY,
        liveScale: origScale,
        liveRot: origRot,
        liveAspectX: aspect?.ax,
        liveAspectY: aspect?.ay,
        centerClientX,
        centerClientY,
        startDist,
        startAngle,
        effZoom: z,
        multiGroup,
      };
    },
    [commitInlineEdit, drawTool, onSelectLayer]
  );

  const handleStampStartDrag = useCallback(
    (
      e: React.PointerEvent,
      mode: "move" | "scale" | "rotate" | "stretchX" | "stretchY",
      stamp: StickerStamp,
      box: WorldBox
    ) => {
      const aspect =
        stamp.kind === "shape" ? getRawShapeBoxRatio(stamp) : undefined;
      startLayerDrag(
        e,
        mode,
        stamp.id,
        stamp.x,
        stamp.y,
        stamp.scale,
        stamp.rotation,
        box,
        aspect
      );
    },
    [startLayerDrag]
  );

  const handleStampSelect = useCallback(
    (id: string, additive?: boolean) => {
      setContextMenu(null);
      onSelectLayer(id, additive);
    },
    [onSelectLayer]
  );

  const handleFitToScreen = useCallback(() => {
    const stageEl = stageRef.current;
    if (!stageEl) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const includeBox = (cx: number, cy: number, w: number, h: number) => {
      minX = Math.min(minX, cx - w / 2);
      maxX = Math.max(maxX, cx + w / 2);
      minY = Math.min(minY, cy - h / 2);
      maxY = Math.max(maxY, cy + h / 2);
    };
    if (baseWorldBox) {
      includeBox(baseWorldBox.cx, baseWorldBox.cy, baseWorldBox.w, baseWorldBox.h);
    }
    if (textWorldBox) {
      includeBox(textWorldBox.cx, textWorldBox.cy, textWorldBox.w, textWorldBox.h);
    }
    for (const st of configRef.current.stamps ?? []) {
      if (st.hidden) continue;
      const sz = Math.max(44, st.scale * WORLD_REF_H);
      const bw =
        st.kind === "shape"
          ? sz * getRawShapeBoxRatio(st).ax
          : st.kind === "text"
            ? sz * 1.9
            : sz;
      const bh = st.kind === "shape" ? sz * getRawShapeBoxRatio(st).ay : sz;
      includeBox(st.x * WORLD_REF_W, st.y * WORLD_REF_H, bw, bh);
    }
    if (!Number.isFinite(minX)) {
      setZoom(getIdealViewportZoom(window.innerWidth));
      setPan({ x: 0, y: 0 });
      return;
    }
    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const rect = stageEl.getBoundingClientRect();
    const isNarrow = window.innerWidth < 640;
    const padL = sidebarOpen && window.innerWidth >= 1280 ? 310 : isNarrow ? 12 : 32;
    const padR = inspectorOpen && window.innerWidth >= 1280 ? 320 : isNarrow ? 12 : 32;
    const availW = Math.max(220, rect.width - padL - padR - (isNarrow ? 24 : 48));
    const availH = Math.max(200, rect.height - (isNarrow ? 170 : 150));
    const fitScale = Math.min(availW / contentW, availH / contentH);
    const targetZoom = Math.max(
      0.3,
      Math.min(2.2, +(fitScale / Math.max(0.25, dockScale)).toFixed(2))
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const nextEff = targetZoom * dockScale;
    setZoom(targetZoom);
    setPan({ x: -centerX * nextEff, y: -centerY * nextEff });
  }, [baseWorldBox, textWorldBox, sidebarOpen, inspectorOpen, dockScale]);

  const handleStampContextMenu = useCallback(
    (id: string, x: number, y: number) => {
      if (inlineEditRef.current) commitInlineEdit();
      setContextMenu({ kind: "stamp", stampId: id, x, y });
    },
    [commitInlineEdit]
  );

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
    if (
      e.dataTransfer.files &&
      e.dataTransfer.files.length > 0 &&
      onQuickUploadFile
    ) {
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

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawPtsWorldRef = useRef<[number, number][]>([]);
  const drawPtsLocalRef = useRef<[number, number][]>([]);
  const isDrawingRef = useRef(false);

  const handleDrawPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawTool === "select" || drawTool === "pan" || e.button !== 0) return;
    e.stopPropagation();
    const canvas = drawCanvasRef.current;
    const origin = worldOriginRef.current;
    if (!canvas || !origin) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const originRect = origin.getBoundingClientRect();
    const z = effZoomRef.current || 1;
    const wx = (e.clientX - originRect.left) / z;
    const wy = (e.clientY - originRect.top) / z;
    const lx = (e.clientX - rect.left) * dpr;
    const ly = (e.clientY - rect.top) * dpr;

    isDrawingRef.current = true;
    drawPtsWorldRef.current = [[wx, wy]];
    drawPtsLocalRef.current = [[lx, ly]];
    e.currentTarget.setPointerCapture(e.pointerId);

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = drawColor;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(2, (drawSize * z * dpr) / 2), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || drawTool === "select" || drawTool === "pan") return;
    const canvas = drawCanvasRef.current;
    const origin = worldOriginRef.current;
    if (!canvas || !origin) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const originRect = origin.getBoundingClientRect();
    const z = effZoomRef.current || 1;
    const wx = (e.clientX - originRect.left) / z;
    const wy = (e.clientY - originRect.top) / z;
    const lx = (e.clientX - rect.left) * dpr;
    const ly = (e.clientY - rect.top) * dpr;

    const prevLocal = drawPtsLocalRef.current[drawPtsLocalRef.current.length - 1];
    if (prevLocal && Math.hypot(lx - prevLocal[0], ly - prevLocal[1]) < 3) {
      return;
    }

    drawPtsWorldRef.current.push([wx, wy]);
    drawPtsLocalRef.current.push([lx, ly]);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawLivePreviewStroke(
      ctx,
      drawPtsLocalRef.current,
      drawTool,
      drawColor,
      Math.max(2, drawSize * z * dpr),
      drawDrips
    );
  };

  const finishDrawStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // already released
      }
    }
    const canvas = drawCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }

    const pts = drawPtsWorldRef.current;
    drawPtsWorldRef.current = [];
    drawPtsLocalRef.current = [];

    if (drawTool !== "select" && drawTool !== "pan" && pts.length >= 2) {
      if (drawGroupStrokes && activeTagId && onMergeStroke) {
        const existing = (configRef.current.stamps ?? []).find(
          (s) => s.id === activeTagId && s.kind === "stroke" && !s.locked
        );
        if (existing) {
          const merged = mergeStrokeIntoStamp(
            existing,
            pts,
            WORLD_REF_W,
            WORLD_REF_H
          );
          if (merged) {
            onMergeStroke(existing.id, merged);
            return;
          }
        }
      }
      if (onCommitStroke) {
        const stamp = normalizeRawStrokeToStamp(pts, WORLD_REF_W, WORLD_REF_H, {
          brush: drawTool,
          color: drawColor,
          strokeSize: drawSize,
          drips: drawDrips,
        });
        if (stamp) {
          onCommitStroke(stamp);
        }
      }
    }
  };

  const stamps = config.stamps ?? [];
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
        ? 260
        : 220;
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
          Math.min(
            inlineEdit.clientX - editorW / 2,
            window.innerWidth - editorW - 16
          )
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
        <span className="shrink-0 font-mono text-[10px] opacity-60">
          {opts.shortcut}
        </span>
      ) : null}
    </button>
  );

  return (
    <div
      ref={stageRef}
      onPointerDownCapture={handleStagePointerDownCapture}
      onPointerDown={startStagePan}
      onClick={(e) => {
        if (suppressNextStageClickRef.current) {
          suppressNextStageClickRef.current = false;
          return;
        }
        // Double-tap empty background on mobile snaps cleanly back to Fit view
        if (isMobileViewport && e.target === stageRef.current) {
          const now = Date.now();
          const prev = lastStageTapRef.current;
          if (
            prev &&
            now - prev.time < 320 &&
            Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 36
          ) {
            lastStageTapRef.current = null;
            handleFitToScreen();
            return;
          }
          lastStageTapRef.current = {
            time: now,
            x: e.clientX,
            y: e.clientY,
          };
        }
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
        touchAction: "none",
      }}
      className={`relative flex flex-1 w-full items-center justify-center overflow-hidden select-none pt-[72px] pb-[72px] px-4 sm:px-6 ${
        drawTool !== "select" && drawTool !== "pan"
          ? "cursor-crosshair"
          : isPanning
            ? "cursor-grabbing"
            : drawTool === "pan" || spacePanActive
              ? "cursor-grab"
              : "cursor-default"
      } ${sidebarOpen ? "xl:pl-[300px]" : ""} ${
        inspectorOpen ? "xl:pr-[312px]" : ""
      } ${
        dragOver ? "ring-2 ring-inset ring-pink-vivid/60" : ""
      } ${BACKDROP_CLASS[backdrop]}`}
    >
      {/* Marquee Multi-Select Box (pure DOM transform, zero React re-renders) */}
      <div
        ref={marqueeRef}
        style={{ display: "none", left: 0, top: 0 }}
        className="pointer-events-none absolute z-[29] rounded-[4px] border border-pink-vivid bg-pink-vivid/12"
      />

      {/* Live Freehand Drawing Overlay when Mop / Chisel / Spray tool is active */}
      {drawTool !== "select" && drawTool !== "pan" ? (
        <canvas
          ref={drawCanvasRef}
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={finishDrawStroke}
          onPointerCancel={finishDrawStroke}
          onClick={(e) => e.stopPropagation()}
          style={{ touchAction: "none" }}
          aria-label={`Freehand ${drawTool} drawing surface`}
          className="absolute inset-0 z-[28] h-full w-full cursor-crosshair"
        />
      ) : null}
      {/* True Infinite Draw.io World Origin */}
      <div
        ref={worldOriginRef}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y + dockOffsetY}px, 0) scale(${effZoom})`,
        }}
        className={`relative z-10 h-0 w-0 overflow-visible will-change-transform ${
          isPanning ? "" : "transition-transform duration-150 ease-out"
        }`}
      >
        {/* LAYER 0: Live Combined Die-Cut Vinyl Border Underlay (for raw multi-layer builds) */}
        {showCombinedDieCut ? (
          <canvas
            ref={dieCutPreviewRef}
            style={{
              left: 0,
              top: 0,
              width: `${WORLD_REF_W + 480}px`,
              height: `${WORLD_REF_H + 400}px`,
              transform: "translate(-50%, -50%)",
              opacity: isDraggingLayer ? 0.32 : 1,
              filter: "drop-shadow(0 10px 18px rgba(0, 0, 0, 0.42))",
            }}
            aria-hidden="true"
            className="pointer-events-none absolute z-[5] block max-w-none transition-opacity duration-100"
          />
        ) : null}

        {/* LAYER 1: Independent Base Template / Card Substrate (clickable, movable, resizable, rotatable, recolorable, zero redraw on drag!) */}
        <div
          data-layer-id={BASE_TEMPLATE_LAYER_ID}
          ref={(el) => {
            layerElRefs.current[BASE_TEMPLATE_LAYER_ID] = el;
          }}
          onClick={(e) => {
            if (!baseWorldBox) return;
            e.stopPropagation();
            setContextMenu(null);
            if (inlineEdit) commitInlineEdit();
            onSelectLayer(BASE_TEMPLATE_LAYER_ID);
          }}
          onDoubleClick={(e) => {
            if (!baseWorldBox) return;
            e.stopPropagation();
            if (
              config.substrate === "daisy-ring" ||
              config.text.trim().length === 0
            ) {
              openInlineEditor(MAIN_TEXT_LAYER_ID, e.clientX, e.clientY);
            } else {
              onOpenPanel?.("finish");
            }
          }}
          onContextMenu={(e) => {
            if (!baseWorldBox) return;
            e.preventDefault();
            e.stopPropagation();
            onSelectLayer(BASE_TEMPLATE_LAYER_ID);
            openContextMenuAt(
              config.substrate === "daisy-ring"
                ? { kind: "main-text", x: e.clientX, y: e.clientY }
                : { kind: "card", x: e.clientX, y: e.clientY }
            );
          }}
          onPointerDown={(e) => {
            if (!baseWorldBox) return;
            startLayerDrag(
              e,
              "move",
              BASE_TEMPLATE_LAYER_ID,
              config.bgX ?? 0,
              config.bgY ?? 0,
              bgScale,
              bgRotation,
              baseWorldBox
            );
          }}
          style={
            baseWorldBox
              ? {
                  left: `${baseWorldBox.cx}px`,
                  top: `${baseWorldBox.cy}px`,
                  width: `${baseWorldBox.w}px`,
                  height: `${baseWorldBox.h}px`,
                  transform: `translate3d(-50%, -50%, 0) rotate(${bgRotation}deg)`,
                  touchAction: "none",
                }
              : {
                  left: 0,
                  top: 0,
                  width: 0,
                  height: 0,
                  pointerEvents: "none",
                }
          }
          title={
            baseWorldBox
              ? config.substrate === "daisy-ring"
                ? "Drag to move. Double-click to rewrite the ring. Right-click for controls."
                : "Click to edit background color & size. Drag to move. Double-click for Finish options."
              : undefined
          }
          className={`absolute z-[12] rounded-[10px] transition-[border-color] ${
            baseWorldBox
              ? selectedLayerId === BASE_TEMPLATE_LAYER_ID
                ? "cursor-grab active:cursor-grabbing border-[1.5px] border-pink-vivid bg-pink-vivid/[0.03]"
                : "cursor-grab active:cursor-grabbing border border-transparent hover:border-white/30"
              : "pointer-events-none"
          }`}
        >
          <canvas
            ref={baseCanvasRef}
            style={
              baseMeta
                ? {
                    left: `calc(50% + ${(baseMeta.worldRect.x + baseMeta.worldRect.w / 2 - baseMeta.visualBox.cx) * bgScale}px)`,
                    top: `calc(50% + ${(baseMeta.worldRect.y + baseMeta.worldRect.h / 2 - baseMeta.visualBox.cy) * bgScale}px)`,
                    width: `${baseMeta.worldRect.w * bgScale}px`,
                    height: `${baseMeta.worldRect.h * bgScale}px`,
                    transform: "translate(-50%, -50%)",
                    opacity: bgOpacity,
                  }
                : { width: 0, height: 0, opacity: 0 }
            }
            className={`pointer-events-none absolute block max-w-none transition-opacity duration-200 ${
              stageReady && baseMeta ? "opacity-100" : "opacity-0"
            }`}
            aria-label="Template base substrate"
          />

          {/* Double-clickable sub-text hitboxes positioned 1-to-1 over every template label */}
          {baseMeta &&
            subtextZones.map((zone) => {
              const localCx =
                (zone.x + zone.w / 2 - WORLD_REF_W / 2 - baseMeta.visualBox.cx) *
                bgScale;
              const localCy =
                (zone.y + zone.h / 2 - WORLD_REF_H / 2 - baseMeta.visualBox.cy) *
                bgScale;
              return (
                <div
                  key={zone.field}
                  data-subtext-field={zone.field}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    openSubtextEditor(
                      zone,
                      rect.left + rect.width / 2,
                      rect.bottom
                    );
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectLayer(BASE_TEMPLATE_LAYER_ID);
                    openContextMenuAt({
                      kind: "card",
                      subtextZone: zone,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  style={{
                    left: `calc(50% + ${localCx}px)`,
                    top: `calc(50% + ${localCy}px)`,
                    width: `${zone.w * bgScale}px`,
                    height: `${zone.h * bgScale}px`,
                    transform: "translate(-50%, -50%)",
                  }}
                  title={`Double-click to rewrite ${zone.label}`}
                  className="absolute z-[14] cursor-text rounded-[5px] border border-transparent hover:border-dashed hover:border-pink-vivid/80 hover:bg-pink-vivid/[0.08] transition-colors duration-100"
                />
              );
            })}

          {baseWorldBox && selectedLayerId === BASE_TEMPLATE_LAYER_ID ? (
            <>
              <button
                type="button"
                aria-label="Rotate template background"
                onPointerDown={(e) =>
                  startLayerDrag(
                    e,
                    "rotate",
                    BASE_TEMPLATE_LAYER_ID,
                    config.bgX ?? 0,
                    config.bgY ?? 0,
                    bgScale,
                    bgRotation,
                    baseWorldBox
                  )
                }
                className="absolute -top-7 sm:-top-6 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-pink-228 shadow cursor-crosshair after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
              />
              <span className="pointer-events-none absolute -top-3 sm:-top-2 left-1/2 -translate-x-1/2 h-3 sm:h-2 w-[1.5px] bg-pink-vivid" />
              <button
                type="button"
                aria-label="Resize template background"
                onPointerDown={(e) =>
                  startLayerDrag(
                    e,
                    "scale",
                    BASE_TEMPLATE_LAYER_ID,
                    config.bgX ?? 0,
                    config.bgY ?? 0,
                    bgScale,
                    bgRotation,
                    baseWorldBox
                  )
                }
                className="absolute -bottom-2 -right-2 h-4 w-4 rounded-[4px] border border-white bg-pink-228 shadow cursor-nwse-resize after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
              />
            </>
          ) : null}
        </div>

        {/* Infinite Magnetic Smart Snap Guides (GPU opacity-only, 0 React renders during drag) */}
        <div
          ref={snapVRef}
          style={{ opacity: 0, left: 0, top: "-4000px", height: "8000px" }}
          className="pointer-events-none absolute z-[2000] w-[1px] -translate-x-1/2 bg-pink-vivid/80 shadow-[0_0_8px_rgba(253,42,176,0.65)] transition-opacity duration-75"
        />
        <div
          ref={snapHRef}
          style={{ opacity: 0, top: 0, left: "-4000px", width: "8000px" }}
          className="pointer-events-none absolute z-[2000] h-[1px] -translate-y-1/2 bg-pink-vivid/80 shadow-[0_0_8px_rgba(253,42,176,0.65)] transition-opacity duration-75"
        />

        {/* LAYER 2 (BACK STAMPS): Independent GPU Layers Behind Main Text (unlimited stacking) */}
        {stamps.map((stamp, idx) =>
          stamp.layer === "back" ? (
            <IndependentStampLayer
              key={stamp.id}
              stamp={stamp}
              isSelected={
                selectedLayerId === stamp.id ||
                selectedLayerIds.includes(stamp.id)
              }
              isMultiSelected={
                selectedLayerIds.length > 1 &&
                selectedLayerIds.includes(stamp.id)
              }
              suppressShadow={showCombinedDieCut}
              zIndex={20 + idx}
              registerElement={registerLayerElement}
              onSelect={handleStampSelect}
              onDoubleClickText={openInlineEditor}
              onContextMenu={handleStampContextMenu}
              onStartDrag={handleStampStartDrag}
            />
          ) : null
        )}

        {/* LAYER 3: Independent Main Typography Layer (Canvas + Hitbox move together via pure GPU CSS transform!) */}
        <div
          data-layer-id={MAIN_TEXT_LAYER_ID}
          ref={(el) => {
            layerElRefs.current[MAIN_TEXT_LAYER_ID] = el;
          }}
          onClick={(e) => {
            e.stopPropagation();
            setContextMenu(null);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (textWorldBox) {
              openInlineEditor(MAIN_TEXT_LAYER_ID, e.clientX, e.clientY);
            }
          }}
          onContextMenu={(e) => {
            if (!textWorldBox) return;
            e.preventDefault();
            e.stopPropagation();
            onSelectLayer(MAIN_TEXT_LAYER_ID);
            openContextMenuAt({
              kind: "main-text",
              x: e.clientX,
              y: e.clientY,
            });
          }}
          onPointerDown={(e) => {
            if (!textWorldBox) return;
            startLayerDrag(
              e,
              "move",
              MAIN_TEXT_LAYER_ID,
              config.textX ?? 0,
              config.textY ?? 0,
              config.textScale ?? 1,
              config.rotation,
              textWorldBox
            );
          }}
          style={
            textWorldBox
              ? {
                  left: `${textWorldBox.cx}px`,
                  top: `${textWorldBox.cy}px`,
                  width: `${textWorldBox.w}px`,
                  height: `${textWorldBox.h}px`,
                  transform: `translate3d(-50%, -50%, 0) rotate(${config.rotation}deg)`,
                  touchAction: "none",
                }
              : {
                  left: 0,
                  top: 0,
                  width: 0,
                  height: 0,
                  pointerEvents: "none",
                }
          }
          title={
            textWorldBox
              ? "Drag it. Double-click to rewrite. Right-click for controls."
              : undefined
          }
          className={`absolute z-[500] rounded-[6px] transition-[border-color] will-change-transform ${
            textWorldBox
              ? selectedLayerId === MAIN_TEXT_LAYER_ID
                ? "cursor-grab active:cursor-grabbing border-[1.5px] border-pink-vivid bg-pink-vivid/[0.04]"
                : "cursor-grab active:cursor-grabbing border border-transparent hover:border-white/25"
              : "pointer-events-none"
          }`}
        >
          <canvas
            ref={mainTextCanvasRef}
            style={
              mainMeta
                ? {
                    left: `calc(50% + ${mainMeta.canvasOffsetX * textScale}px)`,
                    top: `calc(50% + ${mainMeta.canvasOffsetY * textScale}px)`,
                    width: `${mainMeta.cssW * textScale}px`,
                    height: `${mainMeta.cssH * textScale}px`,
                    transform: "translate(-50%, -50%)",
                    opacity: textOpacity,
                  }
                : { width: 0, height: 0, opacity: 0 }
            }
            className={`pointer-events-none absolute block max-w-none transition-opacity duration-150 ${
              stageReady && mainMeta ? "opacity-100" : "opacity-0"
            }`}
            aria-label={`Sticker text: ${config.text || "Blank canvas"}`}
          />

          {textWorldBox && selectedLayerId === MAIN_TEXT_LAYER_ID ? (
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
                className="absolute -top-7 sm:-top-6 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-pink-228 shadow cursor-crosshair after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
              />
              <span className="pointer-events-none absolute -top-3 sm:-top-2 left-1/2 -translate-x-1/2 h-3 sm:h-2 w-[1.5px] bg-pink-vivid" />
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
                className="absolute -bottom-2 -right-2 h-4 w-4 rounded-[4px] border border-white bg-pink-228 shadow cursor-nwse-resize after:content-[''] after:absolute after:-inset-2.5 sm:after:-inset-1"
              />
            </>
          ) : null}
        </div>

        {/* LAYER 4 (FRONT STAMPS): Independent GPU Layers Above Main Text (unlimited stacking) */}
        {stamps.map((stamp, idx) =>
          stamp.layer !== "back" ? (
            <IndependentStampLayer
              key={stamp.id}
              stamp={stamp}
              isSelected={
                selectedLayerId === stamp.id ||
                selectedLayerIds.includes(stamp.id)
              }
              isMultiSelected={
                selectedLayerIds.length > 1 &&
                selectedLayerIds.includes(stamp.id)
              }
              suppressShadow={showCombinedDieCut}
              zIndex={510 + idx}
              registerElement={registerLayerElement}
              onSelect={handleStampSelect}
              onDoubleClickText={openInlineEditor}
              onContextMenu={handleStampContextMenu}
              onStartDrag={handleStampStartDrag}
            />
          ) : null
        )}

        {/* Subtle non-blocking initial skeleton while Studio's first font/canvas mounts */}
        {!stageReady && !isEmptyCanvas ? (
          <div className="pointer-events-none absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2">
            <div className="h-44 w-72 sm:h-52 sm:w-96 rounded-[14px] border border-white/10 bg-white/[0.03] animate-pulse flex items-center justify-center">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ash-dark">
                {loadingHint ?? "Shaking the can..."}
              </span>
            </div>
          </div>
        ) : null}

        {/* Blank Canvas Empty State Guide (only on /studio/blank) */}
        {isEmptyCanvas ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-[340px]"
          >
            <div className="slap-dark-surface relative flex flex-col items-center rounded-[12px] border border-dashed border-white/20 bg-spray/75 px-6 py-7 text-center backdrop-blur-sm">
              <span className="pointer-events-none absolute top-2 left-2 h-2.5 w-2.5 border-t border-l border-pink-vivid/70" />
              <span className="pointer-events-none absolute top-2 right-2 h-2.5 w-2.5 border-t border-r border-pink-vivid/70" />
              <span className="pointer-events-none absolute bottom-2 left-2 h-2.5 w-2.5 border-b border-l border-pink-vivid/70" />
              <span className="pointer-events-none absolute bottom-2 right-2 h-2.5 w-2.5 border-b border-r border-pink-vivid/70" />

              <p className="font-display lowercase text-[26px] leading-none text-wall">
                blank canvas
              </p>
              <p className="mt-2 font-mono text-[11px] text-ash-dark">
                Empty wall. Toss stickers on it, upload your own PNG, or throw
                down text. Nobody&apos;s doing it for you.
              </p>

              <input
                ref={emptyUploadRef}
                type="file"
                accept="image/png,image/webp,image/svg+xml,image/jpeg"
                multiple
                onChange={(e) => {
                  if (
                    e.target.files &&
                    e.target.files.length > 0 &&
                    onQuickUploadFile
                  ) {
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
      </div>

      {/* Subtle non-blocking loading indicator during async font decode */}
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
          className="slap-dark-surface anim-fade fixed z-50 rounded-[10px] border border-pink-vivid/75 bg-[#121115] p-2.5 shadow-[0_20px_48px_rgba(0,0,0,0.72)]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-pink-vivid">
              {inlineEdit.subtextLabel
                ? `Rewrite ${inlineEdit.subtextLabel}`
                : inlineEdit.targetId === MAIN_TEXT_LAYER_ID
                  ? "Rewrite the Tag"
                  : "Rewrite This Line"}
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
            maxLength={
              inlineEdit.maxLength ?? (inlineEdit.multiline ? 42 : 28)
            }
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
            placeholder={
              inlineEdit.subtextField
                ? `${inlineEdit.placeholder ?? "Type text"} (blank to hide)`
                : "Type something decent..."
            }
            className="w-full resize-none rounded-[7px] border border-hairline-dark bg-spray px-2.5 py-2 font-mono text-[13px] text-wall placeholder:text-ash-dark/45 focus:border-pink-vivid focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] text-ash-dark">
              {inlineEdit.multiline
                ? "Enter newline · Ctrl+Enter lock it in"
                : "Enter lock it in · Esc bail out"}
            </span>
            <button
              type="button"
              onClick={commitInlineEdit}
              className="press-btn rounded-[6px] bg-pink-228 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-pink-vivid"
            >
              Lock In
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
          className="slap-dark-surface anim-fade fixed z-50 rounded-[10px] border border-white/15 bg-[#121115] p-1.5 shadow-[0_20px_48px_rgba(0,0,0,0.72)]"
        >
          {contextMenu.kind === "main-text" ? (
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
              {renderMenuButton("Style & font", "tools", () =>
                onOpenPanel?.("style")
              )}
              {onDuplicateMainText
                ? renderMenuButton(
                    "Clone as loose text",
                    "more-add-plus",
                    onDuplicateMainText,
                    { shortcut: "Ctrl+D" }
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {renderMenuButton("Snap to center", "gallery", () =>
                onChangeMainTextTransform({ textX: 0, textY: 0 })
              )}
              {renderMenuButton("Reset size & tilt", "recycling", () =>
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
                    "Cut loose to free die-cut",
                    "card",
                    onUnlockDieCut
                  )
                : null}
              {onDeleteMainText ? (
                <>
                  <div className="my-1 h-[1px] bg-hairline-dark" />
                  {renderMenuButton("Trash text", "bin", onDeleteMainText, {
                    shortcut: "Del",
                    destructive: true,
                  })}
                </>
              ) : null}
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
                contextStamp.layer === "front"
                  ? "Send behind text"
                  : "Bring in front of text",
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
              {renderMenuButton(
                contextStamp.locked ? "Unlock layer" : "Lock layer",
                "settings",
                () =>
                  onChangeStamp(contextStamp.id, {
                    locked: !contextStamp.locked,
                  })
              )}
              {renderMenuButton("Snap to center", "gallery", () =>
                onChangeStamp(contextStamp.id, { x: 0, y: 0 })
              )}
              {renderMenuButton("Reset tilt & size", "recycling", () =>
                onChangeStamp(contextStamp.id, {
                  rotation: 0,
                  scale: 0.36,
                  opacity: 1,
                })
              )}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {onDeleteStamp
                ? renderMenuButton(
                    "Trash layer",
                    "bin",
                    () => onDeleteStamp(contextStamp.id),
                    { shortcut: "Del", destructive: true }
                  )
                : null}
            </>
          ) : null}

          {contextMenu.kind === "card" ? (
            <>
              {contextMenu.subtextZone
                ? renderMenuButton(
                    `Rewrite ${contextMenu.subtextZone.label}`,
                    "pen",
                    () =>
                      openSubtextEditor(
                        contextMenu.subtextZone!,
                        contextMenu.x,
                        contextMenu.y
                      ),
                    { shortcut: "Dbl-click" }
                  )
                : null}
              {renderMenuButton("Edit base & color", "card", () =>
                onOpenPanel?.("finish")
              )}
              {renderMenuButton(
                "Rewrite text",
                "pen",
                () =>
                  openInlineEditor(
                    MAIN_TEXT_LAYER_ID,
                    contextMenu.x,
                    contextMenu.y
                  ),
                { shortcut: "Dbl-click" }
              )}
              {renderMenuButton("Edit badge text", "tools", () =>
                onOpenPanel?.("text")
              )}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {renderMenuButton("Snap base to center", "gallery", () =>
                onChangeBaseTransform?.({ bgX: 0, bgY: 0 })
              )}
              {renderMenuButton("Reset base size & tilt", "recycling", () =>
                onChangeBaseTransform?.({
                  bgX: 0,
                  bgY: 0,
                  bgScale: 1,
                  bgRotation: 0,
                  bgOpacity: 1,
                })
              )}
              {onUnlockDieCut
                ? renderMenuButton(
                    "Cut loose to free die-cut",
                    "tools",
                    onUnlockDieCut
                  )
                : null}
              {onDeleteBaseTemplate
                ? renderMenuButton(
                    "Trash background card",
                    "bin",
                    onDeleteBaseTemplate,
                    { destructive: true }
                  )
                : null}
              <div className="my-1 h-[1px] bg-hairline-dark" />
              {onAddQuickText
                ? renderMenuButton(
                    "Add loose text",
                    "more-add-plus",
                    onAddQuickText
                  )
                : null}
              {onOpenComponents
                ? renderMenuButton(
                    "Open sticker pack",
                    "gallery",
                    onOpenComponents
                  )
                : null}
              {onResetBlank ? (
                <>
                  <div className="my-1 h-[1px] bg-hairline-dark" />
                  {renderMenuButton(
                    "Wipe the board",
                    "bin",
                    onResetBlank,
                    { destructive: true }
                  )}
                </>
              ) : null}
            </>
          ) : null}

          {contextMenu.kind === "stage" ? (
            <>
              {onAddQuickText
                ? renderMenuButton("Add loose text", "pen", onAddQuickText)
                : null}
              {onOpenComponents
                ? renderMenuButton(
                    "Open sticker pack",
                    "gallery",
                    onOpenComponents
                  )
                : null}
              {renderMenuButton(
                "Reset view",
                "recycling",
                () => {
                  setZoom(getIdealViewportZoom(window.innerWidth));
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
                  {renderMenuButton("Wipe the board", "bin", onResetBlank, {
                    destructive: true,
                  })}
                </>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {/* Mobile Compact Zoom & Reset Pill (strictly above canvas z-30, highlights Fit when zoomed/panned) */}
      {!mobileSheetOpen && (drawTool === "select" || drawTool === "pan") ? (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{ touchAction: "manipulation" }}
          className="fixed right-3 bottom-[64px] z-30 flex sm:hidden items-center gap-0.5 rounded-[10px] spray-dock p-1 font-mono text-[10px]"
        >
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() =>
              setZoom((z) => Math.max(0.28, +(z - 0.12).toFixed(2)))
            }
            className="press-btn flex h-7 w-7 items-center justify-center rounded-[6px] text-ash-dark active:bg-spray-hover active:text-wall"
          >
            -
          </button>
          <button
            type="button"
            aria-label="Fit sticker to screen"
            onClick={handleFitToScreen}
            className={`press-btn h-7 rounded-[6px] px-2 font-medium ${
              Math.abs(pan.x) > 12 ||
              Math.abs(pan.y) > 12 ||
              Math.abs(zoom - getIdealViewportZoom(typeof window !== "undefined" ? window.innerWidth : 390)) > 0.08
                ? "bg-pink-228 text-white"
                : "text-wall active:bg-spray-hover"
            }`}
          >
            {Math.round(zoom * 100)}% · Fit
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() =>
              setZoom((z) => Math.min(2.2, +(z + 0.12).toFixed(2)))
            }
            className="press-btn flex h-7 w-7 items-center justify-center rounded-[6px] text-ash-dark active:bg-spray-hover active:text-wall"
          >
            +
          </button>
        </div>
      ) : null}

      {/* Unified Bottom Canvas Bar: Board Tools + Zoom Pill (never overlaps at any width) */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`pointer-events-none fixed bottom-4 z-30 flex items-center justify-center gap-2 px-3 ${
          sidebarOpen ? "left-0 xl:left-[294px]" : "left-0"
        } ${inspectorOpen ? "right-0 xl:right-[306px]" : "right-0"}`}
      >
        {onSelectDrawTool ? (
          <div
            role="toolbar"
            aria-label="Board tools"
            className="pointer-events-auto spray-dock flex items-center gap-0.5 sm:gap-1 rounded-[12px] p-1"
          >
            {(
              [
                { id: "select", label: "Select", icon: "gallery" },
                { id: "pan", label: "Pan", icon: "eye" },
                { id: "mop", label: "Mop", icon: "pen" },
                { id: "chisel", label: "Chisel", icon: "tools" },
                { id: "spray", label: "Spray", icon: "high-voltage" },
              ] as const
            ).map((tool) => {
              const active = drawTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectDrawTool(tool.id)}
                  className={`press-btn flex h-8 items-center gap-1 sm:gap-1.5 rounded-[8px] px-2 sm:px-2.5 text-[11px] font-medium ${
                    active
                      ? "bg-pink-228 text-white"
                      : "text-ash-dark hover:bg-spray-hover hover:text-wall"
                  }`}
                >
                  <GuidanceIcon name={tool.icon} size={14} />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="pointer-events-auto hidden sm:flex items-center gap-0.5 rounded-[12px] spray-dock p-1 font-mono text-[11px]">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() =>
              setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))
            }
            className="press-btn flex h-8 w-7 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            -
          </button>
          <button
            type="button"
            aria-label="Reset zoom and pan"
            onClick={() => {
              setZoom(getIdealViewportZoom(window.innerWidth));
              setPan({ x: 0, y: 0 });
            }}
            className="press-btn h-8 rounded-[7px] px-1.5 text-wall hover:bg-spray-hover"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() =>
              setZoom((z) => Math.min(3.0, +(z + 0.15).toFixed(2)))
            }
            className="press-btn flex h-8 w-7 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            +
          </button>
          <span className="mx-0.5 h-4 w-[1px] bg-hairline-dark" />
          <button
            type="button"
            aria-label="Fit composition to screen"
            title="Fit all layers to view"
            onClick={handleFitToScreen}
            className="press-btn h-8 rounded-[7px] px-2 text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            Fit
          </button>
        </div>
      </div>
    </div>
  );
});
