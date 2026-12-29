import type { RawShapeType, ShapeFillMode, StickerStamp } from "@/presets/types";

export interface RawShapeDef {
  type: RawShapeType;
  label: string;
  group: "blanks" | "shapes" | "strips";
  defaultColor: string;
  defaultAccent: string;
  defaultStrokeColor: string;
  defaultStrokeWidth: number;
  defaultFillMode: ShapeFillMode;
  defaultAspectX: number;
  defaultAspectY: number;
  defaultRadius: number;
  defaultScale: number;
  defaultLayer: "back" | "front";
}

export const RAW_SHAPES_CATALOG: RawShapeDef[] = [
  // Raw Blank Sticker Substrates (stackable, movable, resizable)
  {
    type: "blank-228",
    label: "228 Blank",
    group: "blanks",
    defaultColor: "#DC2626",
    defaultAccent: "#FAF8F3",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 5,
    defaultFillMode: "solid",
    defaultAspectX: 1.5,
    defaultAspectY: 1,
    defaultRadius: 12,
    defaultScale: 0.56,
    defaultLayer: "back",
  },
  {
    type: "blank-eggshell",
    label: "Eggshell Blank",
    group: "blanks",
    defaultColor: "#2563EB",
    defaultAccent: "#FAF8F3",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 5,
    defaultFillMode: "solid",
    defaultAspectX: 1.48,
    defaultAspectY: 1,
    defaultRadius: 14,
    defaultScale: 0.56,
    defaultLayer: "back",
  },
  {
    type: "blank-nametag",
    label: "Hello Tag",
    group: "blanks",
    defaultColor: "#FD2AB0",
    defaultAccent: "#FAF8F3",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 5,
    defaultFillMode: "solid",
    defaultAspectX: 1.5,
    defaultAspectY: 1,
    defaultRadius: 16,
    defaultScale: 0.54,
    defaultLayer: "back",
  },
  {
    type: "rounded-rect",
    label: "Vinyl Card",
    group: "blanks",
    defaultColor: "#18181B",
    defaultAccent: "#FD2AB0",
    defaultStrokeColor: "#FFFFFF",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1.4,
    defaultAspectY: 1,
    defaultRadius: 20,
    defaultScale: 0.5,
    defaultLayer: "back",
  },
  // Core Shapes & Badges
  {
    type: "rect",
    label: "Block Box",
    group: "shapes",
    defaultColor: "#FFD600",
    defaultAccent: "#FD2AB0",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1.3,
    defaultAspectY: 1,
    defaultRadius: 0,
    defaultScale: 0.44,
    defaultLayer: "back",
  },
  {
    type: "pill",
    label: "Pill Badge",
    group: "shapes",
    defaultColor: "#FD2AB0",
    defaultAccent: "#FFD600",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1.75,
    defaultAspectY: 0.8,
    defaultRadius: 100,
    defaultScale: 0.42,
    defaultLayer: "back",
  },
  {
    type: "circle",
    label: "Slap Circle",
    group: "shapes",
    defaultColor: "#65FF00",
    defaultAccent: "#090809",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1,
    defaultAspectY: 1,
    defaultRadius: 100,
    defaultScale: 0.48,
    defaultLayer: "back",
  },
  {
    type: "oval",
    label: "Euro Oval",
    group: "shapes",
    defaultColor: "#F5F5F5",
    defaultAccent: "#090809",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 7,
    defaultFillMode: "solid",
    defaultAspectX: 1.55,
    defaultAspectY: 1,
    defaultRadius: 100,
    defaultScale: 0.48,
    defaultLayer: "back",
  },
  {
    type: "starburst",
    label: "Price Burst",
    group: "shapes",
    defaultColor: "#FFD600",
    defaultAccent: "#EF4444",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1.15,
    defaultAspectY: 1.15,
    defaultRadius: 0,
    defaultScale: 0.5,
    defaultLayer: "back",
  },
  {
    type: "jagged-burst",
    label: "Comic Boom",
    group: "shapes",
    defaultColor: "#EF4444",
    defaultAccent: "#FFD600",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "gradient",
    defaultAspectX: 1.35,
    defaultAspectY: 1,
    defaultRadius: 0,
    defaultScale: 0.52,
    defaultLayer: "back",
  },
  {
    type: "cloud-puff",
    label: "Bubble Cloud",
    group: "shapes",
    defaultColor: "#F5F5F5",
    defaultAccent: "#38BDF8",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1.35,
    defaultAspectY: 1,
    defaultRadius: 0,
    defaultScale: 0.5,
    defaultLayer: "back",
  },
  {
    type: "speech-bubble",
    label: "Talk Bubble",
    group: "shapes",
    defaultColor: "#FAF8F3",
    defaultAccent: "#FD2AB0",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 6,
    defaultFillMode: "solid",
    defaultAspectX: 1.35,
    defaultAspectY: 1,
    defaultRadius: 24,
    defaultScale: 0.48,
    defaultLayer: "back",
  },
  // Strips, Tape & Frames
  {
    type: "torn-tape",
    label: "Duct Tape",
    group: "strips",
    defaultColor: "#E5E5E0",
    defaultAccent: "#A3A3A3",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 4,
    defaultFillMode: "solid",
    defaultAspectX: 2.0,
    defaultAspectY: 0.58,
    defaultRadius: 0,
    defaultScale: 0.36,
    defaultLayer: "back",
  },
  {
    type: "caution-strip",
    label: "Hazard Bar",
    group: "strips",
    defaultColor: "#FFD600",
    defaultAccent: "#090809",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 5,
    defaultFillMode: "stripes",
    defaultAspectX: 2.1,
    defaultAspectY: 0.55,
    defaultRadius: 4,
    defaultScale: 0.38,
    defaultLayer: "back",
  },
  {
    type: "checker-bar",
    label: "Checker Strip",
    group: "strips",
    defaultColor: "#F5F5F5",
    defaultAccent: "#090809",
    defaultStrokeColor: "#090809",
    defaultStrokeWidth: 5,
    defaultFillMode: "checker",
    defaultAspectX: 2.0,
    defaultAspectY: 0.62,
    defaultRadius: 6,
    defaultScale: 0.38,
    defaultLayer: "back",
  },
  {
    type: "frame",
    label: "Cutline Frame",
    group: "strips",
    defaultColor: "#FD2AB0",
    defaultAccent: "#FFFFFF",
    defaultStrokeColor: "#FD2AB0",
    defaultStrokeWidth: 10,
    defaultFillMode: "solid",
    defaultAspectX: 1.45,
    defaultAspectY: 1,
    defaultRadius: 16,
    defaultScale: 0.54,
    defaultLayer: "front",
  },
];

