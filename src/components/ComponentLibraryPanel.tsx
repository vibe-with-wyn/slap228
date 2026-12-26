"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type {
  StampCategory,
  StickerConfig,
  StickerStamp,
  StyleCategory,
  StylePreset,
} from "@/presets/types";
import { CATEGORY_META, STYLE_PRESETS } from "@/presets/catalog";
import { CURATED_FONTS, FONT_CATEGORIES, type FontCategory } from "@/presets/fonts";
import { loadStickerFont } from "@/lib/fontLoader";
import {
  INSPO_SPRITE_COLS,
  INSPO_SPRITE_ROWS,
  INSPO_SPRITE_URL,
  STAMP_CATEGORIES,
  STICKER_LIBRARY,
  getBuiltInStickerThumb,
  getStampImageSrc,
  getVectorColorParts,
  preloadUploadedStampImage,
  type BuiltInStickerDef,
} from "@/engine/stickerLibrary";
import {
  extractImageColorPalette,
  hasActiveColorMap,
  type ExtractedPalette,
} from "@/engine/colorRemap";
import { isCardSubstrate } from "@/engine/substrates";
import { BASE_TEMPLATE_LAYER_ID, MAIN_TEXT_LAYER_ID } from "./StudioCanvas";
import { CustomColorPicker } from "./CustomColorPicker";
import { DetailColorStrip, type DetailColorSlot } from "./DetailColorStrip";
import { GuidanceIcon } from "./GuidanceIcon";

export interface UploadedComponentItem {
  id: string;
  label: string;
  src: string;
}

type LibraryTab = "stickers" | "templates" | "uploads" | "layers";

interface ComponentLibraryPanelProps {
  open: boolean;
  onClose: () => void;
  config: StickerConfig;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onAddBuiltInStamp: (def: BuiltInStickerDef) => void;
  onAddTextStamp: () => void;
  onAddUploadedStamp: (item: UploadedComponentItem) => void;
  onUpdateStamp: (id: string, patch: Partial<StickerStamp>) => void;
  onMoveStampOrder: (id: string, dir: "up" | "down") => void;
  onDuplicateStamp: (id: string) => void;
  onDeleteStamp: (id: string) => void;
  onUpdateMainText: (patch: Partial<StickerConfig>) => void;
  onOpenFinishPanel?: () => void;
  onApplyTemplate: (preset: StylePreset) => void;
  onResetBlank: () => void;
  uploads: UploadedComponentItem[];
  onUploadFiles: (files: FileList) => void;
  onRemoveUpload: (id: string) => void;
}

const STAMP_SWATCHES = [
  "#F5F5F5",
  "#090809",
  "#FD2AB0",
  "#FFD600",
  "#65FF00",
  "#38BDF8",
  "#EF4444",
];

function MiniSwatchRow({
  label,
  value,
  onChange,
  ariaPrefix,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  ariaPrefix: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-mono text-[9px] text-ash-dark shrink-0">{label}</span>
      <div className="flex items-center gap-1">
        {STAMP_SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`Set ${ariaPrefix} to ${hex}`}
            onClick={() => onChange(hex)}
            style={{ backgroundColor: hex }}
            className={`h-4 w-4 rounded-full border press-btn ${
              value.toLowerCase() === hex.toLowerCase()
                ? "border-pink-vivid ring-1 ring-pink-vivid"
                : "border-white/20"
            }`}
          />
        ))}
        <CustomColorPicker
          value={value}
          onChange={onChange}
          ariaLabel={`Custom ${ariaPrefix}`}
          size="sm"
          align="right"
        />
      </div>
    </div>
  );
}

const QUICK_TEXT_FONTS = CURATED_FONTS;

