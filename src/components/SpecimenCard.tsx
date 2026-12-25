"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StylePreset } from "@/presets/types";
import { presetToConfig } from "@/presets/catalog";
import { sharedStickerEngine } from "@/engine/webglPipeline";
import { loadFontsForConfig } from "@/lib/fontLoader";
import {
  buildPreviewCacheKey,
  getCachedPreview,
  schedulePreviewRender,
  setCachedPreview,
} from "@/lib/previewCache";
import { runViewTransition } from "@/lib/viewTransition";
import { GuidanceIcon } from "./GuidanceIcon";

interface SpecimenCardProps {
  preset: StylePreset;
  liveText: string;
  featured?: boolean;
  priority?: boolean;
}

export function SpecimenCard({
  preset,
  liveText,
  featured,
  priority = false,
}: SpecimenCardProps) {
  const router = useRouter();
  const cardRef = useRef<HTMLAnchorElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(priority);
  const [ready, setReady] = useState(false);

  const effectiveText =
    liveText.trim().length > 0 ? liveText : preset.defaultText;

  // Viewport-gated lazy rendering: defer off-screen cards until scrolled near
  useEffect(() => {
    if (inView) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setInView(true));
      return () => cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "260px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [inView]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let cancelQueue: (() => void) | null = null;

    const width = featured ? 640 : 460;
    const height = featured ? 336 : 296;
    const cacheKey = buildPreviewCacheKey(
      preset.id,
      effectiveText,
      width,
      height
    );

    // 1. Instant 0ms LRU cache hit (tab switch, shuffle back, or back nav)
    const cached = getCachedPreview(cacheKey);
    if (cached && canvasRef.current) {
      const target = canvasRef.current;
      if (target.width !== width) target.width = width;
      if (target.height !== height) target.height = height;
      const ctx = target.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(cached, 0, 0);
      }
      const rafId = requestAnimationFrame(() => {
        if (!cancelled) setReady(true);
      });
      return () => {
        cancelled = true;
        cancelAnimationFrame(rafId);
      };
    }

    // 2. Load only this preset's font once, then queue a single frame-paced render
    const cfg = presetToConfig(preset, effectiveText);
    loadFontsForConfig(cfg).finally(() => {
      if (cancelled) return;
      cancelQueue = schedulePreviewRender(preset.id, () => {
        if (cancelled || !canvasRef.current) return;
        sharedStickerEngine.renderToCanvas(
          canvasRef.current,
          cfg,
          width,
          height,
          0.24,
          0.28,
          { fastPreview: true }
        );
        setCachedPreview(cacheKey, canvasRef.current);
        setReady(true);
      });
    });

    return () => {
      cancelled = true;
      cancelQueue?.();
    };
  }, [inView, preset, effectiveText, featured]);

  const handleOpen = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    runViewTransition(() => {
      router.push(`/studio/${preset.slug}`);
    });
  };

  return (
    <Link
      ref={cardRef}
      href={`/studio/${preset.slug}`}
      onClick={handleOpen}
      className={`specimen-item group flex flex-col rounded-[14px] bg-brick p-3 border border-hairline hover:border-spray/35 transition-colors duration-200 ${
        featured ? "md:col-span-2" : ""
      }`}
    >
      {/* Spray-Black Floating Artwork Field so white die-cuts & neon glow */}
      <div className="flex h-[215px] sm:h-[240px] w-full items-center justify-center rounded-[10px] bg-spray-stage p-2">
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
      <div className="mt-3 flex items-center justify-between gap-2 px-1.5 pb-1">
        <h3 className="text-[14px] font-medium tracking-[-0.01em] text-spray truncate">
          {preset.name}
        </h3>
        <GuidanceIcon
          name="up-right-arrow"
          size={15}
          className="shrink-0 text-ash group-hover:text-pink-228 transition-colors duration-150"
        />
      </div>
    </Link>
  );
}
