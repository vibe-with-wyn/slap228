"use client";

import { useEffect, useState } from "react";
import type { StickerConfig } from "@/presets/types";
import {
  copyPngToClipboard,
  exportChatStickerWebP,
  exportCutReadySvg,
  exportPng300Dpi,
  type ExportProgressCallback,
} from "@/export/exporters";
import { useSlapStore } from "@/store/useSlapStore";
import { GuidanceIcon, type GuidanceIconName } from "./GuidanceIcon";
import {
  ExportProgressPanel,
  type ExportProgressState,
} from "./ExportProgressBar";

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  config: StickerConfig;
  lightRef: React.RefObject<{ x: number; y: number }>;
  onSaveToTray: () => void;
}

export function ExportDialog({
  open,
  onClose,
  config,
  lightRef,
  onSaveToTray,
}: ExportDialogProps) {
  const pushToast = useSlapStore((s) => s.pushToast);
  const [progress, setProgress] = useState<ExportProgressState | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !progress) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, progress]);

  const runAction = async (
    titleLabel: string,
    fn: (onProgress: ExportProgressCallback) => Promise<void>,
    toastTitle: string,
    toastDetail?: string
  ) => {
    const onProgress: ExportProgressCallback = (percent, stage) => {
      setProgress({ title: titleLabel, percent, stage });
    };
    setProgress({ title: titleLabel, percent: 8, stage: "Shaking the can..." });
    try {
      await fn(onProgress);
      setProgress({
        title: titleLabel,
        percent: 100,
        stage: "Done. Take it and run.",
      });
      await new Promise((r) => window.setTimeout(r, 260));
      pushToast(toastTitle, toastDetail);
      setProgress(null);
      onClose();
    } catch {
      setProgress(null);
      pushToast("Browser tripped over that one", "Hit Download PNG instead.");
    }
  };

  const handleExport = (key: string) => {
    const lx = lightRef.current.x;
    const ly = lightRef.current.y;
    if (key === "copy") {
      // Trigger copyPngToClipboard synchronously on the click gesture!
      const onProgress: ExportProgressCallback = (percent, stage) => {
        setProgress({ title: "Copying PNG", percent, stage });
      };
      setProgress({
        title: "Copying PNG",
        percent: 10,
        stage: "Holding the clipboard open...",
      });
      const writePromise = copyPngToClipboard(config, lx, ly, onProgress);
      void writePromise
        .then(async (ok) => {
          if (!ok) throw new Error("Clipboard unavailable");
          setProgress({
            title: "Copying PNG",
            percent: 100,
            stage: "In your clipboard. Go paste it.",
          });
          await new Promise((r) => window.setTimeout(r, 260));
          pushToast("In your clipboard", "Go plaster it everywhere.");
          setProgress(null);
          onClose();
        })
        .catch(() => {
          setProgress(null);
          pushToast(
            "Your browser gatekept the clipboard",
            "Hit Download PNG right below instead."
          );
        });
    } else if (key === "png") {
      void runAction(
        "Pressing 300 DPI PNG",
        (cb) => exportPng300Dpi(config, lx, ly, cb),
        "300 DPI PNG bagged",
        "Not a watermark in sight."
      );
    } else if (key === "webp") {
      void runAction(
        "Packing Chat Slap",
        (cb) => exportChatStickerWebP(config, lx, ly, cb),
        "WebP packed",
        "Go hijack the group chat."
      );
    } else if (key === "svg") {
      void runAction(
        "Cutting Plotter SVG",
        (cb) => exportCutReadySvg(config, lx, ly, cb),
        "SVG bagged",
        "Feed the cutter."
      );
    } else if (key === "tray") {
      onSaveToTray();
      onClose();
    }
  };

  const rows: {
    key: string;
    icon: GuidanceIconName;
    title: string;
    hint: string;
    tag: string;
    primary?: boolean;
  }[] = [
    {
      key: "copy",
      icon: "send",
      title: "Copy PNG",
      hint: "Paste straight into Stories, IG, or Discord before you overthink it",
      tag: "PNG",
      primary: true,
    },
    {
      key: "png",
      icon: "down-arrow",
      title: "Download PNG",
      hint: "300 DPI transparent vinyl file. Print shop will actually respect you",
      tag: "300 DPI",
    },
    {
      key: "webp",
      icon: "image",
      title: "Chat sticker",
      hint: "512x512 WebP so your group chat finally gets decent stickers",
      tag: "WEBP",
    },
    {
      key: "svg",
      icon: "paper",
      title: "Download SVG",
      hint: "Clean vector wrapper for Cricut, Silhouette, or whatever cutter you own",
      tag: "SVG",
    },
    {
      key: "tray",
      icon: "more-add-plus",
      title: "Stash in tray",
      hint: "Park it here for a full printable slap sheet run",
      tag: "SHEET",
    },
  ];

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export sticker"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={() => {
          if (!progress) onClose();
        }}
        className="anim-fade absolute inset-0 bg-black/65 backdrop-blur-xs"
      />

      <div className="anim-pop-up relative z-10 w-full max-w-[400px] spray-dock rounded-[14px] overflow-hidden">
        <div className="flex items-center justify-between border-b border-hairline-dark px-5 py-4">
          <h2 className="font-display text-[22px] leading-none text-wall">
            export slap
          </h2>
          {!progress ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="press-btn flex h-8 w-8 items-center justify-center rounded-[8px] text-ash-dark hover:bg-spray-hover hover:text-wall"
            >
              <GuidanceIcon name="remove-x-cross" size={15} />
            </button>
          ) : null}
        </div>

        {progress ? (
          <ExportProgressPanel progress={progress} />
        ) : (
          <div className="p-2 space-y-1">
            {rows.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => handleExport(row.key)}
                className="press-btn flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-3 text-left hover:bg-spray-hover transition-colors duration-150"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] ${
                      row.primary
                        ? "bg-pink-228 text-white"
                        : "bg-spray text-wall"
                    }`}
                  >
                    <GuidanceIcon name={row.icon} size={17} />
                  </span>
                  <div>
                    <p className="text-[14px] font-medium text-wall">
                      {row.title}
                    </p>
                    <p className="text-[12px] text-ash-dark">{row.hint}</p>
                  </div>
                </div>
                <span
                  className={`font-mono text-[10px] ${
                    row.primary
                      ? "text-pink-vivid font-semibold"
                      : "text-ash-dark"
                  }`}
                >
                  {row.tag}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