export const ComponentLibraryPanel = memo(function ComponentLibraryPanel({
  open,
  onClose,
  config,
  selectedLayerId,
  onSelectLayer,
  onAddBuiltInStamp,
  onAddTextStamp,
  onAddUploadedStamp,
  onUpdateStamp,
  onMoveStampOrder,
  onDuplicateStamp,
  onDeleteStamp,
  onUpdateMainText,
  onOpenFinishPanel,
  onApplyTemplate,
  onResetBlank,
  uploads,
  onUploadFiles,
  onRemoveUpload,
}: ComponentLibraryPanelProps) {
  const [tab, setTab] = useState<LibraryTab>("stickers");
  const [search, setSearch] = useState("");
  const [stampCat, setStampCat] = useState<StampCategory | "all" | "inspo">("all");
  const [templateCat, setTemplateCat] = useState<StyleCategory | "all">("all");
  const [stampFontCat, setStampFontCat] = useState<FontCategory>("graffiti");
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [extractedPalettes, setExtractedPalettes] = useState<
    Record<string, ExtractedPalette>
  >({});

  const selectedStampForPalette = useMemo(
    () => (config.stamps ?? []).find((s) => s.id === selectedLayerId) ?? null,
    [config.stamps, selectedLayerId]
  );
  const selectedImageSrcForPalette =
    selectedStampForPalette && selectedStampForPalette.kind !== "text"
      ? getStampImageSrc(selectedStampForPalette)
      : undefined;

  // Lazily extract dominant artwork colors (beanie, hair, skin, etc.) for any selected image sticker
  useEffect(() => {
    if (!open || !selectedImageSrcForPalette) return;
    if (extractedPalettes[selectedImageSrcForPalette]) return;
    let cancelled = false;
    void preloadUploadedStampImage(selectedImageSrcForPalette)
      .then((img) => {
        if (cancelled) return;
        const pal = extractImageColorPalette(img, selectedImageSrcForPalette);
        setExtractedPalettes((prev) =>
          prev[selectedImageSrcForPalette]
            ? prev
            : { ...prev, [selectedImageSrcForPalette]: pal }
        );
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [open, selectedImageSrcForPalette, extractedPalettes]);

  // Generate vector thumbnails progressively (4 per frame) while image stickers use native lazy <img>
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

  const isTemplateMode = config.presetId !== "blank";
  const hasCardBase = isCardSubstrate(config.substrate);
  const stamps = config.stamps ?? [];
  const selectedStamp = stamps.find((s) => s.id === selectedLayerId) ?? null;
  const mainTextSelected =
    selectedLayerId === MAIN_TEXT_LAYER_ID && config.text.trim().length > 0;
  const baseTemplateSelected =
    selectedLayerId === BASE_TEMPLATE_LAYER_ID && hasCardBase;

  return (
    <aside
      aria-label="Component library"
      className="anim-fade fixed top-[120px] xl:top-[72px] left-3 sm:left-4 bottom-22 z-30 flex w-[286px] sm:w-[298px] flex-col overflow-hidden rounded-[14px] spray-dock"
    >
      {/* Header + Quick Add Text + Search */}
      <div className="border-b border-hairline-dark px-3.5 pt-3 pb-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-wall">
              Components
            </span>
            <span className="font-mono text-[10px] text-ash-dark">
              {STICKER_LIBRARY.length + STYLE_PRESETS.length + uploads.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onAddTextStamp}
              title="Add free text layer"
              className="press-btn inline-flex h-6 items-center gap-1 rounded-[6px] border border-hairline-dark bg-spray px-2 font-mono text-[10px] text-wall hover:border-pink-vivid hover:text-pink-vivid"
            >
              <GuidanceIcon name="more-add-plus" size={10} />
              <span>Text</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close component panel"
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
          placeholder="Dig through stickers & styles..."
          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall placeholder:text-ash-dark/45 focus:border-pink-vivid focus:outline-none"
        />

        {/* 4 Draw.io Workbench Tabs */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: "stickers", label: "Stickers" },
              { id: "templates", label: "Styles" },
              { id: "uploads", label: "Uploads" },
              {
                id: "layers",
                label: stamps.length > 0 ? `Layers (${stamps.length})` : "Layers",
              },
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

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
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
              Click or drag onto the board. Scroll zooms, dragging the background
              pans.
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

        {/* TEMPLATES / STYLES TAB */}
        {tab === "templates" ? (
          <>
            {!isTemplateMode ? (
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
                    Nuke the board and start from zero
                  </div>
                </div>
                <GuidanceIcon name="more-add-plus" size={13} className="text-pink-vivid" />
              </button>
            ) : null}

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
                PNG, WebP, or SVG. Never leaves your browser.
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
                Drop characters, bootleg logos, or transparent PNGs here. We
                don&apos;t upload them anywhere because we don&apos;t care to host
                your files.
              </p>
            )}
          </div>
        ) : null}

        {/* LAYERS TAB (Everything Freely Editable) */}
        {tab === "layers" ? (
          <div className="space-y-2">
            {hasCardBase ? (
              <div
                onClick={() => onSelectLayer(BASE_TEMPLATE_LAYER_ID)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-[8px] border px-2.5 py-2 ${
                  baseTemplateSelected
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
                      Template Background
                    </div>
                    <div className="font-mono text-[9px] text-ash-dark">
                      Move, scale, rotate, recolor
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-[4px] border border-hairline-dark bg-spray px-1.5 py-0.5 font-mono text-[9px] text-ash-dark">
                  Base
                </span>
              </div>
            ) : null}

            {config.text.trim().length > 0 ? (
              <div
                onClick={() => onSelectLayer(MAIN_TEXT_LAYER_ID)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-[8px] border px-2.5 py-2 ${
                  mainTextSelected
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
                      {isTemplateMode
                        ? "Template text (locked base, dbl-click)"
                        : "Main text (drag anywhere)"}
                    </div>
                  </div>
                </div>
                {isTemplateMode ? (
                  <span className="shrink-0 rounded-[4px] border border-hairline-dark bg-spray px-1.5 py-0.5 font-mono text-[9px] text-ash-dark">
                    Base
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateMainText({ text: "", textX: 0, textY: 0, textScale: 1 });
                      if (mainTextSelected) onSelectLayer(null);
                    }}
                    aria-label="Clear main text"
                    className="press-btn flex h-6 w-6 items-center justify-center rounded-[5px] text-ash-dark hover:bg-white/10 hover:text-wall"
                  >
                    <GuidanceIcon name="bin" size={12} />
                  </button>
                )}
              </div>
            ) : null}

            {stamps.length === 0 && config.text.trim().length === 0 ? (
              <p className="py-6 text-center font-mono text-[10px] text-ash-dark/70">
                Dead empty. Drop a sticker, upload art, or add text so this board
                earns its keep.
              </p>
            ) : (
              stamps.map((stamp, idx) => {
                const active = selectedLayerId === stamp.id;
                return (
                  <div
                    key={stamp.id}
                    onClick={() => onSelectLayer(stamp.id)}
                    className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-[8px] border px-2.5 py-2 ${
                      active
                        ? "border-pink-vivid bg-pink-soft text-wall"
                        : "border-hairline-dark bg-spray text-wall hover:bg-spray-hover"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium">
                        {stamp.kind === "text"
                          ? stamp.text || stamp.label
                          : stamp.label}
                      </div>
                      <div className="font-mono text-[9px] uppercase text-ash-dark">
                        {stamp.layer === "front" ? "Over text" : "Behind text"}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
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
                        className="press-btn flex h-6 w-6 items-center justify-center rounded-[5px] text-ash-dark hover:bg-white/10 hover:text-wall"
                      >
                        <GuidanceIcon name="bin" size={12} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>

      {/* Template Background Inspector Footer (Move, Resize, Rotate, Full Colors, Border, Roundness) */}
      {baseTemplateSelected ? (() => {
        const sub = config.substrate;
        const hasSecondary =
          sub === "eggshell" ||
          sub === "label228" ||
          sub === "daisy-ring" ||
          sub === "cloud-puff" ||
          sub === "corp-oval";
        const secondaryLabel =
          sub === "daisy-ring"
            ? "Petals"
            : sub === "cloud-puff"
              ? "Puffs"
              : sub === "corp-oval"
                ? "Rim"
                : "Paper";
        const defaultSecondary =
          sub === "daisy-ring"
            ? "#FCF7DE"
            : sub === "cloud-puff"
              ? "#E5E7EB"
              : sub === "corp-oval"
                ? "#F9FAFB"
                : "#FAF8F3";

        const hasInk = sub !== "vinyl-square";
        const inkLabel =
          sub === "daisy-ring"
            ? "Center"
            : sub === "street-plate"
              ? "Frame"
              : sub === "corp-oval" || sub === "cloud-puff"
                ? "Line Ink"
                : "Label Ink";
        const defaultInk =
          sub === "daisy-ring"
            ? "#FBC638"
            : sub === "eggshell" || sub === "label228"
              ? "#FAF8F3"
              : sub === "crate-stack"
                ? config.fillColor || "#FACC15"
                : sub === "hot-strip"
                  ? "#F5F5F5"
                  : "#141413";

        const hasRadius =
          sub === "eggshell" ||
          sub === "label228" ||
          sub === "crate-stack" ||
          sub === "hot-strip" ||
          sub === "street-plate" ||
          sub === "vinyl-square";

        return (
          <div className="max-h-[46vh] overflow-y-auto border-t border-hairline-dark bg-spray-stage/95 px-3 py-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold text-wall">
                Template Background
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMainText({
                      bgX: 0,
                      bgY: 0,
                      bgScale: 1,
                      bgRotation: 0,
                      bgOpacity: 1,
                      labelSecondaryColor: undefined,
                      labelInkColor: undefined,
                      labelBorderColor: undefined,
                      labelBorderWidth: 0,
                      labelRadius: undefined,
                    })
                  }
                  className="press-btn rounded-[5px] bg-spray px-2 py-1 font-mono text-[9px] text-wall hover:bg-spray-hover"
                >
                  Reset
                </button>
                {onOpenFinishPanel ? (
                  <button
                    type="button"
                    onClick={onOpenFinishPanel}
                    className="press-btn rounded-[5px] bg-pink-228 px-2 py-1 font-mono text-[9px] text-white hover:bg-pink-vivid"
                  >
                    Finish
                  </button>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Size</span>
                  <span className="text-wall">
                    {Math.round((config.bgScale ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={0.3}
                  max={2.0}
                  step={0.05}
                  value={config.bgScale ?? 1}
                  onChange={(e) =>
                    onUpdateMainText({ bgScale: parseFloat(e.target.value) })
                  }
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Angle</span>
                  <span className="text-wall">{config.bgRotation ?? 0}deg</span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={-45}
                  max={45}
                  step={1}
                  value={config.bgRotation ?? 0}
                  onChange={(e) =>
                    onUpdateMainText({ bgRotation: parseInt(e.target.value, 10) })
                  }
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Opacity</span>
                  <span className="text-wall">
                    {Math.round((config.bgOpacity ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={config.bgOpacity ?? 1}
                  onChange={(e) =>
                    onUpdateMainText({ bgOpacity: parseFloat(e.target.value) })
                  }
                />
              </label>
            </div>

            <div className="space-y-1.5 border-t border-hairline-dark/70 pt-2">
              <MiniSwatchRow
                label="Base"
                value={config.labelAccentColor}
                onChange={(hex) => onUpdateMainText({ labelAccentColor: hex })}
                ariaPrefix="background color"
              />
              {hasSecondary ? (
                <MiniSwatchRow
                  label={secondaryLabel}
                  value={config.labelSecondaryColor ?? defaultSecondary}
                  onChange={(hex) =>
                    onUpdateMainText({ labelSecondaryColor: hex })
                  }
                  ariaPrefix={secondaryLabel.toLowerCase()}
                />
              ) : null}
              {hasInk ? (
                <MiniSwatchRow
                  label={inkLabel}
                  value={config.labelInkColor ?? defaultInk}
                  onChange={(hex) => onUpdateMainText({ labelInkColor: hex })}
                  ariaPrefix={inkLabel.toLowerCase()}
                />
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-hairline-dark/70 pt-2">
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Border</span>
                  <span className="text-wall">
                    {config.labelBorderWidth ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={0}
                  max={24}
                  step={1}
                  value={config.labelBorderWidth ?? 0}
                  onChange={(e) =>
                    onUpdateMainText({
                      labelBorderWidth: parseInt(e.target.value, 10),
                      labelBorderColor: config.labelBorderColor || "#FFFFFF",
                    })
                  }
                />
              </label>
              {hasRadius ? (
                <label className="space-y-1">
                  <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                    <span>Corners</span>
                    <span className="text-wall">
                      {config.labelRadius ?? 12}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="pink-range"
                    min={0}
                    max={100}
                    step={2}
                    value={config.labelRadius ?? 12}
                    onChange={(e) =>
                      onUpdateMainText({
                        labelRadius: parseInt(e.target.value, 10),
                      })
                    }
                  />
                </label>
              ) : null}
            </div>

            {(config.labelBorderWidth ?? 0) > 0 ? (
              <MiniSwatchRow
                label="Border"
                value={config.labelBorderColor ?? "#FFFFFF"}
                onChange={(hex) => onUpdateMainText({ labelBorderColor: hex })}
                ariaPrefix="template border color"
              />
            ) : null}
          </div>
        );
      })() : null}

      {/* Main Text Free-Edit Inspector Footer */}
      {mainTextSelected ? (
        <div className="max-h-[44vh] overflow-y-auto border-t border-hairline-dark bg-spray-stage/95 px-3 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-semibold text-wall">
              Main Text Layer
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateMainText({
                    textX: 0,
                    textY: 0,
                    textScale: 1,
                    rotation: 0,
                    textOpacity: 1,
                  })
                }
                className="press-btn rounded-[5px] bg-spray px-2 py-1 font-mono text-[9px] text-wall hover:bg-spray-hover"
              >
                Center
              </button>
              {!isTemplateMode ? (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMainText({ text: "", textX: 0, textY: 0, textScale: 1 });
                    onSelectLayer(null);
                  }}
                  title="Remove main text"
                  className="press-btn flex h-6 w-6 items-center justify-center rounded-[5px] bg-spray text-ash-dark hover:text-pink-vivid"
                >
                  <GuidanceIcon name="bin" size={11} />
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                <span>Size</span>
                <span className="text-wall">
                  {Math.round((config.textScale ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                className="pink-range"
                min={0.3}
                max={1.9}
                step={0.05}
                value={config.textScale ?? 1}
                onChange={(e) =>
                  onUpdateMainText({ textScale: parseFloat(e.target.value) })
                }
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                <span>Angle</span>
                <span className="text-wall">{config.rotation}deg</span>
              </div>
              <input
                type="range"
                className="pink-range"
                min={-45}
                max={45}
                step={1}
                value={config.rotation}
                onChange={(e) =>
                  onUpdateMainText({ rotation: parseInt(e.target.value, 10) })
                }
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                <span>Opacity</span>
                <span className="text-wall">
                  {Math.round((config.textOpacity ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                className="pink-range"
                min={0.15}
                max={1}
                step={0.05}
                value={config.textOpacity ?? 1}
                onChange={(e) =>
                  onUpdateMainText({ textOpacity: parseFloat(e.target.value) })
                }
              />
            </label>
          </div>

          <div className="space-y-1.5 border-t border-hairline-dark/70 pt-2">
            <MiniSwatchRow
              label="Fill"
              value={config.fillColor}
              onChange={(hex) => onUpdateMainText({ fillColor: hex })}
              ariaPrefix="main text fill"
            />
            {config.material !== "solid" ? (
              <MiniSwatchRow
                label="Fill 2"
                value={config.fillColor2}
                onChange={(hex) => onUpdateMainText({ fillColor2: hex })}
                ariaPrefix="main text gradient"
              />
            ) : null}
            <MiniSwatchRow
              label="Outline"
              value={config.outlineColor}
              onChange={(hex) => onUpdateMainText({ outlineColor: hex })}
              ariaPrefix="main text outline"
            />
            {config.extrudeDepth > 0 ? (
              <MiniSwatchRow
                label="3D Ink"
                value={config.extrudeColor}
                onChange={(hex) => onUpdateMainText({ extrudeColor: hex })}
                ariaPrefix="main text shadow"
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Selected Sticker / Text Stamp Inspector Footer (Per-Detail Colors, Hue, Tint, Border & Shadow FX) */}
      {selectedStamp ? (() => {
        const stampImgSrc =
          selectedStamp.kind !== "text"
            ? getStampImageSrc(selectedStamp)
            : undefined;
        const isImageStamp =
          selectedStamp.kind !== "text" &&
          (selectedStamp.kind === "upload" || Boolean(stampImgSrc));
        const hasFxChanges =
          Boolean(selectedStamp.hue) ||
          (selectedStamp.saturation ?? 100) !== 100 ||
          (selectedStamp.brightness ?? 100) !== 100 ||
          (selectedStamp.tintStrength ?? 0) > 0 ||
          (selectedStamp.borderWidth ?? 0) > 0 ||
          Boolean(selectedStamp.shadow);

        const imagePalette = stampImgSrc
          ? extractedPalettes[stampImgSrc]
          : undefined;

        const imageColorSlots: DetailColorSlot[] = imagePalette
          ? imagePalette.swatches.map((sw) => ({
              key: sw.hex,
              label: sw.label,
              originalHex: sw.hex,
              currentHex: selectedStamp.colorMap?.[sw.hex] || sw.hex,
            }))
          : [];

        const vectorDef =
          !isImageStamp && selectedStamp.kind !== "text"
            ? STICKER_LIBRARY.find((d) => d.id === selectedStamp.kind)
            : undefined;
        const vectorParts =
          !isImageStamp && selectedStamp.kind !== "text"
            ? getVectorColorParts(
                selectedStamp.kind,
                vectorDef?.defaultColor ?? selectedStamp.color,
                vectorDef?.defaultAccent ?? selectedStamp.accentColor
              )
            : [];
        const vectorColorSlots: DetailColorSlot[] = vectorParts.map((part) => ({
          key: part.key,
          label: part.label,
          originalHex: part.defaultColor,
          currentHex:
            part.key === "primary"
              ? selectedStamp.partColors?.primary || selectedStamp.color
              : part.key === "accent"
                ? selectedStamp.partColors?.accent || selectedStamp.accentColor
                : selectedStamp.partColors?.[part.key] || part.defaultColor,
        }));

        return (
          <div className="max-h-[48vh] overflow-y-auto border-t border-hairline-dark bg-spray-stage/95 px-3 py-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold text-wall">
                {selectedStamp.kind === "text"
                  ? "Text Layer"
                  : selectedStamp.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      layer: selectedStamp.layer === "front" ? "back" : "front",
                    })
                  }
                  className="press-btn rounded-[5px] bg-spray px-1.5 py-1 font-mono text-[9px] text-wall hover:bg-spray-hover"
                >
                  {selectedStamp.layer === "front" ? "Back" : "Front"}
                </button>
                <button
                  type="button"
                  title="Flip horizontal"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      flipX: !selectedStamp.flipX,
                    })
                  }
                  className={`press-btn rounded-[5px] px-1.5 py-1 font-mono text-[9px] ${
                    selectedStamp.flipX
                      ? "bg-pink-228 text-white"
                      : "bg-spray text-wall hover:bg-spray-hover"
                  }`}
                >
                  Flip H
                </button>
                <button
                  type="button"
                  title="Flip vertical"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      flipY: !selectedStamp.flipY,
                    })
                  }
                  className={`press-btn rounded-[5px] px-1.5 py-1 font-mono text-[9px] ${
                    selectedStamp.flipY
                      ? "bg-pink-228 text-white"
                      : "bg-spray text-wall hover:bg-spray-hover"
                  }`}
                >
                  Flip V
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateStamp(selectedStamp.id)}
                  title="Duplicate"
                  className="press-btn flex h-6 w-6 items-center justify-center rounded-[5px] bg-spray text-ash-dark hover:text-wall"
                >
                  <GuidanceIcon name="more-add-plus" size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteStamp(selectedStamp.id)}
                  title="Delete"
                  className="press-btn flex h-6 w-6 items-center justify-center rounded-[5px] bg-spray text-ash-dark hover:text-pink-vivid"
                >
                  <GuidanceIcon name="bin" size={11} />
                </button>
              </div>
            </div>

            {selectedStamp.kind === "text" ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  maxLength={32}
                  value={selectedStamp.text ?? ""}
                  onChange={(e) =>
                    onUpdateStamp(selectedStamp.id, {
                      text: e.target.value,
                      label: e.target.value || "Text",
                    })
                  }
                  placeholder="Write your line..."
                  className="h-7 w-full rounded-[6px] border border-hairline-dark bg-spray px-2 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                />
                <div className="snap-rail flex items-center gap-1 overflow-x-auto pb-0.5">
                  {FONT_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setStampFontCat(cat.id)}
                      className={`press-btn shrink-0 rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] ${
                        stampFontCat === cat.id
                          ? "bg-pink-soft text-pink-vivid border border-pink-vivid/40"
                          : "bg-spray/70 text-ash-dark hover:text-wall"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className="snap-rail flex items-center gap-1 overflow-x-auto pb-0.5">
                  {QUICK_TEXT_FONTS.filter((f) => f.vibe === stampFontCat).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        void loadStickerFont(f.family, f.weights[0] ?? 400);
                        onUpdateStamp(selectedStamp.id, { fontFamily: f.family });
                      }}
                      className={`press-btn shrink-0 rounded-[5px] px-2 py-0.5 text-[10px] ${
                        selectedStamp.fontFamily === f.family
                          ? "bg-pink-228 text-white"
                          : "bg-spray text-ash-dark hover:text-wall"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Size</span>
                  <span className="text-wall">
                    {Math.round(selectedStamp.scale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={0.12}
                  max={1.4}
                  step={0.02}
                  value={selectedStamp.scale}
                  onChange={(e) =>
                    onUpdateStamp(selectedStamp.id, {
                      scale: parseFloat(e.target.value),
                    })
                  }
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Angle</span>
                  <span className="text-wall">{selectedStamp.rotation}deg</span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={-180}
                  max={180}
                  step={1}
                  value={selectedStamp.rotation}
                  onChange={(e) =>
                    onUpdateStamp(selectedStamp.id, {
                      rotation: parseInt(e.target.value, 10),
                    })
                  }
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                  <span>Opacity</span>
                  <span className="text-wall">
                    {Math.round((selectedStamp.opacity ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="pink-range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={selectedStamp.opacity ?? 1}
                  onChange={(e) =>
                    onUpdateStamp(selectedStamp.id, {
                      opacity: parseFloat(e.target.value),
                    })
                  }
                />
              </label>
            </div>

            {selectedStamp.kind === "text" ? (
              <div className="space-y-1.5 border-t border-hairline-dark/70 pt-2">
                <MiniSwatchRow
                  label="Fill"
                  value={selectedStamp.color}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { color: hex })
                  }
                  ariaPrefix="sticker fill"
                />
                <MiniSwatchRow
                  label="Outline"
                  value={selectedStamp.accentColor}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { accentColor: hex })
                  }
                  ariaPrefix="sticker outline"
                />
                <label className="block space-y-1 pt-0.5">
                  <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                    <span>Stroke</span>
                    <span className="text-wall">
                      {selectedStamp.outlineWidth ?? 10}px
                    </span>
                  </div>
                  <input
                    type="range"
                    className="pink-range"
                    min={0}
                    max={22}
                    step={1}
                    value={selectedStamp.outlineWidth ?? 10}
                    onChange={(e) =>
                      onUpdateStamp(selectedStamp.id, {
                        outlineWidth: parseInt(e.target.value, 10),
                      })
                    }
                  />
                </label>
              </div>
            ) : !isImageStamp ? (
              <DetailColorStrip
                key={`vec-${selectedStamp.id}`}
                title="Part Colors"
                slots={vectorColorSlots}
                onChangeSlot={(key, nextHex) => {
                  const nextParts = {
                    ...(selectedStamp.partColors ?? {}),
                    [key]: nextHex,
                  };
                  const patch: Partial<StickerStamp> = {
                    partColors: nextParts,
                  };
                  if (key === "primary") patch.color = nextHex;
                  if (key === "accent") patch.accentColor = nextHex;
                  onUpdateStamp(selectedStamp.id, patch);
                }}
                onResetSlot={(key) => {
                  const nextParts = { ...(selectedStamp.partColors ?? {}) };
                  delete nextParts[key];
                  const def = STICKER_LIBRARY.find(
                    (d) => d.id === selectedStamp.kind
                  );
                  const patch: Partial<StickerStamp> = {
                    partColors:
                      Object.keys(nextParts).length > 0 ? nextParts : undefined,
                  };
                  if (key === "primary" && def) patch.color = def.defaultColor;
                  if (key === "accent" && def)
                    patch.accentColor = def.defaultAccent;
                  onUpdateStamp(selectedStamp.id, patch);
                }}
                onResetAll={() => {
                  const def = STICKER_LIBRARY.find(
                    (d) => d.id === selectedStamp.kind
                  );
                  onUpdateStamp(selectedStamp.id, {
                    partColors: undefined,
                    ...(def
                      ? {
                          color: def.defaultColor,
                          accentColor: def.defaultAccent,
                        }
                      : {}),
                  });
                }}
              />
            ) : (
              <>
                <DetailColorStrip
                  key={`img-${selectedStamp.id}`}
                  title="Sticker Colors"
                  slots={imageColorSlots}
                  onChangeSlot={(origHex, nextHex) => {
                    onUpdateStamp(selectedStamp.id, {
                      colorMap: {
                        ...(selectedStamp.colorMap ?? {}),
                        [origHex]: nextHex,
                      },
                    });
                  }}
                  onResetSlot={(origHex) => {
                    const nextMap = { ...(selectedStamp.colorMap ?? {}) };
                    delete nextMap[origHex];
                    onUpdateStamp(selectedStamp.id, {
                      colorMap: hasActiveColorMap(nextMap)
                        ? nextMap
                        : undefined,
                    });
                  }}
                  onResetAll={() => {
                    onUpdateStamp(selectedStamp.id, { colorMap: undefined });
                  }}
                />

                <div className="space-y-2 border-t border-hairline-dark/70 pt-2">
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                        <span>Hue</span>
                        <span className="text-wall">
                          {selectedStamp.hue ?? 0}°
                        </span>
                      </div>
                      <input
                        type="range"
                        className="pink-range"
                        min={-180}
                        max={180}
                        step={2}
                        value={selectedStamp.hue ?? 0}
                        onChange={(e) =>
                          onUpdateStamp(selectedStamp.id, {
                            hue: parseInt(e.target.value, 10),
                          })
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                        <span>Sat</span>
                        <span className="text-wall">
                          {selectedStamp.saturation ?? 100}%
                        </span>
                      </div>
                      <input
                        type="range"
                        className="pink-range"
                        min={0}
                        max={200}
                        step={5}
                        value={selectedStamp.saturation ?? 100}
                        onChange={(e) =>
                          onUpdateStamp(selectedStamp.id, {
                            saturation: parseInt(e.target.value, 10),
                          })
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                        <span>Bright</span>
                        <span className="text-wall">
                          {selectedStamp.brightness ?? 100}%
                        </span>
                      </div>
                      <input
                        type="range"
                        className="pink-range"
                        min={50}
                        max={150}
                        step={5}
                        value={selectedStamp.brightness ?? 100}
                        onChange={(e) =>
                          onUpdateStamp(selectedStamp.id, {
                            brightness: parseInt(e.target.value, 10),
                          })
                        }
                      />
                    </label>
                  </div>

                  <MiniSwatchRow
                    label="Tint"
                    value={selectedStamp.tintColor ?? "#FD2AB0"}
                    onChange={(hex) =>
                      onUpdateStamp(selectedStamp.id, {
                        tintColor: hex,
                        tintStrength:
                          (selectedStamp.tintStrength ?? 0) > 0
                            ? selectedStamp.tintStrength
                            : 55,
                      })
                    }
                    ariaPrefix="sticker tint"
                  />

                  {(selectedStamp.tintStrength ?? 0) > 0 ? (
                    <label className="block space-y-1">
                      <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                        <span>Tint mix</span>
                        <span className="text-wall">
                          {selectedStamp.tintStrength ?? 0}%
                        </span>
                      </div>
                      <input
                        type="range"
                        className="pink-range"
                        min={0}
                        max={100}
                        step={5}
                        value={selectedStamp.tintStrength ?? 0}
                        onChange={(e) =>
                          onUpdateStamp(selectedStamp.id, {
                            tintStrength: parseInt(e.target.value, 10),
                          })
                        }
                      />
                    </label>
                  ) : null}
                </div>
              </>
            )}

            {/* Vinyl Cutline Border & Peel Shadow Controls for All Stickers */}
            <div className="space-y-2 border-t border-hairline-dark/70 pt-2">
              <div className="flex items-center justify-between gap-2">
                {selectedStamp.kind !== "text" ? (
                  <label className="flex-1 space-y-1">
                    <div className="flex justify-between font-mono text-[9px] text-ash-dark">
                      <span>Cutline</span>
                      <span className="text-wall">
                        {selectedStamp.borderWidth ?? 0}px
                      </span>
                    </div>
                    <input
                      type="range"
                      className="pink-range"
                      min={0}
                      max={16}
                      step={1}
                      value={selectedStamp.borderWidth ?? 0}
                      onChange={(e) =>
                        onUpdateStamp(selectedStamp.id, {
                          borderWidth: parseInt(e.target.value, 10),
                          borderColor: selectedStamp.borderColor || "#FFFFFF",
                        })
                      }
                    />
                  </label>
                ) : null}
                <div className="flex items-center gap-1 pt-2">
                  <button
                    type="button"
                    aria-pressed={Boolean(selectedStamp.shadow)}
                    onClick={() =>
                      onUpdateStamp(selectedStamp.id, {
                        shadow: !selectedStamp.shadow,
                      })
                    }
                    className={`press-btn rounded-[5px] px-2 py-1 font-mono text-[9px] ${
                      selectedStamp.shadow
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-wall hover:bg-spray-hover"
                    }`}
                  >
                    Shadow
                  </button>
                  {hasFxChanges ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateStamp(selectedStamp.id, {
                          hue: 0,
                          saturation: 100,
                          brightness: 100,
                          contrast: 100,
                          tintStrength: 0,
                          borderWidth: 0,
                          shadow: false,
                        })
                      }
                      className="press-btn rounded-[5px] bg-spray px-2 py-1 font-mono text-[9px] text-ash-dark hover:text-wall"
                    >
                      Reset FX
                    </button>
                  ) : null}
                </div>
              </div>

              {selectedStamp.kind !== "text" &&
              (selectedStamp.borderWidth ?? 0) > 0 ? (
                <MiniSwatchRow
                  label="Border"
                  value={selectedStamp.borderColor ?? "#FFFFFF"}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { borderColor: hex })
                  }
                  ariaPrefix="sticker border"
                />
              ) : null}
            </div>
          </div>
        );
      })() : null}
    </aside>
  );
});
