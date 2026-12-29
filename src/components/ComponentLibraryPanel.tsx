"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type {
  RawShapeType,
  StampCategory,
  StickerConfig,
  StickerStamp,
  StyleCategory,
  StylePreset,
} from "@/presets/types";
import { CATEGORY_META, STYLE_PRESETS } from "@/presets/catalog";
import {
  INSPO_SPRITE_COLS,
  INSPO_SPRITE_ROWS,
  INSPO_SPRITE_URL,
  STAMP_CATEGORIES,
  STICKER_LIBRARY,
  getBuiltInStickerThumb,
  type BuiltInStickerDef,
} from "@/engine/stickerLibrary";
import { RAW_SHAPES_CATALOG, type RawShapeDef } from "@/engine/rawShapes";
import { TEXT_STARTER_PRESETS, type TextStarterDef } from "@/engine/styledTextStamp";
import { isCardSubstrate } from "@/engine/substrates";
import { BASE_TEMPLATE_LAYER_ID, MAIN_TEXT_LAYER_ID } from "./StudioCanvas";
import { GuidanceIcon } from "./GuidanceIcon";

export interface UploadedComponentItem {
  id: string;
  label: string;
  src: string;
}

type LibraryTab =
  | "shapes"
  | "text"
  | "stickers"
  | "uploads"
  | "templates"
  | "layers";

interface ComponentLibraryPanelProps {
  open: boolean;
  onClose: () => void;
  config: StickerConfig;
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  onSelectLayer: (id: string | null, additive?: boolean) => void;
  onAddShape: (def: RawShapeDef) => void;
  onAddTextStarter: (starter: TextStarterDef) => void;
  onAddBuiltInStamp: (def: BuiltInStickerDef) => void;
  onAddTextStamp: () => void;
  onAddUploadedStamp: (item: UploadedComponentItem) => void;
  onUpdateStamp: (id: string, patch: Partial<StickerStamp>) => void;
  onMoveStampOrder: (id: string, dir: "up" | "down") => void;
  onReorderStamp?: (fromId: string, toId: string) => void;
  onDuplicateStamp: (id: string) => void;
  onDeleteStamp: (id: string) => void;
  onDeleteMainText: () => void;
  onDeleteBaseTemplate: () => void;
  onApplyTemplate: (preset: StylePreset) => void;
  onResetBlank: () => void;
  uploads: UploadedComponentItem[];
  onUploadFiles: (files: FileList) => void;
  onRemoveUpload: (id: string) => void;
}

