"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StylePreset } from "@/presets/types";
import { presetToConfig } from "@/presets/catalog";
import { sharedStickerEngine } from "@/engine/webglPipeline";
import { runViewTransition } from "@/lib/viewTransition";
import { GuidanceIcon } from "./GuidanceIcon";

interface SpecimenCardProps {
  preset: StylePreset;
  liveText: string;
  featured?: boolean;
}

export function SpecimenCard({
  preset,
  liveText,
  featured,
}: SpecimenCardProps) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  const effectiveText =
    liveText.trim().length > 0 ? liveText : preset.defaultText;

  useEffect(() => {
    let cancelled = false;
    const width = featured ? 840 : 620;
    const height = featured ? 440 : 400;

    const render = () => {
      if (cancelled || !canvasRef.current) return;
      const cfg = presetToConfig(preset, effectiveText);
      sharedStickerEngine.renderToCanvas(
        canvasRef.current,
        cfg,
        width,
        height,
        0.24,
        0.28
      );
      setReady(true);
    };

    // Render immediately so cards never stay blank, then upgrade once fonts arrive
    const timer = window.setTimeout(() => {
      if (!cancelled) requestAnimationFrame(render);
      if (typeof document !== "undefined" && document.fonts) {
        document.fonts
          .load(`${preset.config.fontWeight} 48px "${preset.config.fontFamily}"`)
          .catch(() => null)
          .finally(() => {
            if (!cancelled) requestAnimationFrame(render);
          });
        document.fonts.ready.then(() => {
          if (!cancelled) requestAnimationFrame(render);
        });
      }
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [preset, effectiveText, featured]);

  const handleOpen = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    runViewTransition(() => {
      router.push(`/studio/${preset.slug}`);
    });
  };

  return (
    <Link
      href={`/studio/${preset.slug}`}
      onClick={handleOpen}
      className={`specimen-item group flex flex-col rounded-[12px] bg-steel/45 hover:bg-steel transition-colors duration-200 p-4 sm:p-5 ${
        featured ? "md:col-span-2" : ""
      }`}
    >
      {/* Borderless Open Sticker Floating Field */}
      <div className="flex h-[215px] sm:h-[240px] w-full items-center justify-center p-1">
        <div className="specimen-float flex h-full w-full items-center justify-center">
          <canvas
            ref={canvasRef}
            className={`max-h-full max-w-full object-contain transition-opacity duration-200 ${
              ready ? "opacity-100" : "opacity-0"
            }`}
            aria-label={`${preset.name} preview`}
          />
        </div>
      </div>

      {/* Quiet Editorial Caption */}
      <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-hairline">
        <h3 className="text-[14px] font-medium tracking-[-0.01em] text-alloy group-hover:text-white transition-colors duration-150 truncate">
          {preset.name}
        </h3>
        <GuidanceIcon
          name="up-right-arrow"
          size={15}
          className="shrink-0 text-pewter group-hover:text-cobalt transition-colors duration-150"
        />
      </div>
    </Link>
  );
}
