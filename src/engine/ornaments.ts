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
    // Authentic varied graffiti paint drips hanging beneath the text baseline
    const dripCount = Math.max(6, Math.min(14, Math.floor(w / 46)));
    for (let i = 0; i < dripCount; i++) {
      const t = (i + 0.35 + rng() * 0.38) / dripCount;
      const dx = x + w * (0.04 + t * 0.92);
      const startY = y + h * (0.64 + rng() * 0.18);
      const isLong = rng() > 0.55;
      const len = s * (isLong ? 0.34 + rng() * 0.44 : 0.12 + rng() * 0.22);
      const radius = Math.max(2, s * (isLong ? 0.015 + rng() * 0.016 : 0.02 + rng() * 0.018));

      ctx.lineCap = "round";
      ctx.strokeStyle = color;
      ctx.lineWidth = radius * 1.9;
      ctx.beginPath();
      ctx.moveTo(dx, startY);
      ctx.lineTo(dx, startY + len);
      ctx.stroke();

      // Tiny teardrop bulb at drip tip
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(dx, startY + len, radius * 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ornament === "crown-only" && layer === "front") {
    // Sharp spiky 3-point graffiti crown at upper-right (inspo/templates/15.jpg BARRIO)
    const cw = Math.max(50, s * 0.52);
    const ch = cw * 0.58;
    const crownX = x + w * 0.94;
    const crownY = y - ch * 0.12;

    ctx.save();
    ctx.translate(crownX, crownY);
    ctx.rotate(0.24);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3.5, s * 0.036);
    ctx.beginPath();
    ctx.moveTo(-cw * 0.48, ch * 0.28);
    ctx.lineTo(-cw * 0.52, -ch * 0.38);
    ctx.quadraticCurveTo(-cw * 0.22, ch * 0.06, 0, -ch * 0.52);
    ctx.quadraticCurveTo(cw * 0.18, ch * 0.06, cw * 0.54, -ch * 0.34);
    ctx.lineTo(cw * 0.32, ch * 0.34);
    ctx.stroke();
    ctx.restore();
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
  } else if (ornament === "crown-only" && layer === "front") {
    // Clean tilted 3-point graffiti spray crown tucked cleanly off top-right (inspo/templates/15.jpg BARRIO)
    const cw = Math.max(46, s * 0.56);
    const ch = cw * 0.62;
    const crownX = x + w + s * 0.16;
    const crownY = y - ch * 0.24;

    ctx.save();
    ctx.translate(crownX, crownY);
    ctx.rotate(0.28);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.max(6, s * 0.07);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3.5, s * 0.032);
    ctx.beginPath();
    ctx.moveTo(-cw * 0.42, ch * 0.42);
    ctx.lineTo(-cw * 0.54, -ch * 0.45);
    ctx.lineTo(-cw * 0.14, ch * 0.06);
    ctx.lineTo(cw * 0.04, -ch * 0.52);
    ctx.lineTo(cw * 0.2, ch * 0.08);
    ctx.lineTo(cw * 0.56, -ch * 0.25);
    ctx.lineTo(cw * 0.36, ch * 0.42);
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
    // Authentic graffiti writer halo ring + slanted side quote ticks + double curved underlines (inspo/templates/9, 10, 16)
    const haloRx = Math.max(24, w * 0.13);
    const haloRy = Math.max(7, haloRx * 0.26);
    const haloY = y - s * 0.12;
    const lw = Math.max(3.5, s * 0.036);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = color;

    // Hand-drawn tilted writer halo
    ctx.save();
    ctx.translate(cx - w * 0.04, haloY);
    ctx.rotate(-0.07);
    ctx.beginPath();
    ctx.ellipse(0, 0, haloRx, haloRy, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.restore();

    // Subtle slanted double quote marks flanking left & right
    const tickH = Math.max(12, s * 0.14);
    const drawTicks = (tx: number, ty: number, slant: number) => {
      ctx.lineWidth = lw * 0.9;
      for (const off of [-tickH * 0.3, tickH * 0.3]) {
        ctx.beginPath();
        ctx.moveTo(tx + off, ty - tickH * 0.45);
        ctx.lineTo(tx + off + slant, ty + tickH * 0.45);
        ctx.stroke();
      }
    };
    drawTicks(x - s * 0.12, cy + h * 0.14, -tickH * 0.38);
    drawTicks(x + w + s * 0.12, cy - h * 0.14, -tickH * 0.32);

    // Double arched marker underline (like inspo/templates/10.jpg)
    const uy = y + h + s * 0.07;
    ctx.lineWidth = lw * 1.05;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.08, uy + s * 0.04);
    ctx.quadraticCurveTo(cx, uy - s * 0.08, x + w * 0.9, uy + s * 0.05);
    ctx.stroke();

    ctx.lineWidth = lw * 0.85;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, uy + s * 0.11);
    ctx.quadraticCurveTo(cx + w * 0.02, uy + s * 0.0, x + w * 0.78, uy + s * 0.12);
    ctx.stroke();
  } else if (ornament === "red-brow" && layer === "front") {
    // Tapered curved graffiti brow arc above center + micro crew tag bottom-right (inspo/templates/5.jpg ERREUR)
    const browW = Math.max(46, w * 0.22);
    const browY = y - s * 0.11;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - browW * 0.5, browY + s * 0.02);
    ctx.quadraticCurveTo(cx - browW * 0.05, browY - s * 0.08, cx + browW * 0.52, browY + s * 0.03);
    ctx.quadraticCurveTo(cx - browW * 0.02, browY - s * 0.02, cx - browW * 0.5, browY + s * 0.02);
    ctx.closePath();
    ctx.fill();

    // Small street crew number tucked cleanly bottom-right
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = `900 ${Math.max(14, Math.round(s * 0.16))}px "Permanent Marker", sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("228", x + w * 0.86, y + h + s * 0.04);
    ctx.restore();
  } else if (ornament === "arrow-whip" && layer === "front") {
    // Chisel marker left-pointing arrow + long horizontal whip bar + fine drips (inspo/templates/11.jpg SENSEI)
    const lw = Math.max(4, s * 0.042);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Left whip arrow jutting cleanly off the left flank
    const ay = cy + h * 0.04;
    const axLeft = x - s * 0.28;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.04, ay - s * 0.04);
    ctx.lineTo(axLeft, ay + s * 0.04);
    ctx.stroke();

    // Arrowhead barbs
    ctx.beginPath();
    ctx.moveTo(axLeft + s * 0.14, ay - s * 0.09);
    ctx.lineTo(axLeft - s * 0.02, ay + s * 0.04);
    ctx.lineTo(axLeft + s * 0.16, ay + s * 0.11);
    ctx.stroke();

    // Long right horizontal whip slash
    ctx.beginPath();
    ctx.moveTo(x + w * 0.72, cy + h * 0.02);
    ctx.lineTo(x + w + s * 0.26, cy - h * 0.06);
    ctx.stroke();

    // Sweeping lower loop + tiny drips
    ctx.lineWidth = lw * 0.85;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.16, y + h + s * 0.03);
    ctx.bezierCurveTo(
      x + w * 0.28,
      y + h + s * 0.22,
      x + w * 0.62,
      y + h + s * 0.22,
      x + w * 0.78,
      y + h + s * 0.02
    );
    ctx.stroke();

    // 3 razor-thin ink drips
    for (const frac of [0.02, 0.44, 0.76]) {
      const dx = x + w * frac - (frac < 0.1 ? s * 0.12 : 0);
      const dy0 = y + h * 0.72;
      const dlen = s * (0.2 + rng() * 0.24);
      ctx.lineWidth = Math.max(2, lw * 0.45);
      ctx.beginPath();
      ctx.moveTo(dx, dy0);
      ctx.lineTo(dx, dy0 + dlen);
      ctx.stroke();
    }
  } else if (ornament === "airbrush-flare" && layer === "front") {
    // Smoky white spray-flare slashes + tapered underline + triple hollow dots ooo (inspo/templates/18.jpg STAY TUNED)
    const lw = Math.max(3, s * 0.032);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Crisp tapered bottom spray bar
    const uy = y + h + s * 0.06;
    ctx.lineWidth = lw * 1.4;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.14, uy + s * 0.03);
    ctx.quadraticCurveTo(cx, uy - s * 0.05, x + w * 0.86, uy + s * 0.02);
    ctx.stroke();

    // Razor-thin slanted spray flare needles cutting across tag
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.max(6, s * 0.06);
    ctx.lineWidth = Math.max(1.6, lw * 0.45);
    const slashes = [
      [x + w * 0.18, y - s * 0.18, x + w * 0.34, y + h + s * 0.22],
      [x + w * 0.78, y - s * 0.14, x + w * 0.92, y + h + s * 0.18],
    ];
    for (const [x1, y1, x2, y2] of slashes) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();

    // Three hollow bubble dots flanking left & right (o o o)
    const dotR = Math.max(3.5, s * 0.042);
    ctx.lineWidth = Math.max(2, lw * 0.68);
    for (let i = 0; i < 3; i++) {
      const r = dotR * (1 - i * 0.18);
      ctx.beginPath();
      ctx.arc(x - s * (0.08 + i * 0.095), y + h * 0.86, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x + w + s * (0.08 + i * 0.095), y + h * 0.82, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (ornament === "spike-burst" && layer === "back") {
    // Concave swooping needle-sharp graffiti spike burst with gradient & purple outline (inspo/templates/13.jpg IKSW)
    const spikes = 13;
    const rxOuter = w * 0.66;
    const ryOuter = h * 0.98;
    const rxInner = w * 0.44;
    const ryInner = h * 0.56;

    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 - 0.15;
      const outer = i % 2 === 0;
      const jitter = outer ? 0.82 + rng() * 0.42 : 0.9 + rng() * 0.16;
      pts.push({
        x: cx + Math.cos(a) * (outer ? rxOuter : rxInner) * jitter,
        y: cy + Math.sin(a) * (outer ? ryOuter : ryInner) * jitter,
      });
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[(i + 1) % pts.length];
      const p2 = pts[(i + 2) % pts.length];
      if (i % 2 === 0) {
        // Concave swoop from outer tip through inner valley to next outer tip
        ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
      }
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(cx, cy, s * 0.12, cx, cy, Math.max(rxOuter, ryOuter));
    grad.addColorStop(0, "#E9D5FF");
    grad.addColorStop(0.65, color || "#B86BFF");
    grad.addColorStop(1, "#9333EA");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "#7E22CE";
    ctx.lineWidth = Math.max(2.5, s * 0.02);
    ctx.lineJoin = "miter";
    ctx.stroke();

    // Two tiny mint bubble dots flanking left & right ends (inspo/templates/13.jpg)
    for (const side of [-1, 1] as const) {
      const bx = cx + side * (w * 0.54);
      const by = cy + side * (h * 0.07);
      const br = Math.max(6, s * 0.08);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = "#9AD5CF";
      ctx.fill();
      ctx.strokeStyle = outlineColor || "#090809";
      ctx.lineWidth = Math.max(4, s * 0.042);
      ctx.stroke();
    }
  } else if (ornament === "pink-splash" && layer === "back") {
    // Organic hot-pink aerosol paint splatter cloud with lighter pink spray bubbles (inspo/templates/8.jpg KARMA)
    const padX = w * 0.08;
    const padY = h * 0.14;
    const cloudGrad = ctx.createLinearGradient(x, y - padY, x, y + h + padY);
    cloudGrad.addColorStop(0, color || "#DC1C82");
    cloudGrad.addColorStop(1, "#B80F6A");

    // Multi-lobed angular aerosol cloud path behind the wildstyle piece
    const lobes = 22;
    ctx.beginPath();
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const radNoise = 0.88 + rng() * 0.28;
      const px = cx + Math.cos(a) * (w * 0.56 + padX) * radNoise;
      const py = cy + Math.sin(a) * (h * 0.58 + padY) * radNoise;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = "#8C8C94";
    ctx.lineWidth = Math.max(5, s * 0.045);
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fillStyle = cloudGrad;
    ctx.fill();

    // Lighter hot-pink bubbly spray dots hugging the outer cloud edges
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + rng() * 0.25;
      const dist = 0.72 + rng() * 0.34;
      const bx = cx + Math.cos(a) * (w * 0.54) * dist;
      const by = cy + Math.sin(a) * (h * 0.56) * dist;
      const br = Math.max(4, s * (0.03 + rng() * 0.055));
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? "#F472B6" : color || "#DC1C82";
      ctx.fill();
    }
  } else if (ornament === "splash-left" && layer === "front") {
    // Two curved purple-and-black flying splash droplets off top-left + mini signature underline (inspo/templates/3.jpg SPLASH)
    const drawSplashDrop = (dx: number, dy: number, rx: number, ry: number, rot: number) => {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(rot);
      // Grey outer keyline
      ctx.beginPath();
      ctx.moveTo(rx * 1.1, 0);
      ctx.bezierCurveTo(rx * 0.4, -ry * 1.1, -rx * 1.1, -ry * 0.85, -rx * 1.05, 0);
      ctx.bezierCurveTo(-rx * 1.1, ry * 0.9, rx * 0.4, ry * 1.1, rx * 1.1, 0);
      ctx.closePath();
      ctx.strokeStyle = "#8A8A90";
      ctx.lineWidth = Math.max(7, s * 0.058);
      ctx.lineJoin = "round";
      ctx.stroke();
      // Heavy black inner outline + bottom shadow
      ctx.strokeStyle = "#090809";
      ctx.lineWidth = Math.max(4.5, s * 0.038);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fill();
      // Crisp white curved specular highlight
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = Math.max(2, s * 0.016);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(-rx * 0.25, -ry * 0.12, ry * 0.42, Math.PI * 1.1, Math.PI * 1.75);
      ctx.stroke();
      ctx.restore();
    };

    drawSplashDrop(x - s * 0.16, y - s * 0.14, s * 0.22, s * 0.1, 0.58);
    drawSplashDrop(x - s * 0.22, y + s * 0.1, s * 0.15, s * 0.075, 0.28);

    // Mini purple handstyle underline tag tucked below center (like SPLASH in 3.jpg)
    const uy = y + h + s * 0.18;
    ctx.save();
    ctx.translate(cx - w * 0.04, uy);
    ctx.rotate(0.08);
    ctx.fillStyle = color;
    ctx.font = `400 ${Math.max(22, Math.round(s * 0.3))}px "Most Wasted", "Sedgwick Ave Display", cursive`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(seedText.slice(0, 10), 0, 0);
    ctx.restore();
  } else if (ornament === "goo-drops" && layer === "front") {
    // Organic melting black liquid-goo puddles with curved white highlights tucked around word (inspo/templates/20.jpg DAMN!)
    const blobs = [
      { dx: x - s * 0.14, dy: cy + h * 0.06, rx: s * 0.07, ry: s * 0.13, rot: -0.2 },
      { dx: x + w * 0.2, dy: y - s * 0.1, rx: s * 0.12, ry: s * 0.08, rot: 0.45 },
      { dx: x + w * 0.29, dy: y - s * 0.13, rx: s * 0.045, ry: s * 0.045, rot: 0 },
      { dx: x + w * 0.16, dy: y + h + s * 0.09, rx: s * 0.065, ry: s * 0.055, rot: -0.3 },
      { dx: x + w * 0.52, dy: y + h + s * 0.11, rx: s * 0.14, ry: s * 0.095, rot: -0.1 },
      { dx: x + w * 0.72, dy: y - s * 0.11, rx: s * 0.12, ry: s * 0.08, rot: -0.25 },
      { dx: x + w * 0.78, dy: y + h + s * 0.1, rx: s * 0.045, ry: s * 0.045, rot: 0 },
      { dx: x + w + s * 0.12, dy: cy + h * 0.02, rx: s * 0.06, ry: s * 0.11, rot: 0.25 },
    ];
    for (const b of blobs) {
      ctx.save();
      ctx.translate(b.dx, b.dy);
      ctx.rotate(b.rot);
      ctx.beginPath();
      ctx.moveTo(0, -b.ry);
      ctx.bezierCurveTo(b.rx * 1.05, -b.ry * 0.9, b.rx * 1.15, b.ry * 0.85, 0, b.ry);
      ctx.bezierCurveTo(-b.rx * 1.1, b.ry * 0.85, -b.rx * 0.95, -b.ry * 0.8, 0, -b.ry);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // Crisp glossy white teardrop shine inside each black puddle
      if (b.rx > s * 0.055) {
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.ellipse(-b.rx * 0.2, -b.ry * 0.34, b.rx * 0.28, b.ry * 0.16, -0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}