function RawShapeIcon({
  type,
  c1,
  c2,
}: {
  type: RawShapeType;
  c1: string;
  c2: string;
}) {
  switch (type) {
    case "blank-228":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="3" y="3" width="58" height="38" rx="4" fill={c2} stroke="#090809" strokeWidth="3" />
          <rect x="4.5" y="4.5" width="55" height="11" rx="2.5" fill={c1} />
          <line x1="9" y1="24" x2="55" y2="24" stroke="#090809" strokeOpacity="0.22" strokeWidth="2" />
          <line x1="9" y1="31" x2="55" y2="31" stroke="#090809" strokeOpacity="0.22" strokeWidth="2" />
          <rect x="4.5" y="36.5" width="55" height="3" fill={c1} />
        </svg>
      );
    case "blank-eggshell":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="3" y="3" width="58" height="38" rx="5" fill={c2} stroke="#090809" strokeWidth="3" />
          <rect x="5" y="5" width="54" height="11" rx="3" fill={c1} />
          <rect x="7" y="7" width="50" height="30" rx="2" fill="none" stroke={c1} strokeWidth="1.5" />
        </svg>
      );
    case "blank-nametag":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="3" y="3" width="58" height="38" rx="6" fill={c1} stroke="#090809" strokeWidth="3" />
          <rect x="8" y="16" width="48" height="19" rx="3" fill="#FFFFFF" />
        </svg>
      );
    case "rounded-rect":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="4" y="4" width="56" height="36" rx="9" fill={c1} stroke="#FFFFFF" strokeWidth="3" />
        </svg>
      );
    case "rect":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="5" y="5" width="54" height="34" fill={c1} stroke="#090809" strokeWidth="3" />
        </svg>
      );
    case "pill":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="4" y="10" width="56" height="24" rx="12" fill={c1} stroke="#090809" strokeWidth="3" />
        </svg>
      );
    case "circle":
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <circle cx="24" cy="24" r="19" fill={c1} stroke="#090809" strokeWidth="3" />
        </svg>
      );
    case "oval":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <ellipse cx="32" cy="22" rx="27" ry="17" fill={c1} stroke="#090809" strokeWidth="3" />
        </svg>
      );
    case "starburst":
      return (
        <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
          <polygon
            points="24,3 28,12 37,7 34,16 44,17 37,24 44,31 34,32 37,41 28,36 24,45 20,36 11,41 14,32 4,31 11,24 4,17 14,16 11,7 20,12"
            fill={c1}
            stroke="#090809"
            strokeWidth="2.5"
          />
        </svg>
      );
    case "jagged-burst":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <polygon
            points="32,3 40,12 56,5 50,18 61,24 49,30 56,40 39,34 31,42 23,34 8,40 15,28 3,22 16,16 9,6 24,13"
            fill={c1}
            stroke="#090809"
            strokeWidth="2.5"
          />
        </svg>
      );
    case "cloud-puff":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <path
            d="M18 36h28a11 11 0 0 0 2-21.8A13 13 0 0 0 23 11a10 10 0 0 0-8 10A9 9 0 0 0 18 36Z"
            fill={c1}
            stroke="#090809"
            strokeWidth="3"
          />
        </svg>
      );
    case "speech-bubble":
      return (
        <svg viewBox="0 0 64 48" className="h-10 w-12" aria-hidden="true">
          <path
            d="M10 6h44a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H25l-11 9 2-9h-6a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6Z"
            fill={c1}
            stroke="#090809"
            strokeWidth="3"
          />
        </svg>
      );
    case "torn-tape":
      return (
        <svg viewBox="0 0 64 34" className="h-9 w-12" aria-hidden="true">
          <polygon
            points="6,6 58,6 61,11 57,17 61,23 58,28 6,28 3,23 7,17 3,11"
            fill={c1}
            stroke="#090809"
            strokeWidth="2.5"
          />
        </svg>
      );
    case "caution-strip":
      return (
        <svg viewBox="0 0 64 34" className="h-9 w-12" aria-hidden="true">
          <rect x="4" y="6" width="56" height="22" rx="2" fill={c1} stroke="#090809" strokeWidth="2.5" />
          <path d="M12 6l-6 22h7l6-22zm16 0l-6 22h7l6-22zm16 0l-6 22h7l6-22z" fill={c2} />
        </svg>
      );
    case "checker-bar":
      return (
        <svg viewBox="0 0 64 34" className="h-9 w-12" aria-hidden="true">
          <rect x="4" y="6" width="56" height="22" rx="2" fill={c1} stroke="#090809" strokeWidth="2.5" />
          <rect x="5" y="7" width="11" height="10" fill={c2} />
          <rect x="27" y="7" width="11" height="10" fill={c2} />
          <rect x="49" y="7" width="10" height="10" fill={c2} />
          <rect x="16" y="17" width="11" height="10" fill={c2} />
          <rect x="38" y="17" width="11" height="10" fill={c2} />
        </svg>
      );
    case "frame":
      return (
        <svg viewBox="0 0 64 44" className="h-10 w-12" aria-hidden="true">
          <rect x="6" y="6" width="52" height="32" rx="6" fill="none" stroke={c1} strokeWidth="5" />
        </svg>
      );
  }
}

