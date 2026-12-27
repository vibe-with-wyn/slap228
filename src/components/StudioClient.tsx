"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  BackdropType,
  GritType,
  MaterialType,
  OrnamentType,
  StickerConfig,
  StickerStamp,
  StylePreset,
  SubstrateType,
  WarpType,
} from "@/presets/types";
import { BLANK_CANVAS_PRESET, STYLE_PRESETS, presetToConfig } from "@/presets/catalog";
import {
  CURATED_FONTS,
  FONT_CATEGORIES,
  getFontEntry,
  type CuratedFont,
  type FontCategory,
} from "@/presets/fonts";
import {
  decodeConfigFromParam,
  encodeConfigToParam,
  useSlapStore,
} from "@/store/useSlapStore";
import {
  copyPngToClipboard,
  renderThumbnailDataUrl,
} from "@/export/exporters";
import { isCardSubstrate, splitDaisyRingText } from "@/engine/substrates";
import {
  STICKER_LIBRARY,
  preloadUploadedStampImage,
  type BuiltInStickerDef,
} from "@/engine/stickerLibrary";
import {
  BASE_TEMPLATE_LAYER_ID,
  MAIN_TEXT_LAYER_ID,
  StudioCanvas,
} from "./StudioCanvas";
import { CustomColorPicker } from "./CustomColorPicker";
import type { UploadedComponentItem } from "./ComponentLibraryPanel";
import { GuidanceIcon, type GuidanceIconName } from "./GuidanceIcon";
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
        className="fixed top-[120px] xl:top-[72px] left-3 sm:left-4 bottom-22 z-30 flex w-[286px] sm:w-[298px] flex-col gap-3 rounded-[14px] spray-dock p-3.5"
      >
        <div className="h-5 w-28 rounded bg-white/10 animate-pulse" />
        <div className="h-8 w-full rounded-[7px] bg-white/[0.06] animate-pulse" />
        <div className="grid grid-cols-3 gap-1.5 pt-2">
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={i}
              className="h-20 rounded-[9px] bg-white/[0.05] animate-pulse"
            />
          ))}
        </div>
      </aside>
    ),
  }
);

const ExportDialog = dynamic(
  () => import("./ExportDialog").then((m) => m.ExportDialog),
  { ssr: false }
);
import {
  ensureFontStylesheet,
  getCustomFonts,
  registerCustomFontFile,
} from "@/lib/fontLoader";
import { runViewTransition } from "@/lib/viewTransition";

interface StudioClientProps {
  preset: StylePreset;
}

type DockPanel =
  | "text"
  | "style"
  | "finish"
  | "accents"
  | "surface"
  | "tray"
  | null;

const DOCK_ITEMS: {
  id: Exclude<DockPanel, null>;
  label: string;
  icon: GuidanceIconName;
}[] = [
  { id: "text", label: "Text", icon: "pen" },
  { id: "style", label: "Style", icon: "tools" },
  { id: "finish", label: "Finish", icon: "card" },
  { id: "accents", label: "Accents", icon: "high-voltage" },
  { id: "surface", label: "Surface", icon: "eye" },
  { id: "tray", label: "Tray", icon: "folder" },
];

const SUBSTRATES: { id: SubstrateType; label: string }[] = [
  { id: "diecut", label: "Die-Cut" },
  { id: "holo", label: "Holo Foil" },
  { id: "clear", label: "Clear" },
  { id: "label228", label: "Label 228" },
  { id: "eggshell", label: "Eggshell" },
  { id: "street-plate", label: "Press Plate" },
  { id: "crate-stack", label: "Crate Stack" },
  { id: "hot-strip", label: "Hot Strip" },
  { id: "corp-oval", label: "Corp Oval" },
  { id: "cloud-puff", label: "Cloud Puff" },
  { id: "daisy-ring", label: "Daisy Ring" },
  { id: "vinyl-square", label: "Vinyl Tile" },
];

const BACKDROPS: { id: BackdropType; label: string; swatch: string }[] = [
  { id: "mat", label: "Dark", swatch: "#111014" },
  { id: "paper", label: "Brick", swatch: "#F5F5F5" },
  { id: "pole", label: "Metal", swatch: "#2D2B34" },
  { id: "laptop", label: "Desk", swatch: "#1A181E" },
];

const MATERIALS: { id: MaterialType; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradient" },
  { id: "chrome", label: "Chrome" },
  { id: "gold", label: "Gold" },
  { id: "airbrush", label: "Airbrush" },
  { id: "holoInk", label: "Holo Ink" },
  { id: "ransom", label: "Ransom" },
];

const WARPS: { id: WarpType; label: string }[] = [
  { id: "none", label: "None" },
  { id: "arch", label: "Arch" },
  { id: "wave", label: "Wave" },
  { id: "bulge", label: "Bulge" },
  { id: "flag", label: "Flag" },
  { id: "slant", label: "Slant" },
  { id: "sphere", label: "Globe" },
];

const GRITS: { id: GritType; label: string }[] = [
  { id: "none", label: "Clean" },
  { id: "xerox", label: "Xerox" },
  { id: "halftone", label: "Halftone" },
  { id: "vhs", label: "VHS" },
  { id: "weathered", label: "Scuffed" },
];

const ORNAMENTS: { id: OrnamentType; label: string }[] = [
  { id: "none", label: "None" },
  { id: "y2k-stars", label: "Y2K Orbit" },
  { id: "cybersigil", label: "Cybersigil" },
  { id: "drips", label: "Drips" },
  { id: "crown", label: "Crown" },
  { id: "crown-only", label: "Spray Crown" },
  { id: "halo-swoosh", label: "Halo Tag" },
  { id: "red-brow", label: "Brow Tag" },
  { id: "arrow-whip", label: "Arrow Whip" },
  { id: "airbrush-flare", label: "Spray Flare" },
  { id: "spike-burst", label: "Spike Burst" },
  { id: "pink-splash", label: "Ink Splash" },
  { id: "splash-left", label: "Drop Splash" },
  { id: "goo-drops", label: "Goo Drops" },
  { id: "barbed-wire", label: "Barbed Wire" },
  { id: "splatter", label: "Splatter" },
];

const SWATCHES = [
  "#F5F5F5",
  "#090809",
  "#FD2AB0",
  "#E330A0",
  "#D0D0D0",
  "#D8FF2A",
  "#00F5D4",
  "#FFB703",
];

const TactileSlider = memo(function TactileSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-ash-dark">{label}</span>
        <span className="font-mono text-[11px] text-wall">
          {Number.isInteger(step) ? value : value.toFixed(2)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        className="pink-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
});

