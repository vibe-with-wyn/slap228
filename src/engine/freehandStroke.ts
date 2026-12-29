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

function normalizeWorldPaths(
  worldPaths: [number, number][][],
  worldW: number,
  worldH: number,
  strokeSize: number
) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const path of worldPaths) {
    for (const [x, y] of path) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const pad = Math.max(24, strokeSize * 1.8);
  const spanW = Math.max(48, maxX - minX + pad * 2);
  const spanH = Math.max(48, maxY - minY + pad * 2);
  const boxDim = Math.max(spanW, spanH);

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const normPaths: [number, number][][] = worldPaths.map((path) =>
    path.map(([x, y]) => [
      Number(((x - cx) / boxDim).toFixed(4)),
      Number(((y - cy) / boxDim).toFixed(4)),
    ])
  );

  return {
    x: Math.max(-0.65, Math.min(0.65, cx / worldW)),
    y: Math.max(-0.65, Math.min(0.65, cy / worldH)),
    scale: Math.max(0.14, Math.min(1.6, boxDim / worldH)),
    normPaths,
  };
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

  const { x, y, scale, normPaths } = normalizeWorldPaths(
    [simplified],
    worldW,
    worldH,
    opts.strokeSize
  );

  const brushLabel =
    opts.brush === "mop"
      ? "Mop Tag"
      : opts.brush === "chisel"
        ? "Chisel Tag"
        : "Spray Tag";

  return {
    id: `stroke-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: "stroke",
    label: brushLabel,
    x,
    y,
    scale,
    rotation: 0,
    color: opts.color,
    accentColor: opts.accentColor || "#090809",
    layer: "front",
    opacity: 1,
    brush: opts.brush,
    points: normPaths[0],
    strokePaths: normPaths,
    strokeSize: opts.strokeSize,
    outlineWidth: 0,
    drips: opts.brush === "mop" ? Boolean(opts.drips) : false,
    seed: Math.floor(Math.random() * 100000),
  };
}

/**
 * Appends a new world-coordinate stroke into an existing freehand Tag layer,
 * recomputing the unified bounding box so multi-stroke words stay ONE clean layer.
 */
export function mergeStrokeIntoStamp(
  existing: StickerStamp,
  rawWorldPts: [number, number][],
  worldW: number,
  worldH: number
): StickerStamp | null {
  if (rawWorldPts.length < 2) return null;
  const simplified = simplifyPoints(rawWorldPts, 2.0);
  if (simplified.length < 2) return null;

  const oldPaths =
    existing.strokePaths && existing.strokePaths.length > 0
      ? existing.strokePaths
      : existing.points && existing.points.length >= 2
        ? [existing.points]
        : [];
  if (oldPaths.length === 0) return null;

  const oldCx = existing.x * worldW;
  const oldCy = existing.y * worldH;
  const oldBox = Math.max(36, existing.scale * worldH);
  const rad = ((existing.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const fx = existing.flipX ? -1 : 1;
  const fy = existing.flipY ? -1 : 1;

  // Recover existing paths back into world coordinates
  const recoveredWorldPaths: [number, number][][] = oldPaths.map((path) =>
    path.map(([nx, ny]) => {
      const lx = nx * oldBox * fx;
      const ly = ny * oldBox * fy;
      return [oldCx + lx * cos - ly * sin, oldCy + lx * sin + ly * cos];
    })
  );

  const combined = [...recoveredWorldPaths, simplified];
  const { x, y, scale, normPaths } = normalizeWorldPaths(
    combined,
    worldW,
    worldH,
    existing.strokeSize ?? 14
  );

  return {
    ...existing,
    x,
    y,
    scale,
    rotation: 0,
    flipX: false,
    flipY: false,
    points: normPaths[0],
    strokePaths: normPaths,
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

function drawSingleBrushPath(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  opts: {
    brush: BrushType;
    color: string;
    outlineColor: string;
    baseWidth: number;
    outlineW: number;
    drips: boolean;
    seed: number;
    opacity: number;
  }
) {
  const { brush, color, outlineColor, baseWidth, outlineW, drips, seed, opacity } =
    opts;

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

    if (drips) {
      const rand = seededRand(seed);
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
      for (const [px, py] of [pts[0], pts[pts.length - 1]]) {
        ctx.beginPath();
        ctx.moveTo(px - ox, py - oy);
        ctx.lineTo(px + ox, py + oy);
        ctx.stroke();
      }
    };

    if (outlineW > 0) drawRibbon(outlineColor, outlineW);
    drawRibbon(color, 0);
  } else {
    const rand = seededRand(seed);

    if (outlineW > 0) {
      traceSmoothPolyline(ctx, pts);
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = baseWidth * 0.95 + outlineW * 2;
      ctx.globalAlpha *= 0.85;
      ctx.stroke();
      ctx.globalAlpha = opacity;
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
        for (let d = 0; d < 9; d++) {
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
}

/**
 * Live pointer preview renderer matching the exact active Mop, Chisel, or Spray
 * nib right under the user's cursor while drawing on the overlay canvas.
 */
export function drawLivePreviewStroke(
  ctx: CanvasRenderingContext2D,
  localPts: [number, number][],
  brush: BrushType,
  color: string,
  baseWidthPx: number,
  drips: boolean
) {
  if (localPts.length < 2) return;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  drawSingleBrushPath(ctx, localPts, {
    brush,
    color,
    outlineColor: "#090809",
    baseWidth: Math.max(2, baseWidthPx),
    outlineW: 0,
    drips,
    seed: 228,
    opacity: 1,
  });
  ctx.restore();
}

/**
 * Pure Canvas 2D renderer for single or multi-stroke Mop, Chisel, and Spray tags.
 * Expects normalized paths in [-0.5..0.5], scaled by `size` around (0, 0).
 */
export function drawFreehandStroke(
  ctx: CanvasRenderingContext2D,
  stamp: StickerStamp,
  size: number
) {
  const normPaths =
    stamp.strokePaths && stamp.strokePaths.length > 0
      ? stamp.strokePaths
      : stamp.points && stamp.points.length >= 2
        ? [stamp.points]
        : [];
  if (normPaths.length === 0) return;

  const brush: BrushType = stamp.brush ?? "mop";
  const color = stamp.color || "#FD2AB0";
  const outlineColor = stamp.accentColor || "#090809";
  const baseWidth = Math.max(2, ((stamp.strokeSize ?? 14) / 220) * size);
  const outlineW = Math.max(0, ((stamp.outlineWidth ?? 0) / 220) * size);
  const drips = Boolean(stamp.drips);
  const baseSeed = stamp.seed ?? 228;
  const opacity = stamp.opacity ?? 1;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  normPaths.forEach((normPts, idx) => {
    if (normPts.length < 2) return;
    const pts: [number, number][] = normPts.map(([nx, ny]) => [
      nx * size,
      ny * size,
    ]);
    drawSingleBrushPath(ctx, pts, {
      brush,
      color,
      outlineColor,
      baseWidth,
      outlineW,
      drips,
      seed: baseSeed + idx * 97,
      opacity,
    });
  });

  ctx.restore();
}
