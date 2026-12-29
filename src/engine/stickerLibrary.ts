import type { StampCategory, StickerStamp } from "@/presets/types";
import { registerStampRenderer } from "./stampRegistry";
import {
  applyColorMapToCanvas,
  extractImageColorPalette,
  hasActiveColorMap,
} from "./colorRemap";
import { drawRawShape } from "./rawShapes";
import { drawFreehandStroke } from "./freehandStroke";
import { drawStyledTextStamp } from "./styledTextStamp";
import { applyInkEffectToCanvas, drawClippedImage } from "./imagePrep";
import {
  fetchCachedImageUrl,
  getCachedImageUrlSync,
  resolveAssetUrl,
} from "@/lib/assetCache";

export interface VectorColorPart {
  key: string;
  label: string;
  defaultColor: string;
}

/**
 * Returns named detail color slots for any built-in vector sticker so users
 * can recolor specific features (hair, skin, tongue, cap, ink, etc.).
 */
export function getVectorColorParts(
  kind: string,
  color: string,
  accent: string
): VectorColorPart[] {
  switch (kind) {
    case "spiky-punk":
      return [
        { key: "primary", label: "Hair", defaultColor: color },
        { key: "skin", label: "Skin", defaultColor: "#F5E4C3" },
        { key: "accent", label: "Tongue", defaultColor: accent },
        { key: "gold", label: "Jewelry", defaultColor: "#EAB308" },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "spiky-sketch":
      return [
        { key: "primary", label: "Hair", defaultColor: color },
        { key: "accent", label: "Face", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "street-ghost":
      return [
        { key: "primary", label: "Body", defaultColor: color },
        { key: "accent", label: "Grin", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "skull-spray":
      return [
        { key: "primary", label: "Skull", defaultColor: color },
        { key: "accent", label: "Pupils", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "two-face-masks":
      return [
        { key: "primary", label: "Masks", defaultColor: color },
        { key: "accent", label: "Yin-Yang", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "acid-melt-smile":
      return [
        { key: "primary", label: "Face", defaultColor: color },
        { key: "accent", label: "Tongue", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "spray-can":
      return [
        { key: "primary", label: "Spray / Label", defaultColor: color },
        { key: "accent", label: "Can Body", defaultColor: accent },
        { key: "shoulder", label: "Metal Top", defaultColor: "#CBD5E1" },
        { key: "cap", label: "Nozzle Cap", defaultColor: "#FFFFFF" },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "street-lighter":
      return [
        { key: "primary", label: "Body", defaultColor: color },
        { key: "accent", label: "Flame", defaultColor: accent },
        { key: "lever", label: "Lever", defaultColor: "#EF4444" },
        { key: "guard", label: "Metal Guard", defaultColor: "#D4D4D8" },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "graff-crown":
      return [
        { key: "primary", label: "Crown", defaultColor: color },
        { key: "accent", label: "Jewels", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "fat-cap-nozzle":
      return [
        { key: "primary", label: "Cap", defaultColor: color },
        { key: "accent", label: "Dot", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "eight-ball":
      return [
        { key: "primary", label: "Ball", defaultColor: color },
        { key: "accent", label: "Center", defaultColor: accent },
        { key: "ink", label: "Number / Ink", defaultColor: "#0D0C0F" },
      ];
    case "dripping-eye":
      return [
        { key: "primary", label: "Eyeball", defaultColor: color },
        { key: "accent", label: "Iris / Veins", defaultColor: accent },
        { key: "ink", label: "Pupil / Ink", defaultColor: "#0D0C0F" },
      ];
    case "street-flame":
      return [
        { key: "primary", label: "Outer Flame", defaultColor: color },
        { key: "accent", label: "Core", defaultColor: accent },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    case "cassette-tape":
      return [
        { key: "primary", label: "Shell", defaultColor: color },
        { key: "accent", label: "Label", defaultColor: accent },
        { key: "spools", label: "Spools", defaultColor: "#F8FAFC" },
        { key: "deck", label: "Deck", defaultColor: "#3F3F46" },
        { key: "ink", label: "Outline", defaultColor: "#0D0C0F" },
      ];
    default:
      return [
        { key: "primary", label: "Fill", defaultColor: color },
        { key: "accent", label: "Accent", defaultColor: accent },
      ];
  }
}

export interface BuiltInStickerDef {
  id: string;
  label: string;
  category: StampCategory;
  defaultColor: string;
  defaultAccent: string;
  defaultScale: number;
  defaultLayer: "back" | "front";
  /** Direct transparent WebP artwork path for exact inspo sticker cutouts */
  imageSrc?: string;
  /** Zero-based tile index inside /stickers/inspo-sprite-v2.webp (8x7 grid of 96x96 tiles) */
  spriteIndex?: number;
  source?: "inspo" | "vector";
}

export const INSPO_SPRITE_URL = resolveAssetUrl("/stickers/inspo-sprite-v2.webp");
export const INSPO_SPRITE_COLS = 8;
export const INSPO_SPRITE_ROWS = 7;

export const STAMP_CATEGORIES: { id: StampCategory; label: string }[] = [
  { id: "characters", label: "Characters" },
  { id: "props", label: "Graff Props" },
  { id: "flairs", label: "Tag Flairs" },
  { id: "icons", label: "Street Icons" },
];

const INSPO_STICKERS_RAW: BuiltInStickerDef[] = [
  { id: "inspo-1a", label: "Bandana Grillz", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1a.webp", source: "inspo" },
  { id: "inspo-1b", label: "Pink Durag", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1b.webp", source: "inspo" },
  { id: "inspo-1c", label: "Locs Grin", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1c.webp", source: "inspo" },
  { id: "inspo-1d", label: "Red Devil", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1d.webp", source: "inspo" },
  { id: "inspo-1e", label: "Kitty Dreads", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1e.webp", source: "inspo" },
  { id: "inspo-1f", label: "Graff Cap Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1f.webp", source: "inspo" },
  { id: "inspo-1g", label: "Orange Beanie", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1g.webp", source: "inspo" },
  { id: "inspo-1h", label: "Star Eyes", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1h.webp", source: "inspo" },
  { id: "inspo-1i", label: "Star Beanie", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/1i.webp", source: "inspo" },
  { id: "inspo-2", label: "Heavy Eyes", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/2.webp", source: "inspo" },
  { id: "inspo-3", label: "Melt Rick", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/3.webp", source: "inspo" },
  { id: "inspo-4", label: "Brain Pop", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.4, defaultLayer: "front", imageSrc: "/stickers/inspo/4.webp", source: "inspo" },
  { id: "inspo-5", label: "Holo Skull", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/5.webp", source: "inspo" },
  { id: "inspo-6", label: "Slime Eye", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/6.webp", source: "inspo" },
  { id: "inspo-7", label: "Sketch Daisy", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/7.webp", source: "inspo" },
  { id: "inspo-8", label: "Hypno Bart", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/8.webp", source: "inspo" },
  { id: "inspo-9", label: "Vamp Punk", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/9.webp", source: "inspo" },
  { id: "inspo-10", label: "Punk Not Death", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/10.webp", source: "inspo" },
  { id: "inspo-11", label: "Spiky Shades", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/11.webp", source: "inspo" },
  { id: "inspo-12", label: "Scribble Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/12.webp", source: "inspo" },
  { id: "inspo-13", label: "Rubber Hose", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/13.webp", source: "inspo" },
  { id: "inspo-14", label: "Grin Face", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/14.webp", source: "inspo" },
  { id: "inspo-15", label: "Spiky Grin", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/15.webp", source: "inspo" },
  { id: "inspo-16", label: "Pee Punk", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.4, defaultLayer: "front", imageSrc: "/stickers/inspo/16.webp", source: "inspo" },
  { id: "inspo-17", label: "Rebel Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/17.webp", source: "inspo" },
  { id: "inspo-18", label: "Get Mad", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.4, defaultLayer: "front", imageSrc: "/stickers/inspo/18.webp", source: "inspo" },
  { id: "inspo-19", label: "Own Enemy", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/19.webp", source: "inspo" },
  { id: "inspo-20", label: "Open Up", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/20.webp", source: "inspo" },
  { id: "inspo-21", label: "Beanie Scream", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.4, defaultLayer: "front", imageSrc: "/stickers/inspo/21.webp", source: "inspo" },
  { id: "inspo-22", label: "Eye Sunflower", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/22.webp", source: "inspo" },
  { id: "inspo-23", label: "Chrome Grillz", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.32, defaultLayer: "front", imageSrc: "/stickers/inspo/23.webp", source: "inspo" },
  { id: "inspo-24", label: "Braces Lips", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.32, defaultLayer: "front", imageSrc: "/stickers/inspo/24.webp", source: "inspo" },
  { id: "inspo-25", label: "No Sign", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/25.webp", source: "inspo" },
  { id: "inspo-26", label: "Bloodshot Eye", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/26.webp", source: "inspo" },
  { id: "inspo-27", label: "Tear Heart", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/27.webp", source: "inspo" },
  { id: "inspo-28", label: "Swirl Star", category: "flairs", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/28.webp", source: "inspo" },
  { id: "inspo-29", label: "Swear Bubble", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/29.webp", source: "inspo" },
  { id: "inspo-30", label: "Anger Pop", category: "flairs", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.26, defaultLayer: "front", imageSrc: "/stickers/inspo/30.webp", source: "inspo" },
  { id: "inspo-31", label: "Fang Smiley", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.32, defaultLayer: "front", imageSrc: "/stickers/inspo/31.webp", source: "inspo" },
  { id: "inspo-32", label: "Punk Walker", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/32.webp", source: "inspo" },
  { id: "inspo-33", label: "Skate Icon", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/33.webp", source: "inspo" },
  { id: "inspo-34", label: "Skate Grab", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/34.webp", source: "inspo" },
  { id: "inspo-35", label: "Runner", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/35.webp", source: "inspo" },
  { id: "inspo-36", label: "Backflip", category: "icons", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/36.webp", source: "inspo" },
  { id: "inspo-37", label: "Portrait Grain", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/37.webp", source: "inspo" },
  { id: "inspo-38", label: "Xerox Shades", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/38.webp", source: "inspo" },
  { id: "inspo-39", label: "Dream Man", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/39.webp", source: "inspo" },
  { id: "inspo-40", label: "This Is Not AI", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/40.webp", source: "inspo" },
  { id: "inspo-41", label: "Explicit Flat", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.34, defaultLayer: "front", imageSrc: "/stickers/inspo/41.webp", source: "inspo" },
  { id: "inspo-42", label: "Explicit Peel", category: "props", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/42.webp", source: "inspo" },
  { id: "inspo-43", label: "Pink Cap Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/43.webp", source: "inspo" },
  { id: "inspo-44", label: "Beanie Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/44.webp", source: "inspo" },
  { id: "inspo-45", label: "Halo Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.38, defaultLayer: "front", imageSrc: "/stickers/inspo/45.webp", source: "inspo" },
  { id: "inspo-46", label: "Blue Hair Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/46.webp", source: "inspo" },
  { id: "inspo-47", label: "Curly Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/47.webp", source: "inspo" },
  { id: "inspo-48", label: "Purple Cap Kid", category: "characters", defaultColor: "#FFFFFF", defaultAccent: "#090809", defaultScale: 0.36, defaultLayer: "front", imageSrc: "/stickers/inspo/48.webp", source: "inspo" },
];

export const INSPO_STICKERS: BuiltInStickerDef[] = INSPO_STICKERS_RAW.map(
  (item, idx) => ({ ...item, spriteIndex: idx })
);

export const STICKER_LIBRARY: BuiltInStickerDef[] = [
  {
    id: "slap228-kid",
    label: "Slap228 Kid",
    category: "characters",
    defaultColor: "#FFFFFF",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.38,
    defaultLayer: "front",
    imageSrc: "/slap228-nav-kid.webp",
    source: "inspo",
  },
  ...INSPO_STICKERS,
  // RECOLORABLE GRAFFITI VECTOR PROPS & TAG FLAIRS
  {
    id: "spiky-punk",
    label: "Spiky Punk",
    category: "characters",
    defaultColor: "#3B82A6",
    defaultAccent: "#F43F5E",
    defaultScale: 0.36,
    defaultLayer: "front",
  },
  {
    id: "spiky-sketch",
    label: "Grin Sketch",
    category: "characters",
    defaultColor: "#111113",
    defaultAccent: "#FFFFFF",
    defaultScale: 0.34,
    defaultLayer: "front",
  },
  {
    id: "street-ghost",
    label: "Slap Ghost",
    category: "characters",
    defaultColor: "#F8FAFC",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.34,
    defaultLayer: "front",
  },
  {
    id: "skull-spray",
    label: "Bomb Skull",
    category: "characters",
    defaultColor: "#F5F5F5",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.32,
    defaultLayer: "front",
  },
  {
    id: "two-face-masks",
    label: "Yin-Yang Masks",
    category: "characters",
    defaultColor: "#F8FAFC",
    defaultAccent: "#111113",
    defaultScale: 0.36,
    defaultLayer: "front",
  },
  {
    id: "acid-melt-smile",
    label: "Melt Smiley",
    category: "characters",
    defaultColor: "#FFD600",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.32,
    defaultLayer: "front",
  },

  // GRAFFITI PROPS
  {
    id: "spray-can",
    label: "Fat Cap Can",
    category: "props",
    defaultColor: "#FD2AB0",
    defaultAccent: "#F8FAFC",
    defaultScale: 0.34,
    defaultLayer: "front",
  },
  {
    id: "street-lighter",
    label: "Pocket Lighter",
    category: "props",
    defaultColor: "#A3E635",
    defaultAccent: "#F97316",
    defaultScale: 0.32,
    defaultLayer: "front",
  },
  {
    id: "comic-boom",
    label: "Comic Burst",
    category: "props",
    defaultColor: "#FACC15",
    defaultAccent: "#EF4444",
    defaultScale: 0.46,
    defaultLayer: "back",
  },
  {
    id: "graff-crown",
    label: "King Crown",
    category: "props",
    defaultColor: "#FACC15",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.28,
    defaultLayer: "front",
  },
  {
    id: "fat-cap-nozzle",
    label: "Fat Cap",
    category: "props",
    defaultColor: "#F8FAFC",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.26,
    defaultLayer: "front",
  },
  {
    id: "eight-ball",
    label: "8-Ball",
    category: "props",
    defaultColor: "#141416",
    defaultAccent: "#F8FAFC",
    defaultScale: 0.28,
    defaultLayer: "front",
  },

  // TAG FLAIRS & ARROWS
  {
    id: "tag-arrow-right",
    label: "Tag Arrow",
    category: "flairs",
    defaultColor: "#FD2AB0",
    defaultAccent: "#111113",
    defaultScale: 0.32,
    defaultLayer: "front",
  },
  {
    id: "tag-halo",
    label: "Writer Halo",
    category: "flairs",
    defaultColor: "#FACC15",
    defaultAccent: "#111113",
    defaultScale: 0.28,
    defaultLayer: "front",
  },
  {
    id: "tag-quotes",
    label: "Tag Quotes",
    category: "flairs",
    defaultColor: "#F8FAFC",
    defaultAccent: "#111113",
    defaultScale: 0.24,
    defaultLayer: "front",
  },
  {
    id: "tag-underline",
    label: "Swoosh Under",
    category: "flairs",
    defaultColor: "#FD2AB0",
    defaultAccent: "#111113",
    defaultScale: 0.42,
    defaultLayer: "front",
  },
  {
    id: "paint-splat",
    label: "Paint Splat",
    category: "flairs",
    defaultColor: "#FD2AB0",
    defaultAccent: "#111113",
    defaultScale: 0.38,
    defaultLayer: "back",
  },
  {
    id: "dripping-eye",
    label: "Vandal Eye",
    category: "flairs",
    defaultColor: "#F8FAFC",
    defaultAccent: "#EF4444",
    defaultScale: 0.3,
    defaultLayer: "front",
  },

  // STREET ICONS
  {
    id: "lightning-bolt",
    label: "High Volt",
    category: "icons",
    defaultColor: "#FACC15",
    defaultAccent: "#111113",
    defaultScale: 0.3,
    defaultLayer: "front",
  },
  {
    id: "chrome-star",
    label: "Y2K Star",
    category: "icons",
    defaultColor: "#F8FAFC",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.26,
    defaultLayer: "front",
  },
  {
    id: "street-flame",
    label: "Hot Flame",
    category: "icons",
    defaultColor: "#F97316",
    defaultAccent: "#FACC15",
    defaultScale: 0.32,
    defaultLayer: "front",
  },
  {
    id: "broken-heart",
    label: "Drip Heart",
    category: "icons",
    defaultColor: "#FD2AB0",
    defaultAccent: "#111113",
    defaultScale: 0.28,
    defaultLayer: "front",
  },
  {
    id: "cassette-tape",
    label: "Bootleg Tape",
    category: "icons",
    defaultColor: "#18181B",
    defaultAccent: "#FD2AB0",
    defaultScale: 0.32,
    defaultLayer: "front",
  },
  {
    id: "dice-pair",
    label: "Street Dice",
    category: "icons",
    defaultColor: "#F8FAFC",
    defaultAccent: "#111113",
    defaultScale: 0.3,
    defaultLayer: "front",
  },
];

const STICKER_BY_ID = new Map(STICKER_LIBRARY.map((def) => [def.id, def]));

export function getStampImageSrc(stamp: Pick<StickerStamp, "kind" | "customSrc">): string | undefined {
  if (stamp.customSrc) return stamp.customSrc;
  const raw = STICKER_BY_ID.get(stamp.kind)?.imageSrc;
  return raw ? resolveAssetUrl(raw) : undefined;
}

// Cached decoded HTMLImageElements for built-in cutouts and user-uploaded stamps
const uploadedImageCache = new Map<string, HTMLImageElement>();

export function preloadUploadedStampImage(src: string): Promise<HTMLImageElement> {
  const existing = uploadedImageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return fetchCachedImageUrl(src).then(
    (localOrResolvedUrl) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          uploadedImageCache.set(src, img);
          resolve(img);
        };
        img.onerror = reject;
        img.src = localOrResolvedUrl;
      })
  );
}

export function getCachedStampImage(src: string): HTMLImageElement | null {
  const img = uploadedImageCache.get(src);
  if (img && img.complete && img.naturalWidth > 0) return img;
  if (!img && typeof Image !== "undefined") {
    const fresh = new Image();
    fresh.crossOrigin = "anonymous";
    fresh.src = getCachedImageUrlSync(src);
    uploadedImageCache.set(src, fresh);
  }
  return null;
}

/**
 * Draws any built-in vector sticker centered at (0, 0) within a normalized
 * [-100..100] coordinate box scaled by `size / 200`.
 */
export function drawBuiltInStickerVector(
  ctx: CanvasRenderingContext2D,
  kind: string,
  size: number,
  color: string,
  accent: string,
  partColors?: Record<string, string>
) {
  const s = size / 200;
  ctx.save();
  ctx.scale(s, s);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const part = (key: string, fallback: string) =>
    partColors?.[key] || fallback;
  const ink = part("ink", "#0D0C0F");
  const primary = part("primary", color);
  const accentVal = part("accent", accent);
  color = primary;
  accent = accentVal;

  switch (kind) {
    case "spiky-punk": {
      // Spiky hair silhouette (inspired by blue-hair punk head with gold tooth & tongue)
      ctx.beginPath();
      ctx.moveTo(-64, 16);
      ctx.lineTo(-92, -26);
      ctx.lineTo(-62, -24);
      ctx.lineTo(-76, -68);
      ctx.lineTo(-42, -52);
      ctx.lineTo(-44, -92);
      ctx.lineTo(-14, -62);
      ctx.lineTo(0, -98);
      ctx.lineTo(18, -62);
      ctx.lineTo(48, -92);
      ctx.lineTo(44, -50);
      ctx.lineTo(78, -66);
      ctx.lineTo(62, -24);
      ctx.lineTo(92, -24);
      ctx.lineTo(64, 18);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Ears + hoops
      const punkSkin = part("skin", "#F5E4C3");
      const punkGold = part("gold", "#EAB308");
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.ellipse(dir * 66, 22, 16, 22, dir * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = punkSkin;
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.stroke();
        // Ear piercing hoop
        ctx.beginPath();
        ctx.arc(dir * 71, 44, 7, 0, Math.PI * 2);
        ctx.strokeStyle = punkGold;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = ink;
      }

      // Face contour
      ctx.beginPath();
      ctx.moveTo(-58, -16);
      ctx.quadraticCurveTo(-62, 68, 0, 74);
      ctx.quadraticCurveTo(62, 68, 58, -16);
      ctx.quadraticCurveTo(42, -32, 34, -22);
      ctx.quadraticCurveTo(0, -28, -34, -22);
      ctx.quadraticCurveTo(-42, -32, -58, -16);
      ctx.closePath();
      ctx.fillStyle = punkSkin;
      ctx.fill();
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Heavy brows + spiral hypno eyes
      for (const dir of [-1, 1] as const) {
        const ex = dir * 24;
        ctx.beginPath();
        ctx.moveTo(ex - 20, -10);
        ctx.lineTo(ex + 20, -10);
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(ex, 0, 17, 11, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ex, 1, 6, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();
      }

      // Nose
      ctx.beginPath();
      ctx.arc(0, 16, 7, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Cheek star tats
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(41, 14, 3.5, 0, Math.PI * 2);
      ctx.arc(33, 21, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Grinning teeth mouth + gold tooth
      ctx.beginPath();
      ctx.roundRect(-42, 28, 84, 30, 14);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 5.5;
      ctx.stroke();

      // Gold tooth
      ctx.fillStyle = punkGold;
      ctx.fillRect(-28, 30, 14, 14);

      // Tooth grid lines
      ctx.beginPath();
      ctx.moveTo(-40, 43);
      ctx.lineTo(40, 43);
      for (const tx of [-28, -14, 0, 14, 28]) {
        ctx.moveTo(tx, 29);
        ctx.lineTo(tx, 57);
      }
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Sticking-out tongue
      ctx.beginPath();
      ctx.moveTo(6, 46);
      ctx.quadraticCurveTo(36, 46, 36, 76);
      ctx.quadraticCurveTo(34, 92, 18, 92);
      ctx.quadraticCurveTo(4, 90, 4, 70);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.stroke();
      break;
    }

    case "spiky-sketch": {
      // Bold monochrome spiky punk character head (inspired by Uploaded Img 4)
      ctx.beginPath();
      ctx.moveTo(-58, 34);
      ctx.lineTo(-76, 56);
      ctx.lineTo(-56, 44);
      ctx.lineTo(-68, 0);
      ctx.lineTo(-92, -32);
      ctx.lineTo(-60, -28);
      ctx.lineTo(-70, -72);
      ctx.lineTo(-42, -52);
      ctx.lineTo(-42, -90);
      ctx.lineTo(-14, -56);
      ctx.lineTo(-4, -96);
      ctx.lineTo(22, -56);
      ctx.lineTo(48, -86);
      ctx.lineTo(48, -50);
      ctx.lineTo(78, -68);
      ctx.lineTo(62, -26);
      ctx.lineTo(90, -24);
      ctx.lineTo(64, 8);
      ctx.lineTo(72, 54);
      ctx.lineTo(52, 38);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.stroke();

      // Ears
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.arc(dir * 66, 18, 22, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(dir * 58, 18);
        ctx.quadraticCurveTo(dir * 70, 12, dir * 68, 28);
        ctx.lineWidth = 5;
        ctx.stroke();
      }

      // Face plate
      ctx.beginPath();
      ctx.moveTo(-54, -22);
      ctx.lineTo(54, -22);
      ctx.lineTo(54, 24);
      ctx.quadraticCurveTo(50, 78, 0, 80);
      ctx.quadraticCurveTo(-50, 78, -54, 24);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.stroke();

      // Asymmetric jagged left brow & arched right brow
      ctx.beginPath();
      ctx.moveTo(-44, -2);
      ctx.lineTo(-24, -14);
      ctx.lineTo(-2, -2);
      ctx.lineTo(4, -10);
      ctx.moveTo(16, -2);
      ctx.quadraticCurveTo(32, -10, 44, -2);
      ctx.lineWidth = 6;
      ctx.stroke();

      // Triangular hooded eyes
      ctx.beginPath();
      ctx.moveTo(-48, 16);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-22, 30);
      ctx.closePath();
      ctx.moveTo(8, 10);
      ctx.lineTo(48, 18);
      ctx.lineTo(22, 32);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(-23, 17, 7.5, 0, Math.PI * 2);
      ctx.arc(24, 19, 7.5, 0, Math.PI * 2);
      ctx.fill();

      // Nose hook
      ctx.beginPath();
      ctx.arc(0, 26, 8, 0.25 * Math.PI, 1.25 * Math.PI);
      ctx.lineWidth = 5.5;
      ctx.stroke();

      // Big wide toothy grin
      ctx.beginPath();
      ctx.moveTo(-48, 44);
      ctx.quadraticCurveTo(0, 36, 48, 44);
      ctx.quadraticCurveTo(40, 80, 0, 80);
      ctx.quadraticCurveTo(-40, 80, -48, 44);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.beginPath();
      for (const tx of [-28, -10, 10, 28]) {
        ctx.moveTo(tx, 41);
        ctx.lineTo(tx, 76);
      }
      ctx.lineWidth = 5;
      ctx.stroke();
      break;
    }

    case "street-ghost": {
      // Mischievous dripping street ghost (inspired by Pin 8)
      ctx.beginPath();
      ctx.moveTo(-58, 10);
      ctx.bezierCurveTo(-62, -74, 62, -74, 58, 10);
      ctx.lineTo(66, 62);
      ctx.quadraticCurveTo(50, 84, 34, 60);
      ctx.quadraticCurveTo(18, 92, 2, 64);
      ctx.quadraticCurveTo(-16, 94, -34, 60);
      ctx.quadraticCurveTo(-50, 84, -66, 62);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.stroke();

      // Mischievous tilted eyes
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(-20, -14, 11, 15, -0.15, 0, Math.PI * 2);
      ctx.ellipse(20, -14, 11, 15, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-17, -19, 4, 0, Math.PI * 2);
      ctx.arc(23, -19, 4, 0, Math.PI * 2);
      ctx.fill();

      // Big tongue grin
      ctx.beginPath();
      ctx.moveTo(-28, 12);
      ctx.quadraticCurveTo(0, 42, 28, 12);
      ctx.quadraticCurveTo(0, 20, -28, 12);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 5.5;
      ctx.stroke();
      break;
    }

    case "skull-spray": {
      // Graffiti bomb skull
      ctx.beginPath();
      ctx.arc(0, -16, 64, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.lineTo(44, 48);
      ctx.quadraticCurveTo(44, 72, 22, 72);
      ctx.lineTo(-22, 72);
      ctx.quadraticCurveTo(-44, 72, -44, 48);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.stroke();

      // Crack on forehead
      ctx.beginPath();
      ctx.moveTo(14, -76);
      ctx.lineTo(6, -54);
      ctx.lineTo(18, -46);
      ctx.lineTo(10, -34);
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Hollow eyes + pink star pupils
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(-24, -4, 17, 20, -0.15, 0, Math.PI * 2);
      ctx.ellipse(24, -4, 17, 20, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-24, -4, 6, 0, Math.PI * 2);
      ctx.arc(24, -4, 6, 0, Math.PI * 2);
      ctx.fill();

      // Nose triangle
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(-10, 32);
      ctx.lineTo(10, 32);
      ctx.closePath();
      ctx.fill();

      // Jaw teeth
      ctx.beginPath();
      for (const tx of [-20, 0, 20]) {
        ctx.moveTo(tx, 50);
        ctx.lineTo(tx, 72);
      }
      ctx.lineWidth = 5.5;
      ctx.stroke();
      break;
    }

    case "two-face-masks": {
      // Comedy / Tragedy Laugh Now Cry Later street masks + Yin-Yang (Pin 7)
      // Right crying mask
      ctx.save();
      ctx.translate(28, 12);
      ctx.rotate(0.18);
      ctx.beginPath();
      ctx.moveTo(-42, -52);
      ctx.quadraticCurveTo(0, -64, 42, -52);
      ctx.quadraticCurveTo(50, 12, 0, 58);
      ctx.quadraticCurveTo(-50, 12, -42, -52);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-16, -12, 9, Math.PI * 1.1, Math.PI * 1.9);
      ctx.arc(16, -12, 9, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 32, 16, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();

      // Left laughing mask
      ctx.save();
      ctx.translate(-26, -6);
      ctx.rotate(-0.18);
      ctx.beginPath();
      ctx.moveTo(-42, -52);
      ctx.quadraticCurveTo(0, -64, 42, -52);
      ctx.quadraticCurveTo(50, 12, 0, 58);
      ctx.quadraticCurveTo(-50, 12, -42, -52);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-16, -10, 9, Math.PI * 1.1, Math.PI * 1.9);
      ctx.arc(16, -10, 9, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-22, 16);
      ctx.quadraticCurveTo(0, 42, 22, 16);
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.restore();

      // Yin-yang coin crest between them
      ctx.beginPath();
      ctx.arc(22, -48, 24, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(22, -48, 22, -Math.PI / 2, Math.PI / 2);
      ctx.arc(22, -37, 11, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(22, -59, 11, Math.PI / 2, -Math.PI / 2, false);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(22, -59, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(22, -37, 4, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }

    case "acid-melt-smile": {
      // Dripping street smiley with X-eyes
      ctx.beginPath();
      ctx.arc(0, -8, 68, Math.PI * 0.92, Math.PI * 0.08, false);
      ctx.lineTo(66, 28);
      ctx.quadraticCurveTo(56, 62, 42, 34);
      ctx.lineTo(36, 76);
      ctx.quadraticCurveTo(22, 92, 12, 62);
      ctx.quadraticCurveTo(-4, 78, -18, 56);
      ctx.lineTo(-26, 84);
      ctx.quadraticCurveTo(-42, 92, -46, 54);
      ctx.quadraticCurveTo(-64, 48, -66, 16);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.stroke();

      // X-eyes
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      for (const ex of [-24, 24]) {
        ctx.beginPath();
        ctx.moveTo(ex - 11, -34);
        ctx.lineTo(ex + 11, -12);
        ctx.moveTo(ex + 11, -34);
        ctx.lineTo(ex - 11, -12);
        ctx.stroke();
      }

      // Drippy grin
      ctx.beginPath();
      ctx.arc(0, -6, 38, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.lineWidth = 7.5;
      ctx.stroke();

      // Accent tongue drip
      ctx.beginPath();
      ctx.moveTo(10, 26);
      ctx.quadraticCurveTo(28, 30, 24, 54);
      ctx.quadraticCurveTo(16, 66, 6, 52);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.stroke();
      break;
    }

    case "spray-can": {
      // Classic tilted graffiti aerosol spray can
      ctx.rotate(-0.22);
      // Can body
      ctx.beginPath();
      ctx.roundRect(-42, -32, 84, 118, 12);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Color belly stripe
      ctx.fillStyle = color;
      ctx.fillRect(-38, -2, 76, 58);
      ctx.beginPath();
      ctx.moveTo(-40, -2);
      ctx.lineTo(40, -2);
      ctx.moveTo(-40, 56);
      ctx.lineTo(40, 56);
      ctx.lineWidth = 5;
      ctx.stroke();

      // Shoulder dome
      ctx.beginPath();
      ctx.moveTo(-40, -32);
      ctx.quadraticCurveTo(-36, -64, -14, -66);
      ctx.lineTo(14, -66);
      ctx.quadraticCurveTo(36, -64, 40, -32);
      ctx.closePath();
      ctx.fillStyle = part("shoulder", "#CBD5E1");
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.stroke();

      // Fat cap nozzle
      ctx.beginPath();
      ctx.roundRect(-14, -86, 28, 22, 4);
      ctx.fillStyle = part("cap", "#FFFFFF");
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();

      // Nozzle dot
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(4, -75, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Spray mist cone
      ctx.fillStyle = color;
      for (const [mx, my, mr] of [
        [28, -80, 5],
        [44, -88, 6],
        [46, -72, 4.5],
        [62, -94, 5],
        [64, -76, 6.5],
        [58, -60, 4],
      ]) {
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "street-lighter": {
      // Classic pocket street lighter with flame (Pin 8)
      ctx.rotate(0.12);
      // Flame
      ctx.beginPath();
      ctx.moveTo(0, -96);
      ctx.quadraticCurveTo(22, -66, 12, -46);
      ctx.quadraticCurveTo(0, -38, -12, -46);
      ctx.quadraticCurveTo(-22, -66, 0, -96);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, -56, 5, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#FEF08A";
      ctx.fill();

      // Metal guard
      ctx.beginPath();
      ctx.roundRect(-24, -44, 34, 28, 4);
      ctx.fillStyle = part("guard", "#D4D4D8");
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.stroke();

      // Red striker lever
      ctx.beginPath();
      ctx.roundRect(8, -38, 18, 18, 4);
      ctx.fillStyle = part("lever", "#EF4444");
      ctx.fill();
      ctx.stroke();

      // Plastic body
      ctx.beginPath();
      ctx.roundRect(-30, -18, 60, 102, 10);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.stroke();

      // Specular vertical highlight
      ctx.beginPath();
      ctx.moveTo(-16, -2);
      ctx.lineTo(-16, 68);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 6;
      ctx.stroke();
      break;
    }

    case "comic-boom": {
      // Jagged comic-book explosion starburst (Pin 8)
      const spikes = 14;
      const drawBurst = (outer: number, inner: number, fill: string, strokeW: number) => {
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? outer : inner;
          const jitter = i % 4 === 0 ? 1.08 : 0.94;
          const a = (i / (spikes * 2)) * Math.PI * 2;
          const px = Math.cos(a) * r * jitter;
          const py = Math.sin(a) * r * 0.78 * jitter;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (strokeW > 0) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = strokeW;
          ctx.stroke();
        }
      };
      drawBurst(94, 52, accent, 8);
      drawBurst(68, 36, color, 5);
      break;
    }

    case "graff-crown": {
      // Thick 3-point graffiti writer king crown
      ctx.beginPath();
      ctx.moveTo(-66, 42);
      ctx.lineTo(-82, -32);
      ctx.lineTo(-28, 6);
      ctx.lineTo(0, -64);
      ctx.lineTo(28, 6);
      ctx.lineTo(82, -32);
      ctx.lineTo(66, 42);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.stroke();

      // Base bar
      ctx.beginPath();
      ctx.roundRect(-68, 42, 136, 22, 8);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.stroke();

      // Accent jewels on tips
      ctx.fillStyle = accent;
      for (const [jx, jy] of [
        [-82, -36],
        [0, -68],
        [82, -36],
      ]) {
        ctx.beginPath();
        ctx.arc(jx, jy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      break;
    }

    case "fat-cap-nozzle": {
      // Iconic circular graffiti fat cap nozzle
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
      break;
    }

    case "eight-ball": {
      ctx.beginPath();
      ctx.arc(0, 0, 76, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Glossy crescent highlight
      ctx.beginPath();
      ctx.ellipse(-26, -34, 24, 12, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fill();

      // White number circle
      ctx.beginPath();
      ctx.arc(8, 4, 34, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '900 44px "Archivo Black", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("8", 8, 7);
      break;
    }

    case "tag-arrow-right": {
      // Sharp handstyle graffiti swoosh arrow (SYNTH style)
      ctx.beginPath();
      ctx.moveTo(-88, 22);
      ctx.quadraticCurveTo(-18, -18, 52, -4);
      ctx.lineTo(36, -34);
      ctx.lineTo(90, 2);
      ctx.lineTo(34, 38);
      ctx.lineTo(48, 12);
      ctx.quadraticCurveTo(-16, 4, -84, 36);
      ctx.closePath();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fill();
      break;
    }

    case "tag-halo": {
      // Handstyle writer halo ring
      ctx.rotate(-0.14);
      ctx.beginPath();
      ctx.ellipse(0, 0, 78, 24, 0, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 20;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.stroke();
      break;
    }

    case "tag-quotes": {
      // Sharp graffiti handstyle quotation ticks
      const drawTick = (ox: number) => {
        ctx.beginPath();
        ctx.moveTo(ox - 12, -44);
        ctx.lineTo(ox + 14, -44);
        ctx.lineTo(ox - 6, 44);
        ctx.lineTo(ox - 24, 44);
        ctx.closePath();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fill();
      };
      drawTick(-24);
      drawTick(26);
      break;
    }

    case "tag-underline": {
      // Sweeping graffiti tag underline with sharp drop hook (SYNTH style)
      ctx.beginPath();
      ctx.moveTo(-90, 6);
      ctx.quadraticCurveTo(-10, -24, 86, 2);
      ctx.lineTo(66, -14);
      ctx.moveTo(86, 2);
      ctx.lineTo(64, 18);
      ctx.moveTo(-18, -10);
      ctx.quadraticCurveTo(2, 16, -6, 46);
      ctx.quadraticCurveTo(14, 12, 34, -4);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 18;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 9;
      ctx.stroke();
      break;
    }

    case "paint-splat": {
      // Organic street paint splash
      ctx.fillStyle = color;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 7;
      ctx.beginPath();
      const lobes = 11;
      for (let i = 0; i < lobes * 2; i++) {
        const a = (i / (lobes * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? 78 + (i % 3) * 10 : 38 + (i % 2) * 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.quadraticCurveTo(px * 0.92, py * 0.92, px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      // Satellite droplets
      for (const [dx, dy, dr] of [
        [-84, -56, 10],
        [82, -48, 8],
        [76, 62, 12],
        [-70, 68, 9],
      ]) {
        ctx.beginPath();
        ctx.arc(dx, dy, dr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      }
      break;
    }

    case "dripping-eye": {
      // Bloodshot graffiti eyeball with drips
      ctx.beginPath();
      ctx.arc(0, -14, 62, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7.5;
      ctx.stroke();

      // Bloodshot veins
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-54, -18);
      ctx.lineTo(-34, -12);
      ctx.lineTo(-42, -2);
      ctx.moveTo(52, -24);
      ctx.lineTo(36, -14);
      ctx.lineTo(44, -4);
      ctx.stroke();

      // Iris + pupil
      ctx.beginPath();
      ctx.arc(0, -14, 28, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -14, 13, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-7, -21, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();

      // Hanging drips
      ctx.fillStyle = accent;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      for (const [dx, dy, dh] of [
        [-22, 42, 34],
        [4, 46, 42],
        [26, 38, 28],
      ]) {
        ctx.beginPath();
        ctx.roundRect(dx - 6, dy, 12, dh, 6);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case "lightning-bolt": {
      ctx.beginPath();
      ctx.moveTo(18, -90);
      ctx.lineTo(-50, 8);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-22, 90);
      ctx.lineTo(54, -14);
      ctx.lineTo(6, -14);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 9;
      ctx.stroke();
      break;
    }

    case "chrome-star": {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 88 : 20;
        const a = (i * Math.PI) / 4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fill();
      break;
    }

    case "street-flame": {
      ctx.beginPath();
      ctx.moveTo(0, -90);
      ctx.bezierCurveTo(38, -54, 72, -16, 56, 38);
      ctx.bezierCurveTo(44, 76, 16, 86, 0, 86);
      ctx.bezierCurveTo(-18, 86, -48, 74, -58, 36);
      ctx.bezierCurveTo(-70, -10, -34, -46, -24, -64);
      ctx.bezierCurveTo(-18, -42, -6, -36, -6, -54);
      ctx.bezierCurveTo(-6, -70, 0, -90, 0, -90);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.bezierCurveTo(26, 6, 34, 46, 0, 72);
      ctx.bezierCurveTo(-34, 46, -26, 6, 0, -24);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }

    case "broken-heart": {
      ctx.beginPath();
      ctx.moveTo(0, 78);
      ctx.bezierCurveTo(-84, 24, -88, -54, -38, -68);
      ctx.bezierCurveTo(-12, -76, 0, -48, 0, -38);
      ctx.bezierCurveTo(0, -48, 12, -76, 38, -68);
      ctx.bezierCurveTo(88, -54, 84, 24, 0, 78);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 8;
      ctx.stroke();

      // Lightning crack
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.lineTo(-14, -6);
      ctx.lineTo(12, 12);
      ctx.lineTo(-8, 42);
      ctx.lineWidth = 6.5;
      ctx.stroke();
      break;
    }

    case "cassette-tape": {
      ctx.beginPath();
      ctx.roundRect(-86, -54, 172, 108, 12);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Label window
      ctx.beginPath();
      ctx.roundRect(-70, -38, 140, 56, 6);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.stroke();

      // Tape spools
      const spoolColor = part("spools", "#F8FAFC");
      for (const sx of [-32, 32]) {
        ctx.beginPath();
        ctx.arc(sx, -10, 15, 0, Math.PI * 2);
        ctx.fillStyle = spoolColor;
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, -10, 6, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();
      }
      ctx.fillStyle = ink;
      ctx.fillRect(-16, -18, 32, 16);

      // Bottom trapezoid deck
      ctx.beginPath();
      ctx.moveTo(-54, 54);
      ctx.lineTo(-42, 32);
      ctx.lineTo(42, 32);
      ctx.lineTo(54, 54);
      ctx.closePath();
      ctx.fillStyle = part("deck", "#3F3F46");
      ctx.fill();
      ctx.stroke();
      break;
    }

    case "dice-pair": {
      const drawDie = (ox: number, oy: number, rot: number, pips: [number, number][]) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.roundRect(-38, -38, 76, 76, 14);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.fillStyle = accent;
        for (const [px, py] of pips) {
          ctx.beginPath();
          ctx.arc(px, py, 7.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };
      drawDie(-28, -16, -0.22, [
        [-18, -18],
        [18, -18],
        [0, 0],
        [-18, 18],
        [18, 18],
      ]);
      drawDie(30, 22, 0.24, [
        [-16, -16],
        [16, 16],
      ]);
      break;
    }

  }

  ctx.restore();
}

const SPRITE_SIZE = 256;
const MAX_SPRITE_CACHE = 48;
const spriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Caches built-in vector stickers as 256x256 bitmaps keyed by kind + colors so
 * interactive previews blit in <0.1ms instead of re-tracing 40+ paths every frame.
 * Full-resolution 300 DPI exports (>280px) always bypass the sprite cache and
 * draw crisp native vector paths directly.
 */
function getBuiltInStickerSprite(
  kind: string,
  color: string,
  accentColor: string,
  partColors?: Record<string, string>
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const partsSig = partColors
    ? Object.entries(partColors)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join(",")
    : "";
  const key = `${kind}|${color.toLowerCase()}|${accentColor.toLowerCase()}|${partsSig}`;
  const hit = spriteCache.get(key);
  if (hit) {
    // Refresh LRU order
    spriteCache.delete(key);
    spriteCache.set(key, hit);
    return hit;
  }

  const c = document.createElement("canvas");
  c.width = SPRITE_SIZE;
  c.height = SPRITE_SIZE;
  const sCtx = c.getContext("2d");
  if (!sCtx) return null;
  sCtx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
  // Leave slight safety margin around 200-unit vector art so strokes never clip
  drawBuiltInStickerVector(
    sCtx,
    kind,
    SPRITE_SIZE * 0.9,
    color,
    accentColor,
    partColors
  );

  if (spriteCache.size >= MAX_SPRITE_CACHE) {
    const oldest = spriteCache.keys().next().value;
    if (oldest) spriteCache.delete(oldest);
  }
  spriteCache.set(key, c);
  return c;
}

/**
 * Builds a CSS/Canvas2D color filter string from optional StickerStamp FX props.
 */
export function buildStampColorFilter(stamp: Partial<StickerStamp>): string {
  const parts: string[] = [];
  if (stamp.hue && Math.abs(stamp.hue) > 0.5) {
    parts.push(`hue-rotate(${Math.round(stamp.hue)}deg)`);
  }
  if (stamp.saturation !== undefined && stamp.saturation !== 100) {
    parts.push(`saturate(${Math.max(0, stamp.saturation)}%)`);
  }
  if (stamp.brightness !== undefined && stamp.brightness !== 100) {
    parts.push(`brightness(${Math.max(20, stamp.brightness)}%)`);
  }
  if (stamp.contrast !== undefined && stamp.contrast !== 100) {
    parts.push(`contrast(${Math.max(20, stamp.contrast)}%)`);
  }
  return parts.length > 0 ? parts.join(" ") : "none";
}

function drawStampWithVinylFx(
  ctx: CanvasRenderingContext2D,
  drawSource: (
    sCtx: CanvasRenderingContext2D,
    w: number,
    h: number
  ) => void,
  drawW: number,
  drawH: number,
  stamp: StickerStamp,
  scaleRatio: number,
  remapImage?: { img: HTMLImageElement; cacheKey: string }
) {
  const borderPx = Math.max(0, (stamp.borderWidth ?? 0) * scaleRatio);
  const tintAmt = Math.max(0, Math.min(100, stamp.tintStrength ?? 0));
  const filterStr = buildStampColorFilter(stamp);
  const hasRemap = Boolean(remapImage && hasActiveColorMap(stamp.colorMap));
  const hasClip = Boolean(stamp.clipShape && stamp.clipShape !== "none");
  const hasInkFx = Boolean(stamp.inkEffect && stamp.inkEffect !== "none");
  const hasShadow = Boolean(stamp.shadow);
  const needOffscreen =
    hasRemap ||
    hasClip ||
    hasInkFx ||
    borderPx > 0 ||
    tintAmt > 0 ||
    filterStr !== "none";

  if (!needOffscreen) {
    if (hasShadow) {
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
      ctx.shadowBlur = Math.max(8, 16 * scaleRatio);
      ctx.shadowOffsetY = Math.max(4, 8 * scaleRatio);
      drawSource(ctx, drawW, drawH);
      ctx.restore();
    } else {
      drawSource(ctx, drawW, drawH);
    }
    return;
  }

  const pad = Math.ceil(borderPx + 6);
  const bufW = Math.max(4, Math.ceil(drawW + pad * 2));
  const bufH = Math.max(4, Math.ceil(drawH + pad * 2));

  const srcBuf = document.createElement("canvas");
  srcBuf.width = bufW;
  srcBuf.height = bufH;
  const sCtx = srcBuf.getContext("2d", {
    willReadFrequently: hasRemap || hasInkFx,
  })!;
  sCtx.translate(bufW / 2, bufH / 2);
  drawSource(sCtx, drawW, drawH);

  // 1. Per-detail color swap first (in original artwork color space so beanie/hair/skin match cleanly)
  if (hasRemap && remapImage) {
    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    const palette = extractImageColorPalette(remapImage.img, remapImage.cacheKey);
    applyColorMapToCanvas(sCtx, bufW, bufH, palette, stamp.colorMap);
  }

  // 1b. Per-layer street ink filter (Xerox / Halftone / Duotone)
  if (hasInkFx) {
    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    applyInkEffectToCanvas(
      sCtx,
      bufW,
      bufH,
      stamp.inkEffect,
      stamp.tintColor || "#FD2AB0",
      stamp.accentColor || "#090809"
    );
  }

  // 2. Global Hue/Sat/Bright filter (if user also nudged global sliders)
  if (filterStr !== "none") {
    const fBuf = document.createElement("canvas");
    fBuf.width = bufW;
    fBuf.height = bufH;
    const fCtx = fBuf.getContext("2d")!;
    fCtx.filter = filterStr;
    fCtx.drawImage(srcBuf, 0, 0);
    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    sCtx.clearRect(0, 0, bufW, bufH);
    sCtx.drawImage(fBuf, 0, 0);
    fBuf.width = 1;
    fBuf.height = 1;
  }

  if (tintAmt > 0 && stamp.tintColor) {
    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    sCtx.globalCompositeOperation = "source-atop";
    sCtx.globalAlpha = tintAmt / 100;
    sCtx.fillStyle = stamp.tintColor;
    sCtx.fillRect(0, 0, bufW, bufH);
    sCtx.globalCompositeOperation = "source-over";
    sCtx.globalAlpha = 1;
  }

  ctx.save();
  if (hasShadow) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = Math.max(8, 16 * scaleRatio);
    ctx.shadowOffsetY = Math.max(4, 8 * scaleRatio);
  }

  if (borderPx > 0) {
    const borderBuf = document.createElement("canvas");
    borderBuf.width = bufW;
    borderBuf.height = bufH;
    const bCtx = borderBuf.getContext("2d")!;
    const steps = Math.max(12, Math.min(24, Math.ceil(borderPx * 1.6)));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      bCtx.drawImage(srcBuf, Math.cos(a) * borderPx, Math.sin(a) * borderPx);
    }
    bCtx.globalCompositeOperation = "source-in";
    bCtx.fillStyle = stamp.borderColor || "#FFFFFF";
    bCtx.fillRect(0, 0, bufW, bufH);
    ctx.drawImage(borderBuf, -bufW / 2, -bufH / 2, bufW, bufH);
    borderBuf.width = 1;
    borderBuf.height = 1;
    // Only shadow the outer border silhouette, not double-shadow inner artwork
    ctx.shadowColor = "transparent";
  }

  ctx.drawImage(srcBuf, -bufW / 2, -bufH / 2, bufW, bufH);
  ctx.restore();
  srcBuf.width = 1;
  srcBuf.height = 1;
}

/**
 * Renders a placed StickerStamp onto a target Canvas2D context using canvas
 * dimensions (width, height) as the coordinate reference.
 */
export function drawPlacedStamp(
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  centerX: number,
  centerY: number,
  refW: number,
  refH: number
) {
  if (stamp.hidden) return;
  const px = centerX + stamp.x * refW;
  const py = centerY + stamp.y * refH;
  const size = Math.max(36, stamp.scale * refH);
  const scaleRatio = refH / 600;
  const alpha = stamp.opacity ?? 1;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((stamp.rotation * Math.PI) / 180);
  if (stamp.flipX || stamp.flipY) {
    ctx.scale(stamp.flipX ? -1 : 1, stamp.flipY ? -1 : 1);
  }
  if (alpha < 0.999) {
    ctx.globalAlpha *= Math.max(0.05, Math.min(1, alpha));
  }

  if (stamp.kind === "text") {
    if (stamp.shadow) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = Math.max(8, 14 * scaleRatio);
      ctx.shadowOffsetY = Math.max(4, 7 * scaleRatio);
    }
    drawStyledTextStamp(ctx, stamp, size);
  } else if (stamp.kind === "shape") {
    if (stamp.shadow) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
      ctx.shadowBlur = Math.max(8, 16 * scaleRatio);
      ctx.shadowOffsetY = Math.max(4, 8 * scaleRatio);
    }
    drawRawShape(ctx, stamp, size);
  } else if (stamp.kind === "stroke") {
    if (stamp.shadow) {
      ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
      ctx.shadowBlur = Math.max(6, 12 * scaleRatio);
      ctx.shadowOffsetY = Math.max(3, 6 * scaleRatio);
    }
    drawFreehandStroke(ctx, stamp, size);
  } else if (getStampImageSrc(stamp)) {
    const src = getStampImageSrc(stamp)!;
    const img = getCachedStampImage(src);
    if (img) {
      const hasClip = Boolean(stamp.clipShape && stamp.clipShape !== "none");
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawW = hasClip ? size : ratio >= 1 ? size : size * ratio;
      const drawH = hasClip ? size : ratio >= 1 ? size / ratio : size;
      drawStampWithVinylFx(
        ctx,
        (sCtx, w, h) => {
          drawClippedImage(sCtx, img, w, h, stamp.clipShape);
        },
        drawW,
        drawH,
        stamp,
        scaleRatio,
        { img, cacheKey: src }
      );
    }
  } else {
    const drawVec = (sCtx: CanvasRenderingContext2D) => {
      if (size <= 280) {
        const sprite = getBuiltInStickerSprite(
          stamp.kind,
          stamp.color,
          stamp.accentColor,
          stamp.partColors
        );
        if (sprite) {
          const drawDim = size / 0.9;
          sCtx.drawImage(sprite, -drawDim / 2, -drawDim / 2, drawDim, drawDim);
          return;
        }
      }
      drawBuiltInStickerVector(
        sCtx,
        stamp.kind,
        size,
        stamp.color,
        stamp.accentColor,
        stamp.partColors
      );
    };
    drawStampWithVinylFx(ctx, drawVec, size * 1.12, size * 1.12, stamp, scaleRatio);
  }

  ctx.restore();
}

export async function preloadStampImages(stamps: StickerStamp[]): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  for (const s of stamps) {
    const src = getStampImageSrc(s);
    if (src) {
      jobs.push(preloadUploadedStampImage(src).catch(() => null));
    }
  }
  if (jobs.length > 0) {
    await Promise.all(jobs);
  }
}

export function areStampImagesCached(stamps: StickerStamp[]): boolean {
  for (const s of stamps) {
    const src = getStampImageSrc(s);
    if (!src) continue;
    const img = uploadedImageCache.get(src);
    if (!img || !img.complete || img.naturalWidth === 0) return false;
  }
  return true;
}

registerStampRenderer(drawPlacedStamp, preloadStampImages, areStampImagesCached);

const thumbCache = new Map<string, string>();

/**
 * Generates a lightweight cached PNG thumbnail data URL for the Draw.io
 * component panel so every built-in sticker shows its exact live vector art.
 */
export function getBuiltInStickerThumb(def: BuiltInStickerDef): string {
  if (def.imageSrc) return def.imageSrc;
  const cached = thumbCache.get(def.id);
  if (cached) return cached;
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.translate(48, 48);
  drawBuiltInStickerVector(ctx, def.id, 78, def.defaultColor, def.defaultAccent);
  const url = canvas.toDataURL("image/png");
  thumbCache.set(def.id, url);
  return url;
}