const ColorStrip = memo(function ColorStrip({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] text-ash-dark shrink-0">{label}</span>
      <div className="flex items-center gap-1.5">
        {SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            aria-label={`Set ${label} to ${hex}`}
            style={{ backgroundColor: hex }}
            className={`h-5 w-5 rounded-full border press-btn ${
              value.toLowerCase() === hex.toLowerCase()
                ? "border-pink-vivid ring-2 ring-pink-vivid/40 scale-110"
                : "border-white/20"
            }`}
          />
        ))}
        <CustomColorPicker
          ariaLabel={`Custom ${label}`}
          value={value}
          onChange={onChange}
          align="right"
        />
      </div>
    </div>
  );
});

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
  const pushToast = useSlapStore((s) => s.pushToast);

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
        scale: 0.62,
        rotation: 0,
        color: "#FFFFFF",
        accentColor: "#090809",
        layer: "front",
        customSrc: pendingUpload.src,
      };
      return {
        ...merged,
        stamps: [...(merged.stamps ?? []), initialStamp],
      };
    }
    return merged;
  });

  const [past, setPast] = useState<StickerConfig[]>([]);
  const [future, setFuture] = useState<StickerConfig[]>([]);
  const [openPanel, setOpenPanel] = useState<DockPanel>(null);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [backdrop, setBackdrop] = useState<BackdropType>("mat");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportProgress, setExportProgress] =
    useState<ExportProgressState | null>(null);
  const [fontTab, setFontTab] = useState<FontCategory | "custom">(
    () => getFontEntry(preset.config.fontFamily)?.vibe ?? "graffiti"
  );
  const [fontSearch, setFontSearch] = useState("");
  const [loadingFonts, setLoadingFonts] = useState(false);
  const [customFontList, setCustomFontList] = useState<CuratedFont[]>(() =>
    getCustomFonts()
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(() => {
    const initial = config.stamps?.[config.stamps.length - 1];
    return initial ? initial.id : null;
  });
  const uploadedComponents = useSlapStore((s) => s.uploads);
  const addStoredUpload = useSlapStore((s) => s.addUpload);
  const removeStoredUpload = useSlapStore((s) => s.removeUpload);
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);
  const fontGridRef = useRef<HTMLDivElement | null>(null);
  const requestedFontCardsRef = useRef<Set<string>>(new Set());
  const pendingFontBatchesRef = useRef(0);

  // Consume transient handoff upload cleanly into IndexedDB-backed uploads after mount
  useEffect(() => {
    if (!pendingUpload) return;
    addStoredUpload({
      id: `u-init-${Date.now().toString(36)}`,
      label: pendingUpload.label,
      src: pendingUpload.src,
    });
    void preloadUploadedStampImage(pendingUpload.src).catch(() => null);
    setPendingUpload(null);
  }, [pendingUpload, setPendingUpload, addStoredUpload]);

  // Auto-collapse component drawer on smaller viewports after mount
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      if (window.innerWidth < 1280) setSidebarOpen(false);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const lightRef = useRef<{ x: number; y: number }>({ x: 0.22, y: 0.25 });
  const lastHistoryPushRef = useRef<number>(0);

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

  const addBuiltInStamp = useCallback(
    (def: BuiltInStickerDef, pos?: { x: number; y: number }) => {
      const id = `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      if (def.imageSrc) {
        void preloadUploadedStampImage(def.imageSrc).catch(() => null);
      }
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        const existing = prev.stamps ?? [];
        const stagger = (existing.length % 4) * 0.06;
        const stamp: StickerStamp = {
          id,
          kind: def.id,
          label: def.label,
          x: pos ? pos.x : -0.22 + stagger,
          y: pos ? pos.y : -0.22 + (existing.length % 3) * 0.04,
          scale: def.defaultScale,
          rotation: 0,
          color: def.defaultColor,
          accentColor: def.defaultAccent,
          layer: def.defaultLayer,
          customSrc: def.imageSrc,
        };
        return { ...prev, stamps: [...existing, stamp] };
      });
      setSelectedLayerId(id);
      pushToast(`Slapped ${def.label} on the board`);
    },
    [pushToast]
  );

  const addTextStamp = useCallback(() => {
    const id = `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    setConfig((prev) => {
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      const existing = prev.stamps ?? [];
      const stamp: StickerStamp = {
        id,
        kind: "text",
        label: "STAY UP",
        text: "STAY UP",
        fontFamily: prev.fontFamily || "Rubik Bubbles",
        outlineWidth: 10,
        x: 0,
        y: existing.length === 0 && prev.text.trim().length === 0 ? 0 : 0.24,
        scale: 0.34,
        rotation: 0,
        color: "#FFFFFF",
        accentColor: "#090809",
        layer: "front",
      };
      return { ...prev, stamps: [...existing, stamp] };
    });
    setSelectedLayerId(id);
    pushToast("Fresh text layer dropped. Make it count.");
  }, [pushToast]);

  const addUploadedStamp = useCallback(
    (item: UploadedComponentItem, pos?: { x: number; y: number }) => {
      const id = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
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
          x: pos ? pos.x : isBlank ? 0 : 0.22,
          y: pos ? pos.y : isBlank ? 0 : -0.18,
          scale: isBlank ? 0.58 : 0.36,
          rotation: 0,
          color: "#FFFFFF",
          accentColor: "#111113",
          layer: "front",
          customSrc: item.src,
        };
        return { ...prev, stamps: [...existing, stamp] };
      });
      setSelectedLayerId(id);
      pushToast(`Slapped ${item.label} on the wall`);
    },
    [pushToast]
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

  const handleChangeMainText = useCallback(
    (text: string) => {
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
    },
    []
  );

  const handleDeleteMainText = useCallback(() => {
    if (config.presetId !== "blank") {
      pushToast(
        "Hands off the template",
        "Double-click the text if you want to rewrite it."
      );
      return;
    }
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
    setSelectedLayerId(null);
    pushToast("Wiped the text");
  }, [config.presetId, pushToast]);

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
        text: clean.slice(0, 28),
        fontFamily: prev.fontFamily || "Rubik Bubbles",
        outlineWidth: Math.max(4, Math.min(18, prev.outlineWidth || 8)),
        x: (prev.textX ?? 0) + 0.06,
        y: (prev.textY ?? 0) + 0.18,
        scale: 0.34,
        rotation: prev.rotation,
        color: prev.fillColor || "#FFFFFF",
        accentColor: prev.outlineColor || "#090809",
        layer: "front",
      };
      return { ...prev, stamps: [...(prev.stamps ?? []), copy] };
    });
    setSelectedLayerId(newId);
    pushToast("Cloned a loose text layer");
  }, [pushToast]);

  const handleUnlockDieCut = useCallback(() => {
    updateConfig({
      substrate: "diecut",
      dieCutWidth: 24,
      dieCutColor: "#FFFFFF",
    });
    pushToast("Cut loose to free die-cut");
  }, [updateConfig, pushToast]);

  const handleOpenDockPanel = useCallback(
    (panel: "text" | "style" | "finish" | "accents") => {
      setPresetMenuOpen(false);
      setOpenPanel(panel);
    },
    []
  );

  const handleDuplicateStamp = useCallback((id: string) => {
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
        x: Math.min(0.45, src.x + 0.08),
        y: Math.min(0.45, src.y + 0.08),
      };
      return { ...prev, stamps: [...existing, copy] };
    });
    setSelectedLayerId(newId);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenPanel(null);
        setPresetMenuOpen(false);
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
        selectedLayerId
      ) {
        e.preventDefault();
        if (selectedLayerId === MAIN_TEXT_LAYER_ID) {
          handleDeleteMainText();
        } else if (selectedLayerId === BASE_TEMPLATE_LAYER_ID) {
          pushToast(
            "Templates don't get deleted",
            "Move it, resize it, or flip the color instead."
          );
        } else {
          setConfig((prev) => {
            setPast((p) => [...p.slice(-24), prev]);
            setFuture([]);
            return {
              ...prev,
              stamps: (prev.stamps ?? []).filter((s) => s.id !== selectedLayerId),
            };
          });
          setSelectedLayerId(null);
        }
        return;
      }
      if (
        selectedLayerId &&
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
          setConfig((prev) => ({
            ...prev,
            stamps: (prev.stamps ?? []).map((s) =>
              s.id === selectedLayerId
                ? {
                    ...s,
                    x: s.x + dx,
                    y: s.y + dy,
                  }
                : s
            ),
          }));
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && selectedLayerId) {
        e.preventDefault();
        if (selectedLayerId === MAIN_TEXT_LAYER_ID) {
          handleDuplicateMainText();
        } else {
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
    selectedLayerId,
    handleDeleteMainText,
    handleDuplicateMainText,
    handleDuplicateStamp,
    pushToast,
  ]);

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
  }, []);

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
            pushToast(`${label} sitting in Uploads`);
          }
        };
        reader.readAsDataURL(file);
      });
    },
    [addStoredUpload, addUploadedStamp, pushToast]
  );

  const handleResetBlank = useCallback(() => {
    if (config.presetId !== "blank") {
      pushToast(
        "Can't nuke a template",
        "Hit Canvas up top if you want a blank wall."
      );
      return;
    }
    updateConfig({
      presetId: BLANK_CANVAS_PRESET.id,
      text: "",
      textX: 0,
      textY: 0,
      textScale: 1,
      ...BLANK_CANVAS_PRESET.config,
      stamps: [],
    });
    setSelectedLayerId(null);
    pushToast("Blank wall. All yours.");
  }, [config.presetId, updateConfig, pushToast]);

  const handleDropLibraryItem = useCallback(
    (payload: string, normX: number, normY: number) => {
      try {
        const parsed = JSON.parse(payload) as { type: "builtin" | "upload"; id: string };
        if (parsed.type === "builtin") {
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
    [addBuiltInStamp, addUploadedStamp, uploadedComponents]
  );

  const handleApplyTemplate = useCallback(
    (nextPreset: StylePreset) => {
      setConfig((prev) => {
        setPast((p) => [...p.slice(-24), prev]);
        setFuture([]);
        return {
          ...prev,
          presetId: nextPreset.id,
          ...nextPreset.config,
          stamps: prev.stamps,
        };
      });
      setFontTab(getFontEntry(nextPreset.config.fontFamily)?.vibe ?? "graffiti");
      pushToast(`Loaded up ${nextPreset.name}`);
    },
    [pushToast]
  );

  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), []);
  const handleOpenFinishPanel = useCallback(
    () => handleOpenDockPanel("finish"),
    [handleOpenDockPanel]
  );
  const handleStageClick = useCallback(() => {
    setOpenPanel(null);
    setPresetMenuOpen(false);
  }, []);
  const handleQuickUploadFiles = useCallback(
    (files: FileList) => handleUploadComponentFiles(files, true),
    [handleUploadComponentFiles]
  );
  const handlePanelUploadFiles = useCallback(
    (files: FileList) => handleUploadComponentFiles(files, false),
    [handleUploadComponentFiles]
  );
  const handleRemoveUpload = useCallback(
    (id: string) => removeStoredUpload(id),
    [removeStoredUpload]
  );

  const handleSaveToTray = () => {
    const dataUrl = renderThumbnailDataUrl(
      config,
      lightRef.current.x,
      lightRef.current.y
    );
    addToTray({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${preset.name} / ${config.text.slice(0, 14)}`,
      presetId: preset.id,
      text: config.text,
      config,
      dataUrl,
      createdAt: Date.now(),
    });
    pushToast("Tossed in the tray", "Keep stacking for a print sheet.");
  };

  const handleCopyQuick = () => {
    setExportProgress({
      title: "Copying PNG",
      percent: 12,
      stage: "Holding the clipboard open...",
    });
    // Trigger copyPngToClipboard synchronously on the click gesture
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
    runViewTransition(() => router.push(href));
  };

  const togglePanel = (panel: Exclude<DockPanel, null>) => {
    setPresetMenuOpen(false);
    setOpenPanel((cur) => (cur === panel ? null : panel));
  };

  const handleFontTabChange = (tab: FontCategory | "custom") => {
    setFontTab(tab);
    setFontSearch("");
  };

  const handleCustomFontUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const entry = await registerCustomFontFile(file);
      setCustomFontList([...getCustomFonts()]);
      setFontTab("custom");
      setFontSearch("");
      updateConfig({ fontFamily: entry.family, fontWeight: 400 });
      pushToast(`Loaded ${entry.label}`, "Respect.");
    } catch {
      pushToast(
        "Browser spit that font back out",
        "Give it a real .ttf, .otf, or .woff2."
      );
    }
  };

  const trimmedFontQuery = fontSearch.trim().toLowerCase();
  const visibleFonts: CuratedFont[] = useMemo(() => {
    if (trimmedFontQuery) {
      return [...customFontList, ...CURATED_FONTS].filter((f) => {
        const catLabel =
          FONT_CATEGORIES.find((c) => c.id === f.vibe)?.label.toLowerCase() ?? "";
        return (
          f.label.toLowerCase().includes(trimmedFontQuery) ||
          f.family.toLowerCase().includes(trimmedFontQuery) ||
          f.foundry.toLowerCase().includes(trimmedFontQuery) ||
          f.vibe.toLowerCase().includes(trimmedFontQuery) ||
          catLabel.includes(trimmedFontQuery)
        );
      });
    }
    if (fontTab === "custom") return customFontList;
    return CURATED_FONTS.filter((f) => f.vibe === fontTab);
  }, [trimmedFontQuery, customFontList, fontTab]);

  // Viewport-lazy font card loader: only fetch fonts for cards visible inside the scroll box
  useEffect(() => {
    if (openPanel !== "text" || visibleFonts.length === 0) return;
    const grid = fontGridRef.current;
    if (!grid) return;

    const loadBatch = (families: string[]) => {
      const fresh = families.filter((fam) => {
        if (requestedFontCardsRef.current.has(fam)) return false;
        requestedFontCardsRef.current.add(fam);
        return true;
      });
      if (fresh.length === 0) return;
      pendingFontBatchesRef.current += 1;
      setLoadingFonts(true);
      void ensureFontStylesheet(fresh).finally(() => {
        pendingFontBatchesRef.current = Math.max(
          0,
          pendingFontBatchesRef.current - 1
        );
        if (pendingFontBatchesRef.current === 0) {
          setLoadingFonts(false);
        }
      });
    };

    if (typeof IntersectionObserver === "undefined") {
      loadBatch(
        visibleFonts
          .filter((f) => f.source !== "custom")
          .slice(0, 12)
          .map((f) => f.family)
      );
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const batch: string[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const fam = (entry.target as HTMLElement).dataset.fontFamily;
          if (fam) batch.push(fam);
          observer.unobserve(entry.target);
        }
        if (batch.length > 0) loadBatch(batch);
      },
      { root: grid, rootMargin: "12px 0px", threshold: 0.01 }
    );

    const cards = grid.querySelectorAll<HTMLElement>("[data-font-family]");
    cards.forEach((el) => {
      const fam = el.dataset.fontFamily;
      if (fam && !requestedFontCardsRef.current.has(fam)) {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [openPanel, visibleFonts]);

  const handleSubstrateChange = (sub: SubstrateType) => {
    if (sub === "eggshell") {
      updateConfig({
        substrate: sub,
        labelTopText: "HELLO",
        labelSubText: "MY NAME IS",
        labelAccentColor: "#DF2927",
      });
      return;
    }
    if (sub === "label228") {
      updateConfig({
        substrate: sub,
        labelTopText:
          config.labelTopText === "HELLO"
            ? "PRIORITY SLAP 228"
            : config.labelTopText || "PRIORITY SLAP 228",
        labelCodeText: config.labelCodeText ?? "LABEL 228",
        labelFromText: config.labelFromText ?? "FROM:",
        labelToText: config.labelToText ?? "TO:",
        labelFooterText: config.labelFooterText ?? "PRIORITY LABEL 228",
      });
      return;
    }
    if (sub === "crate-stack") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#111112",
        labelSubText: "UPTOWN PRESS 228",
      });
      return;
    }
    if (sub === "hot-strip") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#0C0C0E",
        labelSubText: "SLAP228.PRESS",
      });
      return;
    }
    if (sub === "corp-oval") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#F3A2C6",
        labelTopText: "STREET PRESS CORPORATION",
        labelSubText: "ALL CITY 228",
        labelCodeText: "7665",
        labelFooterText: "S",
      });
      return;
    }
    if (sub === "street-plate") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#F4F3EE",
        labelSubText: "SOUND PRESS",
      });
      return;
    }
    if (sub === "cloud-puff") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#F3A2C6",
        labelSubText: "DREAMIN IN THE CLOUDS",
      });
      return;
    }
    if (sub === "daisy-ring") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#1B5236",
        labelSubText: "FORWARD",
      });
      return;
    }
    if (sub === "vinyl-square") {
      updateConfig({
        substrate: sub,
        labelAccentColor: "#FFE600",
      });
      return;
    }
    updateConfig({ substrate: sub });
  };

  const renderLabelTextInputs = () => {
    if (config.substrate === "label228") {
      return (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Banner</span>
            <input
              type="text"
              maxLength={28}
              value={config.labelTopText}
              onChange={(e) => updateConfig({ labelTopText: e.target.value })}
              placeholder="PRIORITY SLAP 228"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Code</span>
            <input
              type="text"
              maxLength={16}
              value={config.labelCodeText ?? "LABEL 228"}
              onChange={(e) => updateConfig({ labelCodeText: e.target.value })}
              placeholder="LABEL 228"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">From</span>
            <input
              type="text"
              maxLength={24}
              value={config.labelFromText ?? "FROM:"}
              onChange={(e) => updateConfig({ labelFromText: e.target.value })}
              placeholder="FROM:"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">To</span>
            <input
              type="text"
              maxLength={24}
              value={config.labelToText ?? "TO:"}
              onChange={(e) => updateConfig({ labelToText: e.target.value })}
              placeholder="TO:"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="col-span-2 space-y-1">
            <span className="block text-[11px] text-ash-dark">Footer</span>
            <input
              type="text"
              maxLength={32}
              value={config.labelFooterText ?? "PRIORITY LABEL 228"}
              onChange={(e) =>
                updateConfig({ labelFooterText: e.target.value })
              }
              placeholder="PRIORITY LABEL 228"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
        </div>
      );
    }

    if (config.substrate === "eggshell") {
      const fallbackWords = config.labelTopText.split(" ").filter(Boolean);
      const topVal =
        config.labelSubText !== undefined
          ? config.labelTopText
          : fallbackWords[0] ?? "";
      const subVal =
        config.labelSubText !== undefined
          ? config.labelSubText
          : fallbackWords.slice(1).join(" ");

      return (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Headline</span>
            <input
              type="text"
              maxLength={20}
              value={topVal}
              onChange={(e) =>
                updateConfig({
                  labelTopText: e.target.value,
                  labelSubText: subVal,
                })
              }
              placeholder="HELLO"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Subtitle</span>
            <input
              type="text"
              maxLength={28}
              value={subVal}
              onChange={(e) =>
                updateConfig({
                  labelTopText: topVal,
                  labelSubText: e.target.value,
                })
              }
              placeholder="MY NAME IS"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
        </div>
      );
    }

    if (config.substrate === "corp-oval") {
      return (
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 space-y-1">
            <span className="block text-[11px] text-ash-dark">Top curve</span>
            <input
              type="text"
              maxLength={32}
              value={config.labelTopText}
              onChange={(e) => updateConfig({ labelTopText: e.target.value })}
              placeholder="STREET PRESS CORPORATION"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Sub-stamp</span>
            <input
              type="text"
              maxLength={24}
              value={config.labelSubText ?? "ALL CITY 228"}
              onChange={(e) => updateConfig({ labelSubText: e.target.value })}
              placeholder="ALL CITY 228"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            <label className="col-span-2 space-y-1">
              <span className="block text-[11px] text-ash-dark">Pill code</span>
              <input
                type="text"
                maxLength={10}
                value={config.labelCodeText ?? "7665"}
                onChange={(e) =>
                  updateConfig({ labelCodeText: e.target.value })
                }
                placeholder="7665"
                className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-ash-dark">Mark</span>
              <input
                type="text"
                maxLength={2}
                value={config.labelFooterText ?? "S"}
                onChange={(e) =>
                  updateConfig({ labelFooterText: e.target.value })
                }
                placeholder="S"
                className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
              />
            </label>
          </div>
        </div>
      );
    }

    if (config.substrate === "daisy-ring") {
      const { topArc, bottomArc } = splitDaisyRingText(config);
      return (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Top ring</span>
            <input
              type="text"
              maxLength={22}
              value={topArc}
              onChange={(e) =>
                updateConfig({
                  text: `${e.target.value}\n${bottomArc}`,
                  labelTopText: e.target.value,
                  labelSubText: bottomArc,
                })
              }
              placeholder="KEEP PUSHING"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] text-ash-dark">Bottom ring</span>
            <input
              type="text"
              maxLength={22}
              value={bottomArc}
              onChange={(e) =>
                updateConfig({
                  text: `${topArc}\n${e.target.value}`,
                  labelTopText: topArc,
                  labelSubText: e.target.value,
                })
              }
              placeholder="FORWARD"
              className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
            />
          </label>
        </div>
      );
    }

    if (
      config.substrate === "street-plate" ||
      config.substrate === "crate-stack" ||
      config.substrate === "hot-strip" ||
      config.substrate === "cloud-puff"
    ) {
      const defaultSub =
        config.substrate === "crate-stack"
          ? "UPTOWN PRESS 228"
          : config.substrate === "hot-strip"
            ? "SLAP228.PRESS"
            : config.substrate === "street-plate"
              ? "SOUND PRESS"
              : "DREAMIN IN THE CLOUDS";
      return (
        <label className="block space-y-1">
          <span className="block text-[11px] text-ash-dark">Sub-caption</span>
          <input
            type="text"
            maxLength={32}
            value={config.labelSubText ?? defaultSub}
            onChange={(e) => updateConfig({ labelSubText: e.target.value })}
            placeholder="Bottom line (leave blank to kill it)"
            className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/40 focus:border-pink-vivid focus:outline-none"
          />
        </label>
      );
    }

    return null;
  };

  return (
    <div className="relative flex flex-1 flex-col min-h-[calc(100vh-56px)] overflow-hidden">
      {/* 100% Full-Bleed Free Draw.io Live WebGL2 Canvas */}
      <StudioCanvas
        config={config}
        backdrop={backdrop}
        lightRef={lightRef}
        dockOpen={openPanel !== null}
        sidebarOpen={sidebarOpen}
        selectedLayerId={selectedLayerId}
        onSelectLayer={setSelectedLayerId}
        onChangeStamp={handleUpdateStamp}
        onChangeMainText={handleChangeMainText}
        onChangeMainTextTransform={handleUpdateMainTextTransform}
        onChangeBaseTransform={handleUpdateBaseTransform}
        onChangeLabelFields={updateConfig}
        onDeleteMainText={handleDeleteMainText}
        onDuplicateMainText={handleDuplicateMainText}
        onDuplicateStamp={handleDuplicateStamp}
        onDeleteStamp={handleDeleteStamp}
        onMoveStampOrder={handleMoveStampOrder}
        onUnlockDieCut={handleUnlockDieCut}
        onOpenPanel={handleOpenDockPanel}
        onUndo={undo}
        onRedo={redo}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onResetBlank={handleResetBlank}
        onDropLibraryItem={handleDropLibraryItem}
        onQuickUploadFile={handleQuickUploadFiles}
        onAddQuickText={addTextStamp}
        onOpenComponents={handleOpenSidebar}
        onStageClick={handleStageClick}
      />

      {/* Draw.io-Style Component Library Sidebar (lazy chunk, only loaded when open) */}
      {sidebarOpen ? (
        <ComponentLibraryPanel
          open={sidebarOpen}
          onClose={handleCloseSidebar}
          config={config}
          selectedLayerId={selectedLayerId}
          onSelectLayer={setSelectedLayerId}
          onAddBuiltInStamp={addBuiltInStamp}
          onAddTextStamp={addTextStamp}
          onAddUploadedStamp={addUploadedStamp}
          onUpdateStamp={handleUpdateStamp}
          onMoveStampOrder={handleMoveStampOrder}
          onDuplicateStamp={handleDuplicateStamp}
          onDeleteStamp={handleDeleteStamp}
          onUpdateMainText={updateConfig}
          onOpenFinishPanel={handleOpenFinishPanel}
          onApplyTemplate={handleApplyTemplate}
          onResetBlank={handleResetBlank}
          uploads={uploadedComponents}
          onUploadFiles={handlePanelUploadFiles}
          onRemoveUpload={handleRemoveUpload}
        />
      ) : null}

      {/* Floating Top-Left: Back + Components Toggle + Visual Preset Switcher */}
      <div
        className={`fixed top-18 z-30 flex items-center gap-2 transition-[left] duration-200 ${
          sidebarOpen ? "left-3 sm:left-4 xl:left-[324px]" : "left-4 sm:left-6"
        }`}
      >
        <div className="spray-dock flex items-center rounded-[10px] p-1">
          <Link
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey) return;
              e.preventDefault();
              navigateWithTransition("/");
            }}
            aria-label="Back to styles"
            className="press-btn flex h-8 w-8 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            <GuidanceIcon name="right-arrow" size={16} />
          </Link>

          <span className="mx-1 h-4 w-[1px] bg-hairline-dark" />

          <button
            type="button"
            aria-pressed={sidebarOpen}
            onClick={() => setSidebarOpen((v) => !v)}
            className={`press-btn flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium ${
              sidebarOpen
                ? "bg-pink-228 text-white"
                : "text-wall hover:bg-spray-hover"
            }`}
          >
            <GuidanceIcon name="gallery" size={14} />
            <span className="hidden sm:inline">Components</span>
          </button>

          <span className="mx-1 h-4 w-[1px] bg-hairline-dark" />

          <button
            type="button"
            onClick={() => {
              setOpenPanel(null);
              setPresetMenuOpen((v) => !v);
            }}
            className="press-btn flex h-8 items-center gap-2 rounded-[7px] px-2.5 text-[13px] font-medium text-wall hover:bg-spray-hover"
          >
            <span>
              {STYLE_PRESETS.find((p) => p.id === config.presetId)?.name ??
                preset.name}
            </span>
            <GuidanceIcon
              name="down-arrow"
              size={13}
              className={`text-ash-dark transition-transform duration-150 ${
                presetMenuOpen ? "rotate-180 text-pink-vivid" : ""
              }`}
            />
          </button>
        </div>

        {/* Preset Switcher Popover */}
        {presetMenuOpen ? (
          <div className="anim-pop-down absolute top-12 left-0 w-[260px] max-h-[60vh] overflow-y-auto spray-dock rounded-[12px] p-1.5">
            <button
              type="button"
              onClick={() => navigateWithTransition("/studio/blank")}
              className={`press-btn mb-1 flex w-full items-center justify-between rounded-[8px] border border-dashed border-hairline-dark px-3 py-2 text-left text-[13px] ${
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
                  className={`press-btn flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[13px] ${
                    active
                      ? "bg-pink-soft text-wall font-medium"
                      : "text-ash-dark hover:bg-spray-hover hover:text-wall"
                  }`}
                >
                  <span>{p.name}</span>
                  {active ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-pink-vivid" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Floating Top-Right: History, Share, Copy & Hot Pink Export */}
      <div className="fixed top-18 right-4 sm:right-6 z-30 flex items-center gap-2">
        <div className="spray-dock hidden sm:flex items-center rounded-[10px] p-1">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="press-btn flex h-8 w-8 items-center justify-center rounded-[7px] text-wall hover:bg-spray-hover disabled:opacity-30"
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
            className="press-btn flex h-8 w-8 items-center justify-center rounded-[7px] text-wall hover:bg-spray-hover disabled:opacity-30"
          >
            <GuidanceIcon name="left-angle-arrow" size={15} />
          </button>
          <span className="mx-1 h-4 w-[1px] bg-hairline-dark" />
          <button
            type="button"
            onClick={handleShareRemix}
            aria-label="Copy share link"
            title="Share remix link"
            className="press-btn flex h-8 w-8 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            <GuidanceIcon name="share" size={15} />
          </button>
          <button
            type="button"
            onClick={handleCopyQuick}
            aria-label="Copy PNG"
            title="Copy transparent PNG"
            className="press-btn flex h-8 w-8 items-center justify-center rounded-[7px] text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            <GuidanceIcon name="send" size={15} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setOpenPanel(null);
            setExportOpen(true);
          }}
          className="press-btn inline-flex h-10 items-center gap-2 rounded-[10px] bg-pink-228 hover:bg-pink-vivid px-4 text-[13px] font-semibold text-white shadow-lg shadow-pink-228/25"
        >
          <GuidanceIcon name="down-arrow" size={15} />
          <span>Export</span>
        </button>
      </div>

      {/* Floating Popover Above Bottom Command Dock */}
      <div className="fixed inset-x-0 bottom-22 z-30 flex justify-center px-4 pointer-events-none">
        {openPanel ? (
          <div
            key={openPanel}
            className="anim-pop-up pointer-events-auto spray-dock w-full max-w-[540px] max-h-[54vh] overflow-y-auto rounded-[14px] p-4 sm:p-5"
          >
              {/* TEXT & VISUAL FONT SPECIMEN PICKER */}
              {openPanel === "text" ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2">
                    <textarea
                      aria-label="Sticker text"
                      rows={2}
                      value={config.text}
                      onChange={(e) => updateConfig({ text: e.target.value })}
                      onBlur={() => {
                        if (
                          config.presetId !== "blank" &&
                          config.text.trim().length === 0
                        ) {
                          updateConfig({ text: preset.defaultText || "SLAP228" });
                        }
                      }}
                      placeholder="Write your tag. Hit Enter if you need another line..."
                      className="flex-1 resize-none rounded-[8px] border border-hairline-dark bg-spray px-3 py-2 text-[15px] font-medium text-wall placeholder:text-ash-dark/50 focus:border-pink-vivid focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-pressed={config.uppercase}
                      onClick={() =>
                        updateConfig({ uppercase: !config.uppercase })
                      }
                      className={`press-btn h-10 rounded-[8px] px-3 font-mono text-[11px] font-medium ${
                        config.uppercase
                          ? "bg-pink-228 text-white"
                          : "bg-spray text-ash-dark hover:text-wall"
                      }`}
                    >
                      CAPS
                    </button>
                  </div>

                  {isCardSubstrate(config.substrate) ? (
                    <div className="space-y-2 border-t border-hairline-dark pt-3">
                      <span className="block text-[12px] text-ash-dark">
                        Badge text
                      </span>
                      {renderLabelTextInputs()}
                    </div>
                  ) : null}

                  {/* Tabbed Culture Font Specimen Browser + Local Font Upload */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] text-ash-dark">Font</span>
                        <span className="font-mono text-[10px] text-ash-dark/70">
                          {CURATED_FONTS.length + customFontList.length}
                        </span>
                        {loadingFonts ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-pink-vivid">
                            <span className="h-1.5 w-1.5 rounded-full bg-pink-vivid animate-pulse" />
                            Pulling ink...
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label="Filter fonts"
                          value={fontSearch}
                          onChange={(e) => setFontSearch(e.target.value)}
                          placeholder="Find a font..."
                          className="h-7 w-28 sm:w-36 rounded-[6px] border border-hairline-dark bg-spray px-2 font-mono text-[11px] text-wall placeholder:text-ash-dark/45 focus:border-pink-vivid focus:outline-none"
                        />
                        <input
                          ref={fontFileInputRef}
                          type="file"
                          accept=".ttf,.otf,.woff,.woff2"
                          onChange={handleCustomFontUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fontFileInputRef.current?.click()}
                          className="press-btn inline-flex h-7 items-center gap-1 rounded-[6px] border border-hairline-dark bg-spray px-2 font-mono text-[10px] text-wall hover:border-pink-vivid hover:text-pink-vivid"
                        >
                          <GuidanceIcon name="more-add-plus" size={11} />
                          <span>Load font</span>
                        </button>
                      </div>
                    </div>

                    {!trimmedFontQuery ? (
                      <div className="snap-rail flex items-center gap-1 overflow-x-auto pb-1">
                        {FONT_CATEGORIES.map((cat) => {
                          const active = fontTab === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleFontTabChange(cat.id)}
                              className={`press-btn shrink-0 rounded-[6px] px-2.5 py-1 text-[11px] font-medium ${
                                active
                                  ? "bg-pink-228 text-white"
                                  : "bg-spray text-ash-dark hover:text-wall"
                              }`}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => handleFontTabChange("custom")}
                          className={`press-btn shrink-0 rounded-[6px] px-2.5 py-1 text-[11px] font-medium ${
                            fontTab === "custom"
                              ? "bg-pink-228 text-white"
                              : "bg-spray text-ash-dark hover:text-wall"
                          }`}
                        >
                          Local{customFontList.length > 0 ? ` (${customFontList.length})` : ""}
                        </button>
                      </div>
                    ) : null}

                    {visibleFonts.length > 0 ? (
                      <div
                        ref={fontGridRef}
                        className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[188px] overflow-y-auto pr-1"
                      >
                        {visibleFonts.map((font) => {
                          const active = config.fontFamily === font.family;
                          return (
                            <button
                              key={font.id}
                              type="button"
                              data-font-family={
                                font.source === "custom" ? undefined : font.family
                              }
                              onClick={() =>
                                updateConfig({
                                  fontFamily: font.family,
                                  fontWeight: font.weights[0] ?? 400,
                                })
                              }
                              className={`press-btn flex flex-col items-start rounded-[8px] px-2.5 py-2 text-left transition-colors duration-150 ${
                                active
                                  ? "bg-pink-228 text-white"
                                  : "bg-spray text-wall hover:bg-spray-hover"
                              }`}
                            >
                              <span
                                style={{
                                  fontFamily: `"${font.family}", sans-serif`,
                                  fontWeight: font.weights[0] ?? 400,
                                }}
                                className="w-full truncate text-[15px] leading-snug"
                              >
                                {font.label}
                              </span>
                              <span
                                className={`mt-0.5 font-mono text-[9px] uppercase tracking-[0.06em] ${
                                  active ? "text-white/75" : "text-ash-dark/65"
                                }`}
                              >
                                {font.foundry}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-[8px] border border-dashed border-hairline-dark bg-spray/60 px-3 py-5 text-center">
                        <p className="text-[12px] text-ash-dark">
                          {fontTab === "custom"
                            ? "Bring your own .ttf, .otf, or .woff2 if 297 fonts somehow still aren't enough for you."
                            : `Nothing called "${fontSearch}" in the crate.`}
                        </p>
                        {fontTab === "custom" ? (
                          <button
                            type="button"
                            onClick={() => fontFileInputRef.current?.click()}
                            className="press-btn mt-2.5 inline-flex items-center gap-1.5 rounded-[7px] bg-pink-228 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-pink-vivid"
                          >
                            <GuidanceIcon name="more-add-plus" size={12} />
                            <span>Choose font file</span>
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Clean 6-Option Warp Row */}
                  <div className="space-y-2">
                    <span className="block text-[12px] text-ash-dark">Warp</span>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {WARPS.map((w) => {
                        const active = config.warp === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() =>
                              updateConfig({
                                warp: w.id,
                                warpStrength:
                                  w.id === "none"
                                    ? 0
                                    : Math.max(24, config.warpStrength),
                              })
                            }
                            className={`press-btn rounded-[7px] py-1.5 text-[12px] font-medium ${
                              active
                                ? "bg-pink-228 text-white"
                                : "bg-spray text-ash-dark hover:text-wall"
                            }`}
                          >
                            {w.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-5 gap-y-3 pt-1">
                    {config.warp !== "none" ? (
                      <TactileSlider
                        label="Warp amount"
                        value={config.warpStrength}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(v) => updateConfig({ warpStrength: v })}
                      />
                    ) : null}
                    <TactileSlider
                      label="Spacing"
                      value={config.letterSpacing}
                      min={-12}
                      max={24}
                      unit="px"
                      onChange={(v) => updateConfig({ letterSpacing: v })}
                    />
                    <TactileSlider
                      label="Width"
                      value={config.scaleX}
                      min={0.65}
                      max={1.7}
                      step={0.05}
                      unit="x"
                      onChange={(v) => updateConfig({ scaleX: v })}
                    />
                    <TactileSlider
                      label="Slant"
                      value={config.skewX}
                      min={-24}
                      max={24}
                      unit="deg"
                      onChange={(v) => updateConfig({ skewX: v })}
                    />
                    <TactileSlider
                      label="Rotation"
                      value={config.rotation}
                      min={-45}
                      max={45}
                      unit="deg"
                      onChange={(v) => updateConfig({ rotation: v })}
                    />
                  </div>
                </div>
              ) : null}

              {/* STYLE / SHADER / COLOR / TEXTURE */}
              {openPanel === "style" ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="block text-[12px] text-ash-dark">Fill</span>
                    <div className="flex flex-wrap gap-1.5">
                      {MATERIALS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateConfig({ material: m.id })}
                          className={`press-btn rounded-[7px] px-3 py-1.5 text-[12px] font-medium ${
                            config.material === m.id
                              ? "bg-pink-228 text-white"
                              : "bg-spray text-ash-dark hover:text-wall"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-hairline-dark pt-3.5">
                    <ColorStrip
                      label="Fill"
                      value={config.fillColor}
                      onChange={(v) => updateConfig({ fillColor: v })}
                    />
                    {config.material !== "solid" ? (
                      <ColorStrip
                        label="Fill 2"
                        value={config.fillColor2}
                        onChange={(v) => updateConfig({ fillColor2: v })}
                      />
                    ) : null}
                    {config.material === "gradient" ||
                    config.material === "chrome" ||
                    config.material === "holoInk" ? (
                      <ColorStrip
                        label="Fill 3"
                        value={config.fillColor3}
                        onChange={(v) => updateConfig({ fillColor3: v })}
                      />
                    ) : null}
                    {config.outlineWidth > 0 ? (
                      <ColorStrip
                        label="Outline"
                        value={config.outlineColor}
                        onChange={(v) => updateConfig({ outlineColor: v })}
                      />
                    ) : null}
                    {config.extrudeDepth > 0 ? (
                      <ColorStrip
                        label="3D Side"
                        value={config.extrudeColor}
                        onChange={(v) => updateConfig({ extrudeColor: v })}
                      />
                    ) : null}
                    {(config.forcefieldWidth ?? 0) > 0 ? (
                      <ColorStrip
                        label="Keyline"
                        value={config.forcefieldColor || "#FFFFFF"}
                        onChange={(v) => updateConfig({ forcefieldColor: v })}
                      />
                    ) : null}
                    {config.glowColor ? (
                      <ColorStrip
                        label="Aura Glow"
                        value={config.glowColor}
                        onChange={(v) => updateConfig({ glowColor: v })}
                      />
                    ) : null}
                    {config.hardOffsetShadow ? (
                      <ColorStrip
                        label="Drop Copy"
                        value={config.hardOffsetShadow.color}
                        onChange={(v) =>
                          updateConfig({
                            hardOffsetShadow: {
                              ...config.hardOffsetShadow!,
                              color: v,
                            },
                          })
                        }
                      />
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-4 border-t border-hairline-dark pt-3.5">
                    <TactileSlider
                      label="Outline"
                      value={config.outlineWidth}
                      min={0}
                      max={28}
                      unit="px"
                      onChange={(v) => updateConfig({ outlineWidth: v })}
                    />
                    <TactileSlider
                      label="3D depth"
                      value={config.extrudeDepth}
                      min={0}
                      max={34}
                      unit="px"
                      onChange={(v) => updateConfig({ extrudeDepth: v })}
                    />
                    <TactileSlider
                      label="Gloss"
                      value={config.chromeGloss}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(v) => updateConfig({ chromeGloss: v })}
                    />
                  </div>

                  <div className="space-y-2.5 border-t border-hairline-dark pt-3.5">
                    <span className="block text-[12px] text-ash-dark">
                      Texture
                    </span>
                    <div className="grid grid-cols-5 gap-1.5">
                      {GRITS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              grit: g.id,
                              gritIntensity:
                                g.id === "none"
                                  ? 0
                                  : Math.max(30, config.gritIntensity),
                            })
                          }
                          className={`press-btn rounded-[7px] py-1.5 text-[12px] font-medium ${
                            config.grit === g.id
                              ? "bg-pink-228 text-white"
                              : "bg-spray text-ash-dark hover:text-wall"
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                    {config.grit !== "none" ? (
                      <TactileSlider
                        label="Intensity"
                        value={config.gritIntensity}
                        min={0}
                        max={100}
                        unit="%"
                        onChange={(v) => updateConfig({ gritIntensity: v })}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* FINISH / SUBSTRATE / BORDER */}
              {openPanel === "finish" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {SUBSTRATES.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleSubstrateChange(sub.id)}
                        className={`press-btn rounded-[8px] py-2 px-1.5 text-[11px] font-medium truncate ${
                          config.substrate === sub.id
                            ? "bg-pink-228 text-white"
                            : "bg-spray text-ash-dark hover:text-wall"
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>

                  {config.substrate === "diecut" ||
                  config.substrate === "holo" ? (
                    <div className="space-y-4 border-t border-hairline-dark pt-3.5">
                      <TactileSlider
                        label="Border width"
                        value={config.dieCutWidth}
                        min={6}
                        max={44}
                        unit="px"
                        onChange={(v) => updateConfig({ dieCutWidth: v })}
                      />
                      <ColorStrip
                        label="Border"
                        value={config.dieCutColor}
                        onChange={(v) => updateConfig({ dieCutColor: v })}
                      />
                    </div>
                  ) : null}

                  {isCardSubstrate(config.substrate) ? (
                    <div className="space-y-3.5 border-t border-hairline-dark pt-3.5">
                      {renderLabelTextInputs()}
                      <ColorStrip
                        label="Base"
                        value={config.labelAccentColor}
                        onChange={(v) =>
                          updateConfig({ labelAccentColor: v })
                        }
                      />
                      {config.substrate === "eggshell" ||
                      config.substrate === "label228" ||
                      config.substrate === "daisy-ring" ||
                      config.substrate === "cloud-puff" ||
                      config.substrate === "corp-oval" ? (
                        <ColorStrip
                          label={
                            config.substrate === "daisy-ring"
                              ? "Petals"
                              : config.substrate === "cloud-puff"
                                ? "Puffs"
                                : config.substrate === "corp-oval"
                                  ? "Rim"
                                  : "Paper"
                          }
                          value={
                            config.labelSecondaryColor ??
                            (config.substrate === "daisy-ring"
                              ? "#FCF7DE"
                              : config.substrate === "cloud-puff"
                                ? "#E5E7EB"
                                : "#FAF8F3")
                          }
                          onChange={(v) =>
                            updateConfig({ labelSecondaryColor: v })
                          }
                        />
                      ) : null}
                      {config.substrate !== "vinyl-square" ? (
                        <ColorStrip
                          label={
                            config.substrate === "daisy-ring"
                              ? "Center"
                              : config.substrate === "street-plate"
                                ? "Frame"
                                : "Label Ink"
                          }
                          value={
                            config.labelInkColor ??
                            (config.substrate === "daisy-ring"
                              ? "#FBC638"
                              : config.substrate === "eggshell" ||
                                  config.substrate === "label228"
                                ? "#FAF8F3"
                                : "#141413")
                          }
                          onChange={(v) => updateConfig({ labelInkColor: v })}
                        />
                      ) : null}

                      <div className="grid grid-cols-2 gap-4 pt-1">
                        <TactileSlider
                          label="Outer border"
                          value={config.labelBorderWidth ?? 0}
                          min={0}
                          max={24}
                          unit="px"
                          onChange={(v) =>
                            updateConfig({
                              labelBorderWidth: v,
                              labelBorderColor:
                                config.labelBorderColor || "#FFFFFF",
                            })
                          }
                        />
                        {config.substrate !== "corp-oval" &&
                        config.substrate !== "cloud-puff" &&
                        config.substrate !== "daisy-ring" ? (
                          <TactileSlider
                            label="Corners"
                            value={config.labelRadius ?? 12}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(v) => updateConfig({ labelRadius: v })}
                          />
                        ) : null}
                      </div>

                      {(config.labelBorderWidth ?? 0) > 0 ? (
                        <ColorStrip
                          label="Border"
                          value={config.labelBorderColor ?? "#FFFFFF"}
                          onChange={(v) =>
                            updateConfig({ labelBorderColor: v })
                          }
                        />
                      ) : null}

                      <button
                        type="button"
                        onClick={() => updateConfig({ substrate: "diecut" })}
                        className="press-btn w-full rounded-[8px] border border-dashed border-hairline-dark bg-spray/70 py-2 font-mono text-[11px] text-wall hover:border-pink-vivid hover:text-pink-vivid"
                      >
                        Ditch the card frame (free die-cut)
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* GRAPHIC ACCENTS */}
              {openPanel === "accents" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-4 gap-1.5">
                    {ORNAMENTS.map((orn) => (
                      <button
                        key={orn.id}
                        type="button"
                        onClick={() => updateConfig({ ornament: orn.id })}
                        className={`press-btn rounded-[8px] py-2 text-[12px] font-medium ${
                          config.ornament === orn.id
                            ? "bg-pink-228 text-white"
                            : "bg-spray text-ash-dark hover:text-wall"
                        }`}
                      >
                        {orn.label}
                      </button>
                    ))}
                  </div>

                  {config.ornament !== "none" ? (
                    <div className="border-t border-hairline-dark pt-3.5">
                      <ColorStrip
                        label="Accent"
                        value={config.ornamentColor}
                        onChange={(v) => updateConfig({ ornamentColor: v })}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* PREVIEW SURFACE */}
              {openPanel === "surface" ? (
                <div className="grid grid-cols-4 gap-2">
                  {BACKDROPS.map((bd) => {
                    const active = backdrop === bd.id;
                    return (
                      <button
                        key={bd.id}
                        type="button"
                        onClick={() => setBackdrop(bd.id)}
                        className={`press-btn flex flex-col items-center gap-2 rounded-[10px] p-2.5 ${
                          active
                            ? "bg-pink-soft ring-1 ring-pink-vivid text-wall"
                            : "bg-spray text-ash-dark hover:text-wall"
                        }`}
                      >
                        <span
                          style={{ backgroundColor: bd.swatch }}
                          className="h-8 w-full rounded-[6px] border border-white/15"
                        />
                        <span className="text-[12px] font-medium">
                          {bd.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* LOCAL TRAY */}
              {openPanel === "tray" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-wall">
                      Your tray ({tray.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveToTray}
                        className="press-btn inline-flex items-center gap-1.5 rounded-[8px] bg-pink-228 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-pink-vivid"
                      >
                        <GuidanceIcon name="more-add-plus" size={14} />
                        <span>Stash slap</span>
                      </button>
                      {tray.length > 0 ? (
                        <Link
                          href="/tools/sheet"
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey) return;
                            e.preventDefault();
                            navigateWithTransition("/tools/sheet");
                          }}
                          className="press-btn inline-flex items-center gap-1.5 rounded-[8px] bg-spray px-3 py-1.5 text-[12px] font-medium text-wall hover:bg-spray-hover"
                        >
                          <GuidanceIcon name="printer" size={14} />
                          <span>Slap Sheet</span>
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  {tray.length === 0 ? (
                    <p className="py-3 text-center text-[12px] text-ash-dark">
                      Nothing in the tray yet. Stash a slap here when you&apos;re
                      ready to run a full print sheet.
                    </p>
                  ) : (
                    <div className="snap-rail flex items-center gap-2 pb-1">
                      {tray.map((item) => (
                        <div
                          key={item.id}
                          className="group relative flex h-16 w-24 shrink-0 items-center justify-center rounded-[8px] bg-spray p-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setConfig(item.config);
                              pushToast("Pulled from the tray", item.text);
                            }}
                            className="flex h-full w-full items-center justify-center"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.dataUrl}
                              alt={item.text}
                              className="max-h-full max-w-full object-contain"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromTray(item.id)}
                            aria-label={`Remove ${item.text}`}
                            className="absolute top-1 right-1 rounded-[4px] bg-spray/90 p-0.5 text-ash-dark opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:text-wall transition-opacity duration-150"
                          >
                            <GuidanceIcon name="bin" size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
          </div>
        ) : null}
      </div>

      {/* Floating Bottom Command Dock */}
      <div className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 pointer-events-none">
        <nav
          aria-label="Studio tools"
          className="pointer-events-auto spray-dock flex items-center gap-1 rounded-[14px] p-1.5"
        >
          {DOCK_ITEMS.map((item) => {
            const active = openPanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-expanded={active}
                onClick={() => togglePanel(item.id)}
                className={`press-btn relative flex items-center gap-2 rounded-[10px] px-3 sm:px-3.5 py-2 text-[12px] font-medium transition-colors duration-150 ${
                  active
                    ? "bg-pink-228 text-white"
                    : "text-ash-dark hover:bg-spray-hover hover:text-wall"
                }`}
              >
                <GuidanceIcon name={item.icon} size={17} />
                <span className="hidden sm:inline">{item.label}</span>
                {item.id === "tray" && tray.length > 0 && !active ? (
                  <span className="font-mono text-[10px] text-pink-vivid">
                    {tray.length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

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
