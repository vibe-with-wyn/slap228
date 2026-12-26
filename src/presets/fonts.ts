export type FontCategory =
  | "graffiti"
  | "handwritten"
  | "gothic"
  | "y2k"
  | "pixel"
  | "psychedelic"
  | "calligraphy"
  | "grunge"
  | "stencil"
  | "serif"
  | "slab"
  | "sans"
  | "mono"
  | "artdeco"
  | "comic"
  | "brutalist"
  | "vintage";

export type FontSource = "local" | "google" | "fontshare" | "custom";

export interface CuratedFont {
  id: string;
  family: string;
  label: string;
  vibe: FontCategory;
  weights: number[];
  source: FontSource;
  foundry: string;
  googleParam?: string;
  fontshareParam?: string;
  localUrl?: string;
}

export const FONT_CATEGORIES: { id: FontCategory; label: string }[] = [
  { id: "graffiti", label: "Graffiti" },
  { id: "handwritten", label: "Handstyle" },
  { id: "gothic", label: "Gothic & Metal" },
  { id: "y2k", label: "Y2K & Cyber" },
  { id: "pixel", label: "Pixel & 8-Bit" },
  { id: "psychedelic", label: "Psychedelic" },
  { id: "calligraphy", label: "Calligraphy" },
  { id: "grunge", label: "Grunge & Punk" },
  { id: "stencil", label: "Stencil" },
  { id: "serif", label: "Editorial Serif" },
  { id: "slab", label: "Slab & Western" },
  { id: "sans", label: "Grotesque Sans" },
  { id: "mono", label: "Monospace" },
  { id: "artdeco", label: "Art Deco" },
  { id: "comic", label: "Comic & Toon" },
  { id: "brutalist", label: "Brutalist" },
  { id: "vintage", label: "Retro" },
];

const loc = (
  id: string,
  family: string,
  label: string,
  vibe: FontCategory,
  foundry: string,
  file: string,
  weight = 400
): CuratedFont => ({
  id,
  family,
  label,
  vibe,
  weights: [weight],
  source: "local",
  foundry,
  localUrl: `/fonts/stickers/${file}`,
});

const gf = (
  id: string,
  family: string,
  label: string,
  vibe: FontCategory,
  googleParam: string,
  weights: number[] = [400]
): CuratedFont => ({
  id,
  family,
  label,
  vibe,
  weights,
  source: "google",
  foundry: "Google",
  googleParam,
});

const fs = (
  id: string,
  family: string,
  label: string,
  vibe: FontCategory,
  fontshareParam: string,
  weight = 700
): CuratedFont => ({
  id,
  family,
  label,
  vibe,
  weights: [weight],
  source: "fontshare",
  foundry: "Fontshare",
  fontshareParam,
});

