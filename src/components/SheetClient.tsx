"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useSlapStore } from "@/store/useSlapStore";
import {
  exportPrintSheetPdf,
  renderThumbnailDataUrl,
  type SheetPaperFormat,
} from "@/export/exporters";
import { STYLE_PRESETS, presetToConfig } from "@/presets/catalog";
import { GuidanceIcon } from "./GuidanceIcon";

type SheetPanel = "layout" | "tray" | null;

const PAPERS: { id: SheetPaperFormat; label: string; spec: string }[] = [
  { id: "a4", label: "A4", spec: "210x297mm" },
  { id: "letter", label: "Letter", spec: "8.5x11in" },
  { id: "label228", label: "Label 228", spec: "6x4in" },
];

export function SheetClient() {
  const tray = useSlapStore((s) => s.tray);
  const addToTray = useSlapStore((s) => s.addToTray);
  const removeFromTray = useSlapStore((s) => s.removeFromTray);
  const clearTray = useSlapStore((s) => s.clearTray);
  const pushToast = useSlapStore((s) => s.pushToast);

  const [paper, setPaper] = useState<SheetPaperFormat>("a4");
  const [columns, setColumns] = useState(2);
  const [rows, setRows] = useState(3);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [openPanel, setOpenPanel] = useState<SheetPanel>(null);
  const [exporting, setExporting] = useState(false);

  const effectiveCols = paper === "label228" ? 1 : columns;
  const effectiveRows = paper === "label228" ? 1 : rows;
  const totalSlots = effectiveCols * effectiveRows;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleLoadSamplePack = () => {
    const picks = [
      STYLE_PRESETS[0],
      STYLE_PRESETS[2],
      STYLE_PRESETS[4],
      STYLE_PRESETS[7],
    ];
    picks.forEach((p, idx) => {
      const cfg = presetToConfig(p);
      const dataUrl = renderThumbnailDataUrl(cfg);
      addToTray({
        id: `sample-${Date.now()}-${idx}`,
        name: p.name,
        presetId: p.id,
        text: cfg.text,
        config: cfg,
        dataUrl,
        createdAt: Date.now() + idx,
      });
    });
    pushToast("Loaded 4 sample slaps");
  };

  const handleExportPdf = async () => {
    try {
      setExporting(true);
      await exportPrintSheetPdf(tray, {
        paper,
        columns: effectiveCols,
        rows: effectiveRows,
        showCutGuides,
      });
      pushToast("Exported PDF sheet");
    } catch {
      pushToast("Export failed", "Add at least one slap first.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      onClick={() => setOpenPanel(null)}
      className="relative flex flex-1 flex-col items-center justify-center min-h-[calc(100vh-56px)] stage-brick px-6 pb-24 pt-10"
    >
      {tray.length === 0 ? (
        <div className="flex flex-col items-center text-center rounded-[18px] bg-brick border border-hairline px-10 py-14 max-w-md">
          <span className="flex h-14 w-14 items-center justify-center rounded-[12px] bg-spray text-pink-vivid mb-5">
            <GuidanceIcon name="printer" size={24} />
          </span>
          <h1 className="font-display text-[34px] leading-none text-spray">
            print sheet
          </h1>
          <p className="mt-2.5 text-[14px] text-ash">
            Save slaps from any studio to arrange them on A4, Letter, or 4x6 Label 228 sheets.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleLoadSamplePack();
              }}
              className="press-btn inline-flex h-10 items-center gap-2 rounded-[10px] bg-pink-228 hover:bg-pink-vivid px-4 text-[13px] font-semibold text-white"
            >
              <GuidanceIcon name="more-add-plus" size={15} />
              <span>Load Samples</span>
            </button>
            <Link
              href="/"
              className="press-btn inline-flex h-10 items-center gap-2 rounded-[10px] bg-mortar px-4 text-[13px] font-medium text-spray hover:bg-mortar-hover"
            >
              <span>Browse Styles</span>
              <GuidanceIcon name="up-right-arrow" size={14} />
            </Link>
          </div>
        </div>
      ) : (
        <div
          className={`bg-white rounded-[4px] border border-hairline p-5 sm:p-7 shadow-xl shadow-black/10 ${
            paper === "label228"
              ? "w-full max-w-[560px] aspect-[6/4]"
              : paper === "letter"
              ? "w-full max-w-[440px] aspect-[8.5/11]"
              : "w-full max-w-[430px] aspect-[210/297]"
          }`}
        >
          <div
            className="grid h-full w-full gap-3"
            style={{
              gridTemplateColumns: `repeat(${effectiveCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${effectiveRows}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: totalSlots }).map((_, idx) => {
              const slap = tray[idx % tray.length];
              return (
                <div
                  key={`${slap.id}-${idx}`}
                  className={`flex items-center justify-center p-1.5 overflow-hidden ${
                    showCutGuides && paper !== "label228"
                      ? "border border-dashed border-black/20"
                      : ""
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={slap.dataUrl}
                    alt={slap.text}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              );
            })}
          </div>
        </div>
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
              className="pointer-events-auto spray-dock w-full max-w-[460px] rounded-[14px] p-4 sm:p-5"
            >
              {openPanel === "layout" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-1.5">
                    {PAPERS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPaper(p.id)}
                        className={`press-btn rounded-[8px] py-2 text-center ${
                          paper === p.id
                            ? "bg-pink-228 text-white"
                            : "bg-spray text-ash-dark hover:text-wall"
                        }`}
                      >
                        <span className="block text-[12px] font-medium">
                          {p.label}
                        </span>
                        <span className="block font-mono text-[10px] opacity-75">
                          {p.spec}
                        </span>
                      </button>
                    ))}
                  </div>

                  {paper !== "label228" ? (
                    <div className="space-y-4 border-t border-hairline-dark pt-3.5">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[12px]">
                            <span className="text-ash-dark">Columns</span>
                            <span className="font-mono text-[11px] text-wall">
                              {columns}
                            </span>
                          </div>
                          <input
                            type="range"
                            className="pink-range"
                            min={1}
                            max={4}
                            value={columns}
                            onChange={(e) => setColumns(Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[12px]">
                            <span className="text-ash-dark">Rows</span>
                            <span className="font-mono text-[11px] text-wall">
                              {rows}
                            </span>
                          </div>
                          <input
                            type="range"
                            className="pink-range"
                            min={1}
                            max={6}
                            value={rows}
                            onChange={(e) => setRows(Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[12px] text-ash-dark">
                          Cut guides
                        </span>
                        <button
                          type="button"
                          aria-pressed={showCutGuides}
                          onClick={() => setShowCutGuides((v) => !v)}
                          className={`press-btn rounded-[7px] px-3 py-1 font-mono text-[11px] ${
                            showCutGuides
                              ? "bg-pink-228 text-white"
                              : "bg-spray text-ash-dark"
                          }`}
                        >
                          {showCutGuides ? "ON" : "OFF"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {openPanel === "tray" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-wall">
                      Saved ({tray.length})
                    </span>
                    {tray.length > 0 ? (
                      <button
                        type="button"
                        onClick={clearTray}
                        className="text-[12px] text-ash-dark hover:text-wall"
                      >
                        Clear all
                      </button>
                    ) : null}
                  </div>

                  {tray.length === 0 ? (
                    <p className="py-3 text-center text-[12px] text-ash-dark">
                      No saved slaps.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-[220px] overflow-y-auto">
                      {tray.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-[8px] bg-spray p-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded-[5px] bg-spray-stage p-1">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.dataUrl}
                                alt={item.text}
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>
                            <span className="truncate text-[12px] font-medium text-wall">
                              {item.text}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromTray(item.id)}
                            aria-label={`Remove ${item.text}`}
                            className="p-1 text-ash-dark hover:text-wall press-btn"
                          >
                            <GuidanceIcon name="bin" size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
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
        <div className="pointer-events-auto spray-dock flex items-center gap-1 rounded-[14px] p-1.5">
          <button
            type="button"
            onClick={() =>
              setOpenPanel((p) => (p === "layout" ? null : "layout"))
            }
            className={`press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium ${
              openPanel === "layout"
                ? "bg-pink-228 text-white"
                : "text-ash-dark hover:bg-spray-hover hover:text-wall"
            }`}
          >
            <GuidanceIcon name="settings" size={16} />
            <span>Layout</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPanel((p) => (p === "tray" ? null : "tray"))}
            className={`press-btn flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-medium ${
              openPanel === "tray"
                ? "bg-pink-228 text-white"
                : "text-ash-dark hover:bg-spray-hover hover:text-wall"
            }`}
          >
            <GuidanceIcon name="folder" size={16} />
            <span>Tray</span>
            <span className="font-mono text-[10px] opacity-80">
              {tray.length}
            </span>
          </button>

          <span className="mx-1 h-5 w-[1px] bg-hairline-dark" />

          <button
            type="button"
            disabled={tray.length === 0 || exporting}
            onClick={handleExportPdf}
            className={`press-btn inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-[12px] font-semibold ${
              tray.length > 0 && !exporting
                ? "bg-pink-228 hover:bg-pink-vivid text-white"
                : "bg-spray-hover text-ash-dark/50 cursor-not-allowed"
            }`}
          >
            <GuidanceIcon name="down-arrow" size={15} />
            <span>{exporting ? "Building..." : "Export PDF"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
