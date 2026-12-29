"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  BackdropType,
  BrushType,
  RawShapeType,
  StickerConfig,
  StickerStamp,
  StylePreset,
} from "@/presets/types";
import {
  BLANK_CANVAS_PRESET,
  STYLE_PRESETS,
  presetToConfig,
} from "@/presets/catalog";
import {
  decodeConfigFromParam,
  encodeConfigToParam,
  useSlapStore,
} from "@/store/useSlapStore";
import {
  copyPngToClipboard,
  renderThumbnailDataUrl,
} from "@/export/exporters";
import {
  STICKER_LIBRARY,
  preloadUploadedStampImage,
  type BuiltInStickerDef,
} from "@/engine/stickerLibrary";
import {
  RAW_SHAPES_CATALOG,
  getRawShapeDef,
  type RawShapeDef,
} from "@/engine/rawShapes";
import {
  TEXT_STARTER_PRESETS,
  type TextStarterDef,
} from "@/engine/styledTextStamp";
import { loadStickerFont } from "@/lib/fontLoader";
import { runViewTransition } from "@/lib/viewTransition";
import {
  BASE_TEMPLATE_LAYER_ID,
  MAIN_TEXT_LAYER_ID,
  StudioCanvas,
} from "./StudioCanvas";
import type { UploadedComponentItem } from "./ComponentLibraryPanel";
import type { AlignAction } from "./InspectorPanel";
import { CustomColorPicker } from "./CustomColorPicker";
import { GuidanceIcon } from "./GuidanceIcon";
import {
  FloatingExportProgress,
  type ExportProgressState,
} from "./ExportProgressBar";

const ComponentLibraryPanel = dynamic(
  () =>
    import("./ComponentLibraryPanel").then((m) => m.ComponentLibraryPanel),
  {
    ssr: false,
    loading: () => (
      <aside
        aria-label="Loading components"
        className="fixed inset-x-2 bottom-2 top-auto h-[48dvh] max-h-[420px] z-40 flex flex-col gap-3 rounded-[16px] spray-drawer p-3.5 sm:inset-x-auto sm:left-4 sm:top-[120px] xl:top-[72px] sm:bottom-4 sm:h-auto sm:max-h-none sm:w-[282px] sm:z-30 sm:rounded-[14px]"
      >
        <div className="h-5 w-28 rounded bg-white/10 animate-pulse" />
        <div className="h-8 w-full rounded-[7px] bg-white/[0.06] animate-pulse" />
        <div className="grid grid-cols-2 gap-1.5 pt-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-16 rounded-[9px] bg-white/[0.05] animate-pulse"
            />
          ))}
        </div>
      </aside>
    ),
  }
);

const InspectorPanel = dynamic(
  () => import("./InspectorPanel").then((m) => m.InspectorPanel),
  {
    ssr: false,
    loading: () => (
      <aside
        aria-label="Loading inspector"
        className="fixed inset-x-2 bottom-2 top-auto h-[48dvh] max-h-[420px] z-40 flex flex-col gap-3 rounded-[16px] spray-drawer p-3.5 sm:inset-x-auto sm:right-4 sm:top-[120px] xl:top-[72px] sm:bottom-4 sm:h-auto sm:max-h-none sm:w-[294px] sm:z-30 sm:rounded-[14px]"
      >
        <div className="h-5 w-28 rounded bg-white/10 animate-pulse" />
        <div className="h-24 w-full rounded-[8px] bg-white/[0.05] animate-pulse" />
      </aside>
    ),
  }
);

const ExportDialog = dynamic(
  () => import("./ExportDialog").then((m) => m.ExportDialog),
  { ssr: false }
);

interface StudioClientProps {
  preset: StylePreset;
}

const BRUSH_SWATCHES = [
  "#FD2AB0",
  "#FFFFFF",
  "#090809",
  "#FFD600",
  "#65FF00",
  "#38BDF8",
  "#EF4444",
];

