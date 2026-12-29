import type { BrushType, StickerStamp } from "@/presets/types";

/**
 * Ramer-Douglas-Peucker polyline simplification to keep freehand strokes
 * lightweight in Zustand / IndexedDB while preserving crisp handstyle curves.
 */
export function simplifyPoints(
  pts: [number, number][],
  epsilon = 2.2
): [number, number][] {
  if (pts.length <= 2) return pts;

  let maxDist = 0;
  let maxIdx = 0;
  const [x1, y1] = pts[0];
  const [x2, y2] = pts[pts.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    let dist: number;
    if (lenSq < 1e-6) {
      dist = Math.hypot(px - x1, py - y1);
    } else {
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      dist = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPoints(pts.slice(0, maxIdx + 1), epsilon);
    const right = simplifyPoints(pts.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [pts[0], pts[pts.length - 1]];
}

/**
 * Converts a live world-coordinate pointer path (in WORLD_REF_W x WORLD_REF_H space,
 * centered at 0,0) into a normalized StickerStamp ready for IndependentStampLayer & 300 DPI export.
 */
export function normalizeRawStrokeToStamp(
  rawWorldPts: [number, number][],
  worldW: number,
  worldH: number,
  opts: {
    brush: BrushType;
    color: string;
    accentColor?: string;
    strokeSize: number;
    drips?: boolean;
  }
): StickerStamp | null {
  if (rawWorldPts.length < 2) return null;
  const simplified = simplifyPoints(rawWorldPts, 2.0);
  if (simplified.length < 2) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of simplified) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const pad = Math.max(24, opts.strokeSize * 1.8);
  const spanW = Math.max(48, maxX - minX + pad * 2);
  const spanH = Math.max(48, maxY - minY + pad * 2);
  const boxDim = Math.max(spanW, spanH);

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const normPts: [number, number][] = simplified.map(([x, y]) => [
    Number(((x - cx) / boxDim).toFixed(4)),
    Number(((y - cy) / boxDim).toFixed(4)),
  ]);

  const scale = Math.max(0.14, Math.min(1.5, boxDim / worldH));
  const brushLabel =
    opts.brush === "mop"
      ? "Mop Stroke"
      : opts.brush === "chisel"
        ? "Chisel Tag"
        : "Spray Mist";

  return {
    id: `stroke-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: "stroke",
    label: brushLabel,
    x: Math.max(-0.65, Math.min(0.65, cx / worldW)),
    y: Math.max(-0.65, Math.min(0.65, cy / worldH)),
    scale,
    rotation: 0,
    color: opts.color,
    accentColor: opts.accentColor || "#090809",
    layer: "front",
    opacity: 1,
    brush: opts.brush,
    points: normPts,
    strokeSize: opts.strokeSize,
    outlineWidth: 0,
    drips: opts.brush === "mop" ? Boolean(opts.drips) : false,
    seed: Math.floor(Math.random() * 100000),
  };
}

function seededRand(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function traceSmoothPolyline(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][]
) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

/**
 * Pure Canvas 2D renderer for freehand Mop, Chisel, and Spray strokes.
 * Expects `stamp.points` normalized in [-0.5..0.5], scaled by `size` around (0, 0).
 */
export function drawFreehandStroke(
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  size: number
) {
  const normPts = stamp.points;
  if (!normPts || normPts.length < 2) return;

  const pts: [number, number][] = normPts.map(([nx, ny]) => [
    nx * size,
    ny * size,
  ]);
  const brush: BrushType = stamp.brush ?? "mop";
  const color = stamp.color || "#FD2AB0";
  const outlineColor = stamp.accentColor || "#090809";
  const baseWidth = Math.max(
    2,
    ((stamp.strokeSize ?? 14) / 220) * size
  );
  const outlineW = Math.max(
    0,
    ((stamp.outlineWidth ?? 0) / 220) * size
  );

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (brush === "mop") {
    if (outlineW > 0) {
      traceSmoothPolyline(ctx, pts);
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = baseWidth + outlineW * 2;
      ctx.stroke();
    }

    traceSmoothPolyline(ctx, pts);
    ctx.strokeStyle = color;
    ctx.lineWidth = baseWidth;
    ctx.stroke();

    // Subtle juicy ink sheen down the center
    traceSmoothPolyline(ctx, pts);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = Math.max(1.5, baseWidth * 0.22);
    ctx.stroke();

    // Optional deterministic paint drips hanging off lower bends
    if (stamp.drips) {
      const rand = seededRand(stamp.seed ?? 228);
      const step = Math.max(2, Math.floor(pts.length / 5));
      for (let i = 1; i < pts.length; i += step) {
        if (rand() < 0.35) continue;
        const [x, y] = pts[i];
        const dripLen = baseWidth * (1.2 + rand() * 2.6);
        const dripR = Math.max(2, baseWidth * (0.2 + rand() * 0.16));

        if (outlineW > 0) {
          ctx.strokeStyle = outlineColor;
          ctx.lineWidth = dripR * 2 + outlineW * 2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + dripLen);
          ctx.stroke();
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = dripR * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + dripLen);
        ctx.stroke();
      }
    }
  } else if (brush === "chisel") {
    // 45-degree broad calligraphic nib polygon stamped smoothly along path
    const nibLen = baseWidth * 1.15;
    const angle = -Math.PI / 4;
    const ox = Math.cos(angle) * (nibLen / 2);
    const oy = Math.sin(angle) * (nibLen / 2);

    const drawRibbon = (fill: string, expand: number) => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = fill;
      ctx.lineWidth = Math.max(1, baseWidth * 0.22 + expand * 2);
      const ex = Math.cos(angle) * (nibLen / 2 + expand);
      const ey = Math.sin(angle) * (nibLen / 2 + expand);
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        ctx.beginPath();
        ctx.moveTo(x1 - ex, y1 - ey);
        ctx.lineTo(x1 + ex, y1 + ey);
        ctx.lineTo(x2 + ex, y2 + ey);
        ctx.lineTo(x2 - ex, y2 - ey);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // End caps
      for (const [px, py] of [pts[0], pts[pts.length - 1]]) {
        ctx.beginPath();
        ctx.moveTo(px - ox, py - oy);
        ctx.lineTo(px + ox, py + oy);
        ctx.stroke();
      }
    };

    if (outlineW > 0) {
      drawRibbon(outlineColor, outlineW);
    }
    drawRibbon(color, 0);
  } else {
    // Spray aerosol: soft core + deterministic fat-cap mist speckles
    const rand = seededRand(stamp.seed ?? 991);

    if (outlineW > 0) {
      traceSmoothPolyline(ctx, pts);
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = baseWidth * 0.95 + outlineW * 2;
      ctx.globalAlpha *= 0.85;
      ctx.stroke();
      ctx.globalAlpha = stamp.opacity ?? 1;
    }

    ctx.save();
    traceSmoothPolyline(ctx, pts);
    ctx.strokeStyle = color;
    ctx.lineWidth = baseWidth * 0.72;
    ctx.globalAlpha *= 0.72;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    const radius = baseWidth * 1.15;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const segLen = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(2, Math.ceil(segLen / Math.max(2, baseWidth * 0.25)));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const bx = x1 + (x2 - x1) * t;
        const by = y1 + (y2 - y1) * t;
        const dots = 9;
        for (let d = 0; d < dots; d++) {
          const a = rand() * Math.PI * 2;
          const dist = Math.pow(rand(), 0.7) * radius;
          const dr = Math.max(0.8, (0.6 + rand() * 1.6) * (baseWidth / 12));
          ctx.beginPath();
          ctx.arc(bx + Math.cos(a) * dist, by + Math.sin(a) * dist, dr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  ctx.restore();
}