export const CURATED_FONTS: CuratedFont[] = [
  // =========================================================================
  // 1. GRAFFITI, THROW-UP & WILDSTYLE
  // =========================================================================
  loc("souper-3", "Souper 3", "Souper 3 Throw-Up", "graffiti", "Street Archive", "souper3.woff"),
  loc("aaaiight-fat", "Aaaiight Fat", "Aaaiight Fat Bubble", "graffiti", "JW Type", "aaaiight-fat.woff"),
  loc("don-graffiti", "Don Graffiti", "Don Graffiti", "graffiti", "Don Marciano", "don-graffiti.woff"),
  loc("reskagraf", "ReskaGraf", "ReskaGraf Wildstyle", "graffiti", "Zitoune", "reskagraf.woff"),
  loc("graffiti-treat", "Graffiti Treat", "Graffiti Treat Block", "graffiti", "Typodermic CC0", "graffiti-treat.woff"),
  loc("graffonti", "Graffonti", "Graffonti Piece", "graffiti", "fontvir.us", "graffonti.woff"),
  loc("next-bravo", "Next Bravo", "Next Bravo Bubble", "graffiti", "Khurasan", "next-bravo.woff"),
  loc("bubblez-graffiti", "Bubblez Graffiti", "Bubblez Outline", "graffiti", "GGBotNet OFL", "bubblez-graffiti.woff"),
  loc("antihero", "Antihero", "Antihero Throw-Up", "graffiti", "Khurasan Free", "antihero.woff"),
  loc("xshow", "Xshow", "Xshow Street", "graffiti", "Khurasan Free", "xshow.woff"),
  loc("vegabond", "Vegabond", "Vegabond Graff", "graffiti", "Shinko Art Studio", "vegabond.woff"),
  loc("rimba-zero", "RiMBa zeRo", "RiMBa zeRo Wild", "graffiti", "Ganang Yoga Kusuma", "rimba-zero.woff"),
  loc("gong", "Gong", "Gong Bubble", "graffiti", "Edgar Tadeo", "gong.woff"),
  loc("arking", "Arking", "Arking Piece", "graffiti", "Skyhaven PD", "arking.woff"),
  loc("simple-slum", "Simple Slum", "Simple Slum", "graffiti", "Goma Shin", "simple-slum.woff"),
  loc("kaerukaeru", "Kaeru Kaeru", "Kaeru Kaeru", "graffiti", "Velvetyne", "kaerukaeru.woff2"),
  gf("rubik-bubbles", "Rubik Bubbles", "Rubik Bubbles", "graffiti", "Rubik+Bubbles"),
  gf("sedgwick-ave-display", "Sedgwick Ave Display", "Sedgwick Ave", "graffiti", "Sedgwick+Ave+Display"),
  gf("rubik-wet-paint", "Rubik Wet Paint", "Rubik Wet Paint", "graffiti", "Rubik+Wet+Paint"),
  gf("rubik-spray-paint", "Rubik Spray Paint", "Rubik Spray Paint", "graffiti", "Rubik+Spray+Paint"),
  gf("rubik-burned", "Rubik Burned", "Rubik Burned", "graffiti", "Rubik+Burned"),
  gf("rubik-distressed", "Rubik Distressed", "Rubik Distressed", "graffiti", "Rubik+Distressed"),
  gf("rubik-vinyl", "Rubik Vinyl", "Rubik Vinyl", "graffiti", "Rubik+Vinyl"),
  gf("rubik-beastly", "Rubik Beastly", "Rubik Beastly", "graffiti", "Rubik+Beastly"),
  gf("rubik-iso", "Rubik Iso", "Rubik Iso", "graffiti", "Rubik+Iso"),
  gf("bagel-fat-one", "Bagel Fat One", "Bagel Fat One", "graffiti", "Bagel+Fat+One"),
  gf("cherry-bomb-one", "Cherry Bomb One", "Cherry Bomb", "graffiti", "Cherry+Bomb+One"),
  gf("chango", "Chango", "Chango", "graffiti", "Chango"),
  gf("titan-one", "Titan One", "Titan One", "graffiti", "Titan+One"),
  gf("finger-paint", "Finger Paint", "Finger Paint", "graffiti", "Finger+Paint"),
  gf("bungee", "Bungee", "Bungee", "graffiti", "Bungee"),
  gf("bungee-shade", "Bungee Shade", "Bungee Shade", "graffiti", "Bungee+Shade"),
  gf("anton", "Anton", "Anton", "graffiti", "Anton"),
  gf("danfo", "Danfo", "Danfo", "graffiti", "Danfo"),
  gf("climate-crisis", "Climate Crisis", "Climate Crisis", "graffiti", "Climate+Crisis"),
  fs("comico", "Comico", "Comico", "graffiti", "comico@400", 400),

  // =========================================================================
  // 2. HANDSTYLE, MOP MARKER & PIXO TAGS
  // =========================================================================
  loc("most-wasted", "Most Wasted", "Most Wasted Tag", "handwritten", "Magique Fonts", "mostwasted.woff"),
  loc("a-dripping-marker", "A Dripping Marker", "A Dripping Marker", "handwritten", "Wick van den Belt", "dripping-marker.woff"),
  loc("grafitik-riot", "Grafitik Riot", "Grafitik Riot Tall", "handwritten", "Dirt2", "grafitik-riot.woff"),
  loc("thirsty-caps", "Thirsty Caps", "Thirsty Caps", "handwritten", "Nearzoo Studio", "thirsty-caps.woff"),
  loc("freedom-street", "Freedom Street", "Freedom Street Tag", "handwritten", "Hello Good", "freedom-street.woff"),
  loc("spray-tag", "Spray Tag", "Spray Tag Scratch", "handwritten", "Joel Imber", "spray-tag.woff"),
  loc("writers-bold", "Writers Bold", "Writers Handstyle", "handwritten", "Johan Waldenstrom", "writers-bold.woff"),
  loc("stab", "Stab", "Stab Chisel Tag", "handwritten", "jacktherabbit", "stab.woff"),
  loc("tagster", "Tagster", "Tagster Pole Tag", "handwritten", "SDFonts", "tagster.woff"),
  loc("pixo-reto", "Pixo Reto", "Pixo Reto Scratch", "handwritten", "Brock", "pixo-reto.woff"),
  loc("subway", "Subway", "Subway Marker", "handwritten", "Johan Waldenstrom", "subway.woff"),
  loc("blowbrush", "BlowBrush", "BlowBrush Street", "handwritten", "Petar Acanski", "blowbrush.woff"),
  loc("mansalva", "Mansalva", "Mansalva Tag", "handwritten", "Mansalva OFL", "mansalva.woff"),
  loc("fresh-marker", "Fresh Marker", "Fresh Marker", "handwritten", "John Gauthier", "fresh-marker.woff"),
  gf("permanent-marker", "Permanent Marker", "Permanent Marker", "handwritten", "Permanent+Marker"),
  gf("rock-salt", "Rock Salt", "Rock Salt", "handwritten", "Rock+Salt"),
  gf("rubik-marker-hatch", "Rubik Marker Hatch", "Marker Hatch", "handwritten", "Rubik+Marker+Hatch"),
  gf("knewave", "Knewave", "Knewave", "handwritten", "Knewave"),
  gf("water-brush", "Water Brush", "Water Brush", "handwritten", "Water+Brush"),
  gf("comforter-brush", "Comforter Brush", "Comforter Brush", "handwritten", "Comforter+Brush"),
  gf("caveat-brush", "Caveat Brush", "Caveat Brush", "handwritten", "Caveat+Brush"),
  gf("lacquer", "Lacquer", "Lacquer Zine", "handwritten", "Lacquer"),
  gf("amatic-sc", "Amatic SC", "Amatic SC", "handwritten", "Amatic+SC:wght@700", [700]),

  // =========================================================================
  // 3. GOTHIC, BLACKLETTER & DEATH METAL
  // =========================================================================
  loc("chomsky", "Chomsky", "Chomsky Blackletter", "gothic", "Fredrick Brennan OFL", "chomsky.woff"),
  loc("old-london", "Old London", "Old London", "gothic", "Dieter Steffmann", "old-london.woff"),
  loc("blackcraft", "Blackcraft", "Blackcraft Metal", "gothic", "GGBotNet OFL", "blackcraft.woff"),
  loc("needleteeth", "Needleteeth", "Needleteeth Metal", "gothic", "Sinister Fonts", "needleteeth.woff"),
  loc("metamorphous", "Metamorphous", "Metamorphous Gothic", "gothic", "Sorkin Type OFL", "metamorphous.woff"),
  loc("squealer", "Squealer", "Squealer Metal", "gothic", "Typodermic CC0", "squealer.woff"),
  loc("kingthings-spike", "Kingthings Spike", "Kingthings Spike", "gothic", "Kingthings Free", "kingthings-spike.ttf"),
  loc("kingthings-spikeless", "Kingthings Spikeless", "Kingthings Spikeless", "gothic", "Kingthings Free", "kingthings-spikeless.ttf"),
  loc("plain-germanica", "Plain Germanica", "Plain Germanica", "gothic", "Paul Lloyd", "plain-germanica.woff"),
  loc("shadowed-germanica", "Shadowed Germanica", "Shadowed Germanica", "gothic", "Paul Lloyd", "shadowed-germanica.woff"),
  loc("dampfplatz", "DampfPlatz", "DampfPlatz Blackletter", "gothic", "Paul Lloyd", "dampfplatz.woff"),
  loc("albert-text", "Albert Text", "Albert Text Fraktur", "gothic", "Dieter Steffmann", "albert-text.woff"),
  loc("proclamate-heavy", "Proclamate Heavy", "Proclamate Heavy", "gothic", "Paul Lloyd", "proclamate-heavy.woff"),
  loc("portcullion", "Portcullion", "Portcullion Gothic", "gothic", "Paul Lloyd", "portcullion.woff"),
  loc("minster", "Minster", "Minster Gothic", "gothic", "Paul Lloyd", "minster.woff"),
  loc("trickster", "Trickster", "Trickster", "gothic", "Velvetyne", "trickster.woff2"),
  loc("basteleur", "Basteleur", "Basteleur Bold", "gothic", "Velvetyne", "basteleur.woff2", 700),
  loc("ouroboros", "Ouroboros", "Ouroboros", "gothic", "Velvetyne", "ouroboros.woff2"),
  loc("cantique", "Cantique", "Cantique", "gothic", "Velvetyne", "cantique.woff2"),
  loc("bluu-next", "Bluu Next", "Bluu Next", "gothic", "Velvetyne", "bluu-next.woff2", 700),
  loc("avara", "Avara", "Avara Bold", "gothic", "Velvetyne", "avara.woff2", 700),
  gf("unifraktur-maguntia", "UnifrakturMaguntia", "Unifraktur Maguntia", "gothic", "UnifrakturMaguntia"),
  gf("pirata-one", "Pirata One", "Pirata One", "gothic", "Pirata+One"),
  gf("metal-mania", "Metal Mania", "Metal Mania", "gothic", "Metal+Mania"),
  gf("nosifer", "Nosifer", "Nosifer Drip", "gothic", "Nosifer"),
  gf("grenze-gotisch", "Grenze Gotisch", "Grenze Gotisch", "gothic", "Grenze+Gotisch:wght@700;900", [700, 900]),
  gf("new-rocker", "New Rocker", "New Rocker", "gothic", "New+Rocker"),
  gf("germania-one", "Germania One", "Germania One", "gothic", "Germania+One"),
  gf("fruktur", "Fruktur", "Fruktur", "gothic", "Fruktur"),
  gf("uncial-antiqua", "Uncial Antiqua", "Uncial Antiqua", "gothic", "Uncial+Antiqua"),
  gf("eater", "Eater", "Eater", "gothic", "Eater"),
  gf("butcherman", "Butcherman", "Butcherman", "gothic", "Butcherman"),
  gf("creepster", "Creepster", "Creepster", "gothic", "Creepster"),

  // =========================================================================
  // 4. Y2K, LIQUID CHROME & CYBER RAVE
  // =========================================================================
  loc("gulax", "Gulax", "Gulax", "y2k", "Velvetyne", "gulax.woff2"),
  loc("ortica", "Ortica Angular", "Ortica Angular", "y2k", "Collletttivo", "ortica.woff2", 700),
  fs("technor", "Technor", "Technor", "y2k", "technor@700", 700),
  fs("array", "Array", "Array", "y2k", "array@700", 700),
  fs("striper", "Striper", "Striper", "y2k", "striper@400", 400),
  gf("syne", "Syne", "Syne ExtraBold", "y2k", "Syne:wght@800", [800]),
  gf("orbitron", "Orbitron", "Orbitron Black", "y2k", "Orbitron:wght@900", [900]),
  gf("rubik-glitch", "Rubik Glitch", "Rubik Glitch", "y2k", "Rubik+Glitch"),
  gf("stalinist-one", "Stalinist One", "Stalinist One", "y2k", "Stalinist+One"),
  gf("michroma", "Michroma", "Michroma", "y2k", "Michroma"),
  gf("faster-one", "Faster One", "Faster One", "y2k", "Faster+One"),
  gf("rampart-one", "Rampart One", "Rampart One", "y2k", "Rampart+One"),
  gf("train-one", "Train One", "Train One", "y2k", "Train+One"),
  gf("audiowide", "Audiowide", "Audiowide", "y2k", "Audiowide"),
  gf("bruno-ace-sc", "Bruno Ace SC", "Bruno Ace SC", "y2k", "Bruno+Ace+SC"),
  gf("goldman", "Goldman", "Goldman Bold", "y2k", "Goldman:wght@700", [700]),
  gf("russo-one", "Russo One", "Russo One", "y2k", "Russo+One"),
  gf("syncopate", "Syncopate", "Syncopate Wide", "y2k", "Syncopate:wght@700", [700]),
  gf("tektur", "Tektur", "Tektur Cyber", "y2k", "Tektur:wght@800", [800]),
  gf("oxanium", "Oxanium", "Oxanium Mecha", "y2k", "Oxanium:wght@800", [800]),
  gf("zen-tokyo-zoo", "Zen Tokyo Zoo", "Zen Tokyo Zoo", "y2k", "Zen+Tokyo+Zoo"),

  // =========================================================================
  // 5. PIXEL, BITMAP & 8-BIT ARCADE (NEW CATEGORY)
  // =========================================================================
  loc("vg5000", "VG5000", "VG5000 Bitmap", "pixel", "Velvetyne", "vg5000.woff2"),
  gf("press-start-2p", "Press Start 2P", "Press Start 2P", "pixel", "Press+Start+2P"),
  gf("silkscreen", "Silkscreen", "Silkscreen", "pixel", "Silkscreen:wght@700", [700]),
  gf("pixelify-sans", "Pixelify Sans", "Pixelify Sans", "pixel", "Pixelify+Sans:wght@700", [700]),
  gf("jacquard-12", "Jacquard 12", "Jacquard 12 Pixel", "pixel", "Jacquard+12"),
  gf("jacquard-24", "Jacquard 24", "Jacquard 24 Pixel", "pixel", "Jacquard+24"),
  gf("dotgothic16", "DotGothic16", "DotGothic16", "pixel", "DotGothic16"),
  gf("vt323", "VT323", "VT323 Terminal", "pixel", "VT323"),
  gf("jersey-10", "Jersey 10", "Jersey 10 Arcade", "pixel", "Jersey+10"),
  gf("jersey-15", "Jersey 15", "Jersey 15", "pixel", "Jersey+15"),
  gf("jersey-25", "Jersey 25", "Jersey 25", "pixel", "Jersey+25"),
  gf("micro-5", "Micro 5", "Micro 5 Pixel", "pixel", "Micro+5"),
  gf("tiny5", "Tiny5", "Tiny5 Bitmap", "pixel", "Tiny5"),
  gf("bytesized", "Bytesized", "Bytesized 8-Bit", "pixel", "Bytesized"),
  gf("coral-pixels", "Coral Pixels", "Coral Pixels", "pixel", "Coral+Pixels"),
  gf("rubik-pixels", "Rubik Pixels", "Rubik Pixels", "pixel", "Rubik+Pixels"),

  // =========================================================================
  // 6. PSYCHEDELIC, 70S GROOVY & LIQUID BUBBLE (NEW CATEGORY)
  // =========================================================================
  loc("super-woobly", "Super Woobly", "Super Woobly Goo", "psychedelic", "fsuarez913", "super-woobly.woff"),
  loc("super-funky", "Super Funky", "Super Funky 70s", "psychedelic", "fsuarez913", "super-funky.woff"),
  loc("val-puff", "VAL", "VAL Balloon", "psychedelic", "Fontfabric", "val.woff"),
  loc("matcha-boom", "Matcha Boom", "Matcha Boom Puff", "psychedelic", "Khurasan", "matcha-boom.woff"),
  loc("sugar-disco", "Sugar Disco", "Sugar Condensed", "psychedelic", "SnailFonts", "sugar.woff"),
  gf("modak", "Modak", "Modak Puff", "psychedelic", "Modak"),
  gf("shrikhand", "Shrikhand", "Shrikhand Groovy", "psychedelic", "Shrikhand"),
  gf("chicle", "Chicle", "Chicle 70s", "psychedelic", "Chicle"),
  gf("oi", "Oi", "Oi Ultra Bubble", "psychedelic", "Oi"),
  gf("dynapuff", "DynaPuff", "DynaPuff Balloon", "psychedelic", "DynaPuff:wght@700", [700]),
  gf("rubik-puddles", "Rubik Puddles", "Rubik Puddles", "psychedelic", "Rubik+Puddles"),
  gf("rubik-moonrocks", "Rubik Moonrocks", "Rubik Moonrocks", "psychedelic", "Rubik+Moonrocks"),
  gf("rubik-doodle-shadow", "Rubik Doodle Shadow", "Doodle Shadow", "psychedelic", "Rubik+Doodle+Shadow"),
  gf("sigmar", "Sigmar", "Sigmar Plump", "psychedelic", "Sigmar"),
  gf("flavors", "Flavors", "Flavors Melted", "psychedelic", "Flavors"),
  gf("chewy", "Chewy", "Chewy Pop", "psychedelic", "Chewy"),
  fs("pilcrow-rounded", "Pilcrow Rounded", "Pilcrow Rounded", "psychedelic", "pilcrow-rounded@900", 900),

  // =========================================================================
  // 7. CALLIGRAPHY, CHICANO SCRIPT & ASIAN BRUSH (NEW CATEGORY)
  // =========================================================================
  loc("master-of-break", "Master Of Break", "Master Of Break", "calligraphy", "StereoType", "master-of-break.woff"),
  loc("scriptina", "Scriptina", "Scriptina Chicano", "calligraphy", "Apostrophic Labs", "scriptina.woff"),
  gf("mrs-sheppards", "Mrs Sheppards", "Mrs Sheppards", "calligraphy", "Mrs+Sheppards"),
  gf("mr-dafoe", "Mr Dafoe", "Mr Dafoe", "calligraphy", "Mr+Dafoe"),
  gf("yellowtail", "Yellowtail", "Yellowtail Sign", "calligraphy", "Yellowtail"),
  fs("telma", "Telma", "Telma Bold", "calligraphy", "telma@700", 700),
  fs("britney", "Britney", "Britney Bold", "calligraphy", "britney@700", 700),
  gf("great-vibes", "Great Vibes", "Great Vibes", "calligraphy", "Great+Vibes"),
  gf("alex-brush", "Alex Brush", "Alex Brush", "calligraphy", "Alex+Brush"),
  gf("pinyon-script", "Pinyon Script", "Pinyon Copperplate", "calligraphy", "Pinyon+Script"),
  gf("tangerine", "Tangerine", "Tangerine Ink", "calligraphy", "Tangerine:wght@700", [700]),
  gf("allura", "Allura", "Allura Script", "calligraphy", "Allura"),
  gf("sacramento", "Sacramento", "Sacramento Mono", "calligraphy", "Sacramento"),
  gf("kaushan-script", "Kaushan Script", "Kaushan Brush", "calligraphy", "Kaushan+Script"),
  gf("lobster", "Lobster", "Lobster Heavy", "calligraphy", "Lobster"),
  gf("pacifico", "Pacifico", "Pacifico Surf", "calligraphy", "Pacifico"),
  gf("satisfy", "Satisfy", "Satisfy Script", "calligraphy", "Satisfy"),
  gf("yuji-boku", "Yuji Boku", "Yuji Boku Sumi-e", "calligraphy", "Yuji+Boku"),
  gf("yuji-syuku", "Yuji Syuku", "Yuji Syuku Kanji", "calligraphy", "Yuji+Syuku"),
  gf("shojumaru", "Shojumaru", "Shojumaru Brush", "calligraphy", "Shojumaru"),

  // =========================================================================
  // 8. GRUNGE, PUNK ZINE & DISTRESSED (NEW CATEGORY)
  // =========================================================================
  loc("dirty-ego", "Dirty Ego", "Dirty Ego Grunge", "grunge", "Misprinted Type", "dirty-ego.woff"),
  loc("broken-15", "Broken 15", "Broken 15 Zine", "grunge", "Misprinted Type", "broken-15.woff"),
  loc("xerox-malfunction", "Xerox Malfunction", "Xerox Malfunction", "grunge", "nigma", "xerox-malfunction.woff"),
  loc("help-me", "Help Me", "Help Me Scratch", "grunge", "GGBotNet OFL", "help-me.woff"),
  gf("road-rage", "Road Rage", "Road Rage Punk", "grunge", "Road+Rage"),
  gf("special-elite", "Special Elite", "Special Elite Type", "grunge", "Special+Elite"),
  gf("rubik-dirt", "Rubik Dirt", "Rubik Dirt", "grunge", "Rubik+Dirt"),
  gf("rubik-broken-fax", "Rubik Broken Fax", "Broken Fax", "grunge", "Rubik+Broken+Fax"),
  gf("syne-tactile", "Syne Tactile", "Syne Tactile", "grunge", "Syne+Tactile"),
  gf("frijole", "Frijole", "Frijole Stamp", "grunge", "Frijole"),
  gf("jolly-lodger", "Jolly Lodger", "Jolly Lodger", "grunge", "Jolly+Lodger"),
  gf("fredericka-the-great", "Fredericka the Great", "Fredericka Chalk", "grunge", "Fredericka+the+Great"),
  gf("cabin-sketch", "Cabin Sketch", "Cabin Sketch", "grunge", "Cabin+Sketch:wght@700", [700]),
  gf("rubik-lines", "Rubik Lines", "Rubik Lines", "grunge", "Rubik+Lines"),
  gf("rubik-maps", "Rubik Maps", "Rubik Maps", "grunge", "Rubik+Maps"),

  // =========================================================================
  // 9. STENCIL, CARGO CRATE & INDUSTRIAL (NEW CATEGORY)
  // =========================================================================
  loc("capture-it", "Capture It", "Capture It Spray", "stencil", "Magique Fonts", "capture-it.woff"),
  loc("boston-traffic", "Boston Traffic", "Boston Traffic", "stencil", "Vic Fieger", "boston-traffic.woff"),
  loc("butler-stencil", "Butler Stencil", "Butler Fashion Stencil", "stencil", "Fabian De Smet", "butler-stencil.woff", 700),
  loc("din-stencil", "DIN Schablonierschrift", "DIN Cargo Stencil", "stencil", "Marian Steinbach", "din-stencil.woff"),
  fs("bespoke-stencil", "Bespoke Stencil", "Bespoke Stencil", "stencil", "bespoke-stencil@700", 700),
  gf("black-ops-one", "Black Ops One", "Black Ops Stencil", "stencil", "Black+Ops+One"),
  gf("allerta-stencil", "Allerta Stencil", "Allerta Stencil", "stencil", "Allerta+Stencil"),
  gf("stardos-stencil", "Stardos Stencil", "Stardos Stencil", "stencil", "Stardos+Stencil:wght@700", [700]),
  gf("sirin-stencil", "Sirin Stencil", "Sirin Stencil", "stencil", "Sirin+Stencil"),
  gf("big-shoulders-stencil", "Big Shoulders Stencil", "Big Shoulders Stencil", "stencil", "Big+Shoulders+Stencil:wght@800", [800]),
  gf("saira-stencil-one", "Saira Stencil One", "Saira Stencil", "stencil", "Saira+Stencil+One"),
  gf("wallpoet", "Wallpoet", "Wallpoet Block", "stencil", "Wallpoet"),
  gf("keania-one", "Keania One", "Keania Cut", "stencil", "Keania+One"),
  gf("iceland", "Iceland", "Iceland Hazard", "stencil", "Iceland"),
  gf("chakra-petch", "Chakra Petch", "Chakra Petch Tech", "stencil", "Chakra+Petch:wght@700", [700]),

  // =========================================================================
  // 10. EDITORIAL & HIGH-CONTRAST DISPLAY SERIF (NEW CATEGORY)
  // =========================================================================
  fs("zodiak", "Zodiak", "Zodiak Black", "serif", "zodiak@900", 900),
  fs("boska", "Boska", "Boska Black", "serif", "boska@900", 900),
  fs("melodrama", "Melodrama", "Melodrama Bold", "serif", "melodrama@700", 700),
  fs("sentient", "Sentient", "Sentient Bold", "serif", "sentient@700", 700),
  fs("erode", "Erode", "Erode Serif", "serif", "erode@700", 700),
  fs("gambetta", "Gambetta", "Gambetta Bold", "serif", "gambetta@700", 700),
  fs("recia", "Recia", "Recia Editorial", "serif", "recia@700", 700),
  fs("bonny", "Bonny", "Bonny Condensed", "serif", "bonny@700", 700),
  gf("playfair-display", "Playfair Display", "Playfair Black", "serif", "Playfair+Display:wght@900", [900]),
  gf("bodoni-moda", "Bodoni Moda", "Bodoni Didone", "serif", "Bodoni+Moda:wght@900", [900]),
  gf("abril-fatface", "Abril Fatface", "Abril Fatface", "serif", "Abril+Fatface"),
  gf("cinzel", "Cinzel", "Cinzel Roman", "serif", "Cinzel:wght@900", [900]),
  gf("cinzel-decorative", "Cinzel Decorative", "Cinzel Ornate", "serif", "Cinzel+Decorative:wght@900", [900]),
  gf("cormorant-garamond", "Cormorant Garamond", "Cormorant Old Style", "serif", "Cormorant+Garamond:wght@700", [700]),
  gf("dm-serif-display", "DM Serif Display", "DM Serif Display", "serif", "DM+Serif+Display"),
  gf("fraunces", "Fraunces", "Fraunces Soft Black", "serif", "Fraunces:wght@900", [900]),
  gf("yeseva-one", "Yeseva One", "Yeseva One", "serif", "Yeseva+One"),
  gf("rozha-one", "Rozha One", "Rozha Fat Serif", "serif", "Rozha+One"),
  gf("instrument-serif", "Instrument Serif", "Instrument Tall", "serif", "Instrument+Serif"),
  gf("young-serif", "Young Serif", "Young Serif", "serif", "Young+Serif"),

  // =========================================================================
  // 11. SLAB SERIF, VARSITY ATHLETIC & WESTERN (NEW CATEGORY)
  // =========================================================================
  loc("saddlebag", "Saddlebag", "Saddlebag Western", "slab", "Dieter Steffmann", "saddlebag.woff"),
  gf("graduate", "Graduate", "Graduate Varsity", "slab", "Graduate"),
  gf("rye", "Rye", "Rye Saloon", "slab", "Rye"),
  gf("ultra", "Ultra", "Ultra Fat Slab", "slab", "Ultra"),
  gf("alfa-slab-one", "Alfa Slab One", "Alfa Slab One", "slab", "Alfa+Slab+One"),
  gf("sancreek", "Sancreek", "Sancreek Frontier", "slab", "Sancreek"),
  gf("smokum", "Smokum", "Smokum Western", "slab", "Smokum"),
  gf("ewert", "Ewert", "Ewert Woodblock", "slab", "Ewert"),
  gf("holtwood-one-sc", "Holtwood One SC", "Holtwood Woodtype", "slab", "Holtwood+One+SC"),
  gf("vast-shadow", "Vast Shadow", "Vast Shadow 3D", "slab", "Vast+Shadow"),
  gf("bevan", "Bevan", "Bevan Heavy Slab", "slab", "Bevan"),
  gf("arvo", "Arvo", "Arvo Geometric Slab", "slab", "Arvo:wght@700", [700]),
  gf("bitter", "Bitter", "Bitter Black Slab", "slab", "Bitter:wght@900", [900]),
  gf("zilla-slab-highlight", "Zilla Slab Highlight", "Zilla Highlight", "slab", "Zilla+Slab+Highlight:wght@700", [700]),
  gf("bree-serif", "Bree Serif", "Bree Upright Slab", "slab", "Bree+Serif"),
  gf("rowdies", "Rowdies", "Rowdies Block", "slab", "Rowdies:wght@700", [700]),

  // =========================================================================
  // 12. NEO-GROTESQUE, GEOMETRIC & POSTER SANS (NEW CATEGORY)
  // =========================================================================
  fs("satoshi", "Satoshi", "Satoshi Black", "sans", "satoshi@900", 900),
  fs("general-sans", "General Sans", "General Sans", "sans", "general-sans@700", 700),
  fs("switzer", "Switzer", "Switzer Swiss", "sans", "switzer@900", 900),
  fs("supreme", "Supreme", "Supreme Geometric", "sans", "supreme@800", 800),
  fs("excon", "Excon", "Excon Display", "sans", "excon@900", 900),
  fs("ranade", "Ranade", "Ranade Bold", "sans", "ranade@700", 700),
  fs("alpino", "Alpino", "Alpino Black", "sans", "alpino@900", 900),
  gf("archivo-black", "Archivo Black", "Archivo Black", "sans", "Archivo+Black"),
  gf("bebas-neue", "Bebas Neue", "Bebas Neue Tall", "sans", "Bebas+Neue"),
  gf("oswald", "Oswald", "Oswald Condensed", "sans", "Oswald:wght@700", [700]),
  gf("space-grotesk", "Space Grotesk", "Space Grotesk", "sans", "Space+Grotesk:wght@700", [700]),
  gf("bricolage-grotesque", "Bricolage Grotesque", "Bricolage Grotesque", "sans", "Bricolage+Grotesque:wght@800", [800]),
  gf("unbounded", "Unbounded", "Unbounded Wide", "sans", "Unbounded:wght@900", [900]),
  gf("big-shoulders", "Big Shoulders", "Big Shoulders", "sans", "Big+Shoulders:wght@900", [900]),
  gf("barlow-condensed", "Barlow Condensed", "Barlow Condensed", "sans", "Barlow+Condensed:wght@900", [900]),
  gf("archivo-narrow", "Archivo Narrow", "Archivo Narrow", "sans", "Archivo+Narrow:wght@700", [700]),
  gf("montserrat", "Montserrat", "Montserrat Black", "sans", "Montserrat:wght@900", [900]),
  gf("inter-tight", "Inter Tight", "Inter Tight Black", "sans", "Inter+Tight:wght@900", [900]),
  gf("outfit", "Outfit", "Outfit Geometric", "sans", "Outfit:wght@900", [900]),
  gf("plus-jakarta-sans", "Plus Jakarta Sans", "Jakarta ExtraBold", "sans", "Plus+Jakarta+Sans:wght@800", [800]),

  // =========================================================================
  // 13. MONOSPACE, RECEIPT & TERMINAL (NEW CATEGORY)
  // =========================================================================
  loc("necto-mono", "Necto Mono", "Necto Mono", "mono", "Collletttivo", "necto-mono.woff2"),
  gf("space-mono", "Space Mono", "Space Mono Bold", "mono", "Space+Mono:wght@700", [700]),
  gf("jetbrains-mono", "JetBrains Mono", "JetBrains ExtraBold", "mono", "JetBrains+Mono:wght@800", [800]),
  gf("ibm-plex-mono", "IBM Plex Mono", "IBM Plex Mono", "mono", "IBM+Plex+Mono:wght@700", [700]),
  gf("share-tech-mono", "Share Tech Mono", "Share Tech CRT", "mono", "Share+Tech+Mono"),
  gf("major-mono-display", "Major Mono Display", "Major Mono Bauhaus", "mono", "Major+Mono+Display"),
  gf("syne-mono", "Syne Mono", "Syne Mono", "mono", "Syne+Mono"),
  gf("fira-code", "Fira Code", "Fira Code Bold", "mono", "Fira+Code:wght@700", [700]),
  gf("courier-prime", "Courier Prime", "Courier Receipt", "mono", "Courier+Prime:wght@700", [700]),
  gf("cutive-mono", "Cutive Mono", "Cutive Typewriter", "mono", "Cutive+Mono"),
  gf("b612-mono", "B612 Mono", "B612 Cockpit", "mono", "B612+Mono:wght@700", [700]),
  gf("xanh-mono", "Xanh Mono", "Xanh Serif Mono", "mono", "Xanh+Mono"),

  // =========================================================================
  // 14. ART DECO, INLINE & ART NOUVEAU (NEW CATEGORY)
  // =========================================================================
  gf("limelight", "Limelight", "Limelight 1920s", "artdeco", "Limelight"),
  gf("poiret-one", "Poiret One", "Poiret Deco", "artdeco", "Poiret+One"),
  gf("monoton", "Monoton", "Monoton Neon Deco", "artdeco", "Monoton"),
  gf("fascinate", "Fascinate", "Fascinate Gatsby", "artdeco", "Fascinate"),
  gf("fascinate-inline", "Fascinate Inline", "Fascinate Inline", "artdeco", "Fascinate+Inline"),
  gf("megrim", "Megrim", "Megrim Geometric", "artdeco", "Megrim"),
  gf("federo", "Federo", "Federo Nouveau", "artdeco", "Federo"),
  gf("bungee-inline", "Bungee Inline", "Bungee Inline", "artdeco", "Bungee+Inline"),
  gf("bungee-outline", "Bungee Outline", "Bungee Outline", "artdeco", "Bungee+Outline"),
  gf("bungee-hairline", "Bungee Hairline", "Bungee Hairline", "artdeco", "Bungee+Hairline"),
  gf("plaster", "Plaster", "Plaster Cutout", "artdeco", "Plaster"),
  gf("monofett", "Monofett", "Monofett Retro", "artdeco", "Monofett"),
  gf("codystar", "Codystar", "Codystar Marquee", "artdeco", "Codystar"),
  gf("notable", "Notable", "Notable Wide Deco", "artdeco", "Notable"),
  gf("asset", "Asset", "Asset Extended", "artdeco", "Asset"),

  // =========================================================================
  // 15. COMIC, SKATE & POP-ART CARTOON (NEW CATEGORY)
  // =========================================================================
  loc("komika-title", "Komika Title", "Komika Title", "comic", "Vigilante Type", "komika-title.woff"),
  loc("barber-chop", "Barber Chop", "Barber Chop Skate", "comic", "Eko Bimantara", "barber-chop.woff"),
  gf("bangers", "Bangers", "Bangers Comic", "comic", "Bangers"),
  gf("luckiest-guy", "Luckiest Guy", "Luckiest Guy", "comic", "Luckiest+Guy"),
  gf("boogaloo", "Boogaloo", "Boogaloo Pop", "comic", "Boogaloo"),
  gf("lilita-one", "Lilita One", "Lilita Chunky", "comic", "Lilita+One"),
  gf("passion-one", "Passion One", "Passion One", "comic", "Passion+One:wght@900", [900]),
  gf("carter-one", "Carter One", "Carter One", "comic", "Carter+One"),
  gf("fredoka", "Fredoka", "Fredoka Round", "comic", "Fredoka:wght@700", [700]),
  gf("fugaz-one", "Fugaz One", "Fugaz Speed", "comic", "Fugaz+One"),
  gf("freckle-face", "Freckle Face", "Freckle Face", "comic", "Freckle+Face"),
  gf("kalam", "Kalam", "Kalam Comic Pen", "comic", "Kalam:wght@700", [700]),
  gf("shantell-sans", "Shantell Sans", "Shantell Marker", "comic", "Shantell+Sans:wght@800", [800]),
  gf("comic-neue", "Comic Neue", "Comic Neue Bold", "comic", "Comic+Neue:wght@700", [700]),
  gf("rocknroll-one", "RocknRoll One", "RocknRoll Manga", "comic", "RocknRoll+One"),
  gf("reggae-one", "Reggae One", "Reggae Sharp SFX", "comic", "Reggae+One"),

  // =========================================================================
  // 16. BRUTALIST, CLUB POSTER & EXPERIMENTAL DISPLAY
  // =========================================================================
  loc("le-murmure", "Le Murmure", "Le Murmure", "brutalist", "Velvetyne", "le-murmure.woff2"),
  loc("sporting-grotesque", "Sporting Grotesque", "Sporting Grotesque", "brutalist", "Velvetyne", "sporting-grotesque.woff2", 700),
  loc("anthony", "Anthony", "Anthony", "brutalist", "Velvetyne", "anthony.woff2"),
  loc("backout", "BackOut", "BackOut", "brutalist", "Velvetyne", "backout.woff2"),
  loc("mattone", "Mattone", "Mattone Black", "brutalist", "Collletttivo", "mattone.woff2", 900),
  loc("mazius-display", "Mazius Display", "Mazius Display", "brutalist", "Collletttivo", "mazius-display.woff2", 700),
  loc("ribes", "Ribes", "Ribes Black", "brutalist", "Collletttivo", "ribes.woff2", 900),
  fs("clash-display", "Clash Display", "Clash Display", "brutalist", "clash-display@700", 700),
  fs("panchang", "Panchang", "Panchang Bold", "brutalist", "panchang@700", 700),
  fs("cabinet-grotesk", "Cabinet Grotesk", "Cabinet Grotesk", "brutalist", "cabinet-grotesk@800", 800),
  fs("tanker", "Tanker", "Tanker", "brutalist", "tanker@400", 400),
  fs("khand", "Khand", "Khand Bold", "brutalist", "khand@700", 700),
  fs("chillax", "Chillax", "Chillax Bold", "brutalist", "chillax@700", 700),
  gf("six-caps", "Six Caps", "Six Caps", "brutalist", "Six+Caps"),
  gf("stint-ultra-expanded", "Stint Ultra Expanded", "Stint Expanded", "brutalist", "Stint+Ultra+Expanded"),

  // =========================================================================
  // 17. RETRO, BOOTLEG & STREETWEAR VINTAGE
  // =========================================================================
  gf("dela-gothic-one", "Dela Gothic One", "Dela Gothic One", "vintage", "Dela+Gothic+One"),
  gf("righteous", "Righteous", "Righteous Retro", "vintage", "Righteous"),
  gf("teko", "Teko", "Teko Jersey", "vintage", "Teko:wght@700", [700]),
  gf("bungee-spice", "Bungee Spice", "Bungee Retro", "vintage", "Bungee+Spice"),
  gf("bungee-tint", "Bungee Tint", "Bungee Tint", "vintage", "Bungee+Tint"),
  fs("stardom", "Stardom", "Stardom", "vintage", "stardom@400", 400),
  fs("aktura", "Aktura", "Aktura", "vintage", "aktura@400", 400),
];

