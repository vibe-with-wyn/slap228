import type { MaterialType, StickerStamp, WarpType } from "@/presets/types";

export interface TextStarterDef {
  id: string;
  label: string;
  sample: string;
  note: string;
  patch: Partial<StickerStamp>;
}

export const TEXT_STARTER_PRESETS: TextStarterDef[] = [
  {
    id: "starter-throwup",
    label: "Throw-Up Bubble",
    sample: "SLAP",
    note: "Fat bubble + 3D + forcefield",
    patch: {
      text: "SLAP",
      fontFamily: "Rubik Bubbles",
      uppercase: true,
      color: "#65FF00",
      fillColor2: "#16A34A",
      material: "gradient",
      accentColor: "#090809",
      outlineWidth: 11,
      forcefieldColor: "#FFFFFF",
      forcefieldWidth: 6,
      extrudeDepth: 12,
      extrudeAngle: 135,
      extrudeColor: "#090809",
      letterSpacing: -4,
      innerHighlight: true,
    },
  },
  {
    id: "starter-handstyle",
    label: "Chisel Tag",
    sample: "WYNN",
    note: "Raw marker slant",
    patch: {
      text: "WYNN",
      fontFamily: "Most Wasted",
      uppercase: true,
      color: "#EF4444",
      material: "solid",
      accentColor: "#090809",
      outlineWidth: 6,
      skewX: -10,
      letterSpacing: -2,
      extrudeDepth: 0,
    },
  },
  {
    id: "starter-chrome",
    label: "Y2K Chrome",
    sample: "228",
    note: "Liquid metal reflection",
    patch: {
      text: "228",
      fontFamily: "Rubik Glitch",
      uppercase: true,
      color: "#E2E8F0",
      fillColor2: "#38BDF8",
      material: "chrome",
      accentColor: "#090809",
      outlineWidth: 9,
      forcefieldColor: "#FD2AB0",
      forcefieldWidth: 4,
      extrudeDepth: 10,
      extrudeAngle: 125,
      extrudeColor: "#0F172A",
      innerHighlight: true,
    },
  },
  {
    id: "starter-burner",
    label: "3D Burner",
    sample: "ALL CITY",
    note: "Hot fade + deep 3D block",
    patch: {
      text: "ALL CITY",
      fontFamily: "Bungee",
      uppercase: true,
      color: "#FD2AB0",
      fillColor2: "#FFD600",
      material: "gradient",
      accentColor: "#090809",
      outlineWidth: 10,
      extrudeDepth: 18,
      extrudeAngle: 135,
      extrudeColor: "#1E1B4B",
      innerHighlight: true,
    },
  },
  {
    id: "starter-arched",
    label: "Arched Badge",
    sample: "STAY UP",
    note: "Curved crest header",
    patch: {
      text: "STAY UP",
      fontFamily: "Archivo Black",
      uppercase: true,
      color: "#FAF8F3",
      material: "solid",
      accentColor: "#090809",
      outlineWidth: 9,
      warp: "arch",
      warpStrength: 58,
      letterSpacing: 4,
    },
  },
  {
    id: "starter-gold",
    label: "Gold Drip",
    sample: "KING",
    note: "Metallic gold blackletter",
    patch: {
      text: "KING",
      fontFamily: "Pirata One",
      uppercase: false,
      color: "#FACC15",
      fillColor2: "#B45309",
      material: "gold",
      accentColor: "#090809",
      outlineWidth: 8,
      extrudeDepth: 10,
      extrudeAngle: 135,
      extrudeColor: "#090809",
      innerHighlight: true,
    },
  },
  {
    id: "starter-plain",
    label: "Plain Label",
    sample: "NO BUFF",
    note: "Clean heavy stencil",
    patch: {
      text: "NO BUFF",
      fontFamily: "Archivo Black",
      uppercase: true,
      color: "#FFFFFF",
      material: "solid",
      accentColor: "#090809",
      outlineWidth: 8,
      letterSpacing: 2,
    },
  },
];

