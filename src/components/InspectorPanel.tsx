"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type {
  BackdropType,
  BrushType,
  ClipShapeType,
  GritType,
  InkEffectType,
  MaterialType,
  OrnamentType,
  RawShapeType,
  ShapeFillMode,
  StickerConfig,
  StickerStamp,
  SubstrateType,
  WarpType,
} from "@/presets/types";
import { removeSolidBackground } from "@/engine/imagePrep";
import {
  CURATED_FONTS,
  FONT_CATEGORIES,
  type CuratedFont,
  type FontCategory,
} from "@/presets/fonts";
import {
  getStampImageSrc,
  getVectorColorParts,
  preloadUploadedStampImage,
} from "@/engine/stickerLibrary";
import {
  extractImageColorPalette,
  type ExtractedPalette,
} from "@/engine/colorRemap";
import { RAW_SHAPES_CATALOG, getRawShapeDef } from "@/engine/rawShapes";
import { isCardSubstrate } from "@/engine/substrates";
import {
  ensureFontStylesheet,
  getCustomFonts,
  loadStickerFont,
  registerCustomFontFile,
} from "@/lib/fontLoader";
import { BASE_TEMPLATE_LAYER_ID, MAIN_TEXT_LAYER_ID } from "./StudioCanvas";
import { CustomColorPicker } from "./CustomColorPicker";
import { DetailColorStrip, type DetailColorSlot } from "./DetailColorStrip";
import { GuidanceIcon } from "./GuidanceIcon";

export type AlignAction =
  | "left"
  | "centerH"
  | "right"
  | "top"
  | "centerV"
  | "bottom"
  | "distributeH"
  | "distributeV";

interface InspectorPanelProps {
  open: boolean;
  onClose: () => void;
  config: StickerConfig;
  backdrop: BackdropType;
  onChangeBackdrop: (b: BackdropType) => void;
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  onSelectLayer: (id: string | null) => void;
  onAlignSelected?: (action: AlignAction) => void;
  onBatchLayer?: (layer: "back" | "front") => void;
  onDuplicateSelected?: () => void;
  onDeleteSelected?: () => void;
  onUpdateConfig: (patch: Partial<StickerConfig>) => void;
  onUpdateStamp: (id: string, patch: Partial<StickerStamp>) => void;
  onDuplicateStamp: (id: string) => void;
  onDeleteStamp: (id: string) => void;
  onMoveStampOrder: (id: string, dir: "up" | "down") => void;
  onDuplicateMainText: () => void;
  onDeleteMainText: () => void;
  onDeleteBaseTemplate: () => void;
  onAddBlank228: () => void;
  onResetBlank: () => void;
  onSaveToTray: () => void;
  onNotify: (msg: string) => void;
}

const QUICK_SWATCHES = [
  "#F5F5F5",
  "#090809",
  "#FD2AB0",
  "#FFD600",
  "#65FF00",
  "#38BDF8",
  "#EF4444",
];

