import type { OrnamentType } from "@/presets/types";

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function createRng(seedStr: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rot = 0
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawOrnamentLayer(
  ctx: CanvasRenderingContext2D,
  ornament: OrnamentType,
  color: string,
  outlineColor: string,
  bbox: BBox,
  seedText: string,
  layer: "back" | "front"
) {
  if (ornament === "none") return;

  const rng = createRng(`${ornament}-${seedText}`);
  const { x, y, w, h, cx, cy } = bbox;
  const s = Math.max(24, Math.min(w, h));

  ctx.save();

  if (ornament === "y2k-stars") {
    if (layer === "back") {
      // Sweeping tilted Y2K orbital ring behind the typography
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.18);
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = Math.max(8, s * 0.085);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.62, h * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(4, s * 0.042);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.62, h * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // Crisp 4-point chrome starbursts framing opposite corners
      const stars = [
        { x: x - s * 0.14, y: y - s * 0.06, r: s * 0.24, rot: 0.12 },
        { x: x + w + s * 0.14, y: y + h + s * 0.04, r: s * 0.28, rot: -0.1 },
        { x: x + w + s * 0.04, y: y - s * 0.12, r: s * 0.15, rot: 0.2 },
        { x: x - s * 0.02, y: y + h + s * 0.1, r: s * 0.13, rot: -0.2 },
      ];
      for (const st of stars) {
        ctx.fillStyle = outlineColor;
        drawFourPointStar(ctx, st.x, st.y, st.r * 1.18, st.r * 0.26, st.rot);
        ctx.fillStyle = color;
        drawFourPointStar(ctx, st.x, st.y, st.r, st.r * 0.17, st.rot);
      }
    }
  } else if (ornament === "cybersigil" && layer === "back") {
    // Symmetrical neo-tribal / cybersigilism sharp curved wings and spears
    const drawWing = (dir: 1 | -1) => {
      ctx.save();
      ctx.translate(cx + dir * (w * 0.48), cy);
      ctx.scale(dir, 1);

      const drawBlade = (
        x0: number,
        y0: number,
        c1x: number,
        c1y: number,
        tipX: number,
        tipY: number,
        c2x: number,
        c2y: number
      ) => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(c1x, c1y, tipX, tipY);
        ctx.quadraticCurveTo(c2x, c2y, x0, y0 + s * 0.08);
        ctx.closePath();
        ctx.fillStyle = outlineColor;
        ctx.lineWidth = Math.max(5, s * 0.045);
        ctx.strokeStyle = outlineColor;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fill();
      };

      // Upper sweeping horn
      drawBlade(
        -s * 0.08,
        -h * 0.1,
        s * 0.24,
        -h * 0.56,
        s * 0.62,
        -h * 0.42,
        s * 0.22,
        -h * 0.3
      );
      // Mid razor spike
      drawBlade(
        -s * 0.06,
        0,
        s * 0.34,
        -h * 0.08,
        s * 0.72,
        h * 0.04,
        s * 0.28,
        h * 0.12
      );
      // Lower sweeping barb
      drawBlade(
        -s * 0.1,
        h * 0.14,
        s * 0.2,
        h * 0.54,
        s * 0.52,
        h * 0.44,
        s * 0.18,
        h * 0.28
      );
      ctx.restore();
    };

    drawWing(-1);
    drawWing(1);

    // Top and bottom vertical sigil needles
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.045, cy + dir * (h * 0.44));
      ctx.lineTo(cx, cy + dir * (h * 0.78));
      ctx.lineTo(cx + s * 0.045, cy + dir * (h * 0.44));
      ctx.closePath();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = Math.max(4, s * 0.04);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fill();
    }
  } else if (ornament === "drips" && layer === "back") {
    // Organic graffiti paint drips hanging beneath the text baseline
    const dripCount = Math.max(5, Math.min(12, Math.floor(w / 58)));
    for (let i = 0; i < dripCount; i++) {
      const t = (i + 0.4 + rng() * 0.3) / dripCount;
      const dx = x + w * (0.06 + t * 0.88);
      const startY = y + h * (0.72 + rng() * 0.14);
      const len = s * (0.22 + rng() * 0.46);
      const radius = Math.max(4, s * (0.032 + rng() * 0.035));

      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = radius * 2.55;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(dx, startY);
      ctx.lineTo(dx, startY + len);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = radius * 1.65;
      ctx.beginPath();
      ctx.moveTo(dx, startY);
      ctx.lineTo(dx, startY + len);
      ctx.stroke();

      // Tiny glossy droplet specular highlight
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath();
      ctx.arc(dx - radius * 0.25, startY + len - radius * 0.1, radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ornament === "crown" && layer === "front") {
    // Classic 3-point graffiti writer crown + underline arrow swash
    const cw = Math.max(54, s * 0.56);
    const ch = cw * 0.55;
    const crownX = x + w * 0.82;
    const crownY = y - ch * 0.35;

    ctx.save();
    ctx.translate(crownX, crownY);
    ctx.rotate(0.16);
    ctx.beginPath();
    ctx.moveTo(-cw * 0.45, ch * 0.35);
    ctx.lineTo(-cw * 0.52, -ch * 0.28);
    ctx.lineTo(-cw * 0.16, ch * 0.04);
    ctx.lineTo(0, -ch * 0.45);
    ctx.lineTo(cw * 0.16, ch * 0.04);
    ctx.lineTo(cw * 0.52, -ch * 0.28);
    ctx.lineTo(cw * 0.45, ch * 0.35);
    ctx.closePath();

    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(8, s * 0.075);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, s * 0.04);
    ctx.stroke();

    // Base bar under crown
    ctx.beginPath();
    ctx.moveTo(-cw * 0.42, ch * 0.52);
    ctx.lineTo(cw * 0.42, ch * 0.52);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, s * 0.04);
    ctx.stroke();
    ctx.restore();

    // Street tag underline arrow below text
    const uy = y + h + s * 0.12;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.06, uy + s * 0.04);
    ctx.quadraticCurveTo(cx, uy - s * 0.06, x + w * 0.94, uy + s * 0.02);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(5, s * 0.048);
    ctx.stroke();

    // Arrowhead
    const ax = x + w * 0.96;
    const ay = uy + s * 0.02;
    ctx.beginPath();
    ctx.moveTo(ax - s * 0.12, ay - s * 0.08);
    ctx.lineTo(ax + s * 0.03, ay);
    ctx.lineTo(ax - s * 0.11, ay + s * 0.1);
    ctx.stroke();
    ctx.restore();
  } else if (ornament === "barbed-wire" && layer === "back") {
    // Gothic streetwear barbed wire strands top and bottom
    const drawStrand = (sy: number) => {
      const left = x - s * 0.16;
      const right = x + w + s * 0.16;

      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = Math.max(8, s * 0.065);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(left, sy);
      ctx.lineTo(right, sy);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(3, s * 0.025);
      ctx.beginPath();
      ctx.moveTo(left, sy);
      ctx.lineTo(right, sy);
      ctx.stroke();

      // Barbs spaced along the wire
      const count = Math.max(4, Math.floor((right - left) / (s * 0.45)));
      for (let i = 1; i < count; i++) {
        const bx = left + ((right - left) * i) / count;
        const bSize = Math.max(10, s * 0.11);
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = Math.max(6, s * 0.048);
        ctx.beginPath();
        ctx.moveTo(bx - bSize, sy - bSize * 0.7);
        ctx.lineTo(bx + bSize, sy + bSize * 0.7);
        ctx.moveTo(bx - bSize * 0.6, sy + bSize * 0.75);
        ctx.lineTo(bx + bSize * 0.6, sy - bSize * 0.75);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2.5, s * 0.022);
        ctx.stroke();
      }
    };

    drawStrand(y - s * 0.16);
    drawStrand(y + h + s * 0.18);
  } else if (ornament === "splatter" && layer === "back") {
    // Seeded aerosol splatter and ink flecks
    const count = 42;
    for (let i = 0; i < count; i++) {
      const px = x - s * 0.25 + rng() * (w + s * 0.5);
      const py = y - s * 0.22 + rng() * (h + s * 0.44);
      const r = Math.max(2, rng() * rng() * s * 0.1);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.45 + rng() * 0.55;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (ornament === "halo-swoosh" && layer === "front") {
    // Authentic graffiti writer halo ring + double side quotes + sweeping underline swoosh
    const haloRx = Math.max(26, w * 0.14);
    const haloRy = Math.max(8, haloRx * 0.3);
    const haloY = y - s * 0.16;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Halo ring
    ctx.save();
    ctx.translate(cx - w * 0.04, haloY);
    ctx.rotate(-0.08);
    ctx.beginPath();
    ctx.ellipse(0, 0, haloRx, haloRy, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, s * 0.042);
    ctx.stroke();
    ctx.restore();

    // Side double quote ticks (like inspo/templates/10.jpg & 16.jpg)
    const tickH = Math.max(14, s * 0.15);
    const drawTicks = (tx: number, ty: number, slant: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(4, s * 0.04);
      for (const off of [-tickH * 0.32, tickH * 0.32]) {
        ctx.beginPath();
        ctx.moveTo(tx + off, ty - tickH * 0.5);
        ctx.lineTo(tx + off + slant, ty + tickH * 0.5);
        ctx.stroke();
      }
    };
    drawTicks(x - s * 0.14, cy + h * 0.16, -tickH * 0.35);
    drawTicks(x + w + s * 0.14, cy - h * 0.16, -tickH * 0.35);

    // Sweeping underline swoosh
    const uy = y + h + s * 0.1;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(5, s * 0.048);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.04, uy + s * 0.04);
    ctx.quadraticCurveTo(cx, uy - s * 0.09, x + w + s * 0.06, uy + s * 0.02);
    ctx.stroke();
  } else if (ornament === "spike-burst" && layer === "back") {
    // Jagged electric graffiti spike burst behind text (inspo/templates/13.jpg & 8.jpg)
    const spikes = 16;
    const rxOuter = w * 0.66;
    const ryOuter = h * 0.88;
    const rxInner = w * 0.44;
    const ryInner = h * 0.52;

    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const outer = i % 2 === 0;
      const jitter = outer ? 0.88 + rng() * 0.28 : 0.92 + rng() * 0.14;
      const px = cx + Math.cos(a) * (outer ? rxOuter : rxInner) * jitter;
      const py = cy + Math.sin(a) * (outer ? ryOuter : ryInner) * jitter;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(4, s * 0.032);
    ctx.lineJoin = "round";
    ctx.stroke();
  } else if (ornament === "goo-drops" && layer === "front") {
    // Detached glossy liquid-goo blobs floating around text (inspo/templates/3.jpg & 20.jpg)
    const drops = [
      { dx: x - s * 0.12, dy: y + h * 0.18, r: s * 0.08 },
      { dx: x + w * 0.12, dy: y - s * 0.12, r: s * 0.095 },
      { dx: x + w * 0.48, dy: y + h + s * 0.14, r: s * 0.11 },
      { dx: x + w * 0.82, dy: y - s * 0.14, r: s * 0.075 },
      { dx: x + w + s * 0.12, dy: y + h * 0.72, r: s * 0.09 },
      { dx: x + w * 0.28, dy: y + h + s * 0.1, r: s * 0.06 },
      { dx: x + w * 0.72, dy: y + h + s * 0.12, r: s * 0.07 },
    ];
    for (const d of drops) {
      ctx.beginPath();
      ctx.ellipse(d.dx, d.dy, d.r * 1.18, d.r * 0.88, rng() * 0.8 - 0.4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = Math.max(2.5, d.r * 0.25);
      ctx.stroke();

      // Glossy specular dot
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.arc(d.dx - d.r * 0.3, d.dy - d.r * 0.22, Math.max(1.8, d.r * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
