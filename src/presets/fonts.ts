import type { StyleCategory } from "./types";

export interface CuratedFont {
  id: string;
  family: string;
  label: string;
  vibe: StyleCategory;
  weights: number[];
  googleParam: string;
}

export const CURATED_FONTS: CuratedFont[] = [
  // Hip-Hop & Graffiti
  {
    id: "rubik-bubbles",
    family: "Rubik Bubbles",
    label: "Rubik Bubbles",
    vibe: "hiphop",
    weights: [400],
    googleParam: "Rubik+Bubbles",
  },
  {
    id: "sedgwick-ave-display",
    family: "Sedgwick Ave Display",
    label: "Sedgwick Ave Display",
    vibe: "hiphop",
    weights: [400],
    googleParam: "Sedgwick+Ave+Display",
  },
  {
    id: "rubik-wet-paint",
    family: "Rubik Wet Paint",
    label: "Rubik Wet Paint",
    vibe: "hiphop",
    weights: [400],
    googleParam: "Rubik+Wet+Paint",
  },
  {
    id: "bungee",
    family: "Bungee",
    label: "Bungee",
    vibe: "hiphop",
    weights: [400],
    googleParam: "Bungee",
  },
  {
    id: "anton",
    family: "Anton",
    label: "Anton",
    vibe: "hiphop",
    weights: [400],
    googleParam: "Anton",
  },

  // Gothic & Dark
  {
    id: "unifraktur-maguntia",
    family: "UnifrakturMaguntia",
    label: "Unifraktur Maguntia",
    vibe: "gothic",
    weights: [400],
    googleParam: "UnifrakturMaguntia",
  },
  {
    id: "pirata-one",
    family: "Pirata One",
    label: "Pirata One",
    vibe: "gothic",
    weights: [400],
    googleParam: "Pirata+One",
  },
  {
    id: "metal-mania",
    family: "Metal Mania",
    label: "Metal Mania",
    vibe: "gothic",
    weights: [400],
    googleParam: "Metal+Mania",
  },
  {
    id: "nosifer",
    family: "Nosifer",
    label: "Nosifer",
    vibe: "gothic",
    weights: [400],
    googleParam: "Nosifer",
  },
  {
    id: "grenze-gotisch",
    family: "Grenze Gotisch",
    label: "Grenze Gotisch",
    vibe: "gothic",
    weights: [700, 900],
    googleParam: "Grenze+Gotisch:wght@700;900",
  },

  // Y2K & Cyber
  {
    id: "syne",
    family: "Syne",
    label: "Syne ExtraBold",
    vibe: "y2k",
    weights: [800],
    googleParam: "Syne:wght@800",
  },
  {
    id: "orbitron",
    family: "Orbitron",
    label: "Orbitron Black",
    vibe: "y2k",
    weights: [900],
    googleParam: "Orbitron:wght@900",
  },
  {
    id: "rubik-glitch",
    family: "Rubik Glitch",
    label: "Rubik Glitch",
    vibe: "y2k",
    weights: [400],
    googleParam: "Rubik+Glitch",
  },
  {
    id: "silkscreen",
    family: "Silkscreen",
    label: "Silkscreen",
    vibe: "y2k",
    weights: [700],
    googleParam: "Silkscreen:wght@700",
  },

  // Handwritten & Raw
  {
    id: "permanent-marker",
    family: "Permanent Marker",
    label: "Permanent Marker",
    vibe: "handwritten",
    weights: [400],
    googleParam: "Permanent+Marker",
  },
  {
    id: "rock-salt",
    family: "Rock Salt",
    label: "Rock Salt",
    vibe: "handwritten",
    weights: [400],
    googleParam: "Rock+Salt",
  },
  {
    id: "rubik-marker-hatch",
    family: "Rubik Marker Hatch",
    label: "Rubik Marker Hatch",
    vibe: "handwritten",
    weights: [400],
    googleParam: "Rubik+Marker+Hatch",
  },
  {
    id: "knewave",
    family: "Knewave",
    label: "Knewave",
    vibe: "handwritten",
    weights: [400],
    googleParam: "Knewave",
  },

  // Vintage & Streetwear
  {
    id: "shrikhand",
    family: "Shrikhand",
    label: "Shrikhand",
    vibe: "vintage",
    weights: [400],
    googleParam: "Shrikhand",
  },
  {
    id: "graduate",
    family: "Graduate",
    label: "Graduate",
    vibe: "vintage",
    weights: [400],
    googleParam: "Graduate",
  },
  {
    id: "dela-gothic-one",
    family: "Dela Gothic One",
    label: "Dela Gothic One",
    vibe: "vintage",
    weights: [400],
    googleParam: "Dela+Gothic+One",
  },
  {
    id: "archivo-black",
    family: "Archivo Black",
    label: "Archivo Black",
    vibe: "vintage",
    weights: [400],
    googleParam: "Archivo+Black",
  },
  {
    id: "black-ops-one",
    family: "Black Ops One",
    label: "Black Ops One",
    vibe: "vintage",
    weights: [400],
    googleParam: "Black+Ops+One",
  },
];

export const RANSOM_FONT_FAMILIES = [
  "Archivo Black",
  "UnifrakturMaguntia",
  "Permanent Marker",
  "Pirata One",
  "Dela Gothic One",
  "Graduate",
];

const PARAM_BY_FAMILY = new Map<string, string>(
  CURATED_FONTS.map((f) => [f.family, f.googleParam])
);

/**
 * Builds a minimal Google Fonts CSS2 URL for only the requested font families.
 */
export function buildGoogleFontsUrl(families: string[]): string | null {
  const params: string[] = [];
  const seen = new Set<string>();
  for (const fam of families) {
    if (seen.has(fam)) continue;
    const param = PARAM_BY_FAMILY.get(fam);
    if (!param) continue;
    seen.add(fam);
    params.push(`family=${param}`);
  }
  if (params.length === 0) return null;
  return `https://fonts.googleapis.com/css2?${params.join("&")}&display=swap`;
}
