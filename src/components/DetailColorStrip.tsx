"use client";

import { useState } from "react";
import { CustomColorPicker } from "./CustomColorPicker";

export interface DetailColorSlot {
  /** Stable slot key (originalHex for image palettes, part key for vectors) */
  key: string;
  /** Human-readable region name (e.g. "Red", "Skin", "Hair", "Cap") */
  label: string;
  /** Original/default hex of this region */
  originalHex: string;
  /** Currently active hex (same as originalHex if untouched) */
  currentHex: string;
}

const DETAIL_STREET_SWATCHES = [
  "#FD2AB0",
  "#EF4444",
  "#F97316",
  "#FFD600",
  "#65FF00",
  "#00F5D4",
  "#38BDF8",
  "#A855F7",
  "#FFFFFF",
  "#090809",
];

const DETAIL_SKIN_SWATCHES = [
  "#FDE7D6",
  "#F5CFA8",
  "#DDA87B",
  "#B87A4B",
  "#824E2A",
  "#4A2B18",
];

interface DetailColorStripProps {
  title: string;
  slots: DetailColorSlot[];
  onChangeSlot: (key: string, nextHex: string) => void;
  onResetSlot: (key: string) => void;
  onResetAll: () => void;
}

/**
 * Compact Canva-style per-detail recolor control for raster sticker regions
 * (beanie, hair, skin, cap, petals) and named vector sticker parts.
 */
export function DetailColorStrip({
  title,
  slots,
  onChangeSlot,
  onResetSlot,
  onResetAll,
}: DetailColorStripProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);

  if (slots.length === 0) return null;

  const activeSlot = slots.find((s) => s.key === activeKey) ?? null;
  const anyChanged = slots.some(
    (s) => s.currentHex.toUpperCase() !== s.originalHex.toUpperCase()
  );

  return (
    <div className="space-y-2 border-t border-hairline-dark/70 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-ash-dark">
          {title}
        </span>
        {anyChanged ? (
          <button
            type="button"
            onClick={() => {
              onResetAll();
              setActiveKey(null);
            }}
            className="font-mono text-[9px] text-pink-vivid hover:underline"
          >
            Reset colors
          </button>
        ) : (
          <span className="font-mono text-[9px] text-ash-dark/65">
            Tap part to recolor
          </span>
        )}
      </div>

      {/* Clickable region pills */}
      <div className="flex flex-wrap gap-1">
        {slots.map((slot) => {
          const isActive = activeSlot?.key === slot.key;
          const isModified =
            slot.currentHex.toUpperCase() !== slot.originalHex.toUpperCase();
          return (
            <button
              key={slot.key}
              type="button"
              aria-pressed={isActive}
              aria-label={`Recolor ${slot.label} (${slot.currentHex})`}
              onClick={() =>
                setActiveKey((cur) => (cur === slot.key ? null : slot.key))
              }
              className={`press-btn inline-flex items-center gap-1.5 rounded-[6px] border px-1.5 py-1 text-[10px] transition-colors ${
                isActive
                  ? "border-pink-vivid bg-pink-soft text-wall"
                  : isModified
                    ? "border-pink-vivid/45 bg-spray text-wall hover:border-pink-vivid"
                    : "border-hairline-dark bg-spray text-ash-dark hover:border-white/30 hover:text-wall"
              }`}
            >
              <span
                style={{ backgroundColor: slot.currentHex }}
                className="relative h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
              >
                {isModified ? (
                  <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-pink-vivid ring-1 ring-[#090809]" />
                ) : null}
              </span>
              <span className="font-mono text-[9px] leading-none">
                {slot.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline color editor for the selected region (never clipped by scroll) */}
      {activeSlot ? (
        <div className="anim-fade rounded-[8px] border border-hairline-dark bg-spray/90 p-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                style={{ backgroundColor: activeSlot.originalHex }}
                className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                title={`Original ${activeSlot.originalHex}`}
              />
              <span className="font-mono text-[9px] text-ash-dark">→</span>
              <span
                style={{ backgroundColor: activeSlot.currentHex }}
                className="h-3 w-3 shrink-0 rounded-full border border-white/30"
              />
              <span className="truncate font-mono text-[10px] font-medium text-wall">
                {activeSlot.label}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {activeSlot.currentHex.toUpperCase() !==
              activeSlot.originalHex.toUpperCase() ? (
                <button
                  type="button"
                  onClick={() => onResetSlot(activeSlot.key)}
                  className="font-mono text-[9px] text-ash-dark hover:text-wall"
                >
                  Undo
                </button>
              ) : null}
              <CustomColorPicker
                value={activeSlot.currentHex}
                onChange={(hex) => onChangeSlot(activeSlot.key, hex)}
                ariaLabel={`Custom color for ${activeSlot.label}`}
                size="sm"
                align="right"
              />
            </div>
          </div>

          {/* Street Swatches */}
          <div className="grid grid-cols-10 gap-1">
            {DETAIL_STREET_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Set ${activeSlot.label} to ${hex}`}
                onClick={() => onChangeSlot(activeSlot.key, hex)}
                style={{ backgroundColor: hex }}
                className={`h-4 w-full rounded-[4px] border press-btn ${
                  activeSlot.currentHex.toUpperCase() === hex
                    ? "border-pink-vivid ring-1 ring-pink-vivid"
                    : "border-white/20"
                }`}
              />
            ))}
          </div>

          {/* Skin Tone Quick Row */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[8px] uppercase text-ash-dark shrink-0">
              Skin
            </span>
            <div className="grid flex-1 grid-cols-6 gap-1">
              {DETAIL_SKIN_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Set ${activeSlot.label} to skin tone ${hex}`}
                  onClick={() => onChangeSlot(activeSlot.key, hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-3.5 w-full rounded-full border press-btn ${
                    activeSlot.currentHex.toUpperCase() === hex
                      ? "border-pink-vivid ring-1 ring-pink-vivid"
                      : "border-white/20"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