const RANSOM_STACK = [
  '"Archivo Black", sans-serif',
  '"UnifrakturMaguntia", serif',
  '"Permanent Marker", cursive',
  '"Pirata One", serif',
  '"Bungee", sans-serif',
];

function buildMaterialFill(
  ctx: CanvasRenderingContext2D,
  material: MaterialType,
  c1: string,
  c2: string,
  c3: string,
  halfH: number
): string | CanvasGradient {
  switch (material) {
    case "gradient": {
      const g = ctx.createLinearGradient(0, -halfH, 0, halfH);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      return g;
    }
    case "chrome": {
      const g = ctx.createLinearGradient(0, -halfH, 0, halfH);
      g.addColorStop(0, "#FFFFFF");
      g.addColorStop(0.24, c1 || "#CBD5E1");
      g.addColorStop(0.47, "#1E293B");
      g.addColorStop(0.54, "#FFFFFF");
      g.addColorStop(0.76, c2 || "#38BDF8");
      g.addColorStop(1, "#0F172A");
      return g;
    }
    case "gold": {
      const g = ctx.createLinearGradient(0, -halfH, 0, halfH);
      g.addColorStop(0, "#FEF9C3");
      g.addColorStop(0.28, "#FACC15");
      g.addColorStop(0.52, "#92400E");
      g.addColorStop(0.62, "#FDE047");
      g.addColorStop(0.84, "#D97706");
      g.addColorStop(1, "#451A03");
      return g;
    }
    case "holoInk": {
      const g = ctx.createLinearGradient(-halfH * 2, -halfH, halfH * 2, halfH);
      g.addColorStop(0, "#FF4FD8");
      g.addColorStop(0.25, "#FDE047");
      g.addColorStop(0.5, "#65FF00");
      g.addColorStop(0.75, "#38BDF8");
      g.addColorStop(1, "#A855F7");
      return g;
    }
    case "airbrush": {
      const g = ctx.createLinearGradient(0, -halfH, 0, halfH);
      g.addColorStop(0, c3 || "#FFFFFF");
      g.addColorStop(0.42, c1);
      g.addColorStop(1, c2);
      return g;
    }
    default:
      return c1;
  }
}

interface GlyphPlacement {
  ch: string;
  x: number;
  y: number;
  angle: number;
  scaleX: number;
  scaleY: number;
  fontOverride?: string;
}

function layoutLineGlyphs(
  ctx: CanvasRenderingContext2D,
  line: string,
  baseY: number,
  letterSpacing: number,
  warp: WarpType,
  warpStrength: number,
  fontSize: number,
  isRansom: boolean
): GlyphPlacement[] {
  const chars = Array.from(line);
  if (chars.length === 0) return [];

  const widths = chars.map((ch) => Math.max(fontSize * 0.25, ctx.measureText(ch).width));
  const totalW =
    widths.reduce((a, b) => a + b, 0) +
    Math.max(0, chars.length - 1) * letterSpacing;

  const strength = Math.max(0, Math.min(100, warpStrength)) / 100;
  let cursor = -totalW / 2;
  const out: GlyphPlacement[] = [];

  for (let i = 0; i < chars.length; i++) {
    const w = widths[i];
    const gx = cursor + w / 2;
    const t = totalW > 1 ? gx / (totalW / 2) : 0; // -1..1
    let dy = 0;
    let angle = 0;
    let sx = 1;
    let sy = 1;

    if (strength > 0.01 && warp !== "none") {
      if (warp === "arch") {
        const drop = fontSize * 0.72 * strength;
        dy = t * t * drop - drop * 0.35;
        angle = t * 0.42 * strength;
      } else if (warp === "wave") {
        dy = Math.sin(t * Math.PI * 1.15) * fontSize * 0.36 * strength;
        angle = Math.cos(t * Math.PI * 1.15) * 0.22 * strength;
      } else if (warp === "bulge") {
        const boost = 1 + (1 - t * t) * 0.42 * strength;
        sy = boost;
        sx = 1 + (1 - t * t) * 0.12 * strength;
      } else if (warp === "flag") {
        dy = Math.sin(t * Math.PI) * fontSize * 0.34 * strength;
      } else if (warp === "slant") {
        dy = -t * fontSize * 0.32 * strength;
        angle = -0.14 * strength;
      } else if (warp === "sphere") {
        const bulge = Math.sqrt(Math.max(0.25, 1 - t * t * 0.72));
        sy = 0.7 + bulge * (0.45 * strength + 0.3);
        dy = t * t * fontSize * 0.18 * strength;
      }
    }

    if (isRansom) {
      angle += ((i % 3) - 1) * 0.08;
      dy += ((i % 2) === 0 ? -1 : 1) * fontSize * 0.05;
    }

    out.push({
      ch: chars[i],
      x: gx,
      y: baseY + dy,
      angle,
      scaleX: sx,
      scaleY: sy,
      fontOverride: isRansom
        ? `700 ${fontSize}px ${RANSOM_STACK[i % RANSOM_STACK.length]}`
        : undefined,
    });

    cursor += w + letterSpacing;
  }

  return out;
}