const MATERIALS: { id: MaterialType; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradient" },
  { id: "chrome", label: "Chrome" },
  { id: "gold", label: "Gold" },
  { id: "airbrush", label: "Airbrush" },
  { id: "holoInk", label: "Holo" },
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

const FILL_MODES: { id: ShapeFillMode; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Fade" },
  { id: "checker", label: "Check" },
  { id: "halftone", label: "Dots" },
  { id: "stripes", label: "Hazard" },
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

const GRITS: { id: GritType; label: string }[] = [
  { id: "none", label: "Clean" },
  { id: "xerox", label: "Xerox" },
  { id: "halftone", label: "Halftone" },
  { id: "vhs", label: "VHS" },
  { id: "weathered", label: "Scuffed" },
];

const ORNAMENTS: { id: OrnamentType; label: string }[] = [
  { id: "none", label: "None" },
  { id: "y2k-stars", label: "Y2K Stars" },
  { id: "drips", label: "Paint Drips" },
  { id: "crown", label: "Crown" },
  { id: "halo-swoosh", label: "Halo" },
  { id: "splatter", label: "Splatter" },
  { id: "barbed-wire", label: "Barbed Wire" },
  { id: "cybersigil", label: "Sigil" },
  { id: "spike-burst", label: "Spike Burst" },
  { id: "arrow-whip", label: "Arrow Whip" },
];

const CLIP_SHAPES: { id: ClipShapeType; label: string }[] = [
  { id: "none", label: "Full" },
  { id: "circle", label: "Circle" },
  { id: "oval", label: "Oval" },
  { id: "rounded", label: "Card" },
  { id: "starburst", label: "Star" },
  { id: "jagged", label: "Boom" },
];

const INK_EFFECTS: { id: InkEffectType; label: string }[] = [
  { id: "none", label: "Clean" },
  { id: "xerox", label: "Xerox" },
  { id: "halftone", label: "Halftone" },
  { id: "duotone", label: "Duotone" },
];

const BACKDROPS: { id: BackdropType; label: string; swatch: string }[] = [
  { id: "mat", label: "Dark", swatch: "#111014" },
  { id: "paper", label: "Brick", swatch: "#F5F5F5" },
  { id: "pole", label: "Metal", swatch: "#2D2B34" },
  { id: "laptop", label: "Desk", swatch: "#1A181E" },
];

function SwatchRow({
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
      <span className="font-mono text-[10px] text-ash-dark shrink-0">{label}</span>
      <div className="flex items-center gap-1">
        {QUICK_SWATCHES.map((hex) => (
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

function SliderField({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between font-mono text-[10px] text-ash-dark mb-0.5">
        <span>{label}</span>
        <span className="text-wall">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-0.5 text-[11px] font-semibold tracking-[0.01em] text-wall/80">
      {children}
    </div>
  );
}

export const InspectorPanel = memo(function InspectorPanel({
  open,
  onClose,
  config,
  backdrop,
  onChangeBackdrop,
  selectedLayerId,
  selectedLayerIds = [],
  onSelectLayer,
  onAlignSelected,
  onBatchLayer,
  onDuplicateSelected,
  onDeleteSelected,
  onUpdateConfig,
  onUpdateStamp,
  onDuplicateStamp,
  onDeleteStamp,
  onMoveStampOrder,
  onDuplicateMainText,
  onDeleteMainText,
  onDeleteBaseTemplate,
  onAddBlank228,
  onResetBlank,
  onSaveToTray,
  onNotify,
}: InspectorPanelProps) {
  const [fontCat, setFontCat] = useState<FontCategory>("graffiti");
  const [customFonts, setCustomFonts] = useState<CuratedFont[]>(() =>
    getCustomFonts()
  );
  const [extractedPalettes, setExtractedPalettes] = useState<
    Record<string, ExtractedPalette>
  >({});
  const [removingBg, setRemovingBg] = useState(false);
  const fontUploadRef = useRef<HTMLInputElement | null>(null);

  const stamps = useMemo(() => config.stamps ?? [], [config.stamps]);
  const selectedStamp = useMemo(
    () => stamps.find((s) => s.id === selectedLayerId) ?? null,
    [stamps, selectedLayerId]
  );
  const selectedStampIdx = selectedStamp
    ? stamps.findIndex((s) => s.id === selectedStamp.id)
    : -1;

  const isMainText =
    selectedLayerId === MAIN_TEXT_LAYER_ID && config.text.trim().length > 0;
  const isBaseCard =
    selectedLayerId === BASE_TEMPLATE_LAYER_ID &&
    isCardSubstrate(config.substrate);

  const selectedImageSrc =
    selectedStamp &&
    selectedStamp.kind !== "text" &&
    selectedStamp.kind !== "shape" &&
    selectedStamp.kind !== "stroke"
      ? getStampImageSrc(selectedStamp)
      : undefined;

  // Lazily extract dominant colors for raster stickers & uploads
  useEffect(() => {
    if (!open || !selectedImageSrc) return;
    if (extractedPalettes[selectedImageSrc]) return;
    let cancelled = false;
    void preloadUploadedStampImage(selectedImageSrc)
      .then((img) => {
        if (cancelled) return;
        const pal = extractImageColorPalette(img, selectedImageSrc);
        setExtractedPalettes((prev) =>
          prev[selectedImageSrc] ? prev : { ...prev, [selectedImageSrc]: pal }
        );
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [open, selectedImageSrc, extractedPalettes]);

  // Preload active font category when inspecting text
  useEffect(() => {
    if (!open) return;
    if (!isMainText && selectedStamp?.kind !== "text") return;
    const fams = CURATED_FONTS.filter((f) => f.vibe === fontCat).map(
      (f) => f.family
    );
    void ensureFontStylesheet(fams);
  }, [open, fontCat, isMainText, selectedStamp?.kind]);

  const handleUploadLocalFont = async (file: File) => {
    try {
      const entry = await registerCustomFontFile(file);
      setCustomFonts([...getCustomFonts()]);
      if (isMainText) {
        onUpdateConfig({ fontFamily: entry.family, fontWeight: 400 });
      } else if (selectedStamp?.kind === "text") {
        onUpdateStamp(selectedStamp.id, { fontFamily: entry.family });
      }
      onNotify(`Loaded local font: ${entry.label}`);
    } catch {
      onNotify("Could not read that font file. Try .ttf, .otf, or .woff2.");
    }
  };

  if (!open) return null;

  const categoryFonts = [
    ...customFonts,
    ...CURATED_FONTS.filter((f) => f.vibe === fontCat),
  ];

  const isMultiSelect = selectedLayerIds.length > 1;
  const headerTitle = isMultiSelect
    ? `${selectedLayerIds.length} Layers Selected`
    : selectedStamp
      ? selectedStamp.kind === "shape"
        ? `Shape: ${selectedStamp.label}`
        : selectedStamp.kind === "text"
          ? "Free Text"
          : selectedStamp.kind === "stroke"
            ? `Draw: ${selectedStamp.label}`
            : selectedStamp.label
      : isMainText
        ? "Main Text"
        : isBaseCard
          ? "Base Card"
          : "Whole Slap";

  const renderFontPicker = (
    activeFamily: string,
    onPick: (family: string, weight: number) => void
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <SectionHeading>Typography</SectionHeading>
        <input
          ref={fontUploadRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUploadLocalFont(f);
            e.target.value = "";
          }}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fontUploadRef.current?.click()}
          className="press-btn rounded-[5px] border border-hairline-dark bg-spray px-1.5 py-0.5 font-mono text-[9px] text-ash-dark hover:border-pink-vivid hover:text-wall"
        >
          + Font File
        </button>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {FONT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFontCat(c.id)}
            className={`press-btn shrink-0 rounded-[5px] px-2 py-1 text-[10px] font-medium ${
              fontCat === c.id
                ? "bg-pink-228 text-white"
                : "bg-spray text-ash-dark hover:text-wall"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="grid max-h-[126px] grid-cols-2 gap-1 overflow-y-auto pr-0.5">
        {categoryFonts.map((f) => {
          const active = activeFamily === f.family;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                void loadStickerFont(f.family, f.weights[0] ?? 400);
                onPick(f.family, f.weights[0] ?? 400);
              }}
              style={{ fontFamily: `"${f.family}", sans-serif` }}
              className={`press-btn truncate rounded-[6px] border px-2 py-1.5 text-left text-[12px] ${
                active
                  ? "border-pink-vivid bg-pink-soft text-wall"
                  : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderLayerActionsBar = (stamp: StickerStamp) => (
    <div className="flex flex-wrap items-center gap-1 border-b border-hairline-dark pb-2.5">
      <button
        type="button"
        onClick={() =>
          onUpdateStamp(stamp.id, {
            layer: stamp.layer === "front" ? "back" : "front",
          })
        }
        className="press-btn rounded-[6px] border border-hairline-dark bg-spray px-2 py-1 font-mono text-[10px] text-wall hover:border-pink-vivid"
      >
        {stamp.layer === "front" ? "On Top" : "Behind"}
      </button>
      <button
        type="button"
        disabled={selectedStampIdx >= stamps.length - 1}
        onClick={() => onMoveStampOrder(stamp.id, "up")}
        title="Bring forward"
        className="press-btn flex h-6 w-6 items-center justify-center rounded-[6px] border border-hairline-dark bg-spray text-ash-dark hover:text-wall disabled:opacity-30"
      >
        <GuidanceIcon name="up-arrow" size={11} />
      </button>
      <button
        type="button"
        disabled={selectedStampIdx <= 0}
        onClick={() => onMoveStampOrder(stamp.id, "down")}
        title="Send backward"
        className="press-btn flex h-6 w-6 items-center justify-center rounded-[6px] border border-hairline-dark bg-spray text-ash-dark hover:text-wall disabled:opacity-30"
      >
        <GuidanceIcon name="down-arrow" size={11} />
      </button>
      <button
        type="button"
        onClick={() => onUpdateStamp(stamp.id, { locked: !stamp.locked })}
        className={`press-btn rounded-[6px] border px-2 py-1 font-mono text-[10px] ${
          stamp.locked
            ? "border-amber-400/70 bg-amber-400/15 text-amber-300"
            : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
        }`}
      >
        {stamp.locked ? "Locked" : "Lock"}
      </button>
      <button
        type="button"
        onClick={() => onDuplicateStamp(stamp.id)}
        title="Duplicate (Ctrl+D)"
        className="press-btn flex h-6 w-6 items-center justify-center rounded-[6px] border border-hairline-dark bg-spray text-ash-dark hover:border-pink-vivid hover:text-wall"
      >
        <GuidanceIcon name="more-add-plus" size={11} />
      </button>
      <button
        type="button"
        onClick={() => onDeleteStamp(stamp.id)}
        title="Delete (Del)"
        className="press-btn ml-auto flex h-6 w-6 items-center justify-center rounded-[6px] border border-hairline-dark bg-spray text-ash-dark hover:border-rose-400 hover:text-rose-400"
      >
        <GuidanceIcon name="bin" size={11} />
      </button>
    </div>
  );

  return (
    <aside
      aria-label="Format inspector"
      className="anim-pop-up sm:anim-fade fixed inset-x-2 bottom-2 top-auto h-[48dvh] max-h-[420px] z-40 flex flex-col overflow-hidden rounded-[16px] spray-drawer sm:inset-x-auto sm:right-4 sm:top-[120px] xl:top-[72px] sm:bottom-4 sm:h-auto sm:max-h-none sm:w-[294px] sm:z-30 sm:rounded-[14px]"
    >
      {/* Mobile sheet grab handle */}
      <div className="sm:hidden flex justify-center pt-2 pb-0.5">
        <span className="h-1 w-9 rounded-full bg-white/20" />
      </div>
      {/* Inspector Header */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline-dark px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {selectedLayerId ? (
            <button
              type="button"
              onClick={() => onSelectLayer(null)}
              title="Back to Whole Slap settings"
              className="press-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-spray text-ash-dark hover:text-wall"
            >
              <GuidanceIcon name="left-angle-arrow" size={12} />
            </button>
          ) : null}
          <span className="truncate text-[13px] font-semibold text-wall">
            {headerTitle}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse format inspector"
          className="press-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-ash-dark hover:bg-spray-hover hover:text-wall"
        >
          <GuidanceIcon name="remove-x-cross" size={13} />
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5">
        {/* 0. MULTI-SELECT ALIGN & BATCH ACTIONS */}
        {isMultiSelect ? (
          <>
            <p className="font-mono text-[10px] text-ash-dark/80">
              Drag any selected item on the board to move all{" "}
              {selectedLayerIds.length} together. Shift+click to add or drop
              layers.
            </p>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Align Selected</SectionHeading>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "left", label: "Left" },
                    { id: "centerH", label: "Center X" },
                    { id: "right", label: "Right" },
                    { id: "top", label: "Top" },
                    { id: "centerV", label: "Middle Y" },
                    { id: "bottom", label: "Bottom" },
                  ] as { id: AlignAction; label: string }[]
                ).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onAlignSelected?.(a.id)}
                    className="press-btn rounded-[6px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              {selectedLayerIds.length >= 3 ? (
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => onAlignSelected?.("distributeH")}
                    className="press-btn rounded-[6px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
                  >
                    Space Across
                  </button>
                  <button
                    type="button"
                    onClick={() => onAlignSelected?.("distributeV")}
                    className="press-btn rounded-[6px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
                  >
                    Space Down
                  </button>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Stack & Batch Actions</SectionHeading>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onBatchLayer?.("front")}
                  className="press-btn rounded-[6px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
                >
                  All On Top
                </button>
                <button
                  type="button"
                  onClick={() => onBatchLayer?.("back")}
                  className="press-btn rounded-[6px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
                >
                  All Behind
                </button>
              </div>
              <button
                type="button"
                onClick={onDuplicateSelected}
                className="press-btn w-full rounded-[7px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
              >
                Duplicate All ({selectedLayerIds.length})
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="press-btn w-full rounded-[7px] border border-rose-500/40 bg-rose-500/10 py-1.5 font-mono text-[10px] text-rose-300 hover:bg-rose-500/20"
              >
                Trash Selected ({selectedLayerIds.length})
              </button>
            </div>
          </>
        ) : null}

        {/* 1. RAW SHAPE / BLANK BACKGROUND SELECTED */}
        {!isMultiSelect && selectedStamp && selectedStamp.kind === "shape" ? (() => {
          const def = getRawShapeDef(selectedStamp.shapeType);
          const fillMode = selectedStamp.fillMode ?? def.defaultFillMode;
          const ax = selectedStamp.shapeAspectX ?? def.defaultAspectX;
          const ay = selectedStamp.shapeAspectY ?? def.defaultAspectY;
          const radius = selectedStamp.cornerRadius ?? def.defaultRadius;
          const strokeW = selectedStamp.strokeWidth ?? def.defaultStrokeWidth;
          const strokeC = selectedStamp.strokeColor ?? def.defaultStrokeColor;

          return (
            <>
              {renderLayerActionsBar(selectedStamp)}

              <div className="space-y-1.5">
                <SectionHeading>Shape Type</SectionHeading>
                <div className="grid grid-cols-3 gap-1">
                  {RAW_SHAPES_CATALOG.map((opt) => (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() =>
                        onUpdateStamp(selectedStamp.id, {
                          shapeType: opt.type as RawShapeType,
                          label: opt.label,
                        })
                      }
                      className={`press-btn truncate rounded-[6px] border px-1.5 py-1 text-[10px] font-medium ${
                        (selectedStamp.shapeType ?? def.type) === opt.type
                          ? "border-pink-vivid bg-pink-soft text-wall"
                          : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-hairline-dark pt-2.5">
                <SectionHeading>Fill & Pattern</SectionHeading>
                <div className="grid grid-cols-5 gap-1">
                  {FILL_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onUpdateStamp(selectedStamp.id, { fillMode: m.id })
                      }
                      className={`press-btn rounded-[6px] py-1 text-[10px] font-medium ${
                        fillMode === m.id
                          ? "bg-pink-228 text-white"
                          : "bg-spray text-ash-dark hover:text-wall"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <SwatchRow
                  label="Fill 1"
                  value={selectedStamp.color}
                  onChange={(hex) => onUpdateStamp(selectedStamp.id, { color: hex })}
                  ariaPrefix="shape fill"
                />
                <SwatchRow
                  label="Fill 2"
                  value={selectedStamp.accentColor}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { accentColor: hex })
                  }
                  ariaPrefix="shape secondary fill"
                />
                {fillMode === "gradient" ? (
                  <SliderField
                    label="Fade Angle"
                    value={selectedStamp.gradientAngle ?? 135}
                    display={`${selectedStamp.gradientAngle ?? 135}deg`}
                    min={0}
                    max={360}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { gradientAngle: v })
                    }
                  />
                ) : null}
              </div>

              <div className="space-y-2 border-t border-hairline-dark pt-2.5">
                <SectionHeading>Outline & Corners</SectionHeading>
                <SwatchRow
                  label="Border"
                  value={strokeC}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { strokeColor: hex })
                  }
                  ariaPrefix="shape border"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <SliderField
                    label="Border W"
                    value={strokeW}
                    display={`${strokeW}px`}
                    min={0}
                    max={24}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { strokeWidth: v })
                    }
                  />
                  <SliderField
                    label="Roundness"
                    value={radius}
                    display={`${radius}%`}
                    min={0}
                    max={100}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { cornerRadius: v })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-hairline-dark pt-2.5">
                <SectionHeading>Dimensions & Transform</SectionHeading>
                <div className="grid grid-cols-2 gap-2.5">
                  <SliderField
                    label="Width"
                    value={Math.round(ax * 100)}
                    display={`${Math.round(ax * 100)}%`}
                    min={40}
                    max={260}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { shapeAspectX: v / 100 })
                    }
                  />
                  <SliderField
                    label="Height"
                    value={Math.round(ay * 100)}
                    display={`${Math.round(ay * 100)}%`}
                    min={40}
                    max={200}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { shapeAspectY: v / 100 })
                    }
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <SliderField
                    label="Size"
                    value={Math.round(selectedStamp.scale * 100)}
                    display={`${Math.round(selectedStamp.scale * 100)}%`}
                    min={14}
                    max={140}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { scale: v / 100 })
                    }
                  />
                  <SliderField
                    label="Angle"
                    value={Math.round(selectedStamp.rotation)}
                    display={`${Math.round(selectedStamp.rotation)}°`}
                    min={-180}
                    max={180}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { rotation: v })
                    }
                  />
                  <SliderField
                    label="Alpha"
                    value={Math.round((selectedStamp.opacity ?? 1) * 100)}
                    display={`${Math.round((selectedStamp.opacity ?? 1) * 100)}%`}
                    min={10}
                    max={100}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { opacity: v / 100 })
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      shadow: !selectedStamp.shadow,
                    })
                  }
                  className={`press-btn w-full rounded-[7px] border py-1.5 font-mono text-[10px] ${
                    selectedStamp.shadow
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Peel Drop Shadow: {selectedStamp.shadow ? "ON" : "OFF"}
                </button>
              </div>
            </>
          );
        })() : null}

        {/* 2. FULL-POWER FREE TEXT BLOCK SELECTED */}
        {!isMultiSelect && selectedStamp && selectedStamp.kind === "text" ? (
          <>
            {renderLayerActionsBar(selectedStamp)}

            <div className="space-y-2">
              <textarea
                rows={2}
                value={selectedStamp.text ?? ""}
                onChange={(e) =>
                  onUpdateStamp(selectedStamp.id, {
                    text: e.target.value,
                    label: e.target.value.trim() || "Free Text",
                  })
                }
                placeholder="Type your tag..."
                className="w-full resize-none rounded-[7px] border border-hairline-dark bg-spray px-2.5 py-2 font-mono text-[12px] text-wall focus:border-pink-vivid focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      uppercase: !selectedStamp.uppercase,
                    })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    selectedStamp.uppercase
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  ALL CAPS
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      innerHighlight: !selectedStamp.innerHighlight,
                    })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    selectedStamp.innerHighlight
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Inner Gloss
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      shadow: !selectedStamp.shadow,
                    })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    selectedStamp.shadow
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Shadow
                </button>
              </div>
            </div>

            {renderFontPicker(
              selectedStamp.fontFamily || "Archivo Black",
              (family) => onUpdateStamp(selectedStamp.id, { fontFamily: family })
            )}

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Fill & Material</SectionHeading>
              <div className="grid grid-cols-4 gap-1">
                {MATERIALS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateStamp(selectedStamp.id, { material: m.id })
                    }
                    className={`press-btn rounded-[6px] py-1 text-[10px] font-medium ${
                      (selectedStamp.material ?? "solid") === m.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <SwatchRow
                label="Fill 1"
                value={selectedStamp.color}
                onChange={(hex) => onUpdateStamp(selectedStamp.id, { color: hex })}
                ariaPrefix="text fill"
              />
              {(selectedStamp.material ?? "solid") !== "solid" ? (
                <SwatchRow
                  label="Fill 2"
                  value={selectedStamp.fillColor2 ?? "#E32299"}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { fillColor2: hex })
                  }
                  ariaPrefix="text gradient fill"
                />
              ) : null}
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Outline, Keyline & 3D</SectionHeading>
              <SwatchRow
                label="Outline"
                value={selectedStamp.accentColor}
                onChange={(hex) =>
                  onUpdateStamp(selectedStamp.id, { accentColor: hex })
                }
                ariaPrefix="text outline"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="Outline W"
                  value={selectedStamp.outlineWidth ?? 10}
                  display={`${selectedStamp.outlineWidth ?? 10}px`}
                  min={0}
                  max={24}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { outlineWidth: v })
                  }
                />
                <SliderField
                  label="Keyline"
                  value={selectedStamp.forcefieldWidth ?? 0}
                  display={`${selectedStamp.forcefieldWidth ?? 0}px`}
                  min={0}
                  max={18}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { forcefieldWidth: v })
                  }
                />
              </div>
              {(selectedStamp.forcefieldWidth ?? 0) > 0 ? (
                <SwatchRow
                  label="Keyline C"
                  value={selectedStamp.forcefieldColor ?? "#FFFFFF"}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { forcefieldColor: hex })
                  }
                  ariaPrefix="text keyline"
                />
              ) : null}

              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="3D Depth"
                  value={selectedStamp.extrudeDepth ?? 0}
                  display={`${selectedStamp.extrudeDepth ?? 0}px`}
                  min={0}
                  max={30}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { extrudeDepth: v })
                  }
                />
                <SliderField
                  label="3D Angle"
                  value={selectedStamp.extrudeAngle ?? 135}
                  display={`${selectedStamp.extrudeAngle ?? 135}°`}
                  min={0}
                  max={360}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { extrudeAngle: v })
                  }
                />
              </div>
              {(selectedStamp.extrudeDepth ?? 0) > 0 ? (
                <SwatchRow
                  label="3D Color"
                  value={selectedStamp.extrudeColor ?? "#090809"}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, { extrudeColor: hex })
                  }
                  ariaPrefix="text 3D"
                />
              ) : null}
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Warp & Shape</SectionHeading>
              <div className="grid grid-cols-4 gap-1">
                {WARPS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() =>
                      onUpdateStamp(selectedStamp.id, {
                        warp: w.id,
                        warpStrength:
                          w.id === "none"
                            ? 0
                            : selectedStamp.warpStrength || 50,
                      })
                    }
                    className={`press-btn rounded-[6px] py-1 text-[10px] font-medium ${
                      (selectedStamp.warp ?? "none") === w.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              {(selectedStamp.warp ?? "none") !== "none" ? (
                <SliderField
                  label="Warp Pull"
                  value={selectedStamp.warpStrength ?? 50}
                  display={`${selectedStamp.warpStrength ?? 50}%`}
                  min={0}
                  max={100}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { warpStrength: v })
                  }
                />
              ) : null}

              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="Tracking"
                  value={selectedStamp.letterSpacing ?? 0}
                  display={`${selectedStamp.letterSpacing ?? 0}px`}
                  min={-16}
                  max={28}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { letterSpacing: v })
                  }
                />
                <SliderField
                  label="Slant"
                  value={selectedStamp.skewX ?? 0}
                  display={`${selectedStamp.skewX ?? 0}°`}
                  min={-25}
                  max={25}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { skewX: v })
                  }
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <SliderField
                  label="Size"
                  value={Math.round(selectedStamp.scale * 100)}
                  display={`${Math.round(selectedStamp.scale * 100)}%`}
                  min={14}
                  max={140}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { scale: v / 100 })
                  }
                />
                <SliderField
                  label="Angle"
                  value={Math.round(selectedStamp.rotation)}
                  display={`${Math.round(selectedStamp.rotation)}°`}
                  min={-180}
                  max={180}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { rotation: v })
                  }
                />
                <SliderField
                  label="Alpha"
                  value={Math.round((selectedStamp.opacity ?? 1) * 100)}
                  display={`${Math.round((selectedStamp.opacity ?? 1) * 100)}%`}
                  min={10}
                  max={100}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { opacity: v / 100 })
                  }
                />
              </div>
            </div>
          </>
        ) : null}

        {/* 3. FREEHAND STROKE SELECTED */}
        {!isMultiSelect && selectedStamp && selectedStamp.kind === "stroke" ? (
          <>
            {renderLayerActionsBar(selectedStamp)}

            <div className="space-y-2">
              <SectionHeading>Brush Tip</SectionHeading>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "mop", label: "Mop" },
                    { id: "chisel", label: "Chisel" },
                    { id: "spray", label: "Spray" },
                  ] as { id: BrushType; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      onUpdateStamp(selectedStamp.id, { brush: b.id })
                    }
                    className={`press-btn rounded-[6px] py-1.5 text-[11px] font-medium ${
                      (selectedStamp.brush ?? "mop") === b.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <SwatchRow
                label="Ink"
                value={selectedStamp.color}
                onChange={(hex) => onUpdateStamp(selectedStamp.id, { color: hex })}
                ariaPrefix="stroke ink"
              />
              <SwatchRow
                label="Outline"
                value={selectedStamp.accentColor}
                onChange={(hex) =>
                  onUpdateStamp(selectedStamp.id, { accentColor: hex })
                }
                ariaPrefix="stroke outline"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="Tip Size"
                  value={selectedStamp.strokeSize ?? 14}
                  display={`${selectedStamp.strokeSize ?? 14}px`}
                  min={4}
                  max={44}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { strokeSize: v })
                  }
                />
                <SliderField
                  label="Outline W"
                  value={selectedStamp.outlineWidth ?? 0}
                  display={`${selectedStamp.outlineWidth ?? 0}px`}
                  min={0}
                  max={18}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { outlineWidth: v })
                  }
                />
              </div>

              {(selectedStamp.brush ?? "mop") === "mop" ? (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      drips: !selectedStamp.drips,
                    })
                  }
                  className={`press-btn w-full rounded-[7px] border py-1.5 font-mono text-[10px] ${
                    selectedStamp.drips
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Juicy Mop Drips: {selectedStamp.drips ? "ON" : "OFF"}
                </button>
              ) : null}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <SliderField
                  label="Size"
                  value={Math.round(selectedStamp.scale * 100)}
                  display={`${Math.round(selectedStamp.scale * 100)}%`}
                  min={14}
                  max={150}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { scale: v / 100 })
                  }
                />
                <SliderField
                  label="Angle"
                  value={Math.round(selectedStamp.rotation)}
                  display={`${Math.round(selectedStamp.rotation)}°`}
                  min={-180}
                  max={180}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { rotation: v })
                  }
                />
                <SliderField
                  label="Alpha"
                  value={Math.round((selectedStamp.opacity ?? 1) * 100)}
                  display={`${Math.round((selectedStamp.opacity ?? 1) * 100)}%`}
                  min={10}
                  max={100}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { opacity: v / 100 })
                  }
                />
              </div>
            </div>
          </>
        ) : null}

        {/* 4. STICKER / VECTOR / UPLOAD SELECTED */}
        {!isMultiSelect &&
        selectedStamp &&
        selectedStamp.kind !== "shape" &&
        selectedStamp.kind !== "text" &&
        selectedStamp.kind !== "stroke" ? (() => {
          const isImage = Boolean(selectedImageSrc);
          const palette = selectedImageSrc
            ? extractedPalettes[selectedImageSrc]
            : undefined;
          const detailSlots: DetailColorSlot[] = isImage
            ? (palette?.swatches ?? []).map((sw) => ({
                key: sw.hex,
                label: sw.label,
                originalHex: sw.hex,
                currentHex: selectedStamp.colorMap?.[sw.hex] ?? sw.hex,
              }))
            : getVectorColorParts(
                selectedStamp.kind,
                selectedStamp.color,
                selectedStamp.accentColor
              ).map((p) => ({
                key: p.key,
                label: p.label,
                originalHex: p.defaultColor,
                currentHex: selectedStamp.partColors?.[p.key] ?? p.defaultColor,
              }));

          return (
            <>
              {renderLayerActionsBar(selectedStamp)}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      flipX: !selectedStamp.flipX,
                    })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    selectedStamp.flipX
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Flip H
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      flipY: !selectedStamp.flipY,
                    })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    selectedStamp.flipY
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Flip V
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStamp(selectedStamp.id, {
                      shadow: !selectedStamp.shadow,
                    })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    selectedStamp.shadow
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Shadow
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <SliderField
                  label="Size"
                  value={Math.round(selectedStamp.scale * 100)}
                  display={`${Math.round(selectedStamp.scale * 100)}%`}
                  min={12}
                  max={140}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { scale: v / 100 })
                  }
                />
                <SliderField
                  label="Angle"
                  value={Math.round(selectedStamp.rotation)}
                  display={`${Math.round(selectedStamp.rotation)}°`}
                  min={-180}
                  max={180}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { rotation: v })
                  }
                />
                <SliderField
                  label="Alpha"
                  value={Math.round((selectedStamp.opacity ?? 1) * 100)}
                  display={`${Math.round((selectedStamp.opacity ?? 1) * 100)}%`}
                  min={10}
                  max={100}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { opacity: v / 100 })
                  }
                />
              </div>

              {isImage ? (
                <div className="space-y-2 border-t border-hairline-dark pt-2.5">
                  <SectionHeading>Raw Cutout & Print FX</SectionHeading>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={removingBg}
                      onClick={() => {
                        if (!selectedImageSrc) return;
                        setRemovingBg(true);
                        void removeSolidBackground(selectedImageSrc, 42)
                          .then((cutUrl) => {
                            if (cutUrl === selectedImageSrc) {
                              onNotify("Corners are already transparent.");
                              return;
                            }
                            onUpdateStamp(selectedStamp.id, {
                              originalSrc:
                                selectedStamp.originalSrc ?? selectedImageSrc,
                              customSrc: cutUrl,
                            });
                            onNotify("Stripped background cleanly");
                          })
                          .catch(() =>
                            onNotify("Could not strip background on this image.")
                          )
                          .finally(() => setRemovingBg(false));
                      }}
                      className="press-btn flex-1 rounded-[6px] border border-pink-vivid/60 bg-pink-soft py-1.5 font-mono text-[10px] font-medium text-wall hover:bg-pink-228 hover:text-white disabled:opacity-50"
                    >
                      {removingBg ? "Cutting BG..." : "Remove BG"}
                    </button>
                    {selectedStamp.originalSrc ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStamp(selectedStamp.id, {
                            customSrc: selectedStamp.originalSrc,
                            originalSrc: undefined,
                          })
                        }
                        className="press-btn rounded-[6px] border border-hairline-dark bg-spray px-2 py-1.5 font-mono text-[10px] text-ash-dark hover:text-wall"
                      >
                        Restore
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <span className="font-mono text-[9px] uppercase text-ash-dark">
                      Crop Shape
                    </span>
                    <div className="grid grid-cols-6 gap-1">
                      {CLIP_SHAPES.map((cs) => (
                        <button
                          key={cs.id}
                          type="button"
                          onClick={() =>
                            onUpdateStamp(selectedStamp.id, {
                              clipShape: cs.id,
                            })
                          }
                          className={`press-btn rounded-[5px] py-1 text-[9px] font-medium ${
                            (selectedStamp.clipShape ?? "none") === cs.id
                              ? "bg-pink-228 text-white"
                              : "bg-spray text-ash-dark hover:text-wall"
                          }`}
                        >
                          {cs.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="font-mono text-[9px] uppercase text-ash-dark">
                      Ink Filter
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {INK_EFFECTS.map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() =>
                            onUpdateStamp(selectedStamp.id, {
                              inkEffect: fx.id,
                            })
                          }
                          className={`press-btn rounded-[5px] py-1 text-[10px] font-medium ${
                            (selectedStamp.inkEffect ?? "none") === fx.id
                              ? "bg-pink-228 text-white"
                              : "bg-spray text-ash-dark hover:text-wall"
                          }`}
                        >
                          {fx.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              {detailSlots.length > 0 ? (
                <div className="border-t border-hairline-dark pt-2.5">
                  <DetailColorStrip
                    title="Sticker Colors"
                    slots={detailSlots}
                    onChangeSlot={(slotKey, newHex) => {
                      if (isImage) {
                        const nextMap = { ...(selectedStamp.colorMap ?? {}) };
                        if (newHex.toLowerCase() === slotKey.toLowerCase()) {
                          delete nextMap[slotKey];
                        } else {
                          nextMap[slotKey] = newHex;
                        }
                        onUpdateStamp(selectedStamp.id, { colorMap: nextMap });
                      } else {
                        const nextParts = {
                          ...(selectedStamp.partColors ?? {}),
                          [slotKey]: newHex,
                        };
                        const patch: Partial<StickerStamp> = {
                          partColors: nextParts,
                        };
                        if (slotKey === "primary") patch.color = newHex;
                        if (slotKey === "accent") patch.accentColor = newHex;
                        onUpdateStamp(selectedStamp.id, patch);
                      }
                    }}
                    onResetSlot={(slotKey) => {
                      if (isImage) {
                        const nextMap = { ...(selectedStamp.colorMap ?? {}) };
                        delete nextMap[slotKey];
                        onUpdateStamp(selectedStamp.id, { colorMap: nextMap });
                      } else {
                        const nextParts = { ...(selectedStamp.partColors ?? {}) };
                        delete nextParts[slotKey];
                        onUpdateStamp(selectedStamp.id, { partColors: nextParts });
                      }
                    }}
                    onResetAll={() =>
                      onUpdateStamp(
                        selectedStamp.id,
                        isImage ? { colorMap: {} } : { partColors: {} }
                      )
                    }
                  />
                </div>
              ) : null}

              <div className="space-y-2 border-t border-hairline-dark pt-2.5">
                <SectionHeading>Tone & Die-Cut Border</SectionHeading>
                <div className="grid grid-cols-3 gap-2">
                  <SliderField
                    label="Hue"
                    value={selectedStamp.hue ?? 0}
                    display={`${selectedStamp.hue ?? 0}°`}
                    min={-180}
                    max={180}
                    onChange={(v) => onUpdateStamp(selectedStamp.id, { hue: v })}
                  />
                  <SliderField
                    label="Sat"
                    value={selectedStamp.saturation ?? 100}
                    display={`${selectedStamp.saturation ?? 100}%`}
                    min={0}
                    max={200}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { saturation: v })
                    }
                  />
                  <SliderField
                    label="Bright"
                    value={selectedStamp.brightness ?? 100}
                    display={`${selectedStamp.brightness ?? 100}%`}
                    min={50}
                    max={150}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { brightness: v })
                    }
                  />
                </div>
                <SwatchRow
                  label="Tint"
                  value={selectedStamp.tintColor ?? "#FD2AB0"}
                  onChange={(hex) =>
                    onUpdateStamp(selectedStamp.id, {
                      tintColor: hex,
                      tintStrength:
                        (selectedStamp.tintStrength ?? 0) === 0
                          ? 45
                          : selectedStamp.tintStrength,
                    })
                  }
                  ariaPrefix="sticker tint"
                />
                {(selectedStamp.tintStrength ?? 0) > 0 ? (
                  <SliderField
                    label="Tint Mix"
                    value={selectedStamp.tintStrength ?? 0}
                    display={`${selectedStamp.tintStrength ?? 0}%`}
                    min={0}
                    max={100}
                    onChange={(v) =>
                      onUpdateStamp(selectedStamp.id, { tintStrength: v })
                    }
                  />
                ) : null}
                <SliderField
                  label="Layer Cutline"
                  value={selectedStamp.borderWidth ?? 0}
                  display={`${selectedStamp.borderWidth ?? 0}px`}
                  min={0}
                  max={18}
                  onChange={(v) =>
                    onUpdateStamp(selectedStamp.id, { borderWidth: v })
                  }
                />
                {(selectedStamp.borderWidth ?? 0) > 0 ? (
                  <SwatchRow
                    label="Border C"
                    value={selectedStamp.borderColor ?? "#FFFFFF"}
                    onChange={(hex) =>
                      onUpdateStamp(selectedStamp.id, { borderColor: hex })
                    }
                    ariaPrefix="sticker border"
                  />
                ) : null}
                {!isCardSubstrate(config.substrate) && config.dieCutWidth > 0 ? (
                  <div className="flex items-center justify-between gap-2 rounded-[7px] border border-hairline-dark bg-spray px-2.5 py-1.5">
                    <span className="font-mono text-[10px] text-ash-dark">
                      Board vinyl cutline:{" "}
                      <strong className="text-wall">{config.dieCutWidth}px</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ dieCutWidth: 0 })}
                      className="press-btn rounded-[5px] border border-hairline-dark px-1.5 py-0.5 font-mono text-[10px] text-wall hover:border-pink-vivid hover:text-pink-vivid"
                    >
                      Off
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          );
        })() : null}

        {/* 5. MAIN TEXT SELECTED */}
        {!isMultiSelect && isMainText ? (
          <>
            <div className="flex items-center gap-1.5 border-b border-hairline-dark pb-2.5">
              <button
                type="button"
                onClick={onDuplicateMainText}
                className="press-btn flex-1 rounded-[6px] border border-hairline-dark bg-spray py-1 font-mono text-[10px] text-wall hover:border-pink-vivid"
              >
                Clone Loose Copy
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({
                    textX: 0,
                    textY: 0,
                    textScale: 1,
                    rotation: 0,
                    textOpacity: 1,
                  })
                }
                className="press-btn rounded-[6px] border border-hairline-dark bg-spray px-2 py-1 font-mono text-[10px] text-ash-dark hover:text-wall"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={onDeleteMainText}
                title="Delete main text"
                className="press-btn flex h-6 w-6 items-center justify-center rounded-[6px] border border-hairline-dark bg-spray text-ash-dark hover:border-rose-400 hover:text-rose-400"
              >
                <GuidanceIcon name="bin" size={11} />
              </button>
            </div>

            <div className="space-y-2">
              <textarea
                rows={2}
                value={config.text}
                onChange={(e) => onUpdateConfig({ text: e.target.value })}
                placeholder="Write your tag..."
                className="w-full resize-none rounded-[7px] border border-hairline-dark bg-spray px-2.5 py-2 font-mono text-[12px] text-wall focus:border-pink-vivid focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ uppercase: !config.uppercase })}
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    config.uppercase
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  ALL CAPS
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ innerHighlight: !config.innerHighlight })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    config.innerHighlight
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Gloss
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ hollowFill: !config.hollowFill })
                  }
                  className={`press-btn flex-1 rounded-[6px] border py-1 font-mono text-[10px] ${
                    config.hollowFill
                      ? "border-pink-vivid bg-pink-soft text-wall"
                      : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                  }`}
                >
                  Hollow
                </button>
              </div>
            </div>

            {renderFontPicker(config.fontFamily, (family, weight) =>
              onUpdateConfig({ fontFamily: family, fontWeight: weight })
            )}

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Fill & Material</SectionHeading>
              <div className="grid grid-cols-4 gap-1">
                {MATERIALS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateConfig({ material: m.id })}
                    className={`press-btn rounded-[6px] py-1 text-[10px] font-medium ${
                      config.material === m.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <SwatchRow
                label="Fill 1"
                value={config.fillColor}
                onChange={(hex) => onUpdateConfig({ fillColor: hex })}
                ariaPrefix="main text fill"
              />
              <SwatchRow
                label="Fill 2"
                value={config.fillColor2}
                onChange={(hex) => onUpdateConfig({ fillColor2: hex })}
                ariaPrefix="main text fill 2"
              />
              <SwatchRow
                label="Fill 3"
                value={config.fillColor3}
                onChange={(hex) => onUpdateConfig({ fillColor3: hex })}
                ariaPrefix="main text fill 3"
              />
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Outline, Keyline & 3D</SectionHeading>
              <SwatchRow
                label="Outline"
                value={config.outlineColor}
                onChange={(hex) => onUpdateConfig({ outlineColor: hex })}
                ariaPrefix="main outline"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="Outline W"
                  value={config.outlineWidth}
                  display={`${config.outlineWidth}px`}
                  min={0}
                  max={28}
                  onChange={(v) => onUpdateConfig({ outlineWidth: v })}
                />
                <SliderField
                  label="Keyline"
                  value={config.forcefieldWidth ?? 0}
                  display={`${config.forcefieldWidth ?? 0}px`}
                  min={0}
                  max={20}
                  onChange={(v) =>
                    onUpdateConfig({
                      forcefieldWidth: v,
                      forcefieldColor: config.forcefieldColor || "#FFFFFF",
                    })
                  }
                />
              </div>
              {(config.forcefieldWidth ?? 0) > 0 ? (
                <SwatchRow
                  label="Keyline C"
                  value={config.forcefieldColor || "#FFFFFF"}
                  onChange={(hex) => onUpdateConfig({ forcefieldColor: hex })}
                  ariaPrefix="main keyline"
                />
              ) : null}
              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="3D Depth"
                  value={config.extrudeDepth}
                  display={`${config.extrudeDepth}px`}
                  min={0}
                  max={36}
                  onChange={(v) => onUpdateConfig({ extrudeDepth: v })}
                />
                <SliderField
                  label="3D Angle"
                  value={config.extrudeAngle}
                  display={`${config.extrudeAngle}°`}
                  min={0}
                  max={360}
                  onChange={(v) => onUpdateConfig({ extrudeAngle: v })}
                />
              </div>
              {config.extrudeDepth > 0 ? (
                <SwatchRow
                  label="3D Color"
                  value={config.extrudeColor}
                  onChange={(hex) => onUpdateConfig({ extrudeColor: hex })}
                  ariaPrefix="main 3D"
                />
              ) : null}
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Warp & Accents</SectionHeading>
              <div className="grid grid-cols-4 gap-1">
                {WARPS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        warp: w.id,
                        warpStrength:
                          w.id === "none" ? 0 : config.warpStrength || 48,
                      })
                    }
                    className={`press-btn rounded-[6px] py-1 text-[10px] font-medium ${
                      config.warp === w.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              {config.warp !== "none" ? (
                <SliderField
                  label="Warp Pull"
                  value={config.warpStrength}
                  display={`${config.warpStrength}%`}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateConfig({ warpStrength: v })}
                />
              ) : null}

              <div className="grid grid-cols-3 gap-1 pt-1">
                {ORNAMENTS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onUpdateConfig({ ornament: o.id })}
                    className={`press-btn truncate rounded-[6px] py-1 px-1 text-[10px] font-medium ${
                      config.ornament === o.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {config.ornament !== "none" ? (
                <SwatchRow
                  label="Accent C"
                  value={config.ornamentColor}
                  onChange={(hex) => onUpdateConfig({ ornamentColor: hex })}
                  ariaPrefix="ornament color"
                />
              ) : null}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <SliderField
                  label="Tracking"
                  value={config.letterSpacing}
                  display={`${config.letterSpacing}px`}
                  min={-14}
                  max={24}
                  onChange={(v) => onUpdateConfig({ letterSpacing: v })}
                />
                <SliderField
                  label="Slant"
                  value={config.skewX}
                  display={`${config.skewX}°`}
                  min={-25}
                  max={25}
                  onChange={(v) => onUpdateConfig({ skewX: v })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <SliderField
                  label="Size"
                  value={Math.round((config.textScale ?? 1) * 100)}
                  display={`${Math.round((config.textScale ?? 1) * 100)}%`}
                  min={35}
                  max={180}
                  onChange={(v) => onUpdateConfig({ textScale: v / 100 })}
                />
                <SliderField
                  label="Angle"
                  value={Math.round(config.rotation)}
                  display={`${Math.round(config.rotation)}°`}
                  min={-180}
                  max={180}
                  onChange={(v) => onUpdateConfig({ rotation: v })}
                />
                <SliderField
                  label="Alpha"
                  value={Math.round((config.textOpacity ?? 1) * 100)}
                  display={`${Math.round((config.textOpacity ?? 1) * 100)}%`}
                  min={10}
                  max={100}
                  onChange={(v) => onUpdateConfig({ textOpacity: v / 100 })}
                />
              </div>
            </div>
          </>
        ) : null}

        {/* 6. BASE TEMPLATE CARD SELECTED */}
        {!isMultiSelect && isBaseCard ? (
          <>
            <div className="flex items-center gap-1.5 border-b border-hairline-dark pb-2.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({
                    bgX: 0,
                    bgY: 0,
                    bgScale: 1,
                    bgRotation: 0,
                    bgOpacity: 1,
                  })
                }
                className="press-btn flex-1 rounded-[6px] border border-hairline-dark bg-spray py-1 font-mono text-[10px] text-wall hover:border-pink-vivid"
              >
                Reset Base
              </button>
              <button
                type="button"
                onClick={onDeleteBaseTemplate}
                className="press-btn inline-flex items-center gap-1 rounded-[6px] border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-mono text-[10px] text-rose-300 hover:bg-rose-500/20"
              >
                <GuidanceIcon name="bin" size={11} />
                <span>Trash Base</span>
              </button>
            </div>

            <div className="space-y-2">
              <SectionHeading>Card Style</SectionHeading>
              <div className="grid grid-cols-3 gap-1">
                {SUBSTRATES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onUpdateConfig({ substrate: s.id })}
                    className={`press-btn truncate rounded-[6px] px-1.5 py-1 text-[10px] font-medium ${
                      config.substrate === s.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Card Colors & Labels</SectionHeading>
              <SwatchRow
                label="Header"
                value={config.labelAccentColor}
                onChange={(hex) => onUpdateConfig({ labelAccentColor: hex })}
                ariaPrefix="card header"
              />
              <SwatchRow
                label="Paper"
                value={config.labelSecondaryColor ?? "#FAF8F3"}
                onChange={(hex) => onUpdateConfig({ labelSecondaryColor: hex })}
                ariaPrefix="card paper"
              />
              <SwatchRow
                label="Ink"
                value={config.labelInkColor ?? "#FAF8F3"}
                onChange={(hex) => onUpdateConfig({ labelInkColor: hex })}
                ariaPrefix="card ink"
              />
              <SwatchRow
                label="Border"
                value={config.labelBorderColor ?? "#FFFFFF"}
                onChange={(hex) =>
                  onUpdateConfig({
                    labelBorderColor: hex,
                    labelBorderWidth:
                      (config.labelBorderWidth ?? 0) === 0
                        ? 8
                        : config.labelBorderWidth,
                  })
                }
                ariaPrefix="card border"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <SliderField
                  label="Border W"
                  value={config.labelBorderWidth ?? 0}
                  display={`${config.labelBorderWidth ?? 0}px`}
                  min={0}
                  max={24}
                  onChange={(v) => onUpdateConfig({ labelBorderWidth: v })}
                />
                <SliderField
                  label="Roundness"
                  value={config.labelRadius ?? 12}
                  display={`${config.labelRadius ?? 12}%`}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateConfig({ labelRadius: v })}
                />
              </div>

              <input
                type="text"
                value={config.labelTopText}
                onChange={(e) => onUpdateConfig({ labelTopText: e.target.value })}
                placeholder="Top label text..."
                className="h-8 w-full rounded-[6px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2 pt-1">
                <SliderField
                  label="Size"
                  value={Math.round((config.bgScale ?? 1) * 100)}
                  display={`${Math.round((config.bgScale ?? 1) * 100)}%`}
                  min={40}
                  max={170}
                  onChange={(v) => onUpdateConfig({ bgScale: v / 100 })}
                />
                <SliderField
                  label="Angle"
                  value={Math.round(config.bgRotation ?? 0)}
                  display={`${Math.round(config.bgRotation ?? 0)}°`}
                  min={-180}
                  max={180}
                  onChange={(v) => onUpdateConfig({ bgRotation: v })}
                />
                <SliderField
                  label="Alpha"
                  value={Math.round((config.bgOpacity ?? 1) * 100)}
                  display={`${Math.round((config.bgOpacity ?? 1) * 100)}%`}
                  min={15}
                  max={100}
                  onChange={(v) => onUpdateConfig({ bgOpacity: v / 100 })}
                />
              </div>
            </div>
          </>
        ) : null}

        {/* 7. NOTHING SELECTED: WHOLE SLAP / BOARD SETTINGS */}
        {!isMultiSelect && !selectedStamp && !isMainText && !isBaseCard ? (
          <>
            <p className="font-mono text-[10px] text-ash-dark/80">
              Click any piece on the board to edit it here. With nothing picked,
              you&apos;re tuning the whole sticker finish.
            </p>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <SectionHeading>Board Vinyl Border</SectionHeading>
                {config.dieCutWidth > 0 ? (
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ dieCutWidth: 0 })}
                    className="press-btn rounded-[5px] border border-hairline-dark bg-spray px-1.5 py-0.5 font-mono text-[9px] text-ash-dark hover:border-pink-vivid hover:text-wall"
                  >
                    Turn Off
                  </button>
                ) : null}
              </div>
              <SliderField
                label="Vinyl Border"
                value={config.dieCutWidth}
                display={
                  config.dieCutWidth > 0 ? `${config.dieCutWidth}px` : "Off"
                }
                min={0}
                max={44}
                onChange={(v) => onUpdateConfig({ dieCutWidth: v })}
              />
              {config.dieCutWidth > 0 ? (
                <SwatchRow
                  label="Cut Color"
                  value={config.dieCutColor}
                  onChange={(hex) => onUpdateConfig({ dieCutColor: hex })}
                  ariaPrefix="die-cut border"
                />
              ) : null}
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Vinyl Finish & Grit</SectionHeading>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "diecut", label: "Standard" },
                    { id: "holo", label: "Holo Foil" },
                    { id: "clear", label: "Clear Vinyl" },
                  ] as { id: SubstrateType; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onUpdateConfig({ substrate: s.id })}
                    className={`press-btn rounded-[6px] py-1.5 text-[10px] font-medium ${
                      config.substrate === s.id
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-5 gap-1">
                {GRITS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        grit: g.id,
                        gritIntensity:
                          g.id === "none" ? 0 : config.gritIntensity || 48,
                      })
                    }
                    className={`press-btn rounded-[6px] py-1 text-[10px] font-medium ${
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
                <SliderField
                  label="Grit Amount"
                  value={config.gritIntensity}
                  display={`${config.gritIntensity}%`}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateConfig({ gritIntensity: v })}
                />
              ) : null}
              <SliderField
                label="Vinyl Sheen"
                value={config.chromeGloss}
                display={`${config.chromeGloss}%`}
                min={0}
                max={100}
                onChange={(v) => onUpdateConfig({ chromeGloss: v })}
              />
            </div>

            <div className="space-y-2 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Preview Surface</SectionHeading>
              <div className="grid grid-cols-4 gap-1">
                {BACKDROPS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChangeBackdrop(b.id)}
                    className={`press-btn flex items-center justify-center gap-1 rounded-[6px] border py-1.5 text-[10px] font-medium ${
                      backdrop === b.id
                        ? "border-pink-vivid bg-pink-soft text-wall"
                        : "border-hairline-dark bg-spray text-ash-dark hover:text-wall"
                    }`}
                  >
                    <span
                      style={{ backgroundColor: b.swatch }}
                      className="h-2.5 w-2.5 rounded-full border border-white/25"
                    />
                    <span>{b.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-hairline-dark pt-2.5">
              <SectionHeading>Quick Actions</SectionHeading>
              <button
                type="button"
                onClick={onAddBlank228}
                className="press-btn w-full rounded-[7px] border border-hairline-dark bg-spray py-1.5 font-mono text-[10px] text-wall hover:border-pink-vivid"
              >
                + Drop Raw 228 Blank
              </button>
              <button
                type="button"
                onClick={onSaveToTray}
                className="press-btn w-full rounded-[7px] bg-pink-228 py-1.5 font-mono text-[10px] font-semibold text-white hover:bg-pink-vivid"
              >
                Stash Slap in Tray
              </button>
              <button
                type="button"
                onClick={onResetBlank}
                className="press-btn w-full rounded-[7px] border border-rose-500/35 bg-rose-500/10 py-1.5 font-mono text-[10px] text-rose-300 hover:bg-rose-500/20"
              >
                Wipe Board to Blank
              </button>
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
});