export function StudioClient({ preset }: StudioClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const previewText = useSlapStore((s) => s.previewText);
  const setPreviewText = useSlapStore((s) => s.setPreviewText);
  const tray = useSlapStore((s) => s.tray);
  const addToTray = useSlapStore((s) => s.addToTray);
  const removeFromTray = useSlapStore((s) => s.removeFromTray);
  const pendingUpload = useSlapStore((s) => s.pendingUpload);
  const setPendingUpload = useSlapStore((s) => s.setPendingUpload);
  const drafts = useSlapStore((s) => s.drafts);
  const saveDraft = useSlapStore((s) => s.saveDraft);
  const clearDraft = useSlapStore((s) => s.clearDraft);
  const storeHydrated = useSlapStore((s) => s.hydrated);
  const pushToast = useSlapStore((s) => s.pushToast);
  const hadRemixOrUploadRef = useRef(
    Boolean(searchParams.get("r") || pendingUpload)
  );
  const draftRestoredRef = useRef(false);

  const [config, setConfig] = useState<StickerConfig>(() => {
    const remix = decodeConfigFromParam(searchParams.get("r"));
    const base = presetToConfig(preset, previewText);
    const merged = remix ? { ...base, ...remix } : base;
    if (pendingUpload) {
      const initialStamp: StickerStamp = {
        id: `up-${Date.now().toString(36)}`,
        kind: "upload",
        label: pendingUpload.label,
        x: 0,
        y: 0,
        scale: 0.52,
        rotation: 0,
        color: "#FFFFFF",
        accentColor: "#090809",
        layer: "front",
        customSrc: pendingUpload.src,
        originalSrc: pendingUpload.originalSrc,
        clipShape: pendingUpload.clipShape,
        inkEffect: pendingUpload.inkEffect,
        borderWidth: pendingUpload.borderWidth,
        borderColor: pendingUpload.borderColor,
        shadow: pendingUpload.shadow ?? true,
      };
      return {
        ...merged,
        dieCutWidth:
          (pendingUpload.borderWidth ?? 0) > 0 ? 0 : merged.dieCutWidth,
        stamps: [...(merged.stamps ?? []), initialStamp],
      };
    }
    return merged;
  });

  const [past, setPast] = useState<StickerConfig[]>([]);
  const [future, setFuture] = useState<StickerConfig[]>([]);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [backdrop, setBackdrop] = useState<BackdropType>("mat");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportProgress, setExportProgress] =
    useState<ExportProgressState | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>(() => {
    const initial = config.stamps?.[config.stamps.length - 1];
    if (initial) return [initial.id];
    return config.text.trim().length > 0 ? [MAIN_TEXT_LAYER_ID] : [];
  });
  const selectedLayerId =
    selectedLayerIds.length === 1 ? selectedLayerIds[0] : null;
  const setSelectedLayerId = useCallback(
    (next: string | null | ((cur: string | null) => string | null)) => {
      setSelectedLayerIds((prev) => {
        const cur = prev.length === 1 ? prev[0] : null;
        const resolved = typeof next === "function" ? next(cur) : next;
        return resolved ? [resolved] : [];
      });
    },
    []
  );

  // Freehand draw & pan tool state
  const [drawTool, setDrawTool] = useState<"select" | "pan" | BrushType>("select");
  const [drawColor, setDrawColor] = useState("#FD2AB0");
  const [drawSize, setDrawSize] = useState(14);
  const [drawDrips, setDrawDrips] = useState(true);
  const [drawGroupStrokes, setDrawGroupStrokes] = useState(true);
  const [activeTagId, setActiveTagId] = useState<string | null>(null);

  const clipboardStampRef = useRef<StickerStamp | null>(null);
  const uploadedComponents = useSlapStore((s) => s.uploads);
  const addStoredUpload = useSlapStore((s) => s.addUpload);
  const removeStoredUpload = useSlapStore((s) => s.removeUpload);

  const lightRef = useRef<{ x: number; y: number }>({ x: 0.22, y: 0.25 });
  const lastHistoryPushRef = useRef<number>(0);

  const initialPendingConsumedRef = useRef(Boolean(pendingUpload));
  const lastConsumedUploadRef = useRef<typeof pendingUpload>(null);

  // Consume transient upload handoff cleanly (both on route navigation AND when already in Canvas)
  useEffect(() => {
    if (!pendingUpload || lastConsumedUploadRef.current === pendingUpload) return;
    const upload = pendingUpload;
    void preloadUploadedStampImage(upload.src).catch(() => null);

    if (initialPendingConsumedRef.current) {
      initialPendingConsumedRef.current = false;
      lastConsumedUploadRef.current = upload;
      addStoredUpload({
        id: `u-init-${Date.now().toString(36)}`,
        label: upload.label,
        src: upload.src,
      });
      setPendingUpload(null);
      return;
    }

    const id = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const raf = window.requestAnimationFrame(() => {
      if (lastConsumedUploadRef.current === upload) return;
      lastConsumedUploadRef.current = upload;
      addStoredUpload({
        id: `u-init-${Date.now().toString(36)}`,
        label: upload.label,
        src: upload.src,
      });
      setConfig((prev) => {
        const existingCount = prev.stamps?.length ?? 0;
        const offset = existingCount > 0 ? ((existingCount % 4) + 1) * 0.045 : 0;
        const freshStamp: StickerStamp = {
          id,
          kind: "upload",
          label: upload.label,
          x: offset,
          y: offset * 0.75,
          scale: 0.52,
          rotation: 0,
          color: "#FFFFFF",
          accentColor: "#090809",
          layer: "front",
          customSrc: upload.src,
          originalSrc: upload.originalSrc,
          clipShape: upload.clipShape,
          inkEffect: upload.inkEffect,
          borderWidth: upload.borderWidth,
          borderColor: upload.borderColor,
          shadow: upload.shadow ?? true,
        };
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          stamps: [...(prev.stamps ?? []), freshStamp],
        };
      });
      setSelectedLayerIds([id]);
      if (window.innerWidth >= 1280) {
        setInspectorOpen(true);
      }
      pushToast(`Slapped ${upload.label} on the board`);
      setPendingUpload(null);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pendingUpload, setPendingUpload, addStoredUpload, pushToast]);

  // Restore auto-saved IndexedDB draft once store hydrates (unless remix URL or fresh upload)
  useEffect(() => {
    if (!storeHydrated || draftRestoredRef.current) return;
    draftRestoredRef.current = true;
    if (hadRemixOrUploadRef.current) return;
    const saved = drafts[preset.slug];
    if (!saved) return;
    const hasContent =
      saved.text.trim().length > 0 ||
      (saved.stamps?.length ?? 0) > 0 ||
      saved.substrate !== "diecut";
    if (!hasContent && preset.id === "blank") return;
    const raf = window.requestAnimationFrame(() => setConfig(saved));
    return () => window.cancelAnimationFrame(raf);
  }, [storeHydrated, drafts, preset.slug, preset.id]);

  // Debounced auto-save active workspace to IndexedDB so refresh never loses edits
  useEffect(() => {
    if (!storeHydrated || !draftRestoredRef.current) return;
    const timer = window.setTimeout(() => {
      const isEmptyBlank =
        preset.id === "blank" &&
        config.text.trim().length === 0 &&
        (config.stamps?.length ?? 0) === 0 &&
        config.substrate === "diecut";
      if (isEmptyBlank) {
        clearDraft(preset.slug);
      } else {
        saveDraft(preset.slug, config);
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [storeHydrated, config, preset.slug, preset.id, saveDraft, clearDraft]);

  // Auto-collapse side drawers on smaller viewports after mount & on resize below xl
  useEffect(() => {
    let wasDesktop = window.innerWidth >= 1280;
    const raf = window.requestAnimationFrame(() => {
      if (!wasDesktop) {
        setSidebarOpen(false);
        setInspectorOpen(false);
      }
    });
    const onResize = () => {
      const isDesktop = window.innerWidth >= 1280;
      if (wasDesktop && !isDesktop) {
        setSidebarOpen(false);
        setInspectorOpen(false);
      }
      wasDesktop = isDesktop;
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const updateConfig = useCallback(
    (patch: Partial<StickerConfig>) => {
      const now = performance.now();
      const shouldPushHistory = now - lastHistoryPushRef.current > 350;
      lastHistoryPushRef.current = now;

      setConfig((prev) => {
        if (shouldPushHistory) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
        }
        return { ...prev, ...patch };
      });
      if (patch.text !== undefined) {
        setPreviewText(patch.text);
      }
    },
    [setPreviewText]
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setConfig((cur) => {
        setFuture((f) => [cur, ...f.slice(0, 24)]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setConfig((cur) => {
        setPast((p) => [...p.slice(-24), cur]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  const selectAndInspect = useCallback(
    (id: string | null, additive = false) => {
      if (!id) {
        setSelectedLayerIds([]);
        return;
      }
      if (additive && id !== MAIN_TEXT_LAYER_ID && id !== BASE_TEMPLATE_LAYER_ID) {
        setSelectedLayerIds((prev) => {
          const clean = prev.filter(
            (x) => x !== MAIN_TEXT_LAYER_ID && x !== BASE_TEMPLATE_LAYER_ID
          );
          return clean.includes(id)
            ? clean.filter((x) => x !== id)
            : [...clean, id];
        });
      } else {
        setSelectedLayerIds([id]);
      }
      if (typeof window !== "undefined" && window.innerWidth >= 1280) {
        setInspectorOpen(true);
      }
    },
    []
  );

  const handleSelectLayers = useCallback((ids: string[]) => {
    setSelectedLayerIds(ids);
    if (ids.length > 0 && typeof window !== "undefined" && window.innerWidth >= 1280) {
      setInspectorOpen(true);
    }
  }, []);

  const handleMoveMultipleStamps = useCallback(
    (updates: Record<string, { x: number; y: number }>) => {
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          stamps: (prev.stamps ?? []).map((s) =>
            updates[s.id] ? { ...s, x: updates[s.id].x, y: updates[s.id].y } : s
          ),
        };
      });
    },
    []
  );

  const handleReorderStamp = useCallback((fromId: string, toId: string) => {
    setConfig((prev) => {
      const list = [...(prev.stamps ?? [])];
      const fromIdx = list.findIndex((s) => s.id === fromId);
      const toIdx = list.findIndex((s) => s.id === toId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, stamps: list };
    });
  }, []);

  const handleAlignSelected = useCallback(
    (action: AlignAction) => {
      if (selectedLayerIds.length < 2) return;
      setConfig((prev) => {
        const list = prev.stamps ?? [];
        const targets = list.filter(
          (s) => selectedLayerIds.includes(s.id) && !s.locked
        );
        if (targets.length < 2) return prev;
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);

        const minX = Math.min(...targets.map((s) => s.x));
        const maxX = Math.max(...targets.map((s) => s.x));
        const avgX = (minX + maxX) / 2;
        const minY = Math.min(...targets.map((s) => s.y));
        const maxY = Math.max(...targets.map((s) => s.y));
        const avgY = (minY + maxY) / 2;

        const nextPos = new Map<string, { x: number; y: number }>();
        if (action === "distributeH" && targets.length >= 3) {
          const sorted = targets.toSorted((a, b) => a.x - b.x);
          const span = sorted[sorted.length - 1].x - sorted[0].x;
          sorted.forEach((s, i) =>
            nextPos.set(s.id, {
              x: sorted[0].x + (span * i) / (sorted.length - 1),
              y: s.y,
            })
          );
        } else if (action === "distributeV" && targets.length >= 3) {
          const sorted = targets.toSorted((a, b) => a.y - b.y);
          const span = sorted[sorted.length - 1].y - sorted[0].y;
          sorted.forEach((s, i) =>
            nextPos.set(s.id, {
              x: s.x,
              y: sorted[0].y + (span * i) / (sorted.length - 1),
            })
          );
        } else {
          for (const s of targets) {
            let x = s.x;
            let y = s.y;
            if (action === "left") x = minX;
            else if (action === "centerH") x = avgX;
            else if (action === "right") x = maxX;
            else if (action === "top") y = minY;
            else if (action === "centerV") y = avgY;
            else if (action === "bottom") y = maxY;
            nextPos.set(s.id, { x, y });
          }
        }

        return {
          ...prev,
          stamps: list.map((s) => {
            const p = nextPos.get(s.id);
            return p ? { ...s, x: p.x, y: p.y } : s;
          }),
        };
      });
    },
    [selectedLayerIds]
  );

  const handleBatchLayer = useCallback(
    (layer: "back" | "front") => {
      if (selectedLayerIds.length < 2) return;
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          stamps: (prev.stamps ?? []).map((s) =>
            selectedLayerIds.includes(s.id) ? { ...s, layer } : s
          ),
        };
      });
    },
    [selectedLayerIds]
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedLayerIds.length < 2) return;
    const newIds: string[] = [];
    setConfig((prev) => {
      const existing = prev.stamps ?? [];
      const sources = existing.filter((s) => selectedLayerIds.includes(s.id));
      if (sources.length === 0) return prev;
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      const copies = sources.map((src, idx) => {
        const id = `dup-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        newIds.push(id);
        return {
          ...src,
          id,
          locked: false,
          x: Math.min(0.45, src.x + 0.05),
          y: Math.min(0.45, src.y + 0.05),
        };
      });
      return { ...prev, stamps: [...existing, ...copies] };
    });
    if (newIds.length > 0) setSelectedLayerIds(newIds);
    pushToast(`Duplicated ${selectedLayerIds.length} layers`);
  }, [selectedLayerIds, pushToast]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedLayerIds.length === 0) return;
    const toRemove = new Set(selectedLayerIds);
    setConfig((prev) => {
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return {
        ...prev,
        stamps: (prev.stamps ?? []).filter(
          (s) => !toRemove.has(s.id) || s.locked
        ),
      };
    });
    setSelectedLayerIds([]);
    pushToast(`Trashed ${selectedLayerIds.length} layers`);
  }, [selectedLayerIds, pushToast]);

  const addShape = useCallback(
    (def: RawShapeDef, pos?: { x: number; y: number }) => {
      const id = `sh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      setDrawTool("select");
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        const existing = prev.stamps ?? [];
        const stamp: StickerStamp = {
          id,
          kind: "shape",
          label: def.label,
          shapeType: def.type,
          shapeAspectX: def.defaultAspectX,
          shapeAspectY: def.defaultAspectY,
          fillMode: def.defaultFillMode,
          gradientAngle: 135,
          cornerRadius: def.defaultRadius,
          strokeWidth: def.defaultStrokeWidth,
          strokeColor: def.defaultStrokeColor,
          x: pos ? pos.x : 0,
          y: pos ? pos.y : 0,
          scale: def.defaultScale,
          rotation: 0,
          color: def.defaultColor,
          accentColor: def.defaultAccent,
          layer: def.defaultLayer,
          shadow: true,
        };
        return { ...prev, stamps: [...existing, stamp] };
      });
      selectAndInspect(id);
      pushToast(`Dropped ${def.label} on the board`);
    },
    [pushToast, selectAndInspect]
  );

  const addTextStarter = useCallback(
    (starter: TextStarterDef, pos?: { x: number; y: number }) => {
      const id = `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      setDrawTool("select");
      if (starter.patch.fontFamily) {
        void loadStickerFont(starter.patch.fontFamily, 700);
      }
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        const existing = prev.stamps ?? [];
        const stamp: StickerStamp = {
          id,
          kind: "text",
          label: starter.patch.text || starter.label,
          text: starter.patch.text || "STAY UP",
          fontFamily: starter.patch.fontFamily || "Archivo Black",
          outlineWidth: starter.patch.outlineWidth ?? 10,
          x: pos ? pos.x : 0,
          y: pos ? pos.y : existing.length === 0 && !prev.text.trim() ? 0 : 0.14,
          scale: 0.38,
          rotation: 0,
          color: starter.patch.color || "#FFFFFF",
          accentColor: starter.patch.accentColor || "#090809",
          layer: "front",
          ...starter.patch,
        };
        return { ...prev, stamps: [...existing, stamp] };
      });
      selectAndInspect(id);
      pushToast(`Dropped ${starter.label}. Double-click to rewrite.`);
    },
    [pushToast, selectAndInspect]
  );

  const addTextStamp = useCallback(() => {
    const plain =
      TEXT_STARTER_PRESETS.find((s) => s.id === "starter-plain") ??
      TEXT_STARTER_PRESETS[0];
    addTextStarter({
      ...plain,
      label: "Free Text",
      patch: {
        ...plain.patch,
        text: "STAY UP",
        fontFamily: config.fontFamily || "Rubik Bubbles",
      },
    });
  }, [addTextStarter, config.fontFamily]);

  const addBuiltInStamp = useCallback(
    (def: BuiltInStickerDef, pos?: { x: number; y: number }) => {
      const id = `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      setDrawTool("select");
      if (def.imageSrc) {
        void preloadUploadedStampImage(def.imageSrc).catch(() => null);
      }
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        const existing = prev.stamps ?? [];
        const stagger = (existing.length % 4) * 0.05;
        const stamp: StickerStamp = {
          id,
          kind: def.id,
          label: def.label,
          x: pos ? pos.x : -0.16 + stagger,
          y: pos ? pos.y : -0.14 + (existing.length % 3) * 0.04,
          scale: def.defaultScale,
          rotation: 0,
          color: def.defaultColor,
          accentColor: def.defaultAccent,
          layer: def.defaultLayer,
          customSrc: def.imageSrc,
        };
        return { ...prev, stamps: [...existing, stamp] };
      });
      selectAndInspect(id);
      pushToast(`Slapped ${def.label} on the board`);
    },
    [pushToast, selectAndInspect]
  );

  const addUploadedStamp = useCallback(
    (item: UploadedComponentItem, pos?: { x: number; y: number }) => {
      const id = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      setDrawTool("select");
      void preloadUploadedStampImage(item.src).catch(() => null);
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        const existing = prev.stamps ?? [];
        const isBlank = existing.length === 0 && prev.text.trim().length === 0;
        const stamp: StickerStamp = {
          id,
          kind: "upload",
          label: item.label,
          x: pos ? pos.x : isBlank ? 0 : 0.18,
          y: pos ? pos.y : isBlank ? 0 : -0.12,
          scale: isBlank ? 0.52 : 0.36,
          rotation: 0,
          color: "#FFFFFF",
          accentColor: "#111113",
          layer: "front",
          customSrc: item.src,
        };
        return { ...prev, stamps: [...existing, stamp] };
      });
      selectAndInspect(id);
      pushToast(`Slapped ${item.label} on the wall`);
    },
    [pushToast, selectAndInspect]
  );

  const handleCommitStroke = useCallback(
    (strokeStamp: StickerStamp) => {
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          stamps: [...(prev.stamps ?? []), strokeStamp],
        };
      });
      setActiveTagId(strokeStamp.id);
      setSelectedLayerId(strokeStamp.id);
    },
    [setSelectedLayerId]
  );

  const handleMergeStroke = useCallback(
    (targetId: string, updated: StickerStamp) => {
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          stamps: (prev.stamps ?? []).map((s) =>
            s.id === targetId ? updated : s
          ),
        };
      });
      setSelectedLayerId(targetId);
    },
    [setSelectedLayerId]
  );

  const handleUpdateStamp = useCallback(
    (id: string, patch: Partial<StickerStamp>) => {
      const now = performance.now();
      const shouldPushHistory = now - lastHistoryPushRef.current > 350;
      lastHistoryPushRef.current = now;
      setConfig((prev) => {
        if (shouldPushHistory) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
        }
        return {
          ...prev,
          stamps: (prev.stamps ?? []).map((s) =>
            s.id === id ? { ...s, ...patch } : s
          ),
        };
      });
    },
    []
  );

  const handleMoveStampOrder = useCallback(
    (id: string, dir: "up" | "down") => {
      setConfig((prev) => {
        const list = [...(prev.stamps ?? [])];
        const idx = list.findIndex((s) => s.id === id);
        if (idx < 0) return prev;
        const nextIdx = dir === "up" ? idx + 1 : idx - 1;
        if (nextIdx < 0 || nextIdx >= list.length) return prev;
        const [item] = list.splice(idx, 1);
        list.splice(nextIdx, 0, item);
        return { ...prev, stamps: list };
      });
    },
    []
  );

  const handleUpdateMainTextTransform = useCallback(
    (patch: {
      textX?: number;
      textY?: number;
      textScale?: number;
      rotation?: number;
      textOpacity?: number;
    }) => {
      const now = performance.now();
      const shouldPushHistory = now - lastHistoryPushRef.current > 350;
      lastHistoryPushRef.current = now;
      setConfig((prev) => {
        if (shouldPushHistory) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
        }
        return { ...prev, ...patch };
      });
    },
    []
  );

  const handleUpdateBaseTransform = useCallback(
    (patch: {
      bgX?: number;
      bgY?: number;
      bgScale?: number;
      bgRotation?: number;
      bgOpacity?: number;
    }) => {
      const now = performance.now();
      const shouldPushHistory = now - lastHistoryPushRef.current > 350;
      lastHistoryPushRef.current = now;
      setConfig((prev) => {
        if (shouldPushHistory) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
        }
        return { ...prev, ...patch };
      });
    },
    []
  );

  const handleChangeMainText = useCallback((text: string) => {
    const now = performance.now();
    const shouldPushHistory = now - lastHistoryPushRef.current > 450;
    lastHistoryPushRef.current = now;
    setConfig((prev) => {
      if (shouldPushHistory) {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
      }
      return { ...prev, text };
    });
  }, []);

  // Everything is unlocked: delete Main Text on ANY preset or blank canvas
  const handleDeleteMainText = useCallback(() => {
    setConfig((prev) => {
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return {
        ...prev,
        text: "",
        textX: 0,
        textY: 0,
        textScale: 1,
      };
    });
    setSelectedLayerId((cur) => (cur === MAIN_TEXT_LAYER_ID ? null : cur));
    pushToast("Trashed main text");
  }, [pushToast, setSelectedLayerId]);

  // Everything is unlocked: delete Base Background card on ANY preset
  const handleDeleteBaseTemplate = useCallback(() => {
    setConfig((prev) => {
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return {
        ...prev,
        substrate: "diecut",
        dieCutWidth: 0,
        bgX: 0,
        bgY: 0,
        bgScale: 1,
        bgRotation: 0,
      };
    });
    setSelectedLayerId((cur) => (cur === BASE_TEMPLATE_LAYER_ID ? null : cur));
    pushToast("Trashed base background");
  }, [pushToast, setSelectedLayerId]);

  const handleDuplicateMainText = useCallback(() => {
    const newId = `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    setConfig((prev) => {
      const clean = prev.text.replace(/\r?\n/g, " ").trim() || "STAY UP";
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      const copy: StickerStamp = {
        id: newId,
        kind: "text",
        label: clean.slice(0, 22),
        text: clean.slice(0, 32),
        fontFamily: prev.fontFamily || "Rubik Bubbles",
        uppercase: prev.uppercase,
        letterSpacing: prev.letterSpacing,
        skewX: prev.skewX,
        material: prev.material,
        fillColor2: prev.fillColor2,
        fillColor3: prev.fillColor3,
        outlineWidth: Math.max(0, Math.min(24, prev.outlineWidth || 8)),
        forcefieldColor: prev.forcefieldColor,
        forcefieldWidth: prev.forcefieldWidth,
        extrudeDepth: prev.extrudeDepth,
        extrudeAngle: prev.extrudeAngle,
        extrudeColor: prev.extrudeColor,
        warp: prev.warp,
        warpStrength: prev.warpStrength,
        innerHighlight: prev.innerHighlight,
        x: (prev.textX ?? 0) + 0.06,
        y: (prev.textY ?? 0) + 0.18,
        scale: 0.36,
        rotation: prev.rotation,
        color: prev.fillColor || "#FFFFFF",
        accentColor: prev.outlineColor || "#090809",
        layer: "front",
      };
      return { ...prev, stamps: [...(prev.stamps ?? []), copy] };
    });
    selectAndInspect(newId);
    pushToast("Cloned as loose full-power text");
  }, [pushToast, selectAndInspect]);

  const handleUnlockDieCut = useCallback(() => {
    updateConfig({
      substrate: "diecut",
      dieCutWidth: 24,
      dieCutColor: "#FFFFFF",
    });
    pushToast("Cut loose to free die-cut");
  }, [updateConfig, pushToast]);

  const handleDuplicateStamp = useCallback(
    (id: string) => {
      const newId = `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      setConfig((prev) => {
        const existing = prev.stamps ?? [];
        const src = existing.find((s) => s.id === id);
        if (!src) return prev;
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        const copy: StickerStamp = {
          ...src,
          id: newId,
          locked: false,
          x: Math.min(0.45, src.x + 0.06),
          y: Math.min(0.45, src.y + 0.06),
        };
        return { ...prev, stamps: [...existing, copy] };
      });
      selectAndInspect(newId);
    },
    [selectAndInspect]
  );

  const handleDeleteStamp = useCallback((id: string) => {
    setConfig((prev) => {
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return {
        ...prev,
        stamps: (prev.stamps ?? []).filter((s) => s.id !== id),
      };
    });
    setSelectedLayerId((cur) => (cur === id ? null : cur));
  }, [setSelectedLayerId]);

  // Full Draw.io keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (drawTool !== "select") {
          setDrawTool("select");
          setActiveTagId(null);
          return;
        }
        setPresetMenuOpen(false);
        setTrayOpen(false);
        setSelectedLayerId(null);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedLayerIds.length > 0
      ) {
        e.preventDefault();
        if (selectedLayerIds.length > 1) {
          handleDeleteSelected();
          return;
        }
        if (selectedLayerId === MAIN_TEXT_LAYER_ID) {
          handleDeleteMainText();
        } else if (selectedLayerId === BASE_TEMPLATE_LAYER_ID) {
          handleDeleteBaseTemplate();
        } else if (selectedLayerId) {
          const st = (config.stamps ?? []).find((s) => s.id === selectedLayerId);
          if (st?.locked) {
            pushToast("Layer is locked", "Unlock it on the right to trash it.");
            return;
          }
          handleDeleteStamp(selectedLayerId);
        }
        return;
      }
      if (
        selectedLayerIds.length > 0 &&
        (e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          e.key === "ArrowUp" ||
          e.key === "ArrowDown")
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 0.04 : 0.01;
        const dx =
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy =
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (selectedLayerId === MAIN_TEXT_LAYER_ID) {
          setConfig((prev) => ({
            ...prev,
            textX: (prev.textX ?? 0) + dx,
            textY: (prev.textY ?? 0) + dy,
          }));
        } else if (selectedLayerId === BASE_TEMPLATE_LAYER_ID) {
          setConfig((prev) => ({
            ...prev,
            bgX: (prev.bgX ?? 0) + dx,
            bgY: (prev.bgY ?? 0) + dy,
          }));
        } else {
          const idSet = new Set(selectedLayerIds);
          setConfig((prev) => ({
            ...prev,
            stamps: (prev.stamps ?? []).map((s) =>
              idSet.has(s.id) && !s.locked
                ? { ...s, x: s.x + dx, y: s.y + dy }
                : s
            ),
          }));
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && selectedLayerId) {
        const st = (config.stamps ?? []).find((s) => s.id === selectedLayerId);
        if (st) {
          clipboardStampRef.current = { ...st };
          pushToast(`Copied ${st.label}`);
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v" && clipboardStampRef.current) {
        const src = clipboardStampRef.current;
        const newId = `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        setConfig((prev) => {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
          return {
            ...prev,
            stamps: [
              ...(prev.stamps ?? []),
              {
                ...src,
                id: newId,
                locked: false,
                x: Math.min(0.45, src.x + 0.05),
                y: Math.min(0.45, src.y + 0.05),
              },
            ],
          };
        });
        selectAndInspect(newId);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && selectedLayerIds.length > 0) {
        e.preventDefault();
        if (selectedLayerIds.length > 1) {
          handleDuplicateSelected();
        } else if (selectedLayerId === MAIN_TEXT_LAYER_ID) {
          handleDuplicateMainText();
        } else if (selectedLayerId && selectedLayerId !== BASE_TEMPLATE_LAYER_ID) {
          handleDuplicateStamp(selectedLayerId);
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    undo,
    redo,
    drawTool,
    config.stamps,
    selectedLayerId,
    selectedLayerIds,
    handleDeleteMainText,
    handleDeleteBaseTemplate,
    handleDeleteStamp,
    handleDeleteSelected,
    handleDuplicateMainText,
    handleDuplicateStamp,
    handleDuplicateSelected,
    selectAndInspect,
    pushToast,
    setSelectedLayerId,
  ]);

  const handleUploadComponentFiles = useCallback(
    (files: FileList, autoStamp = false) => {
      Array.from(files).forEach((file) => {
        if (!file.type.startsWith("image/")) return;
        const reader = new FileReader();
        reader.onload = () => {
          const src = typeof reader.result === "string" ? reader.result : "";
          if (!src) return;
          const label =
            file.name.replace(/\.[^.]+$/, "").slice(0, 20) || "Graphic";
          const item: UploadedComponentItem = {
            id: `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            label,
            src,
          };
          void preloadUploadedStampImage(src).catch(() => null);
          addStoredUpload(item);
          if (autoStamp) {
            addUploadedStamp(item);
          } else {
            pushToast(`${label} saved in Uploads`);
          }
        };
        reader.readAsDataURL(file);
      });
    },
    [addStoredUpload, addUploadedStamp, pushToast]
  );

  const handleResetBlank = useCallback(() => {
    setDrawTool("select");
    clearDraft(preset.slug);
    updateConfig({
      presetId: BLANK_CANVAS_PRESET.id,
      text: "",
      textX: 0,
      textY: 0,
      textScale: 1,
      bgX: 0,
      bgY: 0,
      bgScale: 1,
      bgRotation: 0,
      ...BLANK_CANVAS_PRESET.config,
      stamps: [],
    });
    setSelectedLayerIds([]);
    pushToast("Blank wall. All yours.");
  }, [clearDraft, preset.slug, updateConfig, pushToast]);

  const handleDropLibraryItem = useCallback(
    (payload: string, normX: number, normY: number) => {
      try {
        const parsed = JSON.parse(payload) as
          | { type: "builtin"; id: string }
          | { type: "upload"; id: string }
          | { type: "shape"; shapeType: RawShapeType }
          | { type: "text-starter"; starterId: string };
        if (parsed.type === "shape") {
          addShape(getRawShapeDef(parsed.shapeType), { x: normX, y: normY });
        } else if (parsed.type === "text-starter") {
          const starter = TEXT_STARTER_PRESETS.find(
            (s) => s.id === parsed.starterId
          );
          if (starter) addTextStarter(starter, { x: normX, y: normY });
        } else if (parsed.type === "builtin") {
          const def = STICKER_LIBRARY.find((d) => d.id === parsed.id);
          if (def) addBuiltInStamp(def, { x: normX, y: normY });
        } else if (parsed.type === "upload") {
          const item = uploadedComponents.find((u) => u.id === parsed.id);
          if (item) addUploadedStamp(item, { x: normX, y: normY });
        }
      } catch {
        // ignore invalid drag payload
      }
    },
    [addShape, addTextStarter, addBuiltInStamp, addUploadedStamp, uploadedComponents]
  );

  const handleApplyTemplate = useCallback(
    (nextPreset: StylePreset) => {
      setDrawTool("select");
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          presetId: nextPreset.id,
          text: prev.text.trim() ? prev.text : nextPreset.defaultText,
          ...nextPreset.config,
          stamps: prev.stamps,
        };
      });
      pushToast(`Loaded ${nextPreset.name}`);
    },
    [pushToast]
  );

  const handleSaveToTray = useCallback(() => {
    const dataUrl = renderThumbnailDataUrl(
      config,
      lightRef.current.x,
      lightRef.current.y
    );
    const labelText =
      config.text.trim() ||
      (config.stamps ?? []).find((s) => s.kind === "text")?.text ||
      "Raw Slap";
    addToTray({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${preset.name} / ${labelText.slice(0, 14)}`,
      presetId: config.presetId,
      text: labelText,
      config,
      dataUrl,
      createdAt: Date.now(),
    });
    pushToast("Stashed in Tray", "Ready for A4 print sheet.");
  }, [config, preset.name, addToTray, pushToast]);

  const handleCopyQuick = () => {
    setExportProgress({
      title: "Copying PNG",
      percent: 12,
      stage: "Holding the clipboard open...",
    });
    void copyPngToClipboard(
      config,
      lightRef.current.x,
      lightRef.current.y,
      (percent, stage) => {
        setExportProgress({ title: "Copying PNG", percent, stage });
      }
    )
      .then(async (ok) => {
        if (!ok) {
          setExportProgress(null);
          setExportOpen(true);
          return;
        }
        setExportProgress({
          title: "Copying PNG",
          percent: 100,
          stage: "In your clipboard.",
        });
        await new Promise((r) => window.setTimeout(r, 260));
        setExportProgress(null);
        pushToast("In your clipboard", "Go plaster it everywhere.");
      })
      .catch(() => {
        setExportProgress(null);
        setExportOpen(true);
      });
  };

  const handleShareRemix = async () => {
    const encoded = encodeConfigToParam(config);
    const url = `${window.location.origin}/studio/${preset.slug}?r=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast("Remix link copied", "Pass it to the crew.");
    } catch {
      pushToast("Browser blocked the clipboard", "Copy the URL bar yourself.");
    }
  };

  const navigateWithTransition = (href: string) => {
    setPresetMenuOpen(false);
    setTrayOpen(false);
    runViewTransition(() => router.push(href));
  };

  const handleOpenInspectorFromCanvas = useCallback(() => {
    setInspectorOpen(true);
  }, []);

  const handleStageClick = useCallback(() => {
    setPresetMenuOpen(false);
    setTrayOpen(false);
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      setSidebarOpen(false);
      setInspectorOpen(false);
    }
  }, []);

  const handleSelectDrawTool = useCallback(
    (tool: "select" | "pan" | BrushType) => {
      setDrawTool(tool);
      setActiveTagId(null);
    },
    []
  );

  const handleOpenComponentsFromCanvas = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      setInspectorOpen(false);
    }
    setSidebarOpen(true);
  }, []);

  const handleQuickUploadFiles = useCallback(
    (files: FileList) => handleUploadComponentFiles(files, true),
    [handleUploadComponentFiles]
  );

  const handlePanelUploadFiles = useCallback(
    (files: FileList) => handleUploadComponentFiles(files, false),
    [handleUploadComponentFiles]
  );

  const handleToggleSidebar = () => {
    setSidebarOpen((v) => {
      const next = !v;
      if (next && typeof window !== "undefined" && window.innerWidth < 1280) {
        setInspectorOpen(false);
      }
      return next;
    });
  };

  const handleToggleInspector = () => {
    setInspectorOpen((v) => {
      const next = !v;
      if (next && typeof window !== "undefined" && window.innerWidth < 1280) {
        setSidebarOpen(false);
      }
      return next;
    });
  };

  return (
    <div
      style={{ touchAction: "manipulation" }}
      className="slap-dark-surface relative flex h-[calc(100dvh-56px)] w-full flex-col overflow-hidden bg-spray-stage text-wall"
    >
      {/* FULL-BLEED DRAW.IO FREEFORM CANVAS */}
      <StudioCanvas
        config={config}
        backdrop={backdrop}
        lightRef={lightRef}
        dockOpen={false}
        sidebarOpen={sidebarOpen}
        inspectorOpen={inspectorOpen}
        drawTool={drawTool}
        onSelectDrawTool={handleSelectDrawTool}
        drawColor={drawColor}
        drawSize={drawSize}
        drawDrips={drawDrips}
        drawGroupStrokes={drawGroupStrokes}
        activeTagId={activeTagId}
        onCommitStroke={handleCommitStroke}
        onMergeStroke={handleMergeStroke}
        selectedLayerId={selectedLayerId}
        selectedLayerIds={selectedLayerIds}
        onSelectLayer={selectAndInspect}
        onSelectLayers={handleSelectLayers}
        onMoveMultipleStamps={handleMoveMultipleStamps}
        onChangeStamp={handleUpdateStamp}
        onChangeMainText={handleChangeMainText}
        onChangeMainTextTransform={handleUpdateMainTextTransform}
        onChangeBaseTransform={handleUpdateBaseTransform}
        onChangeLabelFields={updateConfig}
        onDeleteMainText={handleDeleteMainText}
        onDeleteBaseTemplate={handleDeleteBaseTemplate}
        onDuplicateMainText={handleDuplicateMainText}
        onDuplicateStamp={handleDuplicateStamp}
        onDeleteStamp={handleDeleteStamp}
        onMoveStampOrder={handleMoveStampOrder}
        onUnlockDieCut={handleUnlockDieCut}
        onOpenPanel={handleOpenInspectorFromCanvas}
        onUndo={undo}
        onRedo={redo}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onResetBlank={handleResetBlank}
        onDropLibraryItem={handleDropLibraryItem}
        onQuickUploadFile={handleQuickUploadFiles}
        onAddQuickText={addTextStamp}
        onOpenComponents={handleOpenComponentsFromCanvas}
        onStageClick={handleStageClick}
      />

      {/* LEFT PANEL: PURE DRAW.IO COMPONENT STENCIL DRAWER */}
      {sidebarOpen ? (
        <ComponentLibraryPanel
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          config={config}
          selectedLayerId={selectedLayerId}
          selectedLayerIds={selectedLayerIds}
          onSelectLayer={selectAndInspect}
          onAddShape={addShape}
          onAddTextStarter={addTextStarter}
          onAddBuiltInStamp={addBuiltInStamp}
          onAddTextStamp={addTextStamp}
          onAddUploadedStamp={addUploadedStamp}
          onUpdateStamp={handleUpdateStamp}
          onMoveStampOrder={handleMoveStampOrder}
          onReorderStamp={handleReorderStamp}
          onDuplicateStamp={handleDuplicateStamp}
          onDeleteStamp={handleDeleteStamp}
          onDeleteMainText={handleDeleteMainText}
          onDeleteBaseTemplate={handleDeleteBaseTemplate}
          onApplyTemplate={handleApplyTemplate}
          onResetBlank={handleResetBlank}
          uploads={uploadedComponents}
          onUploadFiles={handlePanelUploadFiles}
          onRemoveUpload={removeStoredUpload}
        />
      ) : null}

      {/* RIGHT PANEL: DRAW.IO CONTEXTUAL FORMAT INSPECTOR */}
      {inspectorOpen ? (
        <InspectorPanel
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          config={config}
          backdrop={backdrop}
          onChangeBackdrop={setBackdrop}
          selectedLayerId={selectedLayerId}
          selectedLayerIds={selectedLayerIds}
          onSelectLayer={setSelectedLayerId}
          onAlignSelected={handleAlignSelected}
          onBatchLayer={handleBatchLayer}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={handleDeleteSelected}
          onUpdateConfig={updateConfig}
          onUpdateStamp={handleUpdateStamp}
          onDuplicateStamp={handleDuplicateStamp}
          onDeleteStamp={handleDeleteStamp}
          onMoveStampOrder={handleMoveStampOrder}
          onDuplicateMainText={handleDuplicateMainText}
          onDeleteMainText={handleDeleteMainText}
          onDeleteBaseTemplate={handleDeleteBaseTemplate}
          onAddBlank228={() => addShape(RAW_SHAPES_CATALOG[0])}
          onResetBlank={handleResetBlank}
          onSaveToTray={handleSaveToTray}
          onNotify={(msg) => pushToast(msg)}
        />
      ) : null}

      {/* UNIFIED TOP FLOATING HEADER: spans cleanly between drawers with zero collision */}
      <div
        className={`pointer-events-none fixed top-[68px] z-30 flex items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-4 ${
          sidebarOpen ? "left-0 xl:left-[294px]" : "left-0"
        } ${inspectorOpen ? "right-0 xl:right-[306px]" : "right-0"}`}
      >
        {/* TOP-LEFT: Back + Components Toggle + Preset Switcher */}
        <div className="pointer-events-auto relative flex min-w-0 items-center">
          <div className="spray-dock flex min-w-0 items-center rounded-[10px] p-1">
            <Link
              href="/"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                navigateWithTransition("/");
              }}
              aria-label="Back to styles"
              className="press-btn flex h-8 w-7 sm:w-8 shrink-0 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
            >
              <GuidanceIcon name="right-arrow" size={15} />
            </Link>

            <span className="mx-0.5 sm:mx-1 hidden min-[380px]:block h-4 w-[1px] shrink-0 bg-hairline-dark" />

            <button
              type="button"
              aria-pressed={sidebarOpen}
              aria-label="Toggle components drawer"
              title="Components"
              onClick={handleToggleSidebar}
              className={`press-btn flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-1.5 sm:px-2 text-[12px] font-medium ${
                sidebarOpen
                  ? "bg-pink-228 text-white"
                  : "text-wall hover:bg-spray-hover"
              }`}
            >
              <GuidanceIcon name="gallery" size={14} />
              <span
                className={
                  sidebarOpen && inspectorOpen
                    ? "hidden min-[1440px]:inline"
                    : "hidden md:inline"
                }
              >
                Components
              </span>
            </button>

            <span className="mx-0.5 sm:mx-1 hidden min-[380px]:block h-4 w-[1px] shrink-0 bg-hairline-dark" />

            <button
              type="button"
              onClick={() => {
                setTrayOpen(false);
                setPresetMenuOpen((v) => !v);
              }}
              className="press-btn flex h-8 min-w-0 items-center gap-1 rounded-[7px] px-1.5 sm:px-2 text-[11px] sm:text-[12px] font-medium text-wall hover:bg-spray-hover max-w-[116px] sm:max-w-[144px] min-[1440px]:max-w-[180px]"
            >
              <span className="truncate">
                {config.presetId === "blank"
                  ? "Blank Canvas"
                  : STYLE_PRESETS.find((p) => p.id === config.presetId)?.name ??
                    preset.name}
              </span>
              <GuidanceIcon
                name="down-arrow"
                size={12}
                className={`shrink-0 text-ash-dark transition-transform duration-150 ${
                  presetMenuOpen ? "rotate-180 text-pink-vivid" : ""
                }`}
              />
            </button>
          </div>

          {/* Preset Switcher Popover */}
          {presetMenuOpen ? (
            <div className="anim-pop-down absolute top-12 left-0 w-[256px] max-h-[60vh] overflow-y-auto spray-dock rounded-[12px] p-1.5">
              <button
                type="button"
                onClick={() => navigateWithTransition("/studio/blank")}
                className={`press-btn mb-1 flex w-full items-center justify-between rounded-[8px] border border-dashed border-hairline-dark px-3 py-2 text-left text-[12px] ${
                  config.presetId === "blank"
                    ? "bg-pink-soft text-pink-vivid border-pink-vivid"
                    : "text-wall hover:bg-spray-hover"
                }`}
              >
                <span>Blank Canvas</span>
                <GuidanceIcon name="more-add-plus" size={12} />
              </button>
              {STYLE_PRESETS.map((p) => {
                const active = p.slug === preset.slug;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigateWithTransition(`/studio/${p.slug}`)}
                    className={`press-btn flex w-full items-center justify-between rounded-[8px] px-3 py-1.5 text-left text-[12px] ${
                      active
                        ? "bg-pink-soft text-wall font-medium"
                        : "text-ash-dark hover:bg-spray-hover hover:text-wall"
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    {active ? (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pink-vivid" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* TOP-RIGHT: Undo/Redo (always visible, including mobile), Share/Copy/Tray, Format & Export */}
        <div className="pointer-events-auto relative flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="spray-dock flex items-center rounded-[10px] p-1">
            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              className="press-btn flex h-8 w-7 sm:w-8 items-center justify-center rounded-[7px] text-wall hover:bg-spray-hover disabled:opacity-30"
            >
              <GuidanceIcon
                name="left-angle-arrow"
                size={15}
                className="-scale-x-100"
              />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              className="press-btn flex h-8 w-7 sm:w-8 items-center justify-center rounded-[7px] text-wall hover:bg-spray-hover disabled:opacity-30"
            >
              <GuidanceIcon name="left-angle-arrow" size={15} />
            </button>

            <span className="mx-1 hidden md:block h-4 w-[1px] bg-hairline-dark" />
            <button
              type="button"
              onClick={handleShareRemix}
              aria-label="Copy share link"
              title="Share remix link"
              className="press-btn hidden md:flex h-8 w-8 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
            >
              <GuidanceIcon name="share" size={15} />
            </button>
            <button
              type="button"
              onClick={handleCopyQuick}
              aria-label="Copy PNG"
              title="Copy transparent PNG"
              className="press-btn hidden md:flex h-8 w-8 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
            >
              <GuidanceIcon name="send" size={15} />
            </button>
            <span className="mx-1 hidden md:block h-4 w-[1px] bg-hairline-dark" />
            <button
              type="button"
              onClick={() => {
                setPresetMenuOpen(false);
                setTrayOpen((v) => !v);
              }}
              aria-expanded={trayOpen}
              title="Slap Tray"
              className={`press-btn hidden md:flex h-8 items-center gap-1 rounded-[7px] px-2 text-[11px] font-medium ${
                trayOpen
                  ? "bg-pink-228 text-white"
                  : "text-ash-dark hover:bg-spray-hover hover:text-wall"
              }`}
            >
              <GuidanceIcon name="folder" size={14} />
              <span className="font-mono text-[10px]">{tray.length}</span>
            </button>
          </div>

          <button
            type="button"
            aria-pressed={inspectorOpen}
            aria-label="Toggle format inspector"
            title="Toggle Format Inspector"
            onClick={handleToggleInspector}
            className={`press-btn flex h-10 items-center gap-1.5 rounded-[10px] border px-2.5 min-[1440px]:px-3 text-[12px] font-medium ${
              inspectorOpen
                ? "border-pink-vivid bg-pink-soft text-wall"
                : "border-hairline-dark spray-dock text-wall hover:border-pink-vivid"
            }`}
          >
            <GuidanceIcon name="settings" size={15} />
            <span
              className={
                sidebarOpen && inspectorOpen
                  ? "hidden min-[1440px]:inline"
                  : "hidden lg:inline"
              }
            >
              Format
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTrayOpen(false);
              setExportOpen(true);
            }}
            className="press-btn inline-flex h-10 items-center gap-1.5 sm:gap-2 rounded-[10px] bg-pink-228 hover:bg-pink-vivid px-2.5 sm:px-3.5 text-[12px] sm:text-[13px] font-semibold text-white shadow-lg shadow-pink-228/25"
          >
            <GuidanceIcon name="down-arrow" size={15} />
            <span>Export</span>
          </button>

          {/* Compact Tray Popover */}
          {trayOpen ? (
            <div className="anim-pop-down absolute top-12 right-0 w-[290px] max-h-[60vh] overflow-y-auto spray-dock rounded-[12px] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-wall">
                  Slap Tray ({tray.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveToTray}
                    className="press-btn rounded-[6px] bg-pink-228 px-2 py-1 font-mono text-[10px] font-semibold text-white hover:bg-pink-vivid"
                  >
                    + Stash Current
                  </button>
                  <Link
                    href="/tools/sheet"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey) return;
                      e.preventDefault();
                      navigateWithTransition("/tools/sheet");
                    }}
                    className="press-btn rounded-[6px] border border-hairline-dark bg-spray px-2 py-1 font-mono text-[10px] text-wall hover:border-pink-vivid"
                  >
                    Sheet
                  </Link>
                </div>
              </div>

              {tray.length === 0 ? (
                <p className="py-4 text-center font-mono text-[10px] text-ash-dark">
                  Nothing in the tray yet. Stash a slap to build a print sheet.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {tray.map((item) => (
                    <div
                      key={item.id}
                      className="group relative flex flex-col items-center gap-1 rounded-[8px] border border-hairline-dark bg-spray p-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setConfig(item.config);
                          setTrayOpen(false);
                          pushToast(`Loaded ${item.name}`);
                        }}
                        className="flex w-full flex-col items-center gap-1"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.dataUrl}
                          alt={item.name}
                          className="h-14 w-full object-contain"
                        />
                        <span className="w-full truncate text-center font-mono text-[9px] text-ash-dark group-hover:text-wall">
                          {item.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromTray(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-spray-stage/90 text-ash-dark opacity-0 group-hover:opacity-100 hover:text-rose-400"
                      >
                        <GuidanceIcon name="remove-x-cross" size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* CONTEXTUAL BRUSH OPTIONS SUB-PILL (sits cleanly above the unified bottom bar) */}
      {drawTool !== "select" && drawTool !== "pan" ? (
        <div
          className={`pointer-events-none fixed bottom-[62px] z-30 flex justify-center px-3 ${
            sidebarOpen ? "left-0 xl:left-[294px]" : "left-0"
          } ${inspectorOpen ? "right-0 xl:right-[306px]" : "right-0"}`}
        >
          <div className="anim-pop-up pointer-events-auto spray-dock flex flex-wrap items-center justify-center gap-2 rounded-[12px] px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-pink-vivid">
              {drawTool}
            </span>
            <div className="flex items-center gap-1">
              {BRUSH_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Ink color ${hex}`}
                  onClick={() => setDrawColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-4 w-4 rounded-full border press-btn ${
                    drawColor.toLowerCase() === hex.toLowerCase()
                      ? "border-pink-vivid ring-1 ring-pink-vivid scale-110"
                      : "border-white/25"
                  }`}
                />
              ))}
              <CustomColorPicker
                value={drawColor}
                onChange={setDrawColor}
                ariaLabel="Custom brush ink color"
                size="sm"
              />
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-ash-dark">
              <span>Size</span>
              <input
                type="range"
                min={4}
                max={40}
                value={drawSize}
                onChange={(e) => setDrawSize(Number(e.target.value))}
                className="w-20"
              />
              <span className="w-7 text-wall">{drawSize}px</span>
            </div>
            {drawTool === "mop" ? (
              <button
                type="button"
                onClick={() => setDrawDrips((v) => !v)}
                className={`press-btn rounded-[6px] border px-2 py-0.5 font-mono text-[10px] ${
                  drawDrips
                    ? "border-pink-vivid bg-pink-soft text-wall"
                    : "border-hairline-dark bg-spray text-ash-dark"
                }`}
              >
                Drips {drawDrips ? "ON" : "OFF"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setDrawGroupStrokes((v) => !v);
                setActiveTagId(null);
              }}
              title="Combine multiple strokes into one movable handstyle tag layer"
              className={`press-btn rounded-[6px] border px-2 py-0.5 font-mono text-[10px] ${
                drawGroupStrokes
                  ? "border-pink-vivid bg-pink-soft text-wall"
                  : "border-hairline-dark bg-spray text-ash-dark"
              }`}
            >
              Group Tag {drawGroupStrokes ? "ON" : "OFF"}
            </button>
            {drawGroupStrokes && activeTagId ? (
              <button
                type="button"
                onClick={() => setActiveTagId(null)}
                title="Start a separate new tag layer on the next stroke"
                className="press-btn rounded-[6px] border border-hairline-dark bg-spray px-2 py-0.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
              >
                + New Tag
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setDrawTool("select");
                setActiveTagId(null);
              }}
              className="press-btn rounded-[6px] bg-pink-228 px-2.5 py-1 font-mono text-[10px] font-semibold text-white hover:bg-pink-vivid"
            >
              Done (Esc)
            </button>
          </div>
        </div>
      ) : null}

      {exportOpen ? (
        <ExportDialog
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          config={config}
          lightRef={lightRef}
          onSaveToTray={handleSaveToTray}
        />
      ) : null}

      <FloatingExportProgress progress={exportProgress} />
    </div>
  );
}
