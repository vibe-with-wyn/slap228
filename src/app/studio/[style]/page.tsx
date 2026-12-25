import { Suspense } from "react";
import type { Metadata } from "next";
import { STYLE_PRESETS, getPresetBySlug } from "@/presets/catalog";
import { StudioClient } from "@/components/StudioClient";

export function generateStaticParams() {
  return STYLE_PRESETS.map((preset) => ({ style: preset.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ style: string }>;
}): Promise<Metadata> {
  const { style } = await params;
  const preset = getPresetBySlug(style);
  return {
    title: `${preset.name} Sticker Maker | Slap228`,
    description: `${preset.shortNote}. Customize and export high-resolution transparent PNG, 512px WebP, SVG, and printable Label 228 sheets.`,
  };
}

export default async function StudioPage({
  params,
}: {
  params: Promise<{ style: string }>;
}) {
  const { style } = await params;
  const preset = getPresetBySlug(style);

  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 items-center justify-center p-12 text-[13px] text-muted">
          Loading studio...
        </div>
      }
    >
      <StudioClient key={preset.id} preset={preset} />
    </Suspense>
  );
}
