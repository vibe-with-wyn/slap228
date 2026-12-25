"use client";

import { useEffect, useRef } from "react";
import type { BackdropType, StickerConfig } from "@/presets/types";
import {
  renderTypographyPass,
  type TypographyPassResult,
} from "@/engine/typographyPass";
import { sharedStickerEngine } from "@/engine/webglPipeline";

interface StudioCanvasProps {
  config: StickerConfig;
  backdrop: BackdropType;
  lightRef: React.MutableRefObject<{ x: number; y: number }>;
  dockOpen?: boolean;
  onStageClick?: () => void;
}

const BACKDROP_CLASS: Record<BackdropType, string> = {
  mat: "stage-titanium",
  paper: "stage-paper",
  pole: "stage-metal",
  laptop: "stage-desk",
};

const STAGE_W = 1200;
const STAGE_H = 800;

export function StudioCanvas({
  config,
  backdrop,
  lightRef,
  dockOpen = false,
  onStageClick,
}: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const passRef = useRef<TypographyPassResult | null>(null);
  const configRef = useRef<StickerConfig>(config);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    configRef.current = config;
    let cancelled = false;

    const runRender = () => {
      if (cancelled || !canvasRef.current) return;
      const pass = renderTypographyPass(config, STAGE_W, STAGE_H);
      passRef.current = pass;
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        pass.compositeCanvas,
        pass.faceMaskCanvas,
        pass.substrateMaskCanvas,
        config,
        STAGE_W,
        STAGE_H,
        lightRef.current.x,
        lightRef.current.y
      );
    };

    if (typeof document !== "undefined" && document.fonts) {
      document.fonts
        .load(`${config.fontWeight} 64px "${config.fontFamily}"`)
        .catch(() => null)
        .finally(() => {
          if (!cancelled) requestAnimationFrame(runRender);
        });
    } else {
      requestAnimationFrame(runRender);
    }

    return () => {
      cancelled = true;
    };
  }, [config, lightRef]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!passRef.current || !canvasRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    lightRef.current = { x: nx, y: ny };

    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (!passRef.current || !canvasRef.current) return;
      sharedStickerEngine.shadePassToCanvas(
        canvasRef.current,
        passRef.current.compositeCanvas,
        passRef.current.faceMaskCanvas,
        passRef.current.substrateMaskCanvas,
        configRef.current,
        STAGE_W,
        STAGE_H,
        lightRef.current.x,
        lightRef.current.y
      );
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      onClick={onStageClick}
      onPointerMove={handlePointerMove}
      className={`relative flex flex-1 w-full items-center justify-center overflow-hidden select-none pb-20 pt-16 px-6 ${BACKDROP_CLASS[backdrop]}`}
    >
      <canvas
        ref={canvasRef}
        className={`relative z-10 max-h-[70vh] max-w-[90vw] lg:max-w-[960px] object-contain transition-transform duration-200 ease-out ${
          dockOpen ? "-translate-y-[17vh] scale-[0.66]" : "translate-y-0 scale-100"
        }`}
        aria-label={`Sticker preview: ${config.text}`}
      />
    </div>
  );
}
