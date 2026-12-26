import { Suspense } from "react";
import type { Metadata } from "next";
import { STYLE_PRESETS, getPresetBySlug } from "@/presets/catalog";
import { RANSOM_FONT_FAMILIES, buildGoogleFontsUrl } from "@/presets/fonts";
import { StudioClient } from "@/components/StudioClient";

export function generateStaticParams() {
  return [
    ...STYLE_PRESETS.map((preset) => ({ style: preset.slug })),
    { style: "blank" },
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ style: string }>;
}): Promise<Metadata> {
  const { style } = await params;
  const preset = getPresetBySlug(style);
  return {
    title: `${preset.name} | Slap228`,
    description: `${preset.shortNote}. Rewrite the tag, stack chrome or foil, and export clean 300 DPI PNG, WebP, SVG, or 228 sheets without a login screen.`,
  };
}

export default async function StudioPage({
  params,
}: {
  params: Promise<{ style: string }>;
}) {
  const { style } = await params;
  const preset = getPresetBySlug(style);

  // Load ONLY the active preset's font(s) in parallel with initial HTML/JS.
  const families =
    preset.config.material === "ransom"
      ? [preset.config.fontFamily, ...RANSOM_FONT_FAMILIES]
      : [preset.config.fontFamily];
  const fontUrl = buildGoogleFontsUrl(families);

  return (
    <>
      {fontUrl ? (
        <link rel="stylesheet" href={fontUrl} precedence="default" />
      ) : null}
      <Suspense
        fallback={
          <div className="mx-auto flex w-full max-w-[1440px] flex-1 items-center justify-center p-12 text-[13px] text-ash">
            Setting up the press...
          </div>
        }
      >
        <StudioClient key={preset.id} preset={preset} />
      </Suspense>
    </>
  );
}
