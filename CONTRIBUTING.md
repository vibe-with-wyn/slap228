# Contributing to Slap228

Bug fixes, new sticker packs, shader work, typography cuts, mobile ergonomics, and performance improvements are all welcome. If you plan to change how the canvas or studio works in a big way, open an issue first so we can align on the approach before you spend an evening building it.

## Local setup

Full environment and deployment notes live in [SETUP.md](./SETUP.md). The short version:

```bash
npm install
npm run dev
```

Slap228 runs as a 100% client-side Next.js static export (`output: "export"`) deployed to Cloudflare Workers Static Assets. There is no backend server, database, or API key required.

Before opening a pull request, run:

```bash
npm run lint
npm run build
```

`npm run build` runs `scripts/build-with-stamp.mjs`, which builds the static `out/` bundle, stamps `out/sw.js` with the build ID, and generates `out/version.json` for PWA update detection.

## House rules

Slap228 follows a few strict rules so it stays fast, local-first, and true to street sticker culture:

1. **Zero AI, zero login walls, zero watermarks.** Everything must run locally in the browser (Canvas 2D, WebGL2, IndexedDB, and `pdf-lib`). Do not add remote generation APIs, tracking scripts, or account gates.
2. **Keep the 60/30/10 palette and architectural UI.** Use the Wall / Spray Ink / Hot Pink token system in `src/app/globals.css`, sharp corners (`6px` to `14px`), and hairline borders.
3. **No sparkle, wand, or magic icons anywhere.** Use inline Streamline Guidance icons via `src/components/GuidanceIcon.tsx` (`strokeWidth={2.35}`).
4. **Keep canvas layers independent and GPU-composited.** Dragging, scaling, rotating, panning, pinching, or marquee-selecting on the board must mutate DOM transforms directly without triggering per-frame React re-renders or canvas redraws on sibling layers.
5. **Respect font and asset licenses.** Only add fonts or sticker assets that are commercially safe (SIL OFL, CC0, MIT, Apache 2.0, or original work) and document new self-hosted font licenses in `public/fonts/stickers/LICENSES.md`.
6. **Protect the $0 Cloudflare Workers free tier.** Keep `output: "export"` + `trailingSlash: true` intact, avoid heavy client dependencies, and store user drafts, Tray slaps, and uploads locally in IndexedDB (`src/lib/indexedDbStorage.ts`).
7. **Keep copy human and direct.** App UI, toasts, and docs stay sharp and slightly sarcastic without generic AI cliches or em dashes.

## Adding templates, shapes, or stickers

- **Style presets:** Defined in `src/presets/catalog.ts`. Avoid redundant templates that are just minor color swaps of an existing cut.
- **Raw shapes & blank labels:** Defined in `src/engine/rawShapes.ts` and mirrored in `src/components/ComponentLibraryPanel.tsx`.
- **Built-in stickers:** Registered in `src/engine/stickerLibrary.ts` (keep raster assets optimized as WebP under `public/stickers/`).
- **Curated fonts:** Registered in `src/presets/fonts.ts` and loaded on demand through `src/lib/fontLoader.ts`.
- **Export parity:** Any visual effect added to the live canvas (`StudioCanvas.tsx` / `IndependentStampLayer.tsx`) must render identically in 300 DPI exports (`src/engine/typographyPass.ts` and `src/export/exporters.ts`).

## Branches and commits

- Always branch off `main` using a clear prefix: `feat/`, `fix/`, `perf/`, `docs/`, or `chore/`.
- Keep each pull request focused on one change.
- Use concise Conventional Commit messages (for example, `fix(canvas): keep mobile pinch inside stage bounds`, `feat(pwa): add build-stamped service worker`, `docs: add contributing guide`).

## Pull request checklist

- `npm run lint` and `npm run build` pass with zero errors or warnings.
- Tested both desktop (`1440x900` / `1280x720`) and mobile (`360x800` / `390x844`) views with zero console errors and zero horizontal overflow.
- Live canvas changes match 300 DPI PNG, WebP, SVG, and PDF sheet exports.
- No secrets, `.env` files, or temporary scratch artifacts are included in the diff.
- If you added new static routes or changed caching rules, check `public/sw.js` and `public/_headers`.
- Include a short summary of what changed and how you verified it in the PR description.

## Reporting bugs

When filing a bug report, include:

- Your device and browser (for example, Chrome on Android, Safari PWA on iOS, or Brave on Windows)
- The route or template you were using (for example, `/studio/blank` or `/studio/mop-handstyle`)
- Steps to reproduce, what you expected, and what actually happened
- A screenshot or browser console error if available

## License

By contributing to Slap228, you agree that your contributions will be licensed under the terms in [LICENSE](./LICENSE).
