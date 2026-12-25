# Slap228 Setup & Instructions

Technical instructions for running, building, and working on Slap228 locally.

## Requirements

- Node.js 20+
- npm 10+
- A modern browser with WebGL2 support (falls back to Canvas2D automatically if unavailable)

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start the Next.js development server (Turbopack) |
| `npm run build` | Run TypeScript checks and build the optimized production bundle |
| `npm run start` | Serve the production build locally |
| `npm run lint` | Run ESLint across the repository |

## App Routes

- `/` : Live specimen wall with 16 street-culture presets, category filtering, and shuffle tags.
- `/studio/[style]` : Full-bleed sticker editor with floating docks (`Text`, `Style`, `Finish`, `Accents`, `Surface`, `Tray`), undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z`), URL remix sharing (`?r=...`), and multi-format export.
- `/tools/diecut` : Upload any transparent PNG, WebP, or SVG to add smooth vinyl die-cut borders, holographic foil, grit textures, or Label 228 / Eggshell card frames.
- `/tools/sheet` : Arrange slaps saved in the browser tray onto printable A4, US Letter, or 4x6 thermal Label 228 PDF sheets.

## Exports

All rendering and exporting runs locally in the browser:

- **Clipboard PNG**: Transparent PNG copied via the Clipboard API.
- **300 DPI PNG**: High-resolution transparent PNG (`2200x1460`, auto-trimmed).
- **Chat Sticker**: `512x512` transparent WebP sized for Telegram and WhatsApp.
- **SVG**: Cut-ready SVG wrapper embedding the rendered high-resolution artwork.
- **Print Sheet PDF**: Generated on demand with dynamically imported `pdf-lib` (`1600x1080` high-res PNG re-render per typography slap).

## Project Structure

```text
src/
  app/            Next.js App Router pages, layouts, and global styles
  components/     UI components, Studio docks, Die-Cut tool, Sheet packager, inline Guidance icons
  engine/         2D typography layout, smooth vinyl contours, ornaments, substrates, shared WebGL2 pipeline
  export/         PNG, WebP, SVG, clipboard, and lazy-loaded PDF sheet exporters
  lib/            LRU preview cache, on-demand font loader, View Transitions helper
  presets/        16 curated presets, 23 Google Font specs, TypeScript types
  store/          Zustand local tray store and URL remix encoder/decoder
public/
  fonts/          Dirtyline 36daysoftype 2022 WOFF2 and license
```

## Notes

- **Zero backend / zero accounts**: Saved slaps live in browser `localStorage` under `slap228-local-v1`.
- **Caching**: Homepage cards use a bounded 64-entry in-memory LRU cache, Studio caches uploaded WebGL2 textures across pointer movements, Google Fonts load per route on demand, and `/fonts/*` serves immutable `Cache-Control` headers.
- **Resetting local dev cache**: If Next.js dev ever reports a stale Turbopack module after dependency changes, stop `npm run dev`, remove `.next`, and start `npm run dev` again.
