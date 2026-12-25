"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { GritType, SubstrateType } from "@/presets/types";
import {
  renderDieCutImageToCanvas,
  type DieCutImageOptions,
} from "@/engine/diecutImage";
import { useSlapStore } from "@/store/useSlapStore";
import { STYLE_PRESETS, presetToConfig } from "@/presets/catalog";
import { GuidanceIcon } from "./GuidanceIcon";

type DieCutPanel = "finish" | "texture" | null;

const SUBSTRATES: { id: SubstrateType; label: string }[] = [
  { id: "diecut", label: "Die-Cut" },
  { id: "holo", label: "Holo" },
  { id: "label228", label: "Label 228" },
  { id: "eggshell", label: "Eggshell" },
];

const GRITS: { id: GritType; label: string }[] = [
  { id: "none", label: "Clean" },
  { id: "xerox", label: "Xerox" },
  { id: "halftone", label: "Halftone" },
  { id: "vhs", label: "VHS" },
  { id: "weathered", label: "Scuffed" },
];

const BORDER_SWATCHES = ["#E6E8EC", "#101216", "#2D5BFF", "#DF2927", "#D8FF2A", "#00F5D4"];

export function DieCutClient() {
  const addToTray = useSlapStore((s) => s.addToTray);
  const pushToast = useSlapStore((s) => s.pushToast);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lightRef = useRef({ x: 0.22, y: 0.25 });

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const [openPanel, setOpenPanel] = useState<DieCutPanel>(null);

  const [opts, setOpts] = useState<DieCutImageOptions>({
    substrate: "diecut",
    dieCutColor: "#E6E8EC",
    dieCutWidth: 26,
    labelAccentColor: "#2D5BFF",
    labelTopText: "PRIORITY SLAP 228",
    grit: "none",
    gritIntensity: 30,
    paddingScale: 0.72,
  });

  useEffect(() => {
    if (!image || !canvasRef.current) return;
    renderDieCutImageToCanvas(
      canvasRef.current,
      image,
      opts,
      1200,
      900,
      lightRef.current.x,
      lightRef.current.y
    );
  }, [image, opts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      pushToast("Unsupported file", "Choose a PNG, WebP, or SVG image.");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      setFileName(file.name);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!image || !canvasRef.current) return;
    if (opts.substrate !== "holo" && opts.grit !== "vhs") return;
    const rect = e.currentTarget.getBoundingClientRect();
    lightRef.current = {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    };
    renderDieCutImageToCanvas(
      canvasRef.current,
      image,
      opts,
      1200,
      900,
      lightRef.current.x,
      lightRef.current.y
    );
  };

  const exportPng = async () => {
    if (!image) return;
    const out = document.createElement("canvas");
    renderDieCutImageToCanvas(
      out,
      image,
      opts,
      1800,
      1350,
      lightRef.current.x,
      lightRef.current.y
    );
    const blob = await new Promise<Blob | null>((r) =>
      out.toBlob(r, "image/png")
    );
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `slap228-diecut-${fileName.replace(/\.[^.]+$/, "") || "graphic"}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    pushToast("Downloaded PNG");
  };

  const copyPng = async () => {
    if (!image || !navigator.clipboard || typeof ClipboardItem === "undefined") {
      pushToast("Clipboard unavailable", "Download PNG instead.");
      return;
    }
    const out = document.createElement("canvas");
    renderDieCutImageToCanvas(
      out,
      image,
      opts,
      1400,
      1050,
      lightRef.current.x,
      lightRef.current.y
    );
    const blob = await new Promise<Blob | null>((r) =>
      out.toBlob(r, "image/png")
    );
    if (!blob) return;
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    pushToast("Copied PNG");
  };

  const saveToTray = () => {
    if (!image) return;
    const out = document.createElement("canvas");
    renderDieCutImageToCanvas(
      out,
      image,
      opts,
      900,
      675,
      lightRef.current.x,
      lightRef.current.y
    );
    addToTray({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: fileName || "Custom Slap",
      presetId: STYLE_PRESETS[0].id,
      text: fileName || "Custom Slap",
      config: presetToConfig(STYLE_PRESETS[0], "CUSTOM"),
      dataUrl: out.toDataURL("image/png"),
      createdAt: Date.now(),
    });
    pushToast("Saved to tray");
  };

  return (
    <div
      onClick={() => setOpenPanel(null)}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files[0];
        if (f) loadFile(f);
      }}
      onPointerMove={handlePointerMove}
      className="relative flex flex-1 flex-col items-center justify-center min-h-[calc(100vh-56px)] stage-titanium px-6 pb-24 pt-10"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/svg+xml"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFile(f);
        }}
      />

      {!image ? (
        <div
          className={`flex flex-col items-center text-center rounded-[18px] px-10 py-14 max-w-md transition-colors duration-200 ${
            dragOver
              ? "bg-cobalt-soft ring-1 ring-cobalt"
              : "bg-steel/45 hover:bg-steel/70"
          }`}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-[12px] bg-titanium text-cobalt mb-5">
            <GuidanceIcon name="up-arrow" size={24} />
          </span>
          <h1 className="font-display text-[34px] leading-none text-alloy">
            die-cut upload
          </h1>
          <p className="mt-2.5 text-[14px] text-pewter">
            Drop a transparent PNG, WebP, or SVG to press onto vinyl, holo foil, or Label 228.
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="press-btn mt-6 inline-flex h-10 items-center gap-2 rounded-[10px] bg-cobalt hover:bg-cobalt-hover px-5 text-[13px] font-semibold text-white"
          >
            <GuidanceIcon name="image" size={16} />
            <span>Choose Image</span>
          </button>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          className="max-h-[70vh] max-w-[88vw] lg:max-w-[920px] object-contain"
        />
      )}

      {/* Floating Popover Above Dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-x-0 bottom-22 z-30 flex justify-center px-4 pointer-events-none"
      >
        <AnimatePresence mode="wait">
          {openPanel ? (
            <motion.div
              key={openPanel}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto titanium-dock w-full max-w-[460px] rounded-[14px] p-4 sm:p-5"
            >
              {openPanel === "finish" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-4 gap-1.5">
                    {SUBSTRATES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setOpts((o) => ({ ...o, substrate: s.id }))}
                        className={`press-btn rounded-[8px] py-2 text-[12px] font-medium ${
                          opts.substrate === s.id
                            ? "bg-cobalt text-white"
                            : "bg-titanium text-pewter hover:text-alloy"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {opts.substrate === "diecut" || opts.substrate === "holo" ? (
                    <div className="space-y-3.5 border-t border-hairline pt-3.5">
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[12px]">
                          <span className="text-pewter">Border width</span>
                          <span className="font-mono text-[11px] text-alloy">
                            {opts.dieCutWidth}px
                          </span>
                        </div>
                        <input
                          type="range"
                          className="cobalt-range"
                          min={8}
                          max={48}
                          value={opts.dieCutWidth}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              dieCutWidth: Number(e.target.value),
                            }))
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-pewter">Border</span>
                        <div className="flex items-center gap-1.5">
                          {BORDER_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() =>
                                setOpts((o) => ({ ...o, dieCutColor: hex }))
                              }
                              style={{ backgroundColor: hex }}
                              aria-label={`Set border color ${hex}`}
                              className={`h-5 w-5 rounded-full border press-btn ${
                                opts.dieCutColor === hex
                                  ? "border-cobalt ring-2 ring-cobalt/40 scale-110"
                                  : "border-white/15"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-hairline pt-3.5">
                      <input
                        aria-label="Label header text"
                        type="text"
                        value={opts.labelTopText}
                        onChange={(e) =>
                          setOpts((o) => ({ ...o, labelTopText: e.target.value }))
                        }
                        className="h-9 w-full rounded-[8px] border border-hairline bg-titanium px-3 font-mono text-[12px] text-alloy focus:border-cobalt focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              ) : null}

              {openPanel === "texture" ? (
                <div className="grid grid-cols-5 gap-1.5">
                  {GRITS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setOpts((o) => ({ ...o, grit: g.id }))}
                      className={`press-btn rounded-[8px] py-2 text-[12px] font-medium ${
                        opts.grit === g.id
                          ? "bg-cobalt text-white"
                          : "bg-titanium text-pewter hover:text-alloy"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Floating Bottom Dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 pointer-events-none"
      >
        <div className="pointer-events-auto titanium-dock flex items-center gap-1 rounded-[14px] p-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium text-pewter hover:bg-steel-hover hover:text-alloy"
          >
            <GuidanceIcon name="up-arrow" size={16} />
            <span className="hidden sm:inline">{image ? "Replace" : "Upload"}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel((p) => (p === "finish" ? null : "finish"))}
            className={`press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium ${
              openPanel === "finish"
                ? "bg-cobalt text-white"
                : "text-pewter hover:bg-steel-hover hover:text-alloy"
            }`}
          >
            <GuidanceIcon name="card" size={16} />
            <span className="hidden sm:inline">Finish</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel((p) => (p === "texture" ? null : "texture"))}
            className={`press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium ${
              openPanel === "texture"
                ? "bg-cobalt text-white"
                : "text-pewter hover:bg-steel-hover hover:text-alloy"
            }`}
          >
            <GuidanceIcon name="tools" size={16} />
            <span className="hidden sm:inline">Texture</span>
          </button>

          {image ? (
            <>
              <span className="mx-1 h-5 w-[1px] bg-hairline" />
              <button
                type="button"
                onClick={copyPng}
                aria-label="Copy PNG"
                className="press-btn flex h-9 w-9 items-center justify-center rounded-[10px] text-pewter hover:bg-steel-hover hover:text-alloy"
              >
                <GuidanceIcon name="send" size={16} />
              </button>
              <button
                type="button"
                onClick={saveToTray}
                aria-label="Save to tray"
                className="press-btn flex h-9 w-9 items-center justify-center rounded-[10px] text-pewter hover:bg-steel-hover hover:text-alloy"
              >
                <GuidanceIcon name="more-add-plus" size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setImage(null);
                  setFileName("");
                }}
                aria-label="Clear image"
                className="press-btn flex h-9 w-9 items-center justify-center rounded-[10px] text-pewter hover:bg-steel-hover hover:text-alloy"
              >
                <GuidanceIcon name="bin" size={16} />
              </button>
              <button
                type="button"
                onClick={exportPng}
                className="press-btn ml-1 inline-flex h-9 items-center gap-2 rounded-[10px] bg-cobalt hover:bg-cobalt-hover px-3.5 text-[12px] font-semibold text-white"
              >
                <GuidanceIcon name="down-arrow" size={15} />
                <span>Export PNG</span>
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
