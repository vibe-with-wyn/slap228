"use client";

import { useEffect, useState } from "react";
import type { StickerConfig } from "@/presets/types";
import {
  copyPngToClipboard,
  exportChatStickerWebP,
  exportCutReadySvg,
  exportPng300Dpi,
} from "@/export/exporters";
import { useSlapStore } from "@/store/useSlapStore";
import { GuidanceIcon, type GuidanceIconName } from "./GuidanceIcon";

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
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    title: string
  ) => {
    try {
      setBusy(key);
      await fn();
      pushToast(title);
      onClose();
    } catch {
      pushToast("Browser choked on that", "Grab the PNG download instead.");
    } finally {
      setBusy(null);
    }
  };

  const handleExport = (key: string) => {
    const lx = lightRef.current.x;
    const ly = lightRef.current.y;
    if (key === "copy") {
      runAction(
        "copy",
        async () => {
          const ok = await copyPngToClipboard(config, lx, ly);
          if (!ok) throw new Error("Clipboard unavailable");
        },
        "Copied. Go paste it."
      );
    } else if (key === "png") {
      runAction(
        "png",
        () => exportPng300Dpi(config, lx, ly),
        "300 DPI PNG bagged. Zero watermark."
      );
    } else if (key === "webp") {
      runAction(
        "webp",
        () => exportChatStickerWebP(config, lx, ly),
        "WebP packed. Ruin the group chat."
      );
    } else if (key === "svg") {
      runAction(
        "svg",
        () => exportCutReadySvg(config, lx, ly),
        "SVG bagged. Fire up the plotter."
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
    busyTitle: string;
    hint: string;
    tag: string;
    primary?: boolean;
  }[] = [
    {
      key: "copy",
      icon: "send",
      title: "Copy PNG",
      busyTitle: "Grabbing...",
      hint: "Paste straight into Stories, IG, or Discord before you overthink it",
      tag: "PNG",
      primary: true,
    },
    {
      key: "png",
      icon: "down-arrow",
      title: "Download PNG",
      busyTitle: "Pressing...",
      hint: "300 DPI transparent vinyl file. Print shop will actually respect you",
      tag: "300 DPI",
    },
    {
      key: "webp",
      icon: "image",
      title: "Chat sticker",
      busyTitle: "Packing...",
      hint: "512x512 WebP so your group chat finally gets decent stickers",
      tag: "WEBP",
    },
    {
      key: "svg",
      icon: "paper",
      title: "Download SVG",
      busyTitle: "Wrapping...",
      hint: "Clean vector wrapper for Cricut, Silhouette, or whatever cutter you own",
      tag: "SVG",
    },
    {
      key: "tray",
      icon: "more-add-plus",
      title: "Stash in tray",
      busyTitle: "Stashing...",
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
        onClick={onClose}
        className="anim-fade absolute inset-0 bg-black/65 backdrop-blur-xs"
      />

      <div className="anim-pop-up relative z-10 w-full max-w-[400px] spray-dock rounded-[14px] overflow-hidden">
            <div className="flex items-center justify-between border-b border-hairline-dark px-5 py-4">
              <h2 className="font-display text-[22px] leading-none text-wall">
                export slap
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="press-btn flex h-8 w-8 items-center justify-center rounded-[8px] text-ash-dark hover:bg-spray-hover hover:text-wall"
              >
                <GuidanceIcon name="remove-x-cross" size={15} />
              </button>
            </div>

            <div className="p-2 space-y-1">
              {rows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  disabled={busy !== null}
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
                        {busy === row.key ? row.busyTitle : row.title}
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
      </div>
    </div>
  );
}
