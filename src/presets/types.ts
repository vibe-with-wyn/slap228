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
  | "patch-orbit"
  | "corp-oval"
  | "demo-cd"
  | "prism-plate"
  | "street-plate"
  | "cloud-puff";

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
  | "stretch";

export type OrnamentType =
  | "none"
  | "y2k-stars"
  | "cybersigil"
  | "drips"
  | "crown"
  | "barbed-wire"
  | "splatter"
  | "barcode-stamp";

export type GritType = "none" | "xerox" | "halftone" | "vhs" | "weathered";

export type BackdropType = "mat" | "paper" | "pole" | "laptop";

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

  extrudeDepth: number; // 0 to 36
  extrudeAngle: number; // degrees (0 to 360)
  extrudeColor: string;

  substrate: SubstrateType;
  dieCutColor: string;
  dieCutWidth: number; // 0 to 44
  labelAccentColor: string;
  labelTopText: string;
  labelSubText?: string;
  labelCodeText?: string;
  labelFromText?: string;
  labelToText?: string;
  labelFooterText?: string;

  ornament: OrnamentType;
  ornamentColor: string;
  ornamentText?: string;

  grit: GritType;
  gritIntensity: number; // 0 to 100
  chromeGloss: number; // 0 to 100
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
