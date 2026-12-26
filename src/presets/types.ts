export type StyleCategory =
  | "hiphop"
  | "gothic"
  | "y2k"
  | "handwritten"
  | "vintage";

export type SubstrateType =
  | "diecut"
  | "label228"
  | "eggshell"
  | "holo"
  | "clear"
  | "street-plate"
  | "crate-stack"
  | "hot-strip"
  | "corp-oval"
  | "cloud-puff"
  | "daisy-ring"
  | "vinyl-square";

export type MaterialType =
  | "solid"
  | "gradient"
  | "chrome"
  | "gold"
  | "airbrush"
  | "holoInk"
  | "ransom";

export type WarpType =
  | "none"
  | "arch"
  | "wave"
  | "slant"
  | "bulge"
  | "flag"
  | "stretch"
  | "sphere";

export type OrnamentType =
  | "none"
  | "y2k-stars"
  | "cybersigil"
  | "drips"
  | "crown"
  | "crown-only"
  | "barbed-wire"
  | "splatter"
  | "halo-swoosh"
  | "spike-burst"
  | "pink-splash"
  | "splash-left"
  | "red-brow"
  | "airbrush-flare"
  | "arrow-whip"
  | "goo-drops";

export type HighlightStyle =
  | "classic"
  | "gloss-pills"
  | "balloon-crease"
  | "cel-mint"
  | "pencil-bevel"
  | "foil-silver";

export type GritType = "none" | "xerox" | "halftone" | "vhs" | "weathered";

export type BackdropType = "mat" | "paper" | "pole" | "laptop";

export type StampCategory = "characters" | "props" | "flairs" | "icons";

export interface StickerStamp {
  id: string;
  kind: string; // Built-in StickerLibrary id, "upload", or "text"
  label: string;
  x: number; // Normalized offset from canvas center (-0.65..0.65)
  y: number; // Normalized offset from canvas center (-0.65..0.65)
  scale: number; // Relative to canvas height (0.12..1.6)
  rotation: number; // Degrees (-180..180)
  color: string;
  accentColor: string;
  layer: "back" | "front";
  flipX?: boolean;
  flipY?: boolean;
  opacity?: number; // 0.1..1 (default 1)
  customSrc?: string;
  /** Optional text stamp properties when kind === "text" */
  text?: string;
  fontFamily?: string;
  outlineWidth?: number;
  /** Live color & vinyl FX customization for image cutouts, uploads, vectors, and text stamps */
  hue?: number; // -180..180 deg
  saturation?: number; // 0..200% (default 100)
  brightness?: number; // 50..150% (default 100)
  contrast?: number; // 50..180% (default 100)
  tintColor?: string;
  tintStrength?: number; // 0..100% (default 0)
  borderWidth?: number; // 0..18 px die-cut vinyl border around this sticker
  borderColor?: string;
  shadow?: boolean; // Peel drop shadow toggle
  /** Per-color detail remap for raster stickers & uploads (originalHex -> targetHex) */
  colorMap?: Record<string, string>;
  /** Named multi-part color overrides for built-in vector characters & props (e.g. hair, skin, cap, ink) */
  partColors?: Record<string, string>;
}

export interface StickerConfig {
  presetId: string;
  text: string;
  fontFamily: string;
  fontWeight: number;
  uppercase: boolean;
  letterSpacing: number; // px offset (-12 to 24)
  lineHeight: number; // multiplier (0.75 to 1.4)
  scaleX: number; // horizontal stretch (0.6 to 1.8)
  scaleY: number; // vertical stretch (0.6 to 1.5)
  skewX: number; // degrees (-25 to 25)
  rotation: number; // degrees (-18 to 18)

  warp: WarpType;
  warpStrength: number; // 0 to 100

  material: MaterialType;
  fillColor: string;
  fillColor2: string;
  fillColor3: string;

  outlineColor: string;
  outlineWidth: number; // 0 to 28
  innerHighlight: boolean;
  /** Specialized interior highlight / shading / texture pass */
  highlightStyle?: HighlightStyle;
  /** Gradient sweep axis for gradient fills */
  gradientDirection?: "vertical" | "horizontal";
  /** Draw hollow outline-only lettering with transparent interior */
  hollowFill?: boolean;
  /** Optional outer forcefield / double keyline stroke around outline & shadow */
  forcefieldColor?: string;
  forcefieldWidth?: number;
  /** Optional razor-thin dark outer stroke around the forcefield */
  forcefieldOuterInk?: string;
  /** Also stroke the 3D extrusion with outlineColor (classic throw-up 3D) */
  extrudeOutline?: boolean;
  /** Single crisp offset drop copy behind handstyle tags */
  hardOffsetShadow?: { dx: number; dy: number; color: string };
  /** Optional contrasting outer glow color for airbrush aura templates */
  glowColor?: string;
  /** Stack characters vertically for tall pole/street tags */
  verticalStack?: boolean;
  /** Auto-stack multi-word text vertically into 2-3 expressive rows */
  autoStack?: boolean;
  /** Radial inward 3D extrusion inside circular Globe (sphere) warp */
  sphereExtrude?: boolean;
  /** Allow graffiti tags to slash over card substrate headers & borders */
  bleedOverSubstrate?: boolean;

  extrudeDepth: number; // 0 to 36
  extrudeAngle: number; // degrees (0 to 360)
  extrudeColor: string;

  substrate: SubstrateType;
  dieCutColor: string;
  dieCutWidth: number; // 0 to 44
  labelAccentColor: string;
  /** Secondary template fill (paper belly on Eggshell/228, petals on Daisy, puffs on Cloud, rim on Corp Oval) */
  labelSecondaryColor?: string;
  /** Ink / stroke / sub-caption color across card templates */
  labelInkColor?: string;
  /** Optional outer vinyl cutline border color & thickness on card templates */
  labelBorderColor?: string;
  labelBorderWidth?: number; // 0..24 px
  /** Optional corner roundness (0..100%) on rectangular/square templates */
  labelRadius?: number;
  labelTopText: string;
  labelSubText?: string;
  labelCodeText?: string;
  labelFromText?: string;
  labelToText?: string;
  labelFooterText?: string;

  ornament: OrnamentType;
  ornamentColor: string;

  grit: GritType;
  gritIntensity: number; // 0 to 100
  chromeGloss: number; // 0 to 100

  /** Free Draw.io canvas positioning for the main typography layer */
  textX?: number;
  textY?: number;
  textScale?: number;
  textOpacity?: number; // 0.1..1 (default 1)

  /** Independent canvas positioning & transform for the card/template background */
  bgX?: number;
  bgY?: number;
  bgScale?: number;
  bgRotation?: number;
  bgOpacity?: number; // 0.15..1 (default 1)

  stamps?: StickerStamp[];
}

export interface StylePreset {
  id: string;
  slug: string;
  name: string;
  category: StyleCategory;
  shortNote: string;
  defaultText: string;
  featured?: boolean;
  config: Omit<StickerConfig, "presetId" | "text">;
}

export interface SavedSlap {
  id: string;
  name: string;
  presetId: string;
  text: string;
  config: StickerConfig;
  dataUrl: string;
  createdAt: number;
}
