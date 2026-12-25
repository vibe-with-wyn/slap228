import { STYLE_PRESETS } from "@/presets/catalog";
import { buildGoogleFontsUrl } from "@/presets/fonts";
import { HomeClient } from "@/components/HomeClient";

// Preload ONLY the 5 above-the-fold sticker fonts in parallel with initial HTML/JS.
// Remaining fonts load lazily on demand as cards scroll into view.
const ABOVE_FOLD_FONTS_URL = buildGoogleFontsUrl(
  STYLE_PRESETS.slice(0, 5).map((p) => p.config.fontFamily)
);

export default function HomePage() {
  return (
    <>
      {ABOVE_FOLD_FONTS_URL ? (
        <link
          rel="stylesheet"
          href={ABOVE_FOLD_FONTS_URL}
          precedence="default"
        />
      ) : null}
      <HomeClient />
    </>
  );
}
