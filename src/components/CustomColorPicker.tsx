"use client";

import { useEffect, useRef, useState } from "react";

interface CustomColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
  align?: "left" | "right";
  size?: "sm" | "md";
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  const r = (((num >> 16) & 255) || 0) / 255;
  const g = (((num >> 8) & 255) || 0) / 255;
  const b = ((num & 255) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

const QUICK_PALETTE = [
  "#FFFFFF",
  "#090809",
  "#FD2AB0",
  "#E32299",
  "#FFD600",
  "#65FF00",
  "#00F5D4",
  "#38BDF8",
  "#EF4444",
  "#F97316",
  "#A855F7",
  "#CBD5E1",
];

const SKIN_TONES = [
  "#FDE7D6",
  "#F5CFA8",
  "#DDA87B",
  "#B87A4B",
  "#824E2A",
  "#4A2B18",
];

/**
 * Lightweight zero-dependency custom color popover (replaces native OS <input type="color">).
 */
export function CustomColorPicker({
  value,
  onChange,
  ariaLabel = "Pick custom color",
  align = "right",
  size = "md",
}: CustomColorPickerProps) {
  const [open, setOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);

  const hsv = hexToHsv(value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const box = svRef.current?.getBoundingClientRect();
    if (!box) return;
    const s = clamp((clientX - box.left) / box.width, 0, 1);
    const v = clamp(1 - (clientY - box.top) / box.height, 0, 1);
    const next = hsvToHex(hsv.h, s, v);
    setHexDraft(next);
    onChange(next);
  };

  const updateHueFromPointer = (clientX: number) => {
    const box = hueRef.current?.getBoundingClientRect();
    if (!box) return;
    const h = clamp(((clientX - box.left) / box.width) * 360, 0, 359);
    const next = hsvToHex(h, Math.max(0.05, hsv.s), Math.max(0.1, hsv.v));
    setHexDraft(next);
    onChange(next);
  };

  const startDrag = (
    e: React.PointerEvent,
    fn: (cx: number, cy: number) => void
  ) => {
    e.preventDefault();
    fn(e.clientX, e.clientY);
    const onMove = (ev: PointerEvent) => fn(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleHexInput = (raw: string) => {
    setHexDraft(raw);
    const cleaned = raw.trim().replace(/^#?/, "#");
    if (/^#[0-9A-Fa-f]{6}$/.test(cleaned)) {
      onChange(cleaned.toUpperCase());
    }
  };

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setHexDraft(value.toUpperCase());
          setOpen((v) => !v);
        }}
        style={{ backgroundColor: value }}
        className={`press-btn relative rounded-[5px] border border-white/25 hover:border-pink-vivid ${
          size === "sm" ? "h-4 w-5" : "h-5 w-6"
        }`}
      >
        <span className="pointer-events-none absolute inset-0 rounded-[4px] bg-gradient-to-tr from-black/25 via-transparent to-white/25" />
      </button>

      {open ? (
        <div
          className={`anim-pop-up absolute bottom-full mb-2 z-50 w-[212px] rounded-[11px] spray-dock p-2.5 space-y-2.5 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {/* 2D Saturation / Value Pad */}
          <div
            ref={svRef}
            onPointerDown={(e) => startDrag(e, updateSvFromPointer)}
            style={{
              backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
              backgroundImage:
                "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
              touchAction: "none",
            }}
            className="relative h-28 w-full cursor-crosshair rounded-[7px] border border-white/15"
          >
            <span
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: value,
              }}
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
            />
          </div>

          {/* Hue Spectrum Bar */}
          <div
            ref={hueRef}
            onPointerDown={(e) => startDrag(e, (cx) => updateHueFromPointer(cx))}
            style={{
              backgroundImage:
                "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
              touchAction: "none",
            }}
            className="relative h-3 w-full cursor-pointer rounded-full border border-white/15"
          >
            <span
              style={{ left: `${(hsv.h / 360) * 100}%` }}
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-spray shadow"
            />
          </div>

          {/* Quick Street Swatches */}
          <div className="grid grid-cols-6 gap-1.5">
            {QUICK_PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select ${hex}`}
                onClick={() => {
                  setHexDraft(hex);
                  onChange(hex);
                }}
                style={{ backgroundColor: hex }}
                className={`h-5 w-full rounded-[4px] border press-btn ${
                  value.toUpperCase() === hex
                    ? "border-pink-vivid ring-1 ring-pink-vivid"
                    : "border-white/20"
                }`}
              />
            ))}
          </div>

          {/* Skin Tone Quick Strip */}
          <div className="space-y-1">
            <span className="block font-mono text-[9px] text-ash-dark">
              Skin tones
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {SKIN_TONES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select skin tone ${hex}`}
                  onClick={() => {
                    setHexDraft(hex);
                    onChange(hex);
                  }}
                  style={{ backgroundColor: hex }}
                  className={`h-4 w-full rounded-full border press-btn ${
                    value.toUpperCase() === hex
                      ? "border-pink-vivid ring-1 ring-pink-vivid"
                      : "border-white/20"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Hex Value Input */}
          <div className="flex items-center gap-1.5">
            <span
              style={{ backgroundColor: value }}
              className="h-6 w-6 shrink-0 rounded-[5px] border border-white/20"
            />
            <input
              type="text"
              maxLength={7}
              value={hexDraft}
              onChange={(e) => handleHexInput(e.target.value)}
              aria-label="Hex color code"
              className="h-6 flex-1 rounded-[5px] border border-hairline-dark bg-spray px-2 font-mono text-[10px] uppercase text-wall focus:border-pink-vivid focus:outline-none"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