/**
 * Full-power street typography renderer for any `kind: "text"` StickerStamp.
 * Shared 1:1 between IndependentStampLayer (live GPU preview) and
 * stickerLibrary:drawPlacedStamp (300 DPI PNG / WebP / SVG / PDF export).
 */
export function drawStyledTextStamp(
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  size: number
) {
  const rawContent = (stamp.text ?? stamp.label ?? "TAG").trim();
  if (rawContent.length === 0) return;

  const content = stamp.uppercase ? rawContent.toUpperCase() : rawContent;
  const fam = stamp.fontFamily || "Archivo Black";
  const lines = content.split("\n");
  const k = size / 220;
  const fontSize = Math.max(18, Math.round(size * 0.42));
  const lineStep = fontSize * (stamp.lineHeight ?? 0.96);
  const letterSpacing = (stamp.letterSpacing ?? 0) * k;
  const scaleX = stamp.scaleX ?? 1;
  const scaleY = stamp.scaleY ?? 1;
  const skewRad = ((stamp.skewX ?? 0) * Math.PI) / 180;

  const material: MaterialType = stamp.material ?? "solid";
  const isRansom = material === "ransom";
  const c1 = stamp.color || "#FFFFFF";
  const c2 = stamp.fillColor2 || "#E32299";
  const c3 = stamp.fillColor3 || "#FFFFFF";
  const outlineColor = stamp.accentColor || "#090809";
  const outlineW = Math.max(0, (stamp.outlineWidth ?? 10) * k);
  const forcefieldW = Math.max(0, (stamp.forcefieldWidth ?? 0) * k);
  const forcefieldColor = stamp.forcefieldColor || "#FFFFFF";
  const extrudeDepth = Math.max(0, (stamp.extrudeDepth ?? 0) * k);
  const extrudeRad = ((stamp.extrudeAngle ?? 135) * Math.PI) / 180;
  const extrudeColor = stamp.extrudeColor || "#090809";
  const warp: WarpType = stamp.warp ?? "none";
  const warpStrength = stamp.warpStrength ?? 0;

  ctx.save();
  ctx.transform(scaleX, 0, Math.tan(skewRad) * scaleX, scaleY, 0, 0);
  ctx.font = `700 ${fontSize}px "${fam}", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const startY = -((lines.length - 1) * lineStep) / 2;
  const allGlyphs: GlyphPlacement[] = [];
  lines.forEach((line, idx) => {
    allGlyphs.push(
      ...layoutLineGlyphs(
        ctx,
        line,
        startY + idx * lineStep,
        letterSpacing,
        warp,
        warpStrength,
        fontSize,
        isRansom
      )
    );
  });

  const drawGlyphs = (
    offsetX: number,
    offsetY: number,
    mode: "stroke" | "fill",
    strokeW = 0,
    style?: string | CanvasGradient
  ) => {
    for (const g of allGlyphs) {
      ctx.save();
      ctx.translate(g.x + offsetX, g.y + offsetY);
      if (g.angle !== 0) ctx.rotate(g.angle);
      if (g.scaleX !== 1 || g.scaleY !== 1) ctx.scale(g.scaleX, g.scaleY);
      if (g.fontOverride) ctx.font = g.fontOverride;
      if (mode === "stroke") {
        if (style) ctx.strokeStyle = style;
        ctx.lineWidth = strokeW;
        ctx.strokeText(g.ch, 0, 0);
      } else {
        if (style) ctx.fillStyle = style;
        ctx.fillText(g.ch, 0, 0);
      }
      ctx.restore();
    }
  };

  // Optional soft airbrush outer glow
  if (material === "airbrush") {
    ctx.save();
    ctx.shadowColor = c2;
    ctx.shadowBlur = Math.max(10, fontSize * 0.28);
    drawGlyphs(0, 0, "fill", 0, c1);
    ctx.restore();
  }

  // 1. Forcefield outer halo keyline (wraps both 3D extrude + text outline)
  if (forcefieldW > 0) {
    const ffStroke = outlineW * 2 + forcefieldW * 2;
    if (extrudeDepth > 0.5) {
      const steps = Math.max(2, Math.min(12, Math.ceil(extrudeDepth / 2)));
      for (let s = steps; s >= 1; s--) {
        const d = (s / steps) * extrudeDepth;
        drawGlyphs(
          Math.cos(extrudeRad) * d,
          Math.sin(extrudeRad) * d,
          "stroke",
          ffStroke,
          forcefieldColor
        );
      }
    }
    drawGlyphs(0, 0, "stroke", ffStroke, forcefieldColor);
  }

  // 2. 3D Extrusion block
  if (extrudeDepth > 0.5) {
    const steps = Math.max(3, Math.min(28, Math.ceil(extrudeDepth * 1.2)));
    for (let s = steps; s >= 1; s--) {
      const d = (s / steps) * extrudeDepth;
      const ex = Math.cos(extrudeRad) * d;
      const ey = Math.sin(extrudeRad) * d;
      if (outlineW > 0) {
        drawGlyphs(ex, ey, "stroke", outlineW * 2, extrudeColor);
      }
      drawGlyphs(ex, ey, "fill", 0, extrudeColor);
    }
  }

  // 3. Main Outline
  if (outlineW > 0) {
    drawGlyphs(0, 0, "stroke", outlineW * 2, outlineColor);
  }

  // 4. Material Fill
  const halfH = Math.max(fontSize * 0.65, (lines.length * lineStep) / 2);
  if (isRansom) {
    const palette = [c1, c2, "#FFD600", "#FFFFFF", "#38BDF8"];
    allGlyphs.forEach((g, idx) => {
      ctx.save();
      ctx.translate(g.x, g.y);
      if (g.angle !== 0) ctx.rotate(g.angle);
      if (g.fontOverride) ctx.font = g.fontOverride;
      ctx.fillStyle = palette[idx % palette.length];
      ctx.fillText(g.ch, 0, 0);
      ctx.restore();
    });
  } else {
    const fillStyle = buildMaterialFill(ctx, material, c1, c2, c3, halfH);
    drawGlyphs(0, 0, "fill", 0, fillStyle);
  }

  // 5. Crisp inner gloss highlight
  if (stamp.innerHighlight) {
    ctx.save();
    ctx.globalAlpha *= 0.34;
    drawGlyphs(-fontSize * 0.025, -fontSize * 0.045, "stroke", Math.max(1.5, fontSize * 0.045), "#FFFFFF");
    ctx.restore();
  }

  ctx.restore();
}