export const RANSOM_FONT_FAMILIES = [
  "Archivo Black",
  "UnifrakturMaguntia",
  "Permanent Marker",
  "Pirata One",
  "Dela Gothic One",
  "Graduate",
];

const FONT_BY_FAMILY = new Map<string, CuratedFont>(
  CURATED_FONTS.map((f) => [f.family, f])
);

export function getFontEntry(family: string): CuratedFont | undefined {
  return FONT_BY_FAMILY.get(family);
}

/**
 * Builds a minimal Google Fonts CSS2 URL for only the requested Google font families.
 */
export function buildGoogleFontsUrl(families: string[]): string | null {
  const params: string[] = [];
  const seen = new Set<string>();
  for (const fam of families) {
    if (seen.has(fam)) continue;
    const entry = FONT_BY_FAMILY.get(fam);
    if (!entry || entry.source !== "google" || !entry.googleParam) continue;
    seen.add(fam);
    params.push(`family=${entry.googleParam}`);
  }
  if (params.length === 0) return null;
  return `https://fonts.googleapis.com/css2?${params.join("&")}&display=swap`;
}

/**
 * Builds a minimal Fontshare CSS2 URL for only the requested Fontshare families.
 */
export function buildFontshareUrl(families: string[]): string | null {
  const params: string[] = [];
  const seen = new Set<string>();
  for (const fam of families) {
    if (seen.has(fam)) continue;
    const entry = FONT_BY_FAMILY.get(fam);
    if (!entry || entry.source !== "fontshare" || !entry.fontshareParam) continue;
    seen.add(fam);
    params.push(`f[]=${entry.fontshareParam}`);
  }
  if (params.length === 0) return null;
  return `https://api.fontshare.com/v2/css?${params.join("&")}&display=swap`;
}