export const ComponentLibraryPanel = memo(function ComponentLibraryPanel({
  open,
  onClose,
  config,
  selectedLayerId,
  selectedLayerIds = [],
  onSelectLayer,
  onAddShape,
  onAddTextStarter,
  onAddBuiltInStamp,
  onAddTextStamp,
  onAddUploadedStamp,
  onUpdateStamp,
  onMoveStampOrder,
  onReorderStamp,
  onDuplicateStamp,
  onDeleteStamp,
  onDeleteMainText,
  onDeleteBaseTemplate,
  onApplyTemplate,
  onResetBlank,
  uploads,
  onUploadFiles,
  onRemoveUpload,
}: ComponentLibraryPanelProps) {
  const [tab, setTab] = useState<LibraryTab>("shapes");
  const [search, setSearch] = useState("");
  const [shapeGroup, setShapeGroup] = useState<"all" | "blanks" | "shapes" | "strips">("all");
  const [stampCat, setStampCat] = useState<StampCategory | "all" | "inspo">("all");
  const [templateCat, setTemplateCat] = useState<StyleCategory | "all">("all");
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [dropTargetLayerId, setDropTargetLayerId] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Generate vector sticker thumbnails progressively (4 per frame)
  useEffect(() => {
    if (!open || tab !== "stickers") return;
    let cancelled = false;
    const vectorStickers = STICKER_LIBRARY.filter((d) => !d.imageSrc);
    let cursor = 0;
    const BATCH = 4;

    const pump = () => {
      if (cancelled) return;
      const patch: Record<string, string> = {};
      let produced = 0;
      while (cursor < vectorStickers.length && produced < BATCH) {
        const def = vectorStickers[cursor++];
        patch[def.id] = getBuiltInStickerThumb(def);
        produced++;
      }
      if (produced > 0) {
        setThumbs((prev) => ({ ...prev, ...patch }));
      }
      if (cursor < vectorStickers.length) {
        requestAnimationFrame(pump);
      }
    };

    const id = requestAnimationFrame(pump);
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [open, tab]);

  const q = search.trim().toLowerCase();

  const filteredShapes = useMemo(
    () =>
      RAW_SHAPES_CATALOG.filter((s) => {
        if (shapeGroup !== "all" && s.group !== shapeGroup) return false;
        if (q && !s.label.toLowerCase().includes(q) && !s.type.includes(q)) {
          return false;
        }
        return true;
      }),
    [shapeGroup, q]
  );

  const filteredTextStarters = useMemo(
    () =>
      TEXT_STARTER_PRESETS.filter((t) => {
        if (
          q &&
          !t.label.toLowerCase().includes(q) &&
          !t.note.toLowerCase().includes(q) &&
          !t.sample.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      }),
    [q]
  );

  const filteredStickers = useMemo(
    () =>
      STICKER_LIBRARY.filter((s) => {
        if (stampCat === "inspo" && s.source !== "inspo") return false;
        if (
          stampCat !== "all" &&
          stampCat !== "inspo" &&
          s.category !== stampCat
        ) {
          return false;
        }
        if (
          q &&
          !s.label.toLowerCase().includes(q) &&
          !s.category.includes(q) &&
          !s.id.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      }),
    [stampCat, q]
  );

  const filteredTemplates = useMemo(
    () =>
      STYLE_PRESETS.filter((p) => {
        if (templateCat !== "all" && p.category !== templateCat) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !p.shortNote.toLowerCase().includes(q) &&
          !p.config.fontFamily.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      }),
    [templateCat, q]
  );

  if (!open) return null;

  const hasCardBase = isCardSubstrate(config.substrate);
  const stamps = config.stamps ?? [];
  const totalLayers =
    stamps.length +
    (config.text.trim().length > 0 ? 1 : 0) +
    (hasCardBase ? 1 : 0);

  return (
    <aside
      aria-label="Component stencil drawer"
      className="anim-pop-up sm:anim-fade fixed inset-x-2 bottom-2 top-auto h-[48dvh] max-h-[420px] z-40 flex flex-col overflow-hidden rounded-[16px] spray-drawer sm:inset-x-auto sm:left-4 sm:top-[120px] xl:top-[72px] sm:bottom-4 sm:h-auto sm:max-h-none sm:w-[282px] sm:z-30 sm:rounded-[14px]"
    >
      {/* Mobile sheet grab handle */}
      <div className="sm:hidden flex justify-center pt-2 pb-0.5">
        <span className="h-1 w-9 rounded-full bg-white/20" />
      </div>
      {/* Header + Quick Add Text + Search */}
      <div className="border-b border-hairline-dark px-3 pt-3 pb-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-wall">
              Components
            </span>
            <span className="font-mono text-[10px] text-ash-dark">
              {RAW_SHAPES_CATALOG.length +
                TEXT_STARTER_PRESETS.length +
                STICKER_LIBRARY.length +
                STYLE_PRESETS.length +
                uploads.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onAddTextStamp}
              title="Drop a fresh free text block"
              className="press-btn inline-flex h-6 items-center gap-1 rounded-[6px] border border-hairline-dark bg-spray px-2 font-mono text-[10px] text-wall hover:border-pink-vivid hover:text-pink-vivid"
            >
              <GuidanceIcon name="more-add-plus" size={10} />
              <span>Text</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Collapse component drawer"
              className="press-btn flex h-6 w-6 items-center justify-center rounded-[6px] text-ash-dark hover:bg-spray-hover hover:text-wall"
            >
              <GuidanceIcon name="remove-x-cross" size={13} />
            </button>
          </div>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shapes, text, stickers..."
          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/45 focus:border-pink-vivid focus:outline-none"
        />

        {/* 6 Draw.io Stencil Tabs (2x3 crisp grid) */}
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: "shapes", label: "Shapes" },
              { id: "text", label: "Text" },
              { id: "stickers", label: "Stickers" },
              { id: "uploads", label: uploads.length > 0 ? `Art (${uploads.length})` : "Uploads" },
              { id: "templates", label: "Styles" },
              { id: "layers", label: totalLayers > 0 ? `Layers (${totalLayers})` : "Layers" },
            ] as { id: LibraryTab; label: string }[]
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`press-btn rounded-[6px] py-1.5 text-[10px] font-medium truncate px-1 ${
                  active
                    ? "bg-pink-228 text-white"
                    : "bg-spray text-ash-dark hover:text-wall"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pure Scrollable Stencil Body */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {/* RAW SHAPES & BLANK BACKGROUNDS TAB */}
        {tab === "shapes" ? (
          <>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: "all", label: `All (${RAW_SHAPES_CATALOG.length})` },
                  { id: "blanks", label: "Blanks" },
                  { id: "shapes", label: "Shapes" },
                  { id: "strips", label: "Strips" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setShapeGroup(g.id)}
                  className={`press-btn shrink-0 rounded-[5px] px-2 py-1 text-[10px] font-medium ${
                    shapeGroup === g.id
                      ? "bg-white/15 text-wall"
                      : "text-ash-dark hover:text-wall"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <p className="font-mono text-[10px] text-ash-dark/70">
              Click or drag raw blanks, shapes, and frames onto the board. Stack
              as many as you want.
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              {filteredShapes.map((def) => (
                <button
                  key={def.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-slap228-stamp",
                      JSON.stringify({ type: "shape", shapeType: def.type })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onAddShape(def)}
                  title={`Add ${def.label}`}
                  className="press-btn group flex flex-col items-center justify-center gap-1.5 rounded-[9px] border border-hairline-dark bg-spray px-2 py-2.5 hover:border-pink-vivid/70 hover:bg-spray-hover"
                >
                  <div className="flex h-10 items-center justify-center transition-transform duration-150 group-hover:scale-105">
                    <RawShapeIcon
                      type={def.type}
                      c1={def.defaultColor}
                      c2={def.defaultAccent}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[10px] text-ash-dark group-hover:text-wall">
                    {def.label}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        {/* FULL-POWER FREE TEXT BLOCKS TAB */}
        {tab === "text" ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onAddTextStamp}
              className="press-btn flex w-full items-center justify-between rounded-[9px] border border-pink-vivid/60 bg-pink-soft px-3 py-2.5 text-left hover:bg-pink-228 hover:text-white"
            >
              <div>
                <div className="text-[12px] font-semibold text-wall">
                  Add Plain Free Text
                </div>
                <div className="font-mono text-[9px] text-ash-dark">
                  Full fonts, warps, 3D, chrome, and outline
                </div>
              </div>
              <GuidanceIcon name="more-add-plus" size={14} className="text-pink-vivid" />
            </button>

            <p className="font-mono text-[10px] text-ash-dark/70">
              Or drag a raw lettering starter straight onto the board. Double-click
              any text to rewrite.
            </p>

            <div className="space-y-1.5">
              {filteredTextStarters.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-slap228-stamp",
                      JSON.stringify({ type: "text-starter", starterId: starter.id })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onAddTextStarter(starter)}
                  className="press-btn group flex w-full items-center justify-between gap-2 rounded-[9px] border border-hairline-dark bg-spray px-3 py-2 text-left hover:border-pink-vivid/70 hover:bg-spray-hover"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold text-wall">
                      {starter.label}
                    </div>
                    <div className="truncate font-mono text-[9px] text-ash-dark">
                      {starter.note}
                    </div>
                  </div>
                  <span
                    style={{
                      color: starter.patch.color || "#FFFFFF",
                      borderColor: starter.patch.forcefieldColor || starter.patch.accentColor || "#090809",
                    }}
                    className="shrink-0 rounded-[5px] border bg-black/50 px-2 py-0.5 font-mono text-[10px] font-bold tracking-tight"
                  >
                    {starter.sample}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* STICKERS TAB */}
        {tab === "stickers" ? (
          <>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setStampCat("all")}
                className={`press-btn shrink-0 rounded-[5px] px-2 py-1 text-[10px] font-medium ${
                  stampCat === "all"
                    ? "bg-white/15 text-wall"
                    : "text-ash-dark hover:text-wall"
                }`}
              >
                All ({STICKER_LIBRARY.length})
              </button>
              <button
                type="button"
                onClick={() => setStampCat("inspo")}
                className={`press-btn shrink-0 rounded-[5px] px-2 py-1 text-[10px] font-medium ${
                  stampCat === "inspo"
                    ? "bg-pink-228 text-white"
                    : "text-ash-dark hover:text-wall"
                }`}
              >
                Pack ({STICKER_LIBRARY.filter((s) => s.source === "inspo").length})
              </button>
              {STAMP_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setStampCat(c.id)}
                  className={`press-btn shrink-0 rounded-[5px] px-2 py-1 text-[10px] font-medium ${
                    stampCat === c.id
                      ? "bg-white/15 text-wall"
                      : "text-ash-dark hover:text-wall"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <p className="font-mono text-[10px] text-ash-dark/70">
              Click or drag onto the board. Every cutout and vector can be
              recolored per part on the right.
            </p>

            <div className="grid grid-cols-3 gap-1.5">
              {filteredStickers.map((def) => (
                <button
                  key={def.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      "application/x-slap228-stamp",
                      JSON.stringify({ type: "builtin", id: def.id })
                    );
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => onAddBuiltInStamp(def)}
                  title={`Add ${def.label}`}
                  className="press-btn group flex flex-col items-center gap-1 rounded-[9px] border border-hairline-dark bg-spray p-2 hover:border-pink-vivid/70 hover:bg-spray-hover"
                >
                  {def.spriteIndex !== undefined ? (
                    <span
                      role="img"
                      aria-label={def.label}
                      style={{
                        backgroundImage: `url(${INSPO_SPRITE_URL})`,
                        backgroundSize: `${INSPO_SPRITE_COLS * 48}px ${INSPO_SPRITE_ROWS * 48}px`,
                        backgroundPosition: `-${(def.spriteIndex % INSPO_SPRITE_COLS) * 48}px -${Math.floor(def.spriteIndex / INSPO_SPRITE_COLS) * 48}px`,
                        backgroundRepeat: "no-repeat",
                      }}
                      className="anim-fade block h-12 w-12 transition-transform duration-150 group-hover:scale-110"
                    />
                  ) : def.imageSrc || thumbs[def.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={def.imageSrc ?? thumbs[def.id]}
                      alt={def.label}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      className="anim-fade h-12 w-12 object-contain transition-transform duration-150 group-hover:scale-110"
                    />
                  ) : (
                    <span className="h-12 w-12 rounded-[7px] bg-white/[0.06] animate-pulse" />
                  )}
                  <span className="w-full truncate text-center text-[10px] text-ash-dark group-hover:text-wall">
                    {def.label}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}

        {/* UPLOADS TAB */}
        {tab === "uploads" ? (
          <div className="space-y-3">
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/png,image/webp,image/svg+xml,image/jpeg"
              multiple
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadFiles(e.target.files);
                }
                e.target.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="press-btn flex w-full flex-col items-center gap-1.5 rounded-[10px] border border-dashed border-hairline-dark bg-spray/70 px-3 py-5 text-center hover:border-pink-vivid hover:bg-spray"
            >
              <GuidanceIcon name="up-arrow" size={18} className="text-pink-vivid" />
              <span className="text-[12px] font-medium text-wall">
                Bring your own art
              </span>
              <span className="font-mono text-[10px] text-ash-dark">
                PNG, WebP, or SVG. Stays local in your browser.
              </span>
            </button>

            {uploads.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {uploads.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/x-slap228-stamp",
                        JSON.stringify({ type: "upload", id: item.id })
                      );
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    className="group relative flex flex-col items-center gap-1 rounded-[9px] border border-hairline-dark bg-spray p-2 hover:border-pink-vivid/70"
                  >
                    <button
                      type="button"
                      onClick={() => onAddUploadedStamp(item)}
                      className="flex w-full flex-col items-center gap-1"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.src}
                        alt={item.label}
                        draggable={false}
                        className="h-14 w-full object-contain"
                      />
                      <span className="w-full truncate text-center font-mono text-[10px] text-ash-dark group-hover:text-wall">
                        {item.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveUpload(item.id)}
                      aria-label={`Remove ${item.label}`}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-spray-stage/90 text-ash-dark opacity-0 group-hover:opacity-100 hover:text-wall"
                    >
                      <GuidanceIcon name="remove-x-cross" size={10} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center font-mono text-[10px] text-ash-dark/65">
                Drop characters, bootleg logos, or transparent PNGs here. Saved
                to your own IndexedDB so they stay ready next time.
              </p>
            )}
          </div>
        ) : null}

        {/* STARTER STYLES TAB */}
        {tab === "templates" ? (
          <>
            <button
              type="button"
              onClick={onResetBlank}
              className="press-btn flex w-full items-center justify-between rounded-[9px] border border-dashed border-hairline-dark bg-spray/70 px-3 py-2 text-left hover:border-pink-vivid hover:bg-spray"
            >
              <div>
                <div className="text-[12px] font-medium text-wall">
                  Blank Canvas
                </div>
                <div className="font-mono text-[9px] text-ash-dark">
                  Wipe the board and build from raw parts
                </div>
              </div>
              <GuidanceIcon name="more-add-plus" size={13} className="text-pink-vivid" />
            </button>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {CATEGORY_META.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTemplateCat(cat.id)}
                  className={`press-btn shrink-0 rounded-[5px] px-2 py-1 text-[10px] font-medium ${
                    templateCat === cat.id
                      ? "bg-white/15 text-wall"
                      : "text-ash-dark hover:text-wall"
                  }`}
                >
                  {cat.id === "all"
                    ? `All (${STYLE_PRESETS.length})`
                    : cat.label.split(" ")[0]}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {filteredTemplates.map((preset) => {
                const active = config.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyTemplate(preset)}
                    className={`press-btn flex w-full items-center justify-between gap-2 rounded-[9px] border px-2.5 py-2 text-left ${
                      active
                        ? "border-pink-vivid bg-pink-soft text-wall"
                        : "border-hairline-dark bg-spray text-wall hover:border-white/25 hover:bg-spray-hover"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium">
                        {preset.name}
                      </div>
                      <div className="truncate font-mono text-[9px] text-ash-dark">
                        {preset.config.fontFamily} / {preset.config.substrate}
                      </div>
                    </div>
                    <span
                      style={{
                        backgroundColor: preset.config.fillColor,
                        borderColor: preset.config.outlineColor,
                      }}
                      className="h-5 w-5 shrink-0 rounded-full border-2"
                    />
                  </button>
                );
              })}
            </div>
          </>
        ) : null}

        {/* LAYERS TAB (Everything Unlocked, Hideable, Lockable, Deletable) */}
        {tab === "layers" ? (
          <div className="space-y-1.5">
            {hasCardBase ? (
              <div
                onClick={() => onSelectLayer(BASE_TEMPLATE_LAYER_ID)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-[8px] border px-2.5 py-2 ${
                  selectedLayerId === BASE_TEMPLATE_LAYER_ID
                    ? "border-pink-vivid bg-pink-soft text-wall"
                    : "border-hairline-dark bg-spray/80 text-wall hover:bg-spray-hover"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: config.labelAccentColor }}
                    className="h-3.5 w-3.5 shrink-0 rounded-[4px] border border-white/25"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-medium text-wall">
                      Base Card ({config.substrate})
                    </div>
                    <div className="font-mono text-[9px] text-ash-dark">
                      Click to restyle or trash
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBaseTemplate();
                  }}
                  aria-label="Delete base background"
                  className="press-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] text-ash-dark hover:bg-white/10 hover:text-rose-400"
                >
                  <GuidanceIcon name="bin" size={12} />
                </button>
              </div>
            ) : null}

            {config.text.trim().length > 0 ? (
              <div
                onClick={() => onSelectLayer(MAIN_TEXT_LAYER_ID)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-[8px] border px-2.5 py-2 ${
                  selectedLayerId === MAIN_TEXT_LAYER_ID
                    ? "border-pink-vivid bg-pink-soft text-wall"
                    : "border-hairline-dark bg-spray/80 text-wall hover:bg-spray-hover"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GuidanceIcon
                    name="pen"
                    size={13}
                    className="text-pink-vivid shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-medium text-wall">
                      {config.text.replace(/\n/g, " ")}
                    </div>
                    <div className="font-mono text-[9px] text-ash-dark">
                      Main text layer
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteMainText();
                  }}
                  aria-label="Delete main text"
                  className="press-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] text-ash-dark hover:bg-white/10 hover:text-rose-400"
                >
                  <GuidanceIcon name="bin" size={12} />
                </button>
              </div>
            ) : null}

            {totalLayers === 0 ? (
              <p className="py-6 text-center font-mono text-[10px] text-ash-dark/70">
                Empty board. Drop a shape, throw down text, grab a marker, or
                slap a sticker on it.
              </p>
            ) : (
              stamps.map((stamp, idx) => {
                const active =
                  selectedLayerId === stamp.id ||
                  selectedLayerIds.includes(stamp.id);
                const isDropTarget =
                  dropTargetLayerId === stamp.id && dragLayerId !== stamp.id;
                const kindTag =
                  stamp.kind === "shape"
                    ? "Shape"
                    : stamp.kind === "text"
                      ? "Text"
                      : stamp.kind === "stroke"
                        ? stamp.brush ?? "Stroke"
                        : "Sticker";
                return (
                  <div
                    key={stamp.id}
                    draggable
                    onDragStart={(e) => {
                      setDragLayerId(stamp.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", stamp.id);
                    }}
                    onDragOver={(e) => {
                      if (!dragLayerId || dragLayerId === stamp.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dropTargetLayerId !== stamp.id) {
                        setDropTargetLayerId(stamp.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dropTargetLayerId === stamp.id) {
                        setDropTargetLayerId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragLayerId && dragLayerId !== stamp.id) {
                        onReorderStamp?.(dragLayerId, stamp.id);
                      }
                      setDragLayerId(null);
                      setDropTargetLayerId(null);
                    }}
                    onDragEnd={() => {
                      setDragLayerId(null);
                      setDropTargetLayerId(null);
                    }}
                    onClick={(e) => onSelectLayer(stamp.id, e.shiftKey)}
                    title="Drag row to reorder. Shift+click to multi-select."
                    className={`flex cursor-grab active:cursor-grabbing items-center justify-between gap-1 rounded-[8px] border px-2 py-1.5 ${
                      isDropTarget
                        ? "border-pink-vivid ring-1 ring-pink-vivid bg-pink-soft/60 text-wall"
                        : active
                          ? "border-pink-vivid bg-pink-soft text-wall"
                          : "border-hairline-dark bg-spray text-wall hover:bg-spray-hover"
                    } ${stamp.hidden ? "opacity-45" : ""}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium">
                        {stamp.kind === "text"
                          ? stamp.text || stamp.label
                          : stamp.label}
                      </div>
                      <div className="font-mono text-[9px] uppercase text-ash-dark">
                        {kindTag} · {stamp.layer === "front" ? "Top" : "Back"}
                        {stamp.locked ? " · Locked" : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateStamp(stamp.id, { hidden: !stamp.hidden });
                        }}
                        title={stamp.hidden ? "Show layer" : "Hide layer"}
                        aria-label={stamp.hidden ? "Show layer" : "Hide layer"}
                        className={`press-btn flex h-6 w-5 items-center justify-center rounded-[4px] hover:bg-white/10 ${
                          stamp.hidden ? "text-pink-vivid" : "text-ash-dark hover:text-wall"
                        }`}
                      >
                        <GuidanceIcon name="eye" size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateStamp(stamp.id);
                        }}
                        title="Duplicate"
                        aria-label="Duplicate layer"
                        className="press-btn flex h-6 w-5 items-center justify-center rounded-[4px] text-ash-dark hover:bg-white/10 hover:text-wall"
                      >
                        <GuidanceIcon name="more-add-plus" size={10} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === stamps.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveStampOrder(stamp.id, "up");
                        }}
                        aria-label="Move layer forward"
                        className="press-btn flex h-6 w-5 items-center justify-center rounded-[4px] text-ash-dark hover:bg-white/10 hover:text-wall disabled:opacity-25"
                      >
                        <GuidanceIcon name="up-arrow" size={10} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveStampOrder(stamp.id, "down");
                        }}
                        aria-label="Move layer backward"
                        className="press-btn flex h-6 w-5 items-center justify-center rounded-[4px] text-ash-dark hover:bg-white/10 hover:text-wall disabled:opacity-25"
                      >
                        <GuidanceIcon name="down-arrow" size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteStamp(stamp.id);
                        }}
                        aria-label={`Delete ${stamp.label}`}
                        className="press-btn flex h-6 w-5 items-center justify-center rounded-[4px] text-ash-dark hover:bg-white/10 hover:text-rose-400"
                      >
                        <GuidanceIcon name="bin" size={11} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </aside>
  );
});
