"use client";

import { useEffect, useRef, useState } from "react";
import type { GritType, SubstrateType } from "@/presets/types";
import {
  buildDieCutImagePass,
  renderDieCutImageToCanvas,
  shadeDieCutPassToCanvas,
  type DieCutImageOptions,
  type DieCutImagePass,
} from "@/engine/diecutImage";
import { useSlapStore } from "@/store/useSlapStore";
import { STYLE_PRESETS, presetToConfig } from "@/presets/catalog";
import { buildSlapFilename } from "@/export/exporters";
import { GuidanceIcon } from "./GuidanceIcon";
import {
  FloatingExportProgress,
  type ExportProgressState,
} from "./ExportProgressBar";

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

const BORDER_SWATCHES = [
  "#F5F5F5",
  "#090809",
  "#FD2AB0",
  "#DF2927",
  "#D8FF2A",
  "#00F5D4",
];

export function DieCutClient() {
  const addToTray = useSlapStore((s) => s.addToTray);
  const pushToast = useSlapStore((s) => s.pushToast);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const passRef = useRef<DieCutImagePass | null>(null);
  const rafRef = useRef<number | null>(null);
  const lightRef = useRef({ x: 0.22, y: 0.25 });

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const [openPanel, setOpenPanel] = useState<DieCutPanel>(null);
  const [exportProgress, setExportProgress] =
    useState<ExportProgressState | null>(null);

  const [opts, setOpts] = useState<DieCutImageOptions>({
    substrate: "diecut",
    dieCutColor: "#F5F5F5",
    dieCutWidth: 26,
    labelAccentColor: "#E32299",
    labelTopText: "PRIORITY SLAP 228",
    labelSubText: "MY NAME IS",
    labelCodeText: "LABEL 228",
    labelFromText: "FROM:",
    labelToText: "TO:",
    labelFooterText: "PRIORITY LABEL 228",
    grit: "none",
    gritIntensity: 30,
    paddingScale: 0.72,
  });

  useEffect(() => {
    if (!image || !canvasRef.current) {
      passRef.current = null;
      return;
    }
    const pass = buildDieCutImagePass(image, opts, 1200, 900, true);
    passRef.current = pass;
    shadeDieCutPassToCanvas(
      canvasRef.current,
      pass,
      lightRef.current.x,
      lightRef.current.y
    );
  }, [image, opts]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      pushToast("Nice try, wrong file", "Feed it a PNG, WebP, or SVG.");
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
    if (!passRef.current || !canvasRef.current) return;
    if (opts.substrate !== "holo" && opts.grit !== "vhs") return;
    const rect = e.currentTarget.getBoundingClientRect();
    lightRef.current = {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    };
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (!passRef.current || !canvasRef.current) return;
      shadeDieCutPassToCanvas(
        canvasRef.current,
        passRef.current,
        lightRef.current.x,
        lightRef.current.y
      );
    });
  };

  const exportPng = async () => {
    if (!image) return;
    const yieldFrame = () =>
      new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    setExportProgress({
      title: "Pressing Die-Cut PNG",
      percent: 25,
      stage: "Cutting a thick vinyl border...",
    });
    await yieldFrame();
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
    setExportProgress({
      title: "Pressing Die-Cut PNG",
      percent: 78,
      stage: "Baking a clean PNG...",
    });
    await yieldFrame();
    const blob = await new Promise<Blob | null>((r) =>
      out.toBlob(r, "image/png")
    );
    out.width = 1;
    out.height = 1;
    if (!blob) {
      setExportProgress(null);
      return;
    }
    setExportProgress({
      title: "Pressing Die-Cut PNG",
      percent: 100,
      stage: "PNG bagged.",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const baseName = fileName.replace(/\.[^.]+$/, "");
    a.download = buildSlapFilename(
      baseName,
      `${opts.substrate}-slap`,
      "png",
      "bootleg-cut"
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    await new Promise((r) => setTimeout(r, 260));
    setExportProgress(null);
    pushToast("PNG bagged", "Go make the buff squad work.");
  };

  const copyPng = () => {
    if (!image || !navigator.clipboard || typeof ClipboardItem === "undefined") {
      pushToast("Clipboard gatekept it", "Hit Export PNG and move on.");
      return;
    }
    const yieldFrame = () =>
      new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    setExportProgress({
      title: "Copying PNG",
      percent: 20,
      stage: "Holding the clipboard open...",
    });
    const buildBlob = async (): Promise<Blob> => {
      await yieldFrame();
      setExportProgress({
        title: "Copying PNG",
        percent: 55,
        stage: "Cutting your slap...",
      });
      await yieldFrame();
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
      setExportProgress({
        title: "Copying PNG",
        percent: 85,
        stage: "Baking a clean PNG...",
      });
      await yieldFrame();
      const blob = await new Promise<Blob | null>((r) =>
        out.toBlob(r, "image/png")
      );
      out.width = 1;
      out.height = 1;
      if (!blob) throw new Error("PNG encode failed");
      return blob;
    };

    // Call clipboard.write synchronously inside click gesture with Promise<Blob>
    void navigator.clipboard
      .write([new ClipboardItem({ "image/png": buildBlob() })])
      .then(async () => {
        setExportProgress({
          title: "Copying PNG",
          percent: 100,
          stage: "In your clipboard.",
        });
        await new Promise((r) => setTimeout(r, 240));
        setExportProgress(null);
        pushToast("In your clipboard", "Go plaster it everywhere.");
      })
      .catch(() => {
        setExportProgress(null);
        pushToast("Clipboard gatekept it", "Hit Export PNG and move on.");
      });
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
      presetId: "diecut-tool",
      text: fileName || "Custom Slap",
      config: presetToConfig(STYLE_PRESETS[0], "CUSTOM"),
      dataUrl: out.toDataURL("image/png"),
      createdAt: Date.now(),
    });
    pushToast("Tossed in your tray", "Ready for the next print run.");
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
      className="relative flex flex-1 flex-col items-center justify-center min-h-[calc(100vh-56px)] stage-brick px-6 pb-24 pt-10"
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
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`group relative w-full max-w-[540px] cursor-pointer rounded-[12px] border px-8 py-9 sm:px-10 sm:py-10 text-left transition-colors duration-200 ${
            dragOver
              ? "bg-pink-soft border-pink-vivid"
              : "bg-brick border-hairline hover:border-spray/30"
          }`}
        >
          {/* Precision vinyl-plotter corner registration marks */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-3 left-3 h-3 w-3 border-t border-l transition-colors duration-200 ${
              dragOver
                ? "border-pink-vivid"
                : "border-spray/25 group-hover:border-pink-228"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-3 right-3 h-3 w-3 border-t border-r transition-colors duration-200 ${
              dragOver
                ? "border-pink-vivid"
                : "border-spray/25 group-hover:border-pink-228"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-3 left-3 h-3 w-3 border-b border-l transition-colors duration-200 ${
              dragOver
                ? "border-pink-vivid"
                : "border-spray/25 group-hover:border-pink-228"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-3 right-3 h-3 w-3 border-b border-r transition-colors duration-200 ${
              dragOver
                ? "border-pink-vivid"
                : "border-spray/25 group-hover:border-pink-228"
            }`}
          />

          <div className="flex items-start justify-between gap-4">
            <h1 className="font-display lowercase text-[38px] sm:text-[44px] leading-[1.04] tracking-[0.01em] text-spray">
              die-cut slap
            </h1>
            <GuidanceIcon
              name="up-arrow"
              size={22}
              className={`mt-1 shrink-0 transition-colors duration-200 ${
                dragOver
                  ? "text-pink-vivid"
                  : "text-spray/60 group-hover:text-pink-228"
              }`}
            />
          </div>

          <p className="mt-3 max-w-[42ch] text-[14px] leading-relaxed text-ash">
            Toss your PNG, WebP, or SVG in here before some paid app charges you
            monthly to draw a white outline around it. Wrap it in thick vinyl,
            holo foil, or a 228 postal slap and take it home.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="press-btn inline-flex h-10 items-center gap-2 rounded-[8px] bg-pink-228 hover:bg-pink-vivid px-5 text-[13px] font-semibold text-white"
            >
              <GuidanceIcon name="image" size={16} />
              <span>Drop Your Art</span>
            </button>
            <span className="font-mono text-[11px] text-ash">
              PNG / WebP / SVG
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-[16px] bg-spray-stage p-8 max-w-[920px] w-full">
          <canvas
            ref={canvasRef}
            className="max-h-[64vh] max-w-full object-contain"
          />
        </div>
      )}

      {/* Floating Popover Above Dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-x-0 bottom-22 z-30 flex justify-center px-4 pointer-events-none"
      >
        {openPanel ? (
          <div
            key={openPanel}
            className="anim-pop-up pointer-events-auto spray-dock w-full max-w-[460px] rounded-[14px] p-4 sm:p-5"
          >
              {openPanel === "finish" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-4 gap-1.5">
                    {SUBSTRATES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setOpts((o) => ({
                            ...o,
                            substrate: s.id,
                            labelTopText:
                              s.id === "eggshell" &&
                              o.labelTopText === "PRIORITY SLAP 228"
                                ? "HELLO"
                                : s.id === "label228" &&
                                  o.labelTopText === "HELLO"
                                ? "PRIORITY SLAP 228"
                                : o.labelTopText,
                          }))
                        }
                        className={`press-btn rounded-[8px] py-2 text-[12px] font-medium ${
                          opts.substrate === s.id
                            ? "bg-pink-228 text-white"
                            : "bg-spray text-ash-dark hover:text-wall"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {opts.substrate === "diecut" || opts.substrate === "holo" ? (
                    <div className="space-y-3.5 border-t border-hairline-dark pt-3.5">
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[12px]">
                          <span className="text-ash-dark">Border width</span>
                          <span className="font-mono text-[11px] text-wall">
                            {opts.dieCutWidth}px
                          </span>
                        </div>
                        <input
                          type="range"
                          className="pink-range"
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
                        <span className="text-[12px] text-ash-dark">Border</span>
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
                                  ? "border-pink-vivid ring-2 ring-pink-vivid/40 scale-110"
                                  : "border-white/20"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : opts.substrate === "label228" ? (
                    <div className="grid grid-cols-2 gap-2 border-t border-hairline-dark pt-3.5">
                      <label className="space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          Banner
                        </span>
                        <input
                          type="text"
                          maxLength={28}
                          value={opts.labelTopText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelTopText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          Code
                        </span>
                        <input
                          type="text"
                          maxLength={16}
                          value={opts.labelCodeText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelCodeText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          From
                        </span>
                        <input
                          type="text"
                          maxLength={24}
                          value={opts.labelFromText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelFromText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          To
                        </span>
                        <input
                          type="text"
                          maxLength={24}
                          value={opts.labelToText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelToText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
                      <label className="col-span-2 space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          Footer
                        </span>
                        <input
                          type="text"
                          maxLength={32}
                          value={opts.labelFooterText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelFooterText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 border-t border-hairline-dark pt-3.5">
                      <label className="space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          Headline
                        </span>
                        <input
                          type="text"
                          maxLength={20}
                          value={opts.labelTopText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelTopText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-ash-dark">
                          Subtitle
                        </span>
                        <input
                          type="text"
                          maxLength={28}
                          value={opts.labelSubText}
                          onChange={(e) =>
                            setOpts((o) => ({
                              ...o,
                              labelSubText: e.target.value,
                            }))
                          }
                          className="h-8 w-full rounded-[7px] border border-hairline-dark bg-spray px-2.5 font-mono text-[11px] text-wall focus:border-pink-vivid focus:outline-none"
                        />
                      </label>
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
                          ? "bg-pink-228 text-white"
                          : "bg-spray text-ash-dark hover:text-wall"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              ) : null}
          </div>
        ) : null}
      </div>

      {/* Floating Bottom Dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 pointer-events-none"
      >
        <div className="pointer-events-auto spray-dock flex items-center gap-1 rounded-[14px] p-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium text-ash-dark hover:bg-spray-hover hover:text-wall"
          >
            <GuidanceIcon name="up-arrow" size={16} />
            <span className="hidden sm:inline">{image ? "Replace" : "Upload"}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel((p) => (p === "finish" ? null : "finish"))}
            className={`press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium ${
              openPanel === "finish"
                ? "bg-pink-228 text-white"
                : "text-ash-dark hover:bg-spray-hover hover:text-wall"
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
                ? "bg-pink-228 text-white"
                : "text-ash-dark hover:bg-spray-hover hover:text-wall"
            }`}
          >
            <GuidanceIcon name="tools" size={16} />
            <span className="hidden sm:inline">Texture</span>
          </button>

          {image ? (
            <>
              <span className="mx-1 h-5 w-[1px] bg-hairline-dark" />
              <button
                type="button"
                onClick={copyPng}
                aria-label="Copy PNG"
                className="press-btn flex h-9 w-9 items-center justify-center rounded-[10px] text-ash-dark hover:bg-spray-hover hover:text-wall"
              >
                <GuidanceIcon name="send" size={16} />
              </button>
              <button
                type="button"
                onClick={saveToTray}
                aria-label="Save to tray"
                className="press-btn flex h-9 w-9 items-center justify-center rounded-[10px] text-ash-dark hover:bg-spray-hover hover:text-wall"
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
                className="press-btn flex h-9 w-9 items-center justify-center rounded-[10px] text-ash-dark hover:bg-spray-hover hover:text-wall"
              >
                <GuidanceIcon name="bin" size={16} />
              </button>
              <button
                type="button"
                disabled={exportProgress !== null}
                onClick={exportPng}
                className="press-btn ml-1 inline-flex h-9 items-center gap-2 rounded-[10px] bg-pink-228 hover:bg-pink-vivid px-3.5 text-[12px] font-semibold text-white disabled:opacity-60"
              >
                <GuidanceIcon name="down-arrow" size={15} />
                <span>{exportProgress ? "Exporting..." : "Export PNG"}</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      <FloatingExportProgress progress={exportProgress} />
    </div>
  );
}