const RAW_SHAPE_BY_TYPE = new Map(RAW_SHAPES_CATALOG.map((d) => [d.type, d]));

export function getRawShapeDef(type?: RawShapeType): RawShapeDef {
  return (type && RAW_SHAPE_BY_TYPE.get(type)) || RAW_SHAPES_CATALOG[0];
}

export function getRawShapeBoxRatio(stamp: Pick<StickerStamp, "shapeType" | "shapeAspectX" | "shapeAspectY">): {
  ax: number;
  ay: number;
} {
  const def = getRawShapeDef(stamp.shapeType);
  return {
    ax: Math.max(0.4, Math.min(2.6, stamp.shapeAspectX ?? def.defaultAspectX)),
    ay: Math.max(0.4, Math.min(2.0, stamp.shapeAspectY ?? def.defaultAspectY)),
  };
}

function buildShapePath(
  ctx: CanvasRenderingContext2D,
  type: RawShapeType,
  w: number,
  h: number,
  radiusPct: number
) {
  const hw = w / 2;
  const hh = h / 2;
  const maxR = Math.min(hw, hh);
  const r = Math.max(0, Math.min(maxR, (radiusPct / 100) * maxR));

  ctx.beginPath();

  switch (type) {
    case "circle": {
      const rad = Math.min(hw, hh);
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case "oval": {
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case "pill": {
      ctx.roundRect(-hw, -hh, w, h, Math.min(hw, hh));
      break;
    }
    case "starburst": {
      const spikes = 16;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const mult = i % 2 === 0 ? 1.0 : 0.77;
        const px = Math.cos(a) * hw * mult;
        const py = Math.sin(a) * hh * mult;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case "jagged-burst": {
      const pts = [
        [0.0, -1.0], [0.22, -0.68], [0.55, -0.92], [0.58, -0.52],
        [0.98, -0.55], [0.76, -0.14], [1.0, 0.2], [0.7, 0.42],
        [0.86, 0.85], [0.42, 0.68], [0.18, 0.98], [-0.08, 0.7],
        [-0.45, 0.94], [-0.52, 0.56], [-0.95, 0.64], [-0.74, 0.16],
        [-1.0, -0.18], [-0.66, -0.38], [-0.84, -0.82], [-0.36, -0.64],
      ];
      pts.forEach(([nx, ny], idx) => {
        if (idx === 0) ctx.moveTo(nx * hw, ny * hh);
        else ctx.lineTo(nx * hw, ny * hh);
      });
      ctx.closePath();
      break;
    }
    case "cloud-puff": {
      const puffs = 12;
      for (let i = 0; i < puffs; i++) {
        const a0 = (i / puffs) * Math.PI * 2;
        const a1 = ((i + 1) / puffs) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const x0 = Math.cos(a0) * hw * 0.78;
        const y0 = Math.sin(a0) * hh * 0.78;
        const x1 = Math.cos(a1) * hw * 0.78;
        const y1 = Math.sin(a1) * hh * 0.78;
        const cx = Math.cos(am) * hw * 1.08;
        const cy = Math.sin(am) * hh * 1.08;
        if (i === 0) ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
      }
      ctx.closePath();
      break;
    }
    case "speech-bubble": {
      const bodyH = h * 0.78;
      const top = -hh;
      const bot = top + bodyH;
      const rad = Math.min(hw * 0.45, bodyH * 0.42, Math.max(12, r));
      ctx.moveTo(-hw + rad, top);
      ctx.lineTo(hw - rad, top);
      ctx.quadraticCurveTo(hw, top, hw, top + rad);
      ctx.lineTo(hw, bot - rad);
      ctx.quadraticCurveTo(hw, bot, hw - rad, bot);
      // Tail pointing bottom-left
      ctx.lineTo(-hw * 0.18, bot);
      ctx.lineTo(-hw * 0.56, hh);
      ctx.lineTo(-hw * 0.46, bot);
      ctx.lineTo(-hw + rad, bot);
      ctx.quadraticCurveTo(-hw, bot, -hw, bot - rad);
      ctx.lineTo(-hw, top + rad);
      ctx.quadraticCurveTo(-hw, top, -hw + rad, top);
      ctx.closePath();
      break;
    }
    case "torn-tape": {
      const teeth = 7;
      ctx.moveTo(-hw + w * 0.03, -hh);
      ctx.lineTo(hw - w * 0.03, -hh);
      for (let i = 0; i <= teeth; i++) {
        const t = i / teeth;
        const y = -hh + t * h;
        const x = hw - (i % 2 === 0 ? w * 0.04 : 0);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(-hw + w * 0.03, hh);
      for (let i = teeth; i >= 0; i--) {
        const t = i / teeth;
        const y = -hh + t * h;
        const x = -hw + (i % 2 === 0 ? w * 0.04 : 0);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    default: {
      if (r > 0.5) {
        ctx.roundRect(-hw, -hh, w, h, r);
      } else {
        ctx.rect(-hw, -hh, w, h);
      }
      break;
    }
  }
}

function paintFillMode(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fillMode: ShapeFillMode,
  c1: string,
  c2: string,
  gradAngleDeg: number
) {
  const hw = w / 2;
  const hh = h / 2;

  if (fillMode === "gradient") {
    const rad = ((gradAngleDeg - 90) * Math.PI) / 180;
    const len = Math.hypot(hw, hh);
    const gx = Math.cos(rad) * len;
    const gy = Math.sin(rad) * len;
    const grad = ctx.createLinearGradient(-gx, -gy, gx, gy);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(-hw - 2, -hh - 2, w + 4, h + 4);
    return;
  }

  // Base fill
  ctx.fillStyle = c1;
  ctx.fillRect(-hw - 2, -hh - 2, w + 4, h + 4);

  if (fillMode === "checker") {
    const cell = Math.max(12, Math.round(Math.min(w, h) / 4.2));
    ctx.fillStyle = c2;
    let row = 0;
    for (let y = -hh - cell; y < hh + cell; y += cell) {
      let col = row % 2;
      for (let x = -hw - cell; x < hw + cell; x += cell) {
        if (col % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
        col++;
      }
      row++;
    }
  } else if (fillMode === "stripes") {
    const stripeW = Math.max(12, Math.round(Math.min(w, h) / 3.4));
    ctx.save();
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = c2;
    const span = Math.hypot(w, h);
    for (let x = -span; x < span; x += stripeW * 2) {
      ctx.fillRect(x, -span, stripeW, span * 2);
    }
    ctx.restore();
  } else if (fillMode === "halftone") {
    const step = Math.max(10, Math.round(Math.min(w, h) / 10));
    ctx.fillStyle = c2;
    for (let y = -hh; y <= hh; y += step) {
      const t = (y + hh) / Math.max(1, h);
      const dotR = step * 0.44 * (0.25 + t * 0.75);
      const offset = (Math.round((y + hh) / step) % 2) * (step / 2);
      for (let x = -hw - step; x <= hw + step; x += step) {
        ctx.beginPath();
        ctx.arc(x + offset, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/**
 * Pure Canvas 2D renderer for any raw shape / blank sticker background component.
 * Centered at (0, 0) in `ctx`, matching `size` as the base height reference.
 */
export function drawRawShape(
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  size: number
) {
  const def = getRawShapeDef(stamp.shapeType);
  const type = def.type;
  const { ax, ay } = getRawShapeBoxRatio(stamp);
  const w = size * ax;
  const h = size * ay;
  const hw = w / 2;
  const hh = h / 2;

  const c1 = stamp.color || def.defaultColor;
  const c2 = stamp.accentColor || def.defaultAccent;
  const strokeColor = stamp.strokeColor ?? def.defaultStrokeColor;
  const strokeW = Math.max(
    0,
    (stamp.strokeWidth ?? def.defaultStrokeWidth) * (size / 220)
  );
  const radius = stamp.cornerRadius ?? def.defaultRadius;
  const fillMode: ShapeFillMode = stamp.fillMode ?? def.defaultFillMode;
  const gradAngle = stamp.gradientAngle ?? 135;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Frame is stroke-only (transparent interior) so users can frame any sticker/text
  if (type === "frame") {
    buildShapePath(ctx, "rounded-rect", w, h, radius);
    ctx.strokeStyle = strokeColor || c1;
    ctx.lineWidth = Math.max(2, strokeW || size * 0.045);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Blank street sticker substrates with authentic headers & writing lines
  if (
    type === "blank-228" ||
    type === "blank-eggshell" ||
    type === "blank-nametag"
  ) {
    // Paper body
    buildShapePath(ctx, "rounded-rect", w, h, radius);
    ctx.save();
    ctx.clip();

    // Base paper fill
    ctx.fillStyle = c2;
    ctx.fillRect(-hw, -hh, w, h);

    // Header band
    const bandH = type === "blank-nametag" ? h * 0.34 : h * 0.28;
    if (fillMode === "gradient") {
      const grad = ctx.createLinearGradient(-hw, -hh, hw, -hh + bandH);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, strokeColor === "#090809" ? c1 : strokeColor);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = c1;
    }
    ctx.fillRect(-hw, -hh, w, bandH);

    // Subtle footer bar + inner rule
    const footerH = h * 0.085;
    ctx.fillStyle = c1;
    ctx.fillRect(-hw, hh - footerH, w, footerH);

    if (type === "blank-228") {
      // Classic 228 divider rule + subtle writing guides
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.5, size * 0.01);
      ctx.beginPath();
      ctx.moveTo(-hw + w * 0.05, -hh + bandH + h * 0.05);
      ctx.lineTo(hw - w * 0.05, -hh + bandH + h * 0.05);
      ctx.stroke();

      ctx.strokeStyle = "rgba(9, 8, 9, 0.14)";
      ctx.lineWidth = Math.max(1, size * 0.005);
      for (const frac of [0.54, 0.72]) {
        const ly = -hh + h * frac;
        ctx.beginPath();
        ctx.moveTo(-hw + w * 0.08, ly);
        ctx.lineTo(hw - w * 0.08, ly);
        ctx.stroke();
      }
    } else if (type === "blank-eggshell") {
      // Inset frame + subtle corner registration ticks
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.5, size * 0.012);
      const inset = Math.min(w, h) * 0.045;
      ctx.strokeRect(-hw + inset, -hh + inset, w - inset * 2, h - inset * 2);
    } else if (type === "blank-nametag") {
      // Classic rounded inner white belly like "HELLO MY NAME IS"
      const bellyPad = Math.min(w, h) * 0.06;
      const bellyTop = -hh + bandH + bellyPad * 0.4;
      const bellyH = h - bandH - footerH - bellyPad * 1.1;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(
        -hw + bellyPad,
        bellyTop,
        w - bellyPad * 2,
        Math.max(8, bellyH),
        Math.max(4, size * 0.04)
      );
      ctx.fill();
    }

    ctx.restore();

    if (strokeW > 0) {
      buildShapePath(ctx, "rounded-rect", w, h, radius);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Standard shapes & strips
  buildShapePath(ctx, type, w, h, radius);
  ctx.save();
  ctx.clip();
  paintFillMode(ctx, w, h, fillMode, c1, c2, gradAngle);
  ctx.restore();

  if (strokeW > 0) {
    buildShapePath(ctx, type, w, h, radius);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeW;
    ctx.stroke();
  }

  ctx.restore();
}
