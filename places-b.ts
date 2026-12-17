// Eight more places, painted in depth layers like the first eight: a ginkgo
// avenue, a hilltop observatory, a country station, a hot spring, an island
// beach, a mushroom forest, a clock tower square and a red canyon.

import { type RGB, TAU, css, darken, lighten, mix, rgb } from "./color";
import { attachDiscovery } from "./discoveries";
import {
  type Ctx,
  type Paint,
  blades,
  canopy,
  circle,
  cornerBranch,
  cornerTufts,
  fillRidge,
  ground,
  house,
  lamp,
  layerOf,
  ridge,
  ridgeAt,
  scatter,
  shadeOf,
  towerCloud,
  trunk,
  vgrad,
} from "./paint-kit";
import { type Rng, chance, int, pick, range, seeded } from "./rng";
import type { Hour, LayerName, PlaceDef, Scene } from "./world";

// --- shared brushes ---------------------------------------------------------------

type Pt = [number, number];

/** A soft round puff painted once, for steam and glows drawn every frame. */
function softBlob(color: RGB, size = 48): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const h = size / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, css(color, 0.9));
  grad.addColorStop(0.45, css(color, 0.42));
  grad.addColorStop(1, css(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Points along a cubic curve, kept so a painter can look heights up later. */
function cubic(out: Pt[], p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number) {
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (1 - t) ** 3;
    const b = 3 * (1 - t) ** 2 * t;
    const c = 3 * (1 - t) * t * t;
    const d = t ** 3;
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
}

/** The y of a polyline sorted by x, or `fallback` outside it. */
function lineAt(pts: Pt[], x: number, fallback: number) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (x >= x0 && x <= x1) return x1 === x0 ? y0 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return fallback;
}

function shape(pts: Pt[]): Path2D {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

/** What a clock reads at each hour of the scene, in hours from midnight. */
const CLOCK: Record<Hour, number> = {
  predawn: 4.4,
  dawn: 5.3,
  sunrise: 6.1,
  morning: 9.2,
  day: 12.05,
  afternoon: 15.3,
  golden: 17.2,
  sunset: 18.4,
  violet: 18.9,
  dusk: 19.4,
  bluehour: 19.9,
  evening: 21.1,
  moonrise: 22.2,
  night: 23.4,
  midnight: 0.05,
};

function clockHands(c: Ctx, x: number, y: number, R: number, hours: number, color: string) {
  const m = (hours % 1) * TAU - Math.PI / 2;
  const h = ((hours % 12) / 12) * TAU - Math.PI / 2;
  c.strokeStyle = color;
  c.lineCap = "round";
  c.lineWidth = Math.max(0.6, R * 0.15);
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + Math.cos(h) * R * 0.52, y + Math.sin(h) * R * 0.52);
  c.stroke();
  c.lineWidth = Math.max(0.45, R * 0.09);
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + Math.cos(m) * R * 0.82, y + Math.sin(m) * R * 0.82);
  c.stroke();
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, Math.max(0.4, R * 0.1), 0, TAU);
  c.fill();
}

/** A slim street lamp with a lantern head; it glows after dark and can be tapped. */
function streetLamp(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, depth: number, layer: LayerName, spot: boolean) {
  const { u, light: L } = s;
  const k = h / (40 * u);
  const post = css(shadeOf(s, 0x2a3632, depth));
  const hy = base - h;
  ctx.fillStyle = post;
  ctx.fillRect(x - 0.8 * u * k, hy, 1.6 * u * k, h);
  ctx.fillRect(x - 1.8 * u * k, base - 3.5 * u * k, 3.6 * u * k, 3.5 * u * k);
  ctx.beginPath();
  ctx.moveTo(x - 3.4 * u * k, hy - 4 * u * k);
  ctx.lineTo(x, hy - 7 * u * k);
  ctx.lineTo(x + 3.4 * u * k, hy - 4 * u * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 2.6 * u * k, hy - 0.8 * u * k, 5.2 * u * k, 1.2 * u * k);
  ctx.fillStyle = L.lamps ? css(rgb(0xffe4a0)) : css(shadeOf(s, 0xd8e2dc, depth));
  ctx.fillRect(x - 2.2 * u * k, hy - 4 * u * k, 4.4 * u * k, 3.3 * u * k);
  if (L.lamps) lamp(s, x, hy - 2.3 * u * k, r, 0xffdc96, 3 * k, layer);
  if (spot) s.spots.push({ kind: "lamp", x, y: base - h / 2, w: 9 * u * k, h: h + 6 * u * k, layer });
}

/** A park bench facing us; walkers come and sit when it is tapped. */
function bench(ctx: Ctx, s: Scene, x: number, base: number, w: number, depth: number, layer: LayerName, wood = 0xa86c3c) {
  const { u } = s;
  const plank = shadeOf(s, wood, depth);
  ctx.fillStyle = css(shadeOf(s, 0x30302e, depth));
  for (const lx of [x - w / 2 + 1.2 * u, x + w / 2 - 2.2 * u]) ctx.fillRect(lx, base - 9.4 * u, 1 * u, 9.4 * u);
  ctx.fillStyle = css(plank);
  ctx.fillRect(x - w / 2, base - 4.8 * u, w, 1.5 * u);
  ctx.fillRect(x - w / 2, base - 9 * u, w, 1.3 * u);
  ctx.fillRect(x - w / 2, base - 6.9 * u, w, 1.3 * u);
  ctx.fillStyle = css(darken(plank, 0.35), 0.6);
  ctx.fillRect(x - w / 2, base - 3.3 * u, w, 0.5 * u);
  s.spots.push({ kind: "bench", x, y: base - 4.6 * u, w: w + 2 * u, h: 10 * u, layer });
}

/** One palm frond: a curved spine with leaflets hanging from it as a jagged band. */
function frond(ctx: Ctx, x0: number, y0: number, ang: number, len: number, droop: number, wid: number, fill: RGB) {
  const n = 10;
  const ex = x0 + Math.cos(ang) * len;
  const ey = y0 + Math.sin(ang) * len + droop;
  const qx = x0 + Math.cos(ang) * len * 0.55;
  const qy = y0 + Math.sin(ang) * len * 0.55 - len * 0.12;
  const spine: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    spine.push([(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * qx + t * t * ex, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * qy + t * t * ey]);
  }
  const upper: Pt[] = [];
  const lower: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const [px, py] = spine[i];
    const [ax, ay] = spine[Math.max(0, i - 1)];
    const [bx, by] = spine[Math.min(n, i + 1)];
    let nx = -(by - ay);
    let ny = bx - ax;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const w = wid * Math.sin(Math.PI * Math.pow(i / n, 0.8));
    const jag = i % 2 ? 1.6 : 0.6;
    upper.push([px - nx * w * 0.45, py - ny * w * 0.45]);
    lower.push([px + nx * w * jag, py + ny * w * jag + w * 0.4 * jag]);
  }
  ctx.fillStyle = css(fill);
  ctx.beginPath();
  upper.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(lower[i][0], lower[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(darken(fill, 0.3), 0.8);
  ctx.lineWidth = Math.max(0.4, wid * 0.16);
  ctx.beginPath();
  spine.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** A palm with a ringed, curving trunk and a crown of fronds. Returns its crown. */
function palm(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, lean: number, depth: number): Pt {
  const { u } = s;
  const k = h / (60 * u);
  const bark = shadeOf(s, 0x9a7c58, depth);
  const tx = x + lean;
  const ty = base - h;
  const qx = x + lean * 0.1;
  const qy = base - h * 0.6;
  const n = 16;
  const A: Pt[] = [];
  const B: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const px = (1 - t) ** 2 * x + 2 * (1 - t) * t * qx + t * t * tx;
    const py = (1 - t) ** 2 * base + 2 * (1 - t) * t * qy + t * t * ty;
    const dx = 2 * (1 - t) * (qx - x) + 2 * t * (tx - qx);
    const dy = 2 * (1 - t) * (qy - base) + 2 * t * (ty - qy);
    const l = Math.hypot(dx, dy) || 1;
    const w = (2.6 - 1.1 * t) * u * k;
    A.push([px - (dy / l) * w, py + (dx / l) * w]);
    B.push([px + (dy / l) * w, py - (dx / l) * w]);
  }
  ctx.fillStyle = css(bark);
  ctx.beginPath();
  A.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  for (let i = n; i >= 0; i--) ctx.lineTo(B[i][0], B[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(darken(bark, 0.3), 0.55);
  ctx.lineWidth = Math.max(0.4, 0.5 * u * k);
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    ctx.moveTo(A[i][0], A[i][1]);
    ctx.lineTo(B[i][0], B[i][1]);
  }
  ctx.stroke();
  const green = shadeOf(s, 0x3c8c48, depth);
  const spec: [number, number, number][] = [
    [-2.55, 0.85, 0.25],
    [-1.6, 0.7, 0.25],
    [-0.6, 0.85, 0.25],
    [-3.0, 1, 0],
    [2.75, 0.85, 0.08],
    [-2.1, 0.95, 0.04],
    [-1.15, 0.9, 0.04],
    [-0.15, 1, 0],
    [0.4, 0.85, 0.08],
  ];
  for (const [a, lf, dk] of spec) {
    const len = 24 * u * k * lf * range(r, 0.9, 1.1);
    frond(ctx, tx, ty, a + range(r, -0.1, 0.1), len, len * (0.15 + 0.45 * Math.abs(Math.cos(a))), 3.2 * u * k, darken(green, dk));
  }
  for (let i = 0; i < 3; i++) circle(ctx, tx + (i - 1) * 1.6 * u * k, ty + 1.8 * u * k, 1.3 * u * k, css(shadeOf(s, 0x6a4a2a, depth)));
  return [tx, ty];
}

/** A tall cactus with an arm or two raised. */
function cactus(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, depth: number) {
  const green = shadeOf(s, 0x5a8a4e, depth);
  const w = Math.max(1.2, h * 0.17);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const side of [-1, 1]) {
    if (!chance(r, side === 1 ? 0.85 : 0.65)) continue;
    const hy = base - h * range(r, 0.32, 0.55);
    const out = h * range(r, 0.18, 0.26);
    const up = h * range(r, 0.2, 0.34);
    ctx.strokeStyle = css(darken(green, 0.1));
    ctx.lineWidth = w * 0.72;
    ctx.beginPath();
    ctx.moveTo(x, hy);
    ctx.lineTo(x + side * (out - w * 0.5), hy);
    ctx.quadraticCurveTo(x + side * out, hy, x + side * out, hy - w * 0.5);
    ctx.lineTo(x + side * out, hy - up);
    ctx.stroke();
  }
  ctx.strokeStyle = css(green);
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x, base - w * 0.5);
  ctx.lineTo(x, base - h + w * 0.5);
  ctx.stroke();
  ctx.fillStyle = css(green);
  ctx.fillRect(x - w / 2, base - w * 0.5, w, w * 0.5);
  ctx.strokeStyle = css(lighten(green, 0.2), 0.7);
  ctx.lineWidth = Math.max(0.4, w * 0.12);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.2, base);
  ctx.lineTo(x - w * 0.2, base - h + w * 0.7);
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** A rounded boulder sitting on `base`, with a snow cap when asked. */
function boulder(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, w: number, h: number, color: number, depth: number, snow: boolean) {
  const c = shadeOf(s, color, depth);
  const sk = range(r, -0.15, 0.15) * w;
  const p = new Path2D();
  p.moveTo(x - w / 2, base);
  p.bezierCurveTo(x - w * 0.56, base - h * 0.7, x - w * 0.22 + sk, base - h * 1.04, x + sk * 0.5, base - h);
  p.bezierCurveTo(x + w * 0.3 + sk, base - h * 0.98, x + w * 0.56, base - h * 0.62, x + w / 2, base);
  p.closePath();
  ctx.fillStyle = vgrad(ctx, base - h, base, lighten(c, 0.1), darken(c, 0.28));
  ctx.fill(p);
  ctx.save();
  ctx.clip(p);
  if (snow) {
    ctx.fillStyle = css(shadeOf(s, 0xf6f9ff, depth));
    ctx.beginPath();
    ctx.moveTo(x - w, base - h * 1.3);
    for (let i = 0; i <= 6; i++) ctx.lineTo(x - w * 0.6 + (i / 6) * w * 1.2, base - h * (0.52 + (i % 2 ? 0.1 : -0.02)));
    ctx.lineTo(x + w, base - h * 1.3);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = css(lighten(c, 0.3), 0.3);
    ctx.beginPath();
    ctx.ellipse(x - w * 0.15 + sk * 0.3, base - h * 0.78, w * 0.26, h * 0.18, -0.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Fallen leaves heaped in a bottom corner of the front layer. */
function leafPile(ctx: Ctx, s: Scene, r: Rng, left: boolean, colors: number[]) {
  const { W, H, u } = s;
  const cx = left ? -2 : W + 2;
  for (let i = 0; i < 60; i++) {
    const dist = Math.pow(r(), 1.3) * 34 * u;
    const x = cx + (left ? 1 : -1) * dist;
    const y = H + 1 - Math.pow(r(), 0.8) * 10 * u * Math.max(0, 1 - dist / (36 * u));
    ctx.fillStyle = css(s.tint(rgb(pick(r, colors)), 0.55));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * TAU);
    ctx.beginPath();
    ctx.moveTo(0, 1.2 * u);
    ctx.arc(0, 1.2 * u, 2.6 * u, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// --- 1. Ginkgo avenue -------------------------------------------------------------

const GOLD = [0xf2c232, 0xf6cf3e, 0xeab42a, 0xf8d85a];

function ginkgoTree(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, depth: number) {
  const { u } = s;
  const gold = shadeOf(s, pick(r, GOLD), depth);
  const bark = shadeOf(s, 0x4a3e38, depth);
  if (h < 18 * u) {
    const tw = Math.max(0.5, h * 0.05);
    ctx.fillStyle = css(bark);
    ctx.fillRect(x - tw / 2, base - h * 0.42, tw, h * 0.42);
    ctx.fillStyle = css(darken(gold, 0.14));
    ctx.beginPath();
    ctx.ellipse(x, base - h * 0.62, h * 0.21, h * 0.33, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(lighten(gold, 0.12));
    ctx.beginPath();
    ctx.ellipse(x - h * 0.03, base - h * 0.67, h * 0.15, h * 0.25, 0, 0, TAU);
    ctx.fill();
    return;
  }
  trunk(ctx, x, base, base - h * 0.52, h * 0.055, bark, 0);
  ctx.strokeStyle = css(bark);
  ctx.lineWidth = Math.max(0.5, h * 0.016);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const by = base - h * range(r, 0.38, 0.5);
    ctx.moveTo(x, by);
    ctx.lineTo(x + range(r, -0.17, 0.17) * h, by - h * range(r, 0.14, 0.26));
  }
  ctx.stroke();
  canopy(ctx, r, x, base - h * 0.64, h * 0.42, h * 0.58, gold, Math.round(8 + h / (7 * u)));
  const k = Math.max(0.5, (h / (80 * u)) * 1.6);
  for (let i = 0; i < 6 + h / (5 * u); i++) {
    circle(ctx, x + range(r, -0.2, 0.12) * h, base - h * range(r, 0.48, 0.9), range(r, 0.5, 1.1) * u * k, css(lighten(gold, 0.4), 0.75));
  }
}

const ginkgo: PlaceDef = {
  kind: "ginkgo",
  name: "Ginkgo avenue",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    // Whatever only some hours paint draws from its own source, so the place keeps its shape all day.
    const lr = seeded(Math.floor(r() * 1e9));
    // One-point perspective: d is the distance along the avenue, 1 at the cross street.
    const vx = W * range(r, 0.42, 0.58);
    const G = groundTop - horizon;
    const S = W * 0.14;
    const X = (d: number, lat: number) => vx + (lat * S) / d;
    const Y = (d: number) => horizon + G / d;

    // Far: blue hills, a low town, and a pale colonnaded hall closing the avenue.
    fillRidge(far, ridge(r, W, horizon - 1 * u, 12 * u, false), H, css(shadeOf(s, 0x8ea2c4, 0.06)));
    for (let x = -4; x < W + 4; ) {
      const w = range(r, 8, 18) * u;
      const h = range(r, 3, 11) * u;
      far.fillStyle = css(shadeOf(s, pick(r, [0xa8a4b8, 0x9ea8bc, 0xb4acb4]), 0.14));
      far.fillRect(x, horizon - h, w - 0.8, h + 2);
      if (L.windows) {
        for (let k = 0; k < 3; k++) {
          if (!chance(lr, 0.5)) continue;
          far.fillStyle = css(rgb(0xffd890), 0.8);
          far.fillRect(x + range(lr, 1, w - 2), horizon - range(lr, 1, h), 0.9, 0.9);
        }
      }
      x += w;
    }
    const hw = 32 * u;
    far.fillStyle = css(shadeOf(s, 0xeee4d2, 0.22));
    far.fillRect(vx - hw / 2, horizon - 9 * u, hw, 10 * u);
    far.fillStyle = css(shadeOf(s, 0x6a6078, 0.22));
    far.beginPath();
    far.moveTo(vx - hw / 2 - 2 * u, horizon - 8.6 * u);
    far.lineTo(vx, horizon - 15 * u);
    far.lineTo(vx + hw / 2 + 2 * u, horizon - 8.6 * u);
    far.closePath();
    far.fill();
    far.fillStyle = css(shadeOf(s, 0xb0a494, 0.22));
    for (let i = 0; i < 7; i++) far.fillRect(vx - hw / 2 + 2 * u + (i * (hw - 5 * u)) / 6, horizon - 7.6 * u, 1 * u, 7.6 * u);
    if (L.windows) lamp(s, vx, horizon - 3 * u, lr, 0xffd890, 2, "far");
    far.fillStyle = vgrad(far, horizon, groundTop, shadeOf(s, 0xa4ac6a, 0.3), shadeOf(s, 0x88985a, 0.6));
    far.fillRect(-4, horizon, W + 8, H - horizon);

    // Mid: the promenade between two golden carpets of fallen leaves.
    const yb = groundTop + 4 * u;
    const db = G / (yb - horizon);
    const strip = (a: number, b: number, fill: string | CanvasGradient) => {
      mid.fillStyle = fill;
      mid.beginPath();
      mid.moveTo(X(80, a), Y(80));
      mid.lineTo(X(80, b), Y(80));
      mid.lineTo(X(db, b), yb);
      mid.lineTo(X(db, a), yb);
      mid.closePath();
      mid.fill();
    };
    strip(-2.2, 2.2, vgrad(mid, horizon, yb, shadeOf(s, 0xe2b84a, 0.4), shadeOf(s, 0xf0c64e, 0.8)));
    strip(-1, 1, vgrad(mid, horizon, yb, shadeOf(s, 0xc4b8a4, 0.4), shadeOf(s, 0xb4a690, 0.8)));
    mid.strokeStyle = css(darken(shadeOf(s, 0xb4a690, 0.7), 0.25), 0.3);
    mid.lineWidth = 0.5;
    mid.beginPath();
    for (let d = db; d < 30; d *= 1.18) {
      mid.moveTo(X(d, -1), Y(d));
      mid.lineTo(X(d, 1), Y(d));
    }
    mid.stroke();
    for (let i = 0; i < 170; i++) {
      const d = 1 / range(r, 1 / 30, 1 / db);
      const lat = (chance(r, 0.5) ? 1 : -1) * (2.2 - Math.pow(r(), 1.7) * 2.2);
      circle(mid, X(d, lat), Y(d), (1 * u) / d, css(shadeOf(s, pick(r, GOLD), 0.75), 0.85));
    }
    // The rows of trees and lamps, painted from the far end forward.
    const items: { d: number; paint: () => void }[] = [];
    for (const d of [13, 10, 8, 6.6, 5.5, 4.6, 3.9, 3.3, 2.8, 2.35, 1.9, 1.45]) {
      for (const side of [-1, 1]) items.push({ d, paint: () => ginkgoTree(mid, s, r, X(d, side * 1.55), Y(d), (86 * u) / d, 0.38 + 0.52 / d) });
    }
    for (const d of [9, 6, 4.25, 3.05, 2.12, 1.22]) {
      for (const side of [-1, 1]) {
        items.push({
          d: d - 0.01,
          paint: () => {
            const lx = X(d, side * 1.08);
            const lh = (38 * u) / d;
            streetLamp(mid, s, lr, lx, Y(d), lh, 0.42 + 0.5 / d, "mid", d < 1.5);
            if (d < 3.5) s.perches.push({ x: lx, y: Y(d) - lh - (7 * u) / d, layer: "mid" });
          },
        });
      }
    }
    items.sort((a, b) => b.d - a.d).forEach((it) => it.paint());

    // Near: the paved cross street, the nearest trees and two benches.
    ground(near, s, 0xc8bca6, 0xa09480);
    near.strokeStyle = css(darken(shadeOf(s, 0xa09480, 1), 0.3), 0.2);
    near.lineWidth = 0.5;
    near.beginPath();
    for (let row = 0, y = groundTop + 3 * u; y < H; row++) {
      const step = (3 + row * 0.9) * u;
      near.moveTo(0, y);
      near.lineTo(W, y);
      for (let x = (row % 2) * step * 1.4 - 2; x < W; x += step * 2.8) {
        near.moveTo(x, y);
        near.lineTo(x, y + step);
      }
      y += step;
    }
    near.stroke();
    const pl = X(db, -1.05);
    const pr = X(db, 1.05);
    near.fillStyle = css(shadeOf(s, 0xddd4c4, 0.95));
    near.fillRect(-4, groundTop - 0.6 * u, pl + 4, 1.6 * u);
    near.fillRect(pr, groundTop - 0.6 * u, W + 4 - pr, 1.6 * u);
    scatter(near, s, r, GOLD, 90, 1.3);
    for (const lat of [-3.6, -1.55, 1.55, 3.6]) {
      const x = X(1, lat);
      if (x < -24 * u || x > W + 24 * u) continue;
      const h = 86 * u;
      near.fillStyle = css(shadeOf(s, 0xf0c646, 0.95), 0.9);
      near.beginPath();
      near.ellipse(x, groundTop + 1.5 * u, 13 * u, 2.4 * u, 0, 0, TAU);
      near.fill();
      ginkgoTree(near, s, r, x, groundTop + 1.5 * u, h, 0.92);
      if (x > 0 && x < W) {
        s.spots.push({ kind: "tree", x, y: groundTop - h * 0.62, w: h * 0.46, h: h * 0.6, color: shadeOf(s, 0xf2c232, 0.92) });
        s.perches.push({ x: x + range(r, -5, 5) * u, y: groundTop - h * 0.9, layer: "near" });
      }
    }
    for (const lat of [-2.55, 2.55]) {
      const bx = X(1, lat);
      bench(near, s, bx, groundTop + 3 * u, 17 * u, 0.95, "near");
      s.perches.push({ x: bx + range(r, -5, 5) * u, y: groundTop - 6.2 * u, layer: "near" });
    }

    // Front: a golden bough overhead and a drift of leaves in a corner.
    const left = chance(r, 0.5);
    cornerBranch(front, s, r, left, 0x4a3e38, s.tint(rgb(0xf4cc3c), 0.55), 15);
    leafPile(front, s, r, !left, GOLD);
    attachDiscovery(s, "ginkgo", { x: left ? W * 0.66 : W * 0.34, y: groundTop + 2 * u, altX: W * 0.5, altY: groundTop + 2 * u });
    s.drift = "ginkgo";
    s.birds = !L.lamps;
    s.life = ["squirrel", "crows", "cat", "moths"];
  },
};

// --- 2. Hilltop observatory ---------------------------------------------------------

/** The galaxy's river across a dark sky, on the sky layer. */
function milkyWay(ctx: Ctx, s: Scene, r: Rng) {
  const a = Math.min(1, s.light.stars);
  if (a < 0.3) return;
  const { W, horizon } = s;
  const len = Math.hypot(W, horizon) * 0.75;
  const wide = Math.max(14 * s.u, horizon * 0.14);
  ctx.save();
  ctx.translate(W * range(r, 0.35, 0.65), horizon * 0.48);
  ctx.rotate(range(r, 0.45, 0.85) * (chance(r, 0.5) ? 1 : -1));
  const band = ctx.createLinearGradient(0, -wide, 0, wide);
  band.addColorStop(0, css([190, 200, 255], 0));
  band.addColorStop(0.5, css([214, 210, 255], 0.17 * a));
  band.addColorStop(1, css([190, 200, 255], 0));
  ctx.fillStyle = band;
  ctx.fillRect(-len, -wide, len * 2, wide * 2);
  // A dark lane of dust down its middle.
  const lane = ctx.createLinearGradient(0, -wide * 0.25, 0, wide * 0.25);
  lane.addColorStop(0, css([10, 12, 30], 0));
  lane.addColorStop(0.5, css([10, 12, 30], 0.14 * a));
  lane.addColorStop(1, css([10, 12, 30], 0));
  ctx.fillStyle = lane;
  ctx.fillRect(-len, -wide * 0.25 + wide * 0.08, len * 2, wide * 0.5);
  for (let i = 0; i < 6; i++) {
    const x = range(r, -len * 0.6, len * 0.6);
    const g = ctx.createRadialGradient(x, 0, 0, x, 0, wide * 0.7);
    g.addColorStop(0, css(pick(r, [[255, 210, 230], [200, 220, 255]] as RGB[]), 0.1 * a));
    g.addColorStop(1, css([200, 220, 255], 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - wide, -wide, wide * 2, wide * 2);
  }
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = css([255, 250, 240], range(r, 0.15, 0.75) * a);
    const sz = chance(r, 0.1) ? 0.9 : 0.5;
    ctx.fillRect(range(r, -len, len), (r() + r() + r() - 1.5) * wide * 0.6, sz, sz);
  }
  ctx.restore();
}

const observatory: PlaceDef = {
  kind: "observatory",
  name: "Hilltop observatory",
  climate: "dry",
  paint({ sky, far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    // Whatever only some hours paint draws from its own source, so the place keeps its shape all day.
    const lr = seeded(Math.floor(r() * 1e9));
    milkyWay(sky, s, lr);
    const right = chance(r, 0.5);
    const hx = right ? W * range(r, 0.66, 0.74) : W * range(r, 0.26, 0.34);
    const dir = right ? -1 : 1;

    // Far: violet ranges over a wide plain, and a small town's lights on it.
    fillRidge(far, ridge(r, W, horizon - 1 * u, 13 * u, true), H, css(shadeOf(s, 0x8e7ea6, 0.06)));
    fillRidge(far, ridge(r, W, horizon + 3 * u, 6 * u, false), H, css(shadeOf(s, 0xa48a7c, 0.16)));
    far.fillStyle = vgrad(far, horizon + 4 * u, groundTop, shadeOf(s, 0xbca478, 0.25), shadeOf(s, 0xa88c5c, 0.5));
    far.fillRect(-4, horizon + 4 * u, W + 8, H);
    far.strokeStyle = css(shadeOf(s, 0x8a7450, 0.35), 0.35);
    far.lineWidth = 0.5;
    far.beginPath();
    for (let i = 0; i < 14; i++) {
      const y = horizon + range(r, 5, 26) * u;
      const x = r() * W;
      const w = range(r, 10, 40) * u * (1 + (y - horizon) / (30 * u));
      far.moveTo(x - w / 2, y);
      far.lineTo(x + w / 2, y);
    }
    far.stroke();
    const town = right ? W * range(r, 0.1, 0.3) : W * range(r, 0.7, 0.9);
    for (let i = 0; i < 16; i++) {
      const x = town + range(r, -16, 16) * u;
      const y = horizon + range(r, 6, 10) * u;
      if (L.lamps) {
        far.fillStyle = css(rgb(chance(lr, 0.8) ? 0xffd28a : 0xcfe8ff), 0.9);
        far.fillRect(x, y, 0.9, 0.9);
        if (chance(lr, 0.3)) lamp(s, x, y, lr, 0xffd28a, 0.8, "far");
      } else {
        far.fillStyle = css(shadeOf(s, pick(lr, [0xe4dccc, 0xd0c4b0]), 0.3));
        far.fillRect(x, y - 1 * u, 1.8 * u, 1.2 * u);
      }
    }

    // Mid: the hill, its winding path with little lights, and the observatory.
    const sy = horizon - 17 * u;
    const hill: Pt[] = [];
    cubic(hill, [hx - W * 0.66, groundTop + 3], [hx - W * 0.3, groundTop - 2 * u], [hx - 40 * u, sy + 1 * u], [hx - 16 * u, sy], 30);
    cubic(hill, [hx + 16 * u, sy], [hx + 40 * u, sy + 1 * u], [hx + W * 0.3, groundTop - 3 * u], [hx + W * 0.66, groundTop + 3], 30);
    const hillPath = shape([...hill, [hx + W * 0.66, H], [hx - W * 0.66, H]]);
    mid.fillStyle = vgrad(mid, sy, groundTop, shadeOf(s, 0xc8ac6a, 0.55), shadeOf(s, 0xa08a52, 0.7));
    mid.fill(hillPath);
    mid.save();
    mid.clip(hillPath);
    const sunLeft = s.celestial.x < hx;
    const shade = mid.createLinearGradient(hx - W * 0.4, 0, hx + W * 0.4, 0);
    shade.addColorStop(sunLeft ? 0 : 1, css([0, 0, 0], 0));
    shade.addColorStop(0.5, css([0, 0, 0], 0.04));
    shade.addColorStop(sunLeft ? 1 : 0, css([30, 20, 40], L.dark ? 0.1 : 0.2));
    mid.fillStyle = shade;
    mid.fillRect(hx - W, sy - 4 * u, W * 2, H);
    mid.strokeStyle = css(shadeOf(s, 0x8a7444, 0.62), 0.45);
    mid.lineWidth = 0.5;
    mid.beginPath();
    for (let i = 0; i < 110; i++) {
      const x = hx + range(r, -W * 0.6, W * 0.6);
      const top = lineAt(hill, x, groundTop);
      const y = range(r, top + 1, groundTop + 2);
      mid.moveTo(x, y);
      mid.lineTo(x + range(r, -0.6, 0.6), y - range(r, 1, 2) * u);
    }
    mid.stroke();
    // A few shrubs on the slopes.
    for (let i = 0; i < 7; i++) {
      const x = hx + range(r, -W * 0.45, W * 0.45);
      if (Math.abs(x - hx) < 16 * u) continue;
      const top = lineAt(hill, x, groundTop);
      const y = range(r, top + 3 * u, groundTop);
      circle(mid, x, y, range(r, 1.6, 3) * u, css(shadeOf(s, 0x6a7a48, 0.62)));
    }
    mid.restore();
    // The path zigzags up from the foot of the hill to the door.
    const at = (x: number, f: number): Pt => {
      const top = lineAt(hill, x, groundTop);
      return [x, top + (groundTop + 2 - top) * f];
    };
    const foot: Pt = [hx + dir * W * 0.3, groundTop + 2];
    const wp: Pt[] = [foot, at(hx - dir * W * 0.04, 0.62), at(hx + dir * W * 0.13, 0.34), at(hx + dir * W * 0.01, 0.14), [hx + dir * 4 * u, sy + 1.2 * u]];
    const trail: Pt[] = [];
    for (let i = 0; i < wp.length - 1; i++) {
      const p0 = wp[i];
      const p3 = wp[i + 1];
      const k = (p3[0] - p0[0]) * 0.45;
      cubic(trail, p0, [p0[0] + k, p0[1]], [p3[0] - k, p3[1]], p3, 12);
    }
    const pathC = shadeOf(s, 0xe4d4aa, 0.66);
    mid.lineCap = "round";
    for (const [col, extra] of [[darken(pathC, 0.25), 1 * u], [pathC, 0]] as const) {
      mid.strokeStyle = css(col);
      for (let i = 1; i < trail.length; i++) {
        const f = (groundTop - trail[i][1]) / (groundTop - sy);
        mid.lineWidth = (5.4 - 4 * Math.min(1, f)) * u + extra;
        mid.beginPath();
        mid.moveTo(trail[i - 1][0], trail[i - 1][1]);
        mid.lineTo(trail[i][0], trail[i][1]);
        mid.stroke();
      }
    }
    mid.lineCap = "butt";
    for (let i = 6; i < trail.length - 4; i += 7) {
      const [px, py] = trail[i];
      const f = 1 - Math.min(1, (groundTop - py) / (groundTop - sy)) * 0.6;
      const bx = px + 3 * u * f;
      mid.fillStyle = css(shadeOf(s, 0x4a4440, 0.66));
      mid.fillRect(bx - 0.4 * u * f, py - 2.4 * u * f, 0.8 * u * f, 2.4 * u * f);
      if (L.lamps) {
        circle(mid, bx, py - 2.5 * u * f, 0.6 * u * f, css(rgb(0xfff0c0)));
        lamp(s, bx, py - 2.5 * u * f, lr, 0xfff0c0, 0.9 * f, "mid");
      }
    }
    // The observatory: a white drum, a catwalk and a silver dome, with an annex.
    const bw = 28 * u;
    const bh = 12 * u;
    const by = sy + 1.6 * u;
    const wall = shadeOf(s, 0xf0ece2, 0.68);
    const ax = hx - dir * (bw / 2 + 5 * u);
    // The annex wears a little dome of its own.
    const sR = 4.6 * u;
    const sg = mid.createLinearGradient(ax - sR, 0, ax + sR, 0);
    sg.addColorStop(0, css(lighten(shadeOf(s, 0xe8ecf2, 0.68), 0.15)));
    sg.addColorStop(1, css(darken(shadeOf(s, 0xe8ecf2, 0.68), 0.22)));
    mid.fillStyle = sg;
    mid.beginPath();
    mid.arc(ax + dir * 1.5 * u, by - 8.4 * u, sR, Math.PI, TAU);
    mid.fill();
    mid.fillStyle = css(darken(wall, 0.08));
    mid.fillRect(ax - 7 * u, by - 8 * u, 14 * u, 8 * u);
    mid.fillStyle = css(shadeOf(s, 0x7a7c84, 0.68));
    mid.fillRect(ax - 7.6 * u, by - 8.8 * u, 15.2 * u, 1.2 * u);
    const lit = L.windows;
    mid.fillStyle = lit ? css(rgb(0xffd890)) : css(shadeOf(s, 0x3a4660, 0.68));
    mid.fillRect(ax - 3.4 * u, by - 5 * u, 2.4 * u, 2.2 * u);
    mid.fillRect(ax + 1 * u, by - 5 * u, 2.4 * u, 2.2 * u);
    if (lit) lamp(s, ax, by - 4 * u, lr, 0xffd890, 1.6, "mid");
    mid.fillStyle = vgrad(mid, by - bh, by, wall, darken(wall, 0.1));
    mid.fillRect(hx - bw / 2, by - bh, bw, bh);
    mid.fillStyle = css(darken(wall, 0.18), 0.6);
    mid.fillRect(hx + (sunLeft ? bw / 2 - 5 * u : -bw / 2), by - bh, 5 * u, bh);
    const doorX = hx + dir * 4 * u;
    mid.fillStyle = lit ? css(rgb(0xffcf80)) : css(shadeOf(s, 0x5a5048, 0.68));
    mid.beginPath();
    mid.roundRect(doorX - 1.8 * u, by - 6 * u, 3.6 * u, 6 * u, [1.8 * u, 1.8 * u, 0, 0]);
    mid.fill();
    if (lit) lamp(s, doorX, by - 3 * u, lr, 0xffcf80, 1.8, "mid");
    mid.fillStyle = css(shadeOf(s, 0x6a6e78, 0.68));
    mid.fillRect(hx - bw / 2 - 1.5 * u, by - bh - 1 * u, bw + 3 * u, 1.3 * u);
    mid.fillRect(hx - bw / 2 - 1.5 * u, by - bh - 3.6 * u, bw + 3 * u, 0.5 * u);
    for (let x = hx - bw / 2 - 1.5 * u; x <= hx + bw / 2 + 1.6 * u; x += 2.4 * u) mid.fillRect(x, by - bh - 3.6 * u, 0.4 * u, 2.8 * u);
    const R = 14 * u;
    const domeY = by - bh - 1.1 * u;
    const domeC = shadeOf(s, 0xeef1f6, 0.68);
    const dg = mid.createRadialGradient(hx + (sunLeft ? -1 : 1) * R * 0.4, domeY - R * 0.6, 0, hx, domeY - R * 0.3, R * 1.3);
    dg.addColorStop(0, css(lighten(domeC, 0.25)));
    dg.addColorStop(1, css(darken(domeC, 0.28)));
    mid.fillStyle = dg;
    mid.beginPath();
    mid.arc(hx, domeY, R, Math.PI, TAU);
    mid.closePath();
    mid.fill();
    mid.strokeStyle = css(darken(domeC, 0.3), 0.35);
    mid.lineWidth = 0.5;
    for (const k of [-0.62, -0.25, 0.25, 0.62]) {
      mid.beginPath();
      mid.ellipse(hx, domeY, Math.abs(k) * R, R, 0, k < 0 ? Math.PI : Math.PI * 1.5, k < 0 ? Math.PI * 1.5 : TAU);
      mid.stroke();
    }
    mid.fillStyle = css(shadeOf(s, 0x8a8e98, 0.68));
    mid.fillRect(hx - 0.3 * u, domeY - R - 2.4 * u, 0.6 * u, 2.4 * u);
    s.perches.push({ x: hx, y: domeY - R - 2.4 * u, layer: "mid" });
    s.spots.push({ kind: "house", x: hx, y: by - 12 * u, w: bw + 14 * u, h: 26 * u, layer: "mid" });
    // The dome turns slowly; its open slit shows the telescope nodding at the sky.
    const ph = r() * TAU;
    const slit = L.dark ? rgb(0x1c1626) : darken(shadeOf(s, 0x2a3040, 0.68), 0.1);
    const tube = shadeOf(s, 0xdfe2ea, 0.72);
    const red = L.dark;
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        const turn = Math.sin(t * 0.05 + ph) * 0.62;
        const sx = hx + Math.sin(turn) * R * 0.9;
        const half = (1.9 * Math.cos(turn) + 0.5) * u;
        c.save();
        c.beginPath();
        c.arc(hx, domeY, R - 0.3, Math.PI, TAU);
        c.closePath();
        c.clip();
        c.fillStyle = css(slit);
        c.fillRect(sx - half, domeY - R - 1, half * 2, R + 1);
        if (red) {
          c.fillStyle = css(rgb(0xff5a4a), 0.2);
          c.fillRect(sx - half, domeY - R * 0.55, half * 2, R * 0.55);
        }
        const len = R * (0.6 + 0.22 * Math.sin(t * 0.08 + ph * 2));
        c.fillStyle = css(tube);
        c.fillRect(sx - half * 0.55, domeY - 1.6 * u - len, half * 1.1, len);
        c.fillStyle = css(lighten(tube, 0.35));
        c.fillRect(sx - half * 0.55, domeY - 1.6 * u - len, half * 1.1, 0.8 * u);
        c.restore();
      },
    });

    // Near: dry grass and gravel, the trail's signpost, a lantern and a boulder.
    ground(near, s, 0xc0a872, 0x947c52);
    near.fillStyle = css(shadeOf(s, 0xdccaa0, 0.95), 0.9);
    near.beginPath();
    near.ellipse(foot[0], groundTop + 2.5 * u, 11 * u, 3 * u, 0, 0, TAU);
    near.fill();
    blades(near, s, r, 0x8a7a48, 70);
    scatter(near, s, r, [0xd8ccb0, 0x9a8a70, 0xb8a888, 0xf2d04a, 0xb89ad8], 40, 1);
    const sx = foot[0] + dir * 14 * u;
    const post = css(shadeOf(s, 0x6a4a30, 0.95));
    near.fillStyle = post;
    near.fillRect(sx - 0.7 * u, groundTop - 14 * u, 1.4 * u, 17 * u);
    near.fillStyle = css(shadeOf(s, 0xb48a5a, 0.95));
    for (const [dy, d] of [[-13, -dir], [-9.4, dir]] as const) {
      const y = groundTop + dy * u;
      near.beginPath();
      near.moveTo(sx - d * 1 * u, y);
      near.lineTo(sx + d * 8 * u, y);
      near.lineTo(sx + d * 9.6 * u, y + 1.3 * u);
      near.lineTo(sx + d * 8 * u, y + 2.6 * u);
      near.lineTo(sx - d * 1 * u, y + 2.6 * u);
      near.closePath();
      near.fill();
    }
    near.fillStyle = css(shadeOf(s, 0x5a3e28, 0.95), 0.7);
    near.fillRect(sx + (-dir > 0 ? 1 : -7) * u, groundTop - 12 * u, 6 * u, 0.5 * u);
    near.fillRect(sx + (dir > 0 ? 1 : -7) * u, groundTop - 8.4 * u, 5 * u, 0.5 * u);
    s.spots.push({ kind: "sign", x: sx, y: groundTop - 7 * u, w: 20 * u, h: 18 * u });
    s.perches.push({ x: sx, y: groundTop - 14 * u, layer: "near" });
    streetLamp(near, s, lr, foot[0] - dir * 13 * u, groundTop + 3 * u, 20 * u, 0.95, "near", true);
    const rx = right ? W * range(r, 0.06, 0.16) : W * range(r, 0.84, 0.94);
    boulder(near, s, r, rx, groundTop + 4 * u, 16 * u, 9 * u, 0xa89070, 0.95, false);
    s.spots.push({ kind: "rock", x: rx, y: groundTop - 1 * u, w: 16 * u, h: 10 * u });
    s.perches.push({ x: rx, y: groundTop - 5 * u, layer: "near" });

    // Front: dry grass with a few small flowers in the corner away from the hill.
    cornerTufts(front, s, r, 0x8a8248, [0xf2d04a, 0xc8a0e8], right ? "left" : "right");
    attachDiscovery(s, "observatory", { x: sx + (right ? -24 : 24) * u, y: s.bandBottom - 4 * u, altX: W * 0.5, altY: s.bandBottom - 4 * u });
    s.drift = "seeds";
    s.birds = !L.lamps;
    s.life = ["owl", "bats", "satellite", "moths"];
  },
};

// --- 3. Country station -----------------------------------------------------------

type PostColors = { pole: string; band: string; buck: string; edge: string; box: string; off: string; on: string; arm: string; armBand: string };

/**
 * A level crossing signal: a banded pole, a crossbuck, two lamps that blink in
 * turn, and a barrier arm that lowers. `lit` is -1 when dark, else which lamp is on.
 */
function crossingPost(c: Ctx, x: number, base: number, k: number, u: number, col: PostColors, body: boolean, lit: number, arm: number, armDir: number) {
  const q = u * k;
  const top = base - 20 * q;
  if (body) {
    for (let y = base, i = 0; y > top; y -= 2 * q, i++) {
      c.fillStyle = i % 2 ? col.band : col.pole;
      c.fillRect(x - 0.65 * q, y - 2 * q, 1.3 * q, 2 * q);
    }
    for (const a of [0.6, -0.6]) {
      c.save();
      c.translate(x, top + 1 * q);
      c.rotate(a);
      c.fillStyle = col.edge;
      c.fillRect(-4.6 * q, -1 * q, 9.2 * q, 2 * q);
      c.fillStyle = col.buck;
      c.fillRect(-4.2 * q, -0.6 * q, 8.4 * q, 1.2 * q);
      c.restore();
    }
    c.fillStyle = col.box;
    c.fillRect(x - 4 * q, top + 5.2 * q, 8 * q, 0.9 * q);
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(x + s * 2.8 * q, top + 5.6 * q, 1.7 * q, 0, TAU);
      c.fill();
    }
  }
  for (const s of [-1, 1]) {
    const on = lit === (s < 0 ? 0 : 1);
    if (!body && !on) continue;
    const lx = x + s * 2.8 * q;
    const ly = top + 5.6 * q;
    c.fillStyle = on ? col.on : col.off;
    c.beginPath();
    c.arc(lx, ly, 1.2 * q, 0, TAU);
    c.fill();
    if (on) {
      const g = c.createRadialGradient(lx, ly, 0, lx, ly, 5 * q);
      g.addColorStop(0, "rgba(255,70,50,0.55)");
      g.addColorStop(1, "rgba(255,70,50,0)");
      c.fillStyle = g;
      c.fillRect(lx - 5 * q, ly - 5 * q, 10 * q, 10 * q);
    }
  }
  if (arm < 0) return;
  // The arm pivots on the pole: straight up at rest, flat across the road when down.
  const e = (1 - arm) * (Math.PI / 2) * 0.94;
  const dx = armDir * Math.cos(e);
  const dy = -Math.sin(e);
  const px = x + armDir * 1 * q;
  const py = base - 6 * q;
  c.lineWidth = 0.9 * q;
  for (let i = 0; i < 6; i++) {
    c.strokeStyle = i % 2 ? col.armBand : col.arm;
    c.beginPath();
    c.moveTo(px + dx * i * 2.6 * q, py + dy * i * 2.6 * q);
    c.lineTo(px + dx * (i + 1) * 2.6 * q, py + dy * (i + 1) * 2.6 * q);
    c.stroke();
  }
}

type CarColors = { body: string; band: string; roof: string; glass: string; dark: string; light: string };

/** A small two-tone railcar, side on. */
function railcar(c: Ctx, x: number, top: number, len: number, hgt: number, u: number, col: CarColors, lead: number) {
  c.fillStyle = col.roof;
  c.beginPath();
  c.roundRect(x + 1.2 * u, top - 1.2 * u, len - 2.4 * u, 2 * u, 1 * u);
  c.fill();
  c.fillStyle = col.body;
  c.beginPath();
  c.roundRect(x, top, len, hgt, 2.2 * u);
  c.fill();
  c.fillStyle = col.band;
  c.fillRect(x, top + hgt * 0.6, len, hgt * 0.17);
  const n = Math.max(2, Math.floor(len / (6.5 * u)));
  const span = (len - 6 * u) / n;
  for (let i = 0; i < n; i++) {
    c.fillStyle = i === Math.floor(n / 2) ? col.dark : col.glass;
    const wx = x + 3 * u + i * span;
    if (i === Math.floor(n / 2)) c.fillRect(wx + 0.6 * u, top + hgt * 0.14, span - 1.6 * u, hgt * 0.8);
    else {
      c.beginPath();
      c.roundRect(wx, top + hgt * 0.16, span - 1.4 * u, hgt * 0.34, 0.6 * u);
      c.fill();
    }
  }
  c.fillStyle = col.dark;
  c.fillRect(x + 1.6 * u, top + hgt, len - 3.2 * u, 1.4 * u);
  for (const f of [0.16, 0.26, 0.74, 0.84]) {
    c.beginPath();
    c.arc(x + len * f, top + hgt + 1.6 * u, 1.2 * u, 0, TAU);
    c.fill();
  }
  if (lead) {
    const hx = lead > 0 ? x + len - 1.2 * u : x + 1.2 * u;
    c.fillStyle = col.light;
    c.beginPath();
    c.arc(hx, top + hgt * 0.72, 0.9 * u, 0, TAU);
    c.fill();
  }
}

const station: PlaceDef = {
  kind: "station",
  name: "Country station",
  climate: "temperate",
  paint({ sky, far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const lr = seeded(Math.floor(r() * 1e9));
    const left = chance(r, 0.5);
    const cx = left ? W * range(r, 0.8, 0.86) : W * range(r, 0.14, 0.2);
    if (chance(r, 0.55)) towerCloud(sky, s, lr);

    // Far: layered green hills, a farmhouse or two, and rice paddies to the tracks.
    fillRidge(far, ridge(r, W, horizon - 2 * u, 20 * u, false), H, css(shadeOf(s, 0x6e96a4, 0.08)));
    const hills = ridge(r, W, horizon + 3 * u, 10 * u, false);
    fillRidge(far, hills, H, vgrad(far, horizon - 8 * u, horizon + 4 * u, shadeOf(s, 0x5e9a66, 0.3), shadeOf(s, 0x4e8a58, 0.36)));
    const grove = css(shadeOf(s, 0x3e7a4e, 0.34));
    for (let x = -6; x < W + 6; x += range(r, 3, 9) * u) {
      if (chance(r, 0.45)) circle(far, x, ridgeAt(hills, x, horizon) + 1.5 * u, range(r, 2.5, 5) * u, grove);
    }
    for (let i = 0; i < 2; i++) {
      const fx = W * range(r, 0.1, 0.9);
      house(far, s, lr, fx, ridgeAt(hills, fx, horizon) + 3 * u, 7 * u, 5 * u, rgb(0xeae2d2), rgb(i ? 0x4a5a7a : 0x8a4a3a), 0.32, false);
    }
    const fieldTop = horizon + 4 * u;
    for (let y = fieldTop, row = 0; y < groundTop + 4 * u; row++) {
      const t = (y - fieldTop) / (groundTop - fieldTop);
      const step = (1.1 + t * 3.4) * u;
      far.fillStyle = css(shadeOf(s, row % 3 === 0 ? 0x88c25a : 0x76b24c, 0.3 + t * 0.4));
      far.fillRect(-4, y, W + 8, step + 0.5);
      far.fillStyle = css(mix(L.horizon, L.glow, 0.3), 0.5 * (1 - t * 0.5));
      far.fillRect(-4, y + step * 0.78, W + 8, Math.max(0.5, step * 0.18));
      y += step;
    }
    // Dikes between the paddies, running away toward the hills.
    const vpx = W * range(r, 0.3, 0.7);
    far.strokeStyle = css(shadeOf(s, 0x5a8a3e, 0.5), 0.5);
    far.lineWidth = 0.6;
    far.beginPath();
    for (let x = -W; x < W * 2; x += 34 * u) {
      far.moveTo(vpx + (x - vpx) * 0.12, fieldTop);
      far.lineTo(x, groundTop + 4 * u);
    }
    far.stroke();

    // Mid: the road to the crossing, poles and wires, and the line itself.
    const bedTop = groundTop - 14 * u;
    const roadTop = horizon + 4 * u;
    const rv = cx + (left ? -1 : 1) * W * 0.1;
    mid.fillStyle = vgrad(mid, roadTop, bedTop, shadeOf(s, 0xb8aa90, 0.4), shadeOf(s, 0xa8987c, 0.7));
    mid.beginPath();
    mid.moveTo(rv - 0.8 * u, roadTop);
    mid.lineTo(rv + 0.8 * u, roadTop);
    mid.lineTo(cx + 10 * u, bedTop + 1);
    mid.lineTo(cx - 10 * u, bedTop + 1);
    mid.closePath();
    mid.fill();
    const poleC = css(shadeOf(s, 0x4a3e36, 0.62));
    const poles: number[] = [];
    for (let x = W * range(r, 0.02, 0.2); x < W + 40 * u; x += range(r, 62, 76) * u) poles.push(x);
    const poleTop = bedTop - 34 * u;
    mid.fillStyle = poleC;
    for (const px of poles) {
      mid.fillRect(px - 0.8 * u, poleTop, 1.6 * u, bedTop - poleTop + 1 * u);
      mid.fillRect(px - 5 * u, poleTop + 2 * u, 10 * u, 1 * u);
    }
    mid.strokeStyle = poleC;
    mid.lineWidth = 0.5;
    const wireXs = [-30 * u, ...poles, W + 60 * u];
    for (const off of [-4, 4]) {
      mid.beginPath();
      for (let i = 1; i < wireXs.length; i++) {
        const a = wireXs[i - 1] + off * u;
        const b = wireXs[i] + off * u;
        mid.moveTo(a, poleTop + 2 * u);
        mid.quadraticCurveTo((a + b) / 2, poleTop + 9 * u, b, poleTop + 2 * u);
        if (off > 0 && i < wireXs.length - 1 && b > 0 && b < W) {
          for (const f of [0.35, 0.6]) {
            const wx = a + (b - a) * f;
            s.perches.push({ x: wx, y: poleTop + 2 * u + 7 * u * 4 * f * (1 - f) * 0.5 - 0.4, layer: "mid" });
          }
        }
      }
      mid.stroke();
    }
    mid.fillStyle = vgrad(mid, bedTop, groundTop, shadeOf(s, 0x948a7c, 0.68), shadeOf(s, 0x766c60, 0.75));
    mid.fillRect(-4, bedTop, W + 8, groundTop - bedTop + 3 * u);
    scatter(mid, { ...s, groundTop: bedTop, H: groundTop }, r, [0xa89e90, 0x6a6258, 0xb8b0a4], 60, 0.7);
    const rail1 = groundTop - 11 * u;
    const rail2 = groundTop - 5.6 * u;
    mid.fillStyle = css(shadeOf(s, 0x4a3a30, 0.72));
    for (let x = -4; x < W + 4; x += 4.2 * u) mid.fillRect(x, rail1 - 0.5 * u, 2 * u, rail2 - rail1 + 1.6 * u);
    mid.fillStyle = vgrad(mid, bedTop, groundTop, shadeOf(s, 0x9a948a, 0.68), shadeOf(s, 0x7a7268, 0.72));
    mid.fillRect(cx - 10 * u, rail1 - 1.6 * u, 20 * u, rail2 - rail1 + 3.4 * u);
    for (const ry of [rail1, rail2]) {
      mid.fillStyle = css(shadeOf(s, 0x5a5650, 0.72));
      mid.fillRect(-4, ry, W + 8, 1 * u);
      mid.fillStyle = css(lighten(shadeOf(s, 0xc8ccd4, 0.72), 0.1));
      mid.fillRect(-4, ry, W + 8, 0.4 * u);
    }
    // The crossing's signals: the far one is painted, the near one moves with the train.
    const post: PostColors = {
      pole: css(shadeOf(s, 0xf2d040, 0.72)),
      band: css(shadeOf(s, 0x22201e, 0.72)),
      buck: css(shadeOf(s, 0xf4f0e6, 0.72)),
      edge: css(shadeOf(s, 0xc83a2a, 0.72)),
      box: css(shadeOf(s, 0x22201e, 0.72)),
      off: css(shadeOf(s, 0x5a2a26, 0.72)),
      on: css(rgb(0xff5a44)),
      arm: css(shadeOf(s, 0xf4f0e6, 0.72)),
      armBand: css(shadeOf(s, 0x22201e, 0.72)),
    };
    const rearX = cx + (left ? 1 : -1) * 12 * u;
    const frontX = cx - (left ? 1 : -1) * 12 * u;
    crossingPost(mid, rearX, bedTop + 1 * u, 0.82, u, post, true, -1, -1, 1);
    s.spots.push({ kind: "bell", x: frontX, y: groundTop - 16 * u, w: 12 * u, h: 14 * u, layer: "mid" });
    const car: CarColors = {
      body: css(shadeOf(s, 0xf0e8d4, 0.72)),
      band: css(shadeOf(s, 0x2e8a62, 0.72)),
      roof: css(shadeOf(s, 0x8a8e94, 0.72)),
      glass: L.windows ? css(rgb(0xffe0a0)) : css(shadeOf(s, 0x3a4a60, 0.72)),
      dark: css(shadeOf(s, 0x2a2a2e, 0.72)),
      light: L.lamps ? css(rgb(0xfff4c8)) : css(shadeOf(s, 0xe8e4d8, 0.72)),
    };
    const period = 42;
    const off = r() * period;
    const way = chance(r, 0.5) ? 1 : -1;
    const carLen = 44 * u;
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        const p = (t + off) % period;
        const active = p < 11.5;
        const arm = active ? Math.min(1, p / 1.6, (11.5 - p) / 1.4) : 0;
        const lit = active ? Math.floor(t * 2.6) % 2 : -1;
        crossingPost(c, rearX, bedTop + 1 * u, 0.82, u, post, false, lit, arm, left ? -1 : 1);
        if (p > 2.8 && p < 10) {
          const q = (p - 2.8) / 7.2;
          const run = W + carLen * 2 + 30 * u;
          const x = way > 0 ? -carLen * 2 - 10 * u + q * run : W + 10 * u - q * run;
          const top = groundTop - 21 * u;
          railcar(c, x, top, carLen, 13.5 * u, u, car, way < 0 ? -1 : 0);
          c.fillStyle = car.dark;
          c.fillRect(x + carLen - 0.5 * u, top + 9 * u, 2.5 * u, 1.4 * u);
          railcar(c, x + carLen + 1.5 * u, top, carLen, 13.5 * u, u, car, way > 0 ? 1 : 0);
        }
        crossingPost(c, frontX, groundTop - 1 * u, 1, u, post, true, lit, arm, left ? 1 : -1);
      },
    });

    // Near: the platform, with its edge stones and the yellow guide line.
    ground(near, s, 0xbcb8ae, 0x96928a);
    near.fillStyle = css(shadeOf(s, 0xe6e2d8, 0.95));
    near.fillRect(-4, groundTop - 1 * u, W + 8, 2.6 * u);
    near.fillStyle = css(darken(shadeOf(s, 0x96928a, 0.95), 0.25));
    near.fillRect(-4, groundTop + 1.6 * u, W + 8, 0.6 * u);
    near.fillStyle = css(shadeOf(s, 0xecc23e, 0.95));
    near.fillRect(-4, groundTop + 4.4 * u, W + 8, 1.6 * u);
    near.fillStyle = css(darken(shadeOf(s, 0xecc23e, 0.95), 0.18));
    for (let x = 0; x < W; x += 1.6 * u) near.fillRect(x, groundTop + 5 * u, 0.6 * u, 0.5 * u);
    near.fillStyle = css(darken(shadeOf(s, 0x96928a, 1), 0.2), 0.35);
    for (let x = 12 * u; x < W; x += 26 * u) near.fillRect(x, groundTop + 6.4 * u, 0.5, H - groundTop);
    // The shelter: a board wall, two posts, a tin roof, a bench, a clock and a lamp.
    const x0 = left ? W * 0.03 : W * 0.63;
    const ws = W * 0.34;
    const roofY = groundTop - 31 * u;
    const wood = shadeOf(s, 0x8a5a3a, 0.92);
    near.fillStyle = css(darken(wood, 0.12));
    near.fillRect(x0 + 1 * u, groundTop - 17 * u, ws - 2 * u, 18 * u);
    near.fillStyle = css(darken(wood, 0.35), 0.45);
    for (let x = x0 + 3 * u; x < x0 + ws - 2 * u; x += 2.4 * u) near.fillRect(x, groundTop - 17 * u, 0.4 * u, 18 * u);
    near.fillStyle = css(shadeOf(s, 0xf4f0e4, 0.92));
    near.fillRect(x0 + ws * 0.1, groundTop - 15 * u, 7 * u, 9 * u);
    near.fillStyle = css(shadeOf(s, 0x4a4a52, 0.92), 0.6);
    for (let i = 0; i < 5; i++) near.fillRect(x0 + ws * 0.1 + 1 * u, groundTop - 13.6 * u + i * 1.6 * u, (i % 2 ? 3.6 : 5) * u, 0.5 * u);
    near.fillStyle = css(shadeOf(s, 0x8ac0e0, 0.92));
    near.fillRect(x0 + ws * 0.78, groundTop - 15 * u, 6 * u, 8 * u);
    near.fillStyle = css(shadeOf(s, 0x6aa85a, 0.92));
    near.beginPath();
    near.moveTo(x0 + ws * 0.78, groundTop - 7 * u);
    near.quadraticCurveTo(x0 + ws * 0.78 + 3 * u, groundTop - 12 * u, x0 + ws * 0.78 + 6 * u, groundTop - 7 * u);
    near.fill();
    near.fillStyle = css(wood);
    for (const px of [x0 + 1.5 * u, x0 + ws - 3 * u]) near.fillRect(px, roofY, 1.6 * u, groundTop + 2 * u - roofY);
    near.fillStyle = css(shadeOf(s, 0x3e7280, 0.92));
    near.beginPath();
    near.moveTo(x0 - 5 * u, roofY);
    near.lineTo(x0 + ws + 5 * u, roofY);
    near.lineTo(x0 + ws + 3 * u, roofY - 5 * u);
    near.lineTo(x0 - 3 * u, roofY - 5 * u);
    near.closePath();
    near.fill();
    near.strokeStyle = css(darken(shadeOf(s, 0x3e7280, 0.92), 0.25), 0.5);
    near.lineWidth = 0.5;
    near.beginPath();
    for (let x = x0 - 4 * u; x < x0 + ws + 4 * u; x += 2 * u) {
      near.moveTo(x, roofY);
      near.lineTo(x + 0.6 * u, roofY - 5 * u);
    }
    near.stroke();
    near.fillStyle = css(shadeOf(s, 0xe8e2d4, 0.92));
    near.fillRect(x0 - 5 * u, roofY, ws + 10 * u, 1.6 * u);
    near.fillStyle = css(darken(wood, 0.5));
    near.fillRect(x0 - 3 * u, roofY + 1.6 * u, ws + 6 * u, 1.2 * u);
    s.perches.push({ x: x0 + ws * 0.3, y: roofY - 5 * u, layer: "near" }, { x: x0 + ws * 0.72, y: roofY - 5 * u, layer: "near" });
    bench(near, s, x0 + ws * 0.5, groundTop + 1.5 * u, 22 * u, 0.95, "near", 0x6a8aa8);
    const clkX = x0 + ws * 0.24;
    const clkY = roofY + 7 * u;
    near.fillStyle = css(shadeOf(s, 0x2a2a2e, 0.92));
    near.fillRect(clkX - 0.3 * u, roofY + 2.8 * u, 0.6 * u, 2 * u);
    circle(near, clkX, clkY, 3.2 * u, css(shadeOf(s, 0x2a2a2e, 0.92)));
    circle(near, clkX, clkY, 2.6 * u, css(shadeOf(s, 0xf8f6ee, 0.92)));
    clockHands(near, clkX, clkY, 2.4 * u, CLOCK[s.hour], css(shadeOf(s, 0x222226, 0.92)));
    const lampX = x0 + ws * 0.78;
    const lampY = roofY + 6.5 * u;
    near.fillStyle = css(shadeOf(s, 0x2a2a2e, 0.92));
    near.fillRect(lampX - 0.2 * u, roofY + 2.8 * u, 0.4 * u, 2.6 * u);
    near.beginPath();
    near.moveTo(lampX - 2.6 * u, lampY);
    near.lineTo(lampX - 1 * u, lampY - 1.4 * u);
    near.lineTo(lampX + 1 * u, lampY - 1.4 * u);
    near.lineTo(lampX + 2.6 * u, lampY);
    near.closePath();
    near.fill();
    circle(near, lampX, lampY + 0.6 * u, 1 * u, L.lamps ? css(rgb(0xfff2c8)) : css(shadeOf(s, 0xd8d4c8, 0.92)));
    if (L.lamps) lamp(s, lampX, lampY + 0.8 * u, lr, 0xfff0c8, 3.4, "near");
    s.spots.push({ kind: "lamp", x: lampX, y: lampY, w: 8 * u, h: 8 * u });
    // A vending machine glowing beside the shelter.
    const vx = left ? x0 + ws + 4 * u : x0 - 11 * u;
    const vTop = groundTop - 13 * u;
    near.fillStyle = css(shadeOf(s, left ? 0xd04a3a : 0x3a78c0, 0.92));
    near.beginPath();
    near.roundRect(vx, vTop, 7 * u, 15 * u, 0.8 * u);
    near.fill();
    near.fillStyle = L.lamps ? css(rgb(0xeaf6ff)) : css(shadeOf(s, 0xe8eef2, 0.92));
    near.fillRect(vx + 0.8 * u, vTop + 1 * u, 5.4 * u, 7 * u);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        near.fillStyle = css(shadeOf(s, pick(r, [0xe8503a, 0x3a9ae0, 0xf2c23a, 0x4ac080, 0xffffff]), L.lamps ? 0.3 : 0.92));
        near.fillRect(vx + 1.3 * u + i * 1.3 * u, vTop + 1.8 * u + row * 2.2 * u, 0.8 * u, 1.3 * u);
      }
    }
    near.fillStyle = css(shadeOf(s, 0x2a2a2e, 0.92));
    near.fillRect(vx + 1.2 * u, vTop + 11 * u, 4.6 * u, 1.6 * u);
    if (L.lamps) lamp(s, vx + 3.5 * u, vTop + 4.5 * u, lr, 0xdff0ff, 3.2, "near");
    // The station's name board, in a made-up hand.
    const nx = left ? W * range(r, 0.56, 0.62) : W * range(r, 0.38, 0.44);
    const nTop = groundTop - 23 * u;
    near.fillStyle = css(shadeOf(s, 0x4a4a50, 0.95));
    near.fillRect(nx - 11.5 * u, nTop + 6 * u, 1.2 * u, groundTop + 2 * u - nTop - 6 * u);
    near.fillRect(nx + 10.3 * u, nTop + 6 * u, 1.2 * u, groundTop + 2 * u - nTop - 6 * u);
    near.fillRect(nx - 15.5 * u, nTop - 0.5 * u, 31 * u, 10 * u);
    near.fillStyle = css(shadeOf(s, 0xfbfaf4, 0.95));
    near.fillRect(nx - 15 * u, nTop, 30 * u, 9 * u);
    near.fillStyle = css(shadeOf(s, 0x26262c, 0.95));
    for (let i = -1; i <= 1; i++) {
      const gx = nx + i * 4.8 * u;
      for (let k = 0; k < 3; k++) {
        const vert = chance(r, 0.5);
        near.fillRect(gx - 1.6 * u + (vert ? range(r, 0, 2.6) * u : 0), nTop + 1.2 * u + (vert ? 0 : range(r, 0, 3) * u), vert ? 0.6 * u : 3.2 * u, vert ? 3.6 * u : 0.6 * u);
      }
    }
    near.fillStyle = css(shadeOf(s, 0x2e8a62, 0.95));
    near.fillRect(nx - 14 * u, nTop + 5.6 * u, 28 * u, 1.2 * u);
    for (const d of [-1, 1]) {
      near.beginPath();
      near.moveTo(nx + d * 14 * u, nTop + 5 * u);
      near.lineTo(nx + d * 14.8 * u, nTop + 6.2 * u);
      near.lineTo(nx + d * 14 * u, nTop + 7.4 * u);
      near.closePath();
      near.fill();
      near.fillStyle = css(shadeOf(s, 0x26262c, 0.95), 0.7);
      near.fillRect(nx + d * 9 * u - 3 * u, nTop + 7.6 * u, 6 * u, 0.5 * u);
      near.fillStyle = css(shadeOf(s, 0x2e8a62, 0.95));
    }
    s.spots.push({ kind: "sign", x: nx, y: nTop + 6 * u, w: 32 * u, h: 14 * u });
    s.perches.push({ x: nx + range(r, -10, 10) * u, y: nTop - 0.5 * u, layer: "near" });

    // Front: a platform lamp at one edge and weeds pushing through at the other.
    const px = left ? W - 7 * u : 7 * u;
    const pd = left ? -1 : 1;
    front.fillStyle = css(shadeOf(s, 0x3a4048, 1));
    front.fillRect(px - 1 * u, H - 60 * u, 2 * u, 60 * u);
    front.fillRect(px - (pd < 0 ? 7 : 0) * u, H - 60 * u, 7 * u, 1.4 * u);
    const hx = px + pd * 6 * u;
    front.beginPath();
    front.moveTo(hx - 3.4 * u, H - 55 * u);
    front.lineTo(hx - 1.4 * u, H - 58.6 * u);
    front.lineTo(hx + 1.4 * u, H - 58.6 * u);
    front.lineTo(hx + 3.4 * u, H - 55 * u);
    front.closePath();
    front.fill();
    front.fillStyle = L.lamps ? css(rgb(0xfff2c8)) : css(shadeOf(s, 0xd8dce0, 1));
    front.fillRect(hx - 2.2 * u, H - 55 * u, 4.4 * u, 1.2 * u);
    if (L.lamps) lamp(s, hx, H - 54 * u, lr, 0xfff0c8, 4, "front");
    cornerTufts(front, s, r, 0x5a8a4a, [0xffffff, 0xf2d27a], left ? "left" : "right");
    attachDiscovery(s, "station", { x: x0 + ws * 0.5, y: s.bandBottom - 4 * u, altX: left ? W * 0.72 : W * 0.28, altY: s.bandBottom - 4 * u });
    s.drift = "seeds";
    s.birds = !L.lamps;
    s.life = ["crows", "dragonflies", "cat", "moths"];
  },
};

// --- 4. Hot spring ------------------------------------------------------------------

const SNOW = 0xf4f8ff;

/** A snowy fir: stacked tiers of dark needles, each with a cap of snow. */
function snowFir(ctx: Ctx, s: Scene, x: number, base: number, h: number, depth: number) {
  const green = css(shadeOf(s, 0x2a5048, depth));
  const cap = css(shadeOf(s, SNOW, depth));
  ctx.fillStyle = green;
  ctx.fillRect(x - h * 0.03, base - h * 0.2, h * 0.06, h * 0.2);
  for (let t = 0; t < 4; t++) {
    const ty = base - h * 0.12 - t * h * 0.21;
    const tw = h * (0.34 - t * 0.07);
    const th = h * 0.36;
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(x - tw, ty);
    ctx.lineTo(x, ty - th);
    ctx.lineTo(x + tw, ty);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.moveTo(x - tw * 0.62, ty - th * 0.36);
    ctx.lineTo(x, ty - th);
    ctx.lineTo(x + tw * 0.62, ty - th * 0.36);
    ctx.lineTo(x + tw * 0.2, ty - th * 0.48);
    ctx.lineTo(x - tw * 0.25, ty - th * 0.42);
    ctx.closePath();
    ctx.fill();
  }
}

/** A dried bamboo fence standing on `base` from x0 to x1, with rope-tied rails and snow along its top. */
function bambooFence(ctx: Ctx, s: Scene, r: Rng, x0: number, x1: number, base: number, h: number, depth: number) {
  const { u } = s;
  const top = base - h;
  ctx.fillStyle = css(shadeOf(s, 0x4a4228, depth));
  ctx.fillRect(x0, top, x1 - x0, h);
  const cw = 1.9 * u;
  for (let x = x0; x < x1; x += cw) {
    const c = shadeOf(s, pick(r, [0xc8b46a, 0xbca85e, 0xd4c27a, 0xae9a56]), depth);
    const tt = top + range(r, -0.5, 0.5) * u;
    ctx.fillStyle = css(c);
    ctx.fillRect(x + 0.12 * u, tt, cw - 0.3 * u, base - tt);
    ctx.fillStyle = css(lighten(c, 0.22), 0.7);
    ctx.fillRect(x + 0.35 * u, tt, cw * 0.2, base - tt);
    ctx.fillStyle = css(darken(c, 0.3), 0.55);
    ctx.fillRect(x + cw * 0.66, tt, cw * 0.18, base - tt);
    ctx.fillStyle = css(darken(c, 0.38), 0.75);
    for (let ny = tt + range(r, 1.5, 6) * u; ny < base - 1 * u; ny += range(r, 6, 9) * u) ctx.fillRect(x + 0.12 * u, ny, cw - 0.3 * u, 0.4 * u);
  }
  const snow = shadeOf(s, SNOW, depth);
  for (const f of [0.3, 0.7]) {
    const ry = top + h * f;
    ctx.fillStyle = css(shadeOf(s, 0x6e5e34, depth));
    ctx.fillRect(x0, ry - 0.9 * u, x1 - x0, 1.8 * u);
    ctx.fillStyle = css(shadeOf(s, 0xa08c52, depth));
    ctx.fillRect(x0, ry - 0.9 * u, x1 - x0, 0.5 * u);
    ctx.fillStyle = css(shadeOf(s, 0x1c1816, depth));
    for (let x = x0 + range(r, 1, 6) * u; x < x1; x += 9 * u) ctx.fillRect(x, ry - 1.3 * u, 1 * u, 2.6 * u);
    ctx.fillStyle = css(snow, 0.9);
    for (let x = x0; x < x1; x += range(r, 3, 8) * u) {
      const w = range(r, 2, 6) * u;
      ctx.beginPath();
      ctx.ellipse(x + w / 2, ry - 0.9 * u, w / 2, 0.7 * u, 0, Math.PI, TAU);
      ctx.fill();
    }
  }
  // A soft line of snow along the top, with a drip here and there.
  ctx.fillStyle = css(snow);
  ctx.beginPath();
  ctx.moveTo(x0, top + 0.8 * u);
  for (let x = x0; x <= x1 + 3 * u; x += 3 * u) ctx.lineTo(x, top - range(r, 0.8, 2) * u);
  for (let x = x1 + 3 * u; x >= x0; x -= 3 * u) ctx.lineTo(x, top + (chance(r, 0.15) ? range(r, 1.8, 3) : range(r, 0.5, 1.1)) * u);
  ctx.closePath();
  ctx.fill();
}

/**
 * A two-storey wooden inn seen from the front: shoji that glow after dark, snowy
 * roofs with icicles, a curtain over its door and a red lantern. `side` is +1 when
 * the pool lies to its right. Returns the eave corner on the pool side.
 */
function inn(ctx: Ctx, s: Scene, r: Rng, lr: Rng, x0: number, w: number, base: number, depth: number, side: number): Pt {
  const { u, light: L } = s;
  const lit = L.windows;
  const wood = shadeOf(s, 0x553a2a, depth);
  const beam = shadeOf(s, 0x34241c, depth);
  const plaster = shadeOf(s, 0xece4d0, depth);
  const tile = shadeOf(s, 0x4a5468, depth);
  const snow = shadeOf(s, SNOW, depth);
  const paper = lit ? rgb(0xffd48c) : shadeOf(s, 0xf2ead8, depth);
  const f0 = base - 2.4 * u;
  const f1 = f0 - 15 * u;
  const f2 = f1 - 4.5 * u;
  const f3 = f2 - 12 * u;
  const ridgeY = f3 - 11 * u;
  const bays = Math.max(4, Math.round(w / (11 * u)));
  const bw = w / bays;
  const shoji = (x: number, y: number, ww: number, hh: number) => {
    ctx.fillStyle = css(paper);
    ctx.fillRect(x, y, ww, hh);
    ctx.fillStyle = css(beam, 0.5);
    for (let i = 1; i < 4; i++) ctx.fillRect(x + (ww * i) / 4 - 0.15 * u, y, 0.3 * u, hh);
    for (let i = 1; i < 5; i++) ctx.fillRect(x, y + (hh * i) / 5 - 0.15 * u, ww, 0.3 * u);
    ctx.strokeStyle = css(beam);
    ctx.lineWidth = 0.6 * u;
    ctx.strokeRect(x, y, ww, hh);
    if (lit) lamp(s, x + ww / 2, y + hh / 2, lr, 0xffd48c, 1.7, "mid");
  };
  // Stone footing and the ground floor's bays; the second bay in from the pool is the door.
  ctx.fillStyle = css(shadeOf(s, 0x8a8a92, depth));
  ctx.fillRect(x0, f0, w, base - f0);
  ctx.fillStyle = css(darken(shadeOf(s, 0x8a8a92, depth), 0.3), 0.6);
  for (let x = x0 + 2 * u; x < x0 + w; x += 6 * u) ctx.fillRect(x, f0, 0.4 * u, base - f0);
  ctx.fillStyle = css(wood);
  ctx.fillRect(x0, f1, w, f0 - f1);
  const door = side > 0 ? bays - 2 : 1;
  for (let i = 0; i < bays; i++) {
    const bx = x0 + i * bw;
    if (i !== door) {
      shoji(bx + 1.3 * u, f1 + 2.2 * u, bw - 2.6 * u, f0 - f1 - 3.4 * u);
      continue;
    }
    // The door: warm light inside, an indigo curtain with the hot spring's mark.
    ctx.fillStyle = lit ? css(rgb(0xffc878)) : css(shadeOf(s, 0x2a201a, depth));
    ctx.fillRect(bx + 1 * u, f1 + 1.6 * u, bw - 2 * u, f0 - f1 - 1.6 * u);
    if (lit) lamp(s, bx + bw / 2, f0 - 4 * u, lr, 0xffc878, 2.4, "mid");
    const nh = (f0 - f1) * 0.56;
    const indigo = shadeOf(s, 0x2c3e72, depth);
    ctx.fillStyle = css(indigo);
    for (let k = 0; k < 3; k++) ctx.fillRect(bx + 1 * u + (k * (bw - 2 * u)) / 3 + 0.2 * u, f1 + 1.6 * u, (bw - 2 * u) / 3 - 0.4 * u, nh);
    ctx.fillRect(bx + 1 * u, f1 + 1.6 * u, bw - 2 * u, 1.2 * u);
    const mx = bx + bw / 2;
    const my = f1 + 1.6 * u + nh * 0.68;
    const ink = css(shadeOf(s, 0xf4f0e6, depth));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.55 * u;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(mx, my - 0.6 * u, 2.4 * u, 1.3 * u, 0, 0.15, Math.PI - 0.15);
    for (const k of [-1, 0, 1]) {
      ctx.moveTo(mx + k * 1.2 * u, my - 1.4 * u);
      ctx.bezierCurveTo(mx + k * 1.2 * u - 0.8 * u, my - 2.4 * u, mx + k * 1.2 * u + 0.8 * u, my - 3.2 * u, mx + k * 1.2 * u, my - 4.2 * u);
    }
    ctx.stroke();
    ctx.lineCap = "butt";
    // A red paper lantern beside the door.
    const lx = side > 0 ? bx - 0.2 * u : bx + bw + 0.2 * u;
    const ly = f1 + 6 * u;
    ctx.fillStyle = css(beam);
    ctx.fillRect(lx - 0.15 * u, f1, 0.3 * u, 3 * u);
    ctx.fillStyle = lit ? css(rgb(0xff7a52)) : css(shadeOf(s, 0xd8402e, depth));
    ctx.beginPath();
    ctx.ellipse(lx, ly, 1.8 * u, 2.5 * u, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(beam);
    ctx.fillRect(lx - 1.1 * u, ly - 3 * u, 2.2 * u, 0.8 * u);
    ctx.fillRect(lx - 1.1 * u, ly + 2.2 * u, 2.2 * u, 0.8 * u);
    if (L.lamps) lamp(s, lx, ly, lr, 0xff8a5a, 2.2, "mid");
  }
  ctx.fillStyle = css(beam);
  for (let i = 0; i <= bays; i++) ctx.fillRect(x0 + i * bw - 0.7 * u, f1, 1.4 * u, f0 - f1);
  ctx.fillRect(x0, f1, w, 1.4 * u);
  // The pent roof between the floors, its snow and its icicles.
  const pent = shape([[x0 - 4 * u, f1 + 1 * u], [x0 + w + 4 * u, f1 + 1 * u], [x0 + w + 1 * u, f2], [x0 - 1 * u, f2]]);
  ctx.fillStyle = css(tile);
  ctx.fill(pent);
  ctx.fillStyle = css(snow);
  ctx.beginPath();
  ctx.moveTo(x0 - 1.5 * u, f2 + 0.4 * u);
  for (let x = x0 - 1 * u; x <= x0 + w + 1.5 * u; x += 2.5 * u) ctx.lineTo(x, f2 - range(r, 0.5, 1.4) * u);
  for (let x = x0 + w + 3.4 * u; x >= x0 - 3.4 * u; x -= 2.5 * u) ctx.lineTo(x, f1 - range(r, 0.6, 1.8) * u);
  ctx.closePath();
  ctx.fill();
  const icicles = (y: number, xa: number, xb: number) => {
    ctx.fillStyle = css(lighten(shadeOf(s, 0xcfe4f6, depth), 0.2), 0.85);
    ctx.beginPath();
    for (let x = xa + range(r, 0, 3) * u; x < xb; x += range(r, 2, 5) * u) {
      const len = range(r, 0.8, 3) * u;
      ctx.moveTo(x - 0.45 * u, y);
      ctx.lineTo(x, y + len);
      ctx.lineTo(x + 0.45 * u, y);
    }
    ctx.fill();
  };
  icicles(f1 + 1 * u, x0 - 3 * u, x0 + w + 3 * u);
  // The upper floor: white plaster between dark beams, with a window in every bay.
  ctx.fillStyle = css(plaster);
  ctx.fillRect(x0 + 1.5 * u, f3, w - 3 * u, f2 - f3);
  ctx.fillStyle = css(beam);
  for (let i = 0; i <= bays; i++) ctx.fillRect(Math.min(x0 + w - 2.5 * u, Math.max(x0 + 1.5 * u, x0 + i * bw - 0.5 * u)), f3, 1 * u, f2 - f3);
  ctx.fillRect(x0 + 1.5 * u, f3, w - 3 * u, 1.2 * u);
  ctx.fillRect(x0 + 1.5 * u, f2 - 1 * u, w - 3 * u, 1 * u);
  for (let i = 0; i < bays; i++) {
    const bx = x0 + i * bw;
    shoji(bx + 2 * u, f3 + 2.8 * u, bw - 4 * u, 6 * u);
    ctx.fillStyle = css(wood);
    ctx.fillRect(bx + 1.6 * u, f3 + 7.6 * u, bw - 3.2 * u, 0.8 * u);
    for (let x = bx + 2.4 * u; x < bx + bw - 2 * u; x += 1.6 * u) ctx.fillRect(x, f3 + 7.6 * u, 0.4 * u, 2.4 * u);
  }
  // The main roof: concave slopes up to a ridge, thick with snow.
  const roof = new Path2D();
  roof.moveTo(x0 - 6 * u, f3 + 1.2 * u);
  roof.quadraticCurveTo(x0 + w * 0.12, f3 - 2 * u, x0 + w * 0.2, ridgeY);
  roof.lineTo(x0 + w * 0.8, ridgeY);
  roof.quadraticCurveTo(x0 + w * 0.88, f3 - 2 * u, x0 + w + 6 * u, f3 + 1.2 * u);
  roof.closePath();
  ctx.fillStyle = vgrad(ctx, ridgeY, f3, darken(tile, 0.1), tile);
  ctx.fill(roof);
  ctx.fillStyle = css(beam);
  ctx.fillRect(x0 - 5 * u, f3 + 1.2 * u, w + 10 * u, 1 * u);
  ctx.save();
  ctx.clip(roof);
  ctx.fillStyle = vgrad(ctx, ridgeY - 3 * u, f3, lighten(snow, 0.1), mix(snow, rgb(0xb8c8e0), 0.22));
  ctx.beginPath();
  ctx.moveTo(x0 - 8 * u, ridgeY - 8 * u);
  ctx.lineTo(x0 + w + 8 * u, ridgeY - 8 * u);
  for (let x = x0 + w + 8 * u; x >= x0 - 8 * u; x -= 3 * u) ctx.lineTo(x, f3 - range(r, 0.2, 1.6) * u);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // A plump drift along the ridge and the chimney's stack.
  ctx.fillStyle = css(snow);
  ctx.beginPath();
  ctx.ellipse(x0 + w / 2, ridgeY + 0.6 * u, w * 0.33, 2.2 * u, 0, Math.PI, TAU);
  ctx.fill();
  icicles(f3 + 2.2 * u, x0 - 5 * u, x0 + w + 5 * u);
  const cx = x0 + w * (side > 0 ? 0.32 : 0.68);
  const cTop = ridgeY - 3.4 * u;
  ctx.fillStyle = css(shadeOf(s, 0x4a3a32, depth));
  ctx.fillRect(cx - 1.4 * u, cTop, 2.8 * u, 4 * u);
  ctx.fillStyle = css(snow);
  ctx.beginPath();
  ctx.ellipse(cx, cTop, 1.8 * u, 0.8 * u, 0, Math.PI, TAU);
  ctx.fill();
  s.chimneys.push({ x: cx, y: cTop - 0.6 * u, layer: "mid" });
  s.spots.push({ kind: "house", x: x0 + w / 2, y: (ridgeY + base) / 2, w, h: base - ridgeY, layer: "mid" });
  for (const f of [0.22, 0.78]) {
    const px = x0 + w * f;
    if (px > 4 && px < s.W - 4) s.perches.push({ x: px, y: ridgeY - 1.2 * u, layer: "mid" });
  }
  return [side > 0 ? x0 + w + 3 * u : x0 - 3 * u, f1 + 1 * u];
}

/** A snow-viewing stone lantern: three curved legs, a little firebox and a wide hat heaped with snow. */
function snowLantern(ctx: Ctx, s: Scene, lr: Rng, x: number, base: number, h: number, depth: number) {
  const { u, light: L } = s;
  const q = (h / (22 * u)) * u;
  const stone = shadeOf(s, 0x8e8c88, depth);
  const snow = shadeOf(s, SNOW, depth);
  ctx.strokeStyle = css(darken(stone, 0.22));
  ctx.lineWidth = 1.4 * q;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const d of [-1, 1]) {
    ctx.moveTo(x + d * 2.2 * q, base - 7 * q);
    ctx.quadraticCurveTo(x + d * 4.6 * q, base - 4.4 * q, x + d * 5.6 * q, base - 0.4 * q);
  }
  ctx.moveTo(x + 0.3 * q, base - 7 * q);
  ctx.lineTo(x + 0.8 * q, base - 1.6 * q);
  ctx.stroke();
  ctx.lineCap = "butt";
  ctx.fillStyle = css(stone);
  ctx.beginPath();
  ctx.ellipse(x, base - 7.6 * q, 4.4 * q, 1.3 * q, 0, 0, TAU);
  ctx.fill();
  const fb = base - 13.6 * q;
  ctx.fillRect(x - 3 * q, fb, 6 * q, 5.6 * q);
  ctx.fillStyle = L.lamps ? css(rgb(0xffd27a)) : css(darken(stone, 0.5));
  ctx.fillRect(x - 1.6 * q, fb + 1.2 * q, 3.2 * q, 3 * q);
  ctx.fillStyle = css(stone);
  ctx.beginPath();
  ctx.moveTo(x - 9 * q, fb + 0.2 * q);
  ctx.quadraticCurveTo(x - 4 * q, fb - 1 * q, x - 2 * q, fb - 3.6 * q);
  ctx.lineTo(x + 2 * q, fb - 3.6 * q);
  ctx.quadraticCurveTo(x + 4 * q, fb - 1 * q, x + 9 * q, fb + 0.2 * q);
  ctx.lineTo(x + 8.6 * q, fb + 1 * q);
  ctx.lineTo(x - 8.6 * q, fb + 1 * q);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = vgrad(ctx, fb - 8 * q, fb + 1 * q, lighten(snow, 0.1), mix(snow, rgb(0xb0c4e0), 0.25));
  ctx.beginPath();
  ctx.moveTo(x - 9.8 * q, fb + 0.6 * q);
  ctx.bezierCurveTo(x - 9.6 * q, fb - 3.6 * q, x - 5.4 * q, fb - 7.8 * q, x, fb - 7.8 * q);
  ctx.bezierCurveTo(x + 5.4 * q, fb - 7.8 * q, x + 9.6 * q, fb - 3.6 * q, x + 9.8 * q, fb + 0.6 * q);
  ctx.quadraticCurveTo(x + 6 * q, fb + 1.6 * q, x + 4 * q, fb + 0.4 * q);
  ctx.quadraticCurveTo(x, fb + 1.2 * q, x - 4 * q, fb + 0.4 * q);
  ctx.quadraticCurveTo(x - 6 * q, fb + 1.6 * q, x - 9.8 * q, fb + 0.6 * q);
  ctx.closePath();
  ctx.fill();
  if (L.lamps) lamp(s, x, fb + 2.7 * q, lr, 0xffcf70, 3.4 * (q / u), "near");
  s.spots.push({ kind: "lamp", x, y: base - h / 2, w: 18 * q, h: h + 2 * q });
  s.perches.push({ x, y: fb - 7.8 * q, layer: "near" });
}

/** A little wooden tub, wider at the top, bound with two dark hoops. */
function tub(ctx: Ctx, s: Scene, x: number, base: number, w: number, h: number, depth: number) {
  const { u } = s;
  const wood = shadeOf(s, 0xc8985a, depth);
  ctx.fillStyle = vgrad(ctx, base - h, base, lighten(wood, 0.1), darken(wood, 0.15));
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base - h);
  ctx.lineTo(x + w / 2, base - h);
  ctx.lineTo(x + w * 0.4, base);
  ctx.lineTo(x - w * 0.4, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(darken(wood, 0.35));
  ctx.beginPath();
  ctx.ellipse(x, base - h, w / 2, 0.7 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(shadeOf(s, 0x3a3a40, depth));
  ctx.fillRect(x - w * 0.47, base - h * 0.78, w * 0.94, 0.5 * u);
  ctx.fillRect(x - w * 0.42, base - h * 0.3, w * 0.84, 0.5 * u);
}

/** Bamboo grass heaped with snow in a bottom corner of the front layer, with a few red berries. */
function snowyCorner(ctx: Ctx, s: Scene, r: Rng, left: boolean) {
  const { W, H, u } = s;
  const cx = left ? 0 : W;
  const d = left ? 1 : -1;
  const leaf = shadeOf(s, 0x2e5a3c, 1);
  for (let i = 0; i < 9; i++) {
    const bx = cx + d * range(r, 2, 26) * u;
    const by = H - range(r, 2, 7) * u;
    const a = -Math.PI / 2 + d * range(r, -0.2, 1.1);
    const len = range(r, 9, 15) * u;
    const ex = bx + Math.cos(a) * len;
    const ey = by + Math.sin(a) * len;
    const nx = -Math.sin(a) * 1.8 * u;
    const ny = Math.cos(a) * 1.8 * u;
    ctx.fillStyle = css(i % 3 ? leaf : lighten(leaf, 0.12));
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + ex) / 2 + nx, (by + ey) / 2 + ny, ex, ey);
    ctx.quadraticCurveTo((bx + ex) / 2 - nx, (by + ey) / 2 - ny, bx, by);
    ctx.fill();
  }
  ctx.fillStyle = vgrad(ctx, H - 10 * u, H, lighten(shadeOf(s, SNOW, 1), 0.05), shadeOf(s, 0xd8e2f0, 1));
  ctx.beginPath();
  ctx.ellipse(cx + d * 8 * u, H + 2 * u, 26 * u, 8 * u, 0, 0, TAU);
  ctx.fill();
  const berry = css(s.tint(rgb(0xd8303a), 0.5));
  for (let i = 0; i < 7; i++) circle(ctx, cx + d * range(r, 12, 22) * u, H - range(r, 6, 11) * u, range(r, 0.9, 1.3) * u, berry);
}

/** The place's own random source, from its seed alone: the sky spends the scene's source differently at each hour, and a place should keep its shape all day. */
const steady = (s: Scene): Rng => seeded((s.seed ^ 0x2545f491) >>> 0);

const onsen: PlaceDef = {
  kind: "onsen",
  name: "Hot spring",
  climate: "cold",
  paint({ far, mid, near, front }: Paint, s: Scene) {
    const r = steady(s);
    const lr = seeded(Math.floor(r() * 1e9));
    const { W, H, horizon, groundTop, u, light: L } = s;
    const left = chance(r, 0.5);
    const side = left ? 1 : -1;

    // Far: snowy peaks and a ridge of firs.
    const peaks = ridge(r, W, horizon - 6 * u, 34 * u, true);
    fillRidge(far, peaks, H, vgrad(far, horizon - 40 * u, horizon, shadeOf(s, 0xf4f7ff, 0.22), shadeOf(s, 0xa6b6d6, 0.1)));
    far.save();
    far.globalAlpha = 0.16;
    const sunSide = s.celestial.x < W / 2 ? -1 : 1;
    for (let i = 1; i < peaks.length - 1; i++) {
      if (peaks[i] < peaks[i - 1] && peaks[i] <= peaks[i + 1]) {
        const px = -4 + i * 2;
        far.fillStyle = css(shadeOf(s, 0x4a5a88, 0.2));
        far.beginPath();
        far.moveTo(px, peaks[i]);
        far.lineTo(px - sunSide * 26 * u, horizon + 4 * u);
        far.lineTo(px, horizon + 4 * u);
        far.closePath();
        far.fill();
      }
    }
    far.restore();
    const hills = ridge(r, W, horizon + 3 * u, 12 * u, false);
    fillRidge(far, hills, H, vgrad(far, horizon - 10 * u, horizon + 6 * u, shadeOf(s, 0xe2eaf6, 0.3), shadeOf(s, 0xc4d2e6, 0.36)));
    for (let x = -4; x < W + 4; x += range(r, 2.2, 4.5) * u) {
      if (chance(r, 0.25)) continue;
      snowFir(far, s, x, ridgeAt(hills, x, horizon) + range(r, 2, 8) * u, range(r, 6, 11) * u, 0.32);
    }

    // Mid: the snowy yard, firs over the fence, the fence, the inn and the pool.
    const fenceBase = horizon + 9 * u;
    const iw = W * range(r, 0.3, 0.34);
    const ix = left ? -range(r, 2, 10) * u : W - iw + range(r, 2, 10) * u;
    const innEdge = left ? ix + iw : ix;
    mid.fillStyle = vgrad(mid, horizon + 4 * u, groundTop, shadeOf(s, 0xe6eef8, 0.55), shadeOf(s, 0xf2f6fc, 0.75));
    mid.fillRect(-4, horizon + 4 * u, W + 8, H);
    for (let i = 0; i < 5; i++) {
      const x = left ? range(r, innEdge + 6 * u, W + 6 * u) : range(r, -6 * u, innEdge - 6 * u);
      snowFir(mid, s, x, fenceBase, range(r, 26, 40) * u, 0.5);
    }
    const fx0 = left ? innEdge - 6 * u : -4;
    const fx1 = left ? W + 4 : innEdge + 6 * u;
    bambooFence(mid, s, r, fx0, fx1, fenceBase, 17 * u, 0.62);
    for (const f of [0.3, 0.75]) s.perches.push({ x: fx0 + (fx1 - fx0) * f, y: fenceBase - 18.5 * u, layer: "mid" });
    const chime = inn(mid, s, r, lr, ix, iw, horizon + 17 * u, 0.66, side);

    // The pool: an irregular round of milky jade water ringed with rocks.
    const pcx = left ? innEdge + W * 0.28 : innEdge - W * 0.28;
    const prx = W * range(r, 0.22, 0.25);
    const ptop = horizon + 10 * u;
    const pbot = groundTop - 4 * u;
    const pcy = (ptop + pbot) / 2;
    const pry = (pbot - ptop) / 2;
    const ph1 = r() * TAU;
    const ph2 = r() * TAU;
    const rim = (a: number): Pt => {
      const k = 1 + 0.06 * Math.sin(3 * a + ph1) + 0.04 * Math.sin(5 * a + ph2);
      return [pcx + Math.cos(a) * prx * k, pcy + Math.sin(a) * pry * k];
    };
    const outline: Pt[] = [];
    for (let i = 0; i < 48; i++) outline.push(rim((i / 48) * TAU));
    const pool = shape(outline);
    const jade = shadeOf(s, 0x5cb8b4, 0.7);
    mid.fillStyle = vgrad(mid, ptop, pbot, mix(L.horizon, jade, 0.55), darken(jade, 0.12));
    mid.fill(pool);
    mid.save();
    mid.clip(pool);
    mid.strokeStyle = css(darken(jade, 0.35), 0.5);
    mid.lineWidth = 3 * u;
    mid.stroke(pool);
    mid.fillStyle = css(lighten(L.horizon, 0.3), 0.35);
    for (let i = 0; i < 10; i++) {
      const y = range(r, ptop + 2 * u, pbot - 2 * u);
      mid.fillRect(pcx + range(r, -0.7, 0.5) * prx, y, range(r, 6, 18) * u, 0.5 * u);
    }
    if (L.lamps) {
      const gx = innEdge + side * 6 * u;
      const g = mid.createRadialGradient(gx, pcy, 0, gx, pcy, prx * 0.9);
      g.addColorStop(0, css(rgb(0xffc070), 0.38));
      g.addColorStop(1, css(rgb(0xffc070), 0));
      mid.fillStyle = g;
      mid.fillRect(pcx - prx * 1.2, ptop, prx * 2.4, pbot - ptop);
    }
    mid.restore();
    for (let i = 0; i < 9; i++) s.glints.push({ x: pcx + range(r, -0.6, 0.6) * prx, y: range(r, ptop + 3 * u, pbot - 3 * u), w: range(r, 2, 4) * u, phase: r() * TAU, layer: "mid" });
    s.water = { left: pcx - prx * 0.78, right: pcx + prx * 0.78, top: ptop + 2 * u, bottom: pbot - 1.5 * u, layer: "mid" };
    const rocks: { x: number; b: number; w: number; h: number; snow: boolean }[] = [];
    for (let a = range(r, 0, 0.3); a < TAU; a += range(r, 0.2, 0.34)) {
      const [x, y] = rim(a);
      const back = Math.sin(a) < 0.1;
      const end = Math.abs(Math.cos(a));
      const w = (back ? range(r, 7, 12) : range(r, 5, 8)) * u * (0.8 + end * 0.5);
      const h = (back ? range(r, 3.5, 7) : range(r, 2, 3.2)) * u * (0.8 + end * 0.6);
      rocks.push({ x, b: y + (back ? 1.4 : 2.2) * u, w, h, snow: back ? chance(r, 0.85) : chance(r, 0.4) });
    }
    rocks.sort((a, b) => a.b - b.b).forEach((k) => boulder(mid, s, r, k.x, k.b, k.w, k.h, pick(r, [0x7a7a84, 0x86827a, 0x6c6e78]), 0.7, k.snow));
    s.perches.push({ x: pcx - side * prx * 0.55, y: ptop - 4 * u, layer: "mid" });
    // A bamboo spout pours fresh hot water in from the fence side.
    const sx0 = pcx + side * prx * 0.55;
    const sy0 = fenceBase - 6 * u;
    const ex = sx0 - side * 9 * u;
    const ey = ptop + 1.5 * u;
    const bamboo = shadeOf(s, 0x6a9a4a, 0.7);
    mid.strokeStyle = css(shadeOf(s, 0x5a4a34, 0.7));
    mid.lineWidth = 0.8 * u;
    mid.beginPath();
    mid.moveTo(ex + side * 3 * u - 2 * u, ey + 5 * u);
    mid.lineTo(ex + side * 3 * u + 2 * u, ey - 2.4 * u);
    mid.moveTo(ex + side * 3 * u + 2 * u, ey + 5 * u);
    mid.lineTo(ex + side * 3 * u - 2 * u, ey - 2.4 * u);
    mid.stroke();
    mid.strokeStyle = css(bamboo);
    mid.lineWidth = 1.7 * u;
    mid.beginPath();
    mid.moveTo(sx0, sy0);
    mid.lineTo(ex, ey);
    mid.stroke();
    mid.strokeStyle = css(darken(bamboo, 0.3));
    mid.lineWidth = 0.5 * u;
    mid.beginPath();
    for (const f of [0.3, 0.65]) {
      const nx = sx0 + (ex - sx0) * f;
      const ny = sy0 + (ey - sy0) * f;
      mid.moveTo(nx, ny - 0.9 * u);
      mid.lineTo(nx, ny + 0.9 * u);
    }
    mid.stroke();
    const fall = pbot - 4 * u;
    const stream = s.tint(rgb(0xe8f6ff), 0.4);
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        const lx = ex - side * 1.4 * u;
        c.strokeStyle = css(stream, 0.7);
        c.lineWidth = 0.8 * u;
        c.beginPath();
        c.moveTo(ex, ey + 0.4 * u);
        c.quadraticCurveTo(lx, ey + 1 * u, lx, fall - 6 * u);
        c.stroke();
        for (let k = 0; k < 3; k++) {
          const p = (t * 1.6 + k / 3) % 1;
          c.fillStyle = css([255, 255, 255], 0.8 * (1 - p));
          c.fillRect(ex + (lx - ex) * Math.min(1, p * 3) - 0.4 * u, ey + (fall - 6 * u - ey) * p, 0.8 * u, 0.8 * u);
        }
        c.lineWidth = 0.4 * u;
        for (let k = 0; k < 2; k++) {
          const p = (t * 0.7 + k * 0.5) % 1;
          c.strokeStyle = css([240, 250, 255], 0.55 * (1 - p));
          c.beginPath();
          c.ellipse(lx, fall - 6 * u, (1 + p * 5) * u, (0.4 + p * 1.4) * u, 0, 0, TAU);
          c.stroke();
        }
      },
    });
    // Steam billows up off the water and leans with the wind.
    const puff = softBlob(s.tint(rgb(0xf8fbff), 0.4));
    s.sprites.push(puff);
    const puffs = Array.from({ length: 10 }, () => ({ x: pcx + range(r, -0.75, 0.75) * prx, ph: r(), sp: range(r, 0.8, 1.25) }));
    const strength = L.dark ? 0.45 : 0.7;
    s.anims.push({
      layer: "mid",
      draw(c, t, sc) {
        for (const p of puffs) {
          const k = (t * 0.1 * p.sp + p.ph) % 1;
          const x = p.x + Math.sin(t * 0.5 + p.ph * TAU) * 2.5 * u + sc.wind * k * 2.4;
          const y = pcy - k * 38 * u;
          const size = (7 + k * 24) * u;
          c.globalAlpha = Math.sin(Math.PI * k) * strength;
          c.drawImage(puff, x - size / 2, y - size / 2, size, size);
        }
        c.globalAlpha = 1;
      },
    });
    // A glass wind chime under the inn's eave, swaying.
    const [chx, chy] = chime;
    const glass = s.tint(rgb(0xd8f0ff), 0.4);
    const strip = s.tint(rgb(pick(r, [0xe86a6a, 0x6aa0e8, 0x7ac88a])), 0.4);
    const ring = s.tint(rgb(0xd83a3a), 0.4);
    const cph = r() * TAU;
    s.anims.push({
      layer: "mid",
      draw(c, t, sc) {
        const a = Math.sin(t * 1.9 + cph) * 0.1 + Math.sin(t * 0.7) * 0.05 + Math.max(-0.3, Math.min(0.3, sc.wind / (60 * u)));
        c.save();
        c.translate(chx, chy);
        c.rotate(a);
        c.fillStyle = css([40, 30, 30], 0.8);
        c.fillRect(-0.12 * u, 0, 0.24 * u, 2.4 * u);
        c.fillStyle = css(glass, 0.85);
        c.beginPath();
        c.arc(0, 4 * u, 1.6 * u, Math.PI, TAU);
        c.fill();
        c.fillStyle = css(ring, 0.8);
        c.fillRect(-1.5 * u, 3.4 * u, 3 * u, 0.4 * u);
        c.translate(0, 4 * u);
        c.rotate(a * 1.4);
        c.fillStyle = css([60, 50, 50], 0.7);
        c.fillRect(-0.1 * u, 0, 0.2 * u, 2.2 * u);
        c.fillStyle = css(strip);
        c.fillRect(-0.6 * u, 2.2 * u, 1.2 * u, 3.6 * u);
        c.restore();
      },
    });
    s.spots.push({ kind: "chime", x: chx, y: chy + 5 * u, w: 6 * u, h: 11 * u, layer: "mid" });

    // Near: snowy ground with a path of stepping stones, tubs by the pool, a stone lantern and a rock.
    ground(near, s, 0xf4f8fe, 0xd6e0ee);
    for (let i = 0; i < 9; i++) {
      near.fillStyle = css(shadeOf(s, 0xb8c8e0, 1), 0.28);
      near.beginPath();
      near.ellipse(r() * W, range(r, groundTop + 4 * u, H), range(r, 10, 22) * u, range(r, 1, 1.8) * u, 0, 0, TAU);
      near.fill();
    }
    // A path of flagstones swept clear, with the snow banked along both sides.
    const wav = r() * TAU;
    const edge = (y0: number, amp: number, ph: number): Pt[] => {
      const pts: Pt[] = [];
      for (let x = -6; x <= W + 6; x += 6) pts.push([x, y0 + Math.sin(x * 0.03 + ph) * amp + Math.sin(x * 0.11 + ph * 2) * amp * 0.3]);
      return pts;
    };
    const pTop = edge(s.bandTop - 1.5 * u, 1.6 * u, wav);
    const pBot = edge(s.bandBottom + 3 * u, 1.6 * u, wav + 2);
    const path = shape([...pTop, ...[...pBot].reverse()]);
    near.fillStyle = css(shadeOf(s, 0x9a98a0, 1));
    near.fill(path);
    near.save();
    near.clip(path);
    const span = s.bandBottom - s.bandTop;
    for (let y = s.bandTop - 4 * u; y < s.bandBottom + 6 * u; ) {
      const near01 = Math.max(0, Math.min(1, (y - s.bandTop) / span));
      const rh = (2.6 + near01 * 2.6) * range(r, 0.9, 1.1) * u;
      for (let x = -6 - r() * 6 * u; x < W + 6; ) {
        const w = rh * range(r, 1.8, 3.2);
        const st = shadeOf(s, pick(r, [0xb4b0a8, 0xaaa8ac, 0xbcb8b0, 0xb0aca4]), 1);
        near.fillStyle = vgrad(near, y, y + rh, lighten(st, 0.08), darken(st, 0.05));
        near.beginPath();
        near.roundRect(x + 0.35 * u, y + 0.3 * u, w - 0.7 * u, rh - 0.6 * u, rh * 0.35);
        near.fill();
        if (chance(r, 0.14)) {
          near.fillStyle = css(shadeOf(s, SNOW, 1), 0.75);
          near.beginPath();
          near.ellipse(x + w * range(r, 0.2, 0.8), y + rh * 0.5, w * 0.18, rh * 0.2, 0, 0, TAU);
          near.fill();
        }
        x += w;
      }
      y += rh;
    }
    near.restore();
    const bank = (pts: Pt[], dy: number) => {
      near.fillStyle = css(shadeOf(s, 0xa8b8d4, 1), 0.45);
      near.beginPath();
      pts.forEach(([x, y], i) => (i ? near.lineTo(x, y + dy * 1.1 * u) : near.moveTo(x, y + dy * 1.1 * u)));
      for (let i = pts.length - 1; i >= 0; i--) near.lineTo(pts[i][0], pts[i][1] - dy * 0.2 * u);
      near.fill();
      near.fillStyle = css(shadeOf(s, 0xf8fbff, 1));
      near.beginPath();
      pts.forEach(([x, y], i) => (i ? near.lineTo(x, y + dy * (0.3 + 0.5 * Math.abs(Math.sin(x * 0.2 + i)))  * u) : near.moveTo(x, y)));
      for (let i = pts.length - 1; i >= 0; i--) near.lineTo(pts[i][0], pts[i][1] - dy * 1.6 * u);
      near.fill();
    };
    bank(pTop, 1);
    bank(pBot, -1);
    const tx = innEdge + side * range(r, 4, 9) * u;
    tub(near, s, tx - 2.4 * u, groundTop + 2 * u, 4.4 * u, 3.4 * u, 0.95);
    tub(near, s, tx + 2.4 * u, groundTop + 2 * u, 4.4 * u, 3.4 * u, 0.95);
    tub(near, s, tx, groundTop - 1.4 * u, 4.4 * u, 3.4 * u, 0.95);
    const lx = left ? W * range(r, 0.86, 0.92) : W * range(r, 0.08, 0.14);
    snowLantern(near, s, lr, lx, groundTop + 2.5 * u, 22 * u, 0.95);
    const rx = left ? W * range(r, 0.04, 0.12) : W * range(r, 0.88, 0.96);
    boulder(near, s, r, rx, groundTop + 3.5 * u, 17 * u, 8 * u, 0x7a7c84, 0.95, true);
    s.spots.push({ kind: "rock", x: rx, y: groundTop - 0.5 * u, w: 17 * u, h: 9 * u });
    s.perches.push({ x: rx, y: groundTop - 4 * u, layer: "near" });

    // Front: a snowy fir bough overhead and snow-laden bamboo grass in a corner.
    cornerBranch(front, s, r, !left, 0x3a2a20, s.tint(rgb(0x2e5a4a), 0.5), 9);
    cornerBranch(front, s, r, !left, 0x3a2a20, s.tint(rgb(SNOW), 0.35), 6);
    snowyCorner(front, s, r, left);
    attachDiscovery(s, "onsen", { x: pcx, y: pcy + 2 * u, layer: "mid", ignoreWater: true, altX: pcx + (left ? -10 : 10) * u, altY: pcy + 2 * u });
    s.drift = "snow";
    s.birds = !L.lamps && s.wx.precip === "none";
    s.life = ["steam", "crows", "owl", "smoke", "satellite"];
  },
};

// --- 5. Island beach ----------------------------------------------------------------

/** A striped beach parasol tilted on its pole, its shade on the sand and a towel spread beneath. Returns the towel's middle. */
function parasol(ctx: Ctx, s: Scene, x: number, base: number, h: number, tilt: number, depth: number, stripe: number): Pt {
  const { u } = s;
  const rx = h * 0.62;
  const ry = h * 0.26;
  const tx = x + Math.sin(tilt) * h;
  const ty = base - Math.cos(tilt) * h;
  ctx.fillStyle = css(darken(shadeOf(s, 0xe8d4a8, depth), 0.35), 0.35);
  ctx.beginPath();
  ctx.ellipse(tx + Math.sign(tilt) * 2 * u, base + 0.5 * u, rx * 0.9, 2.6 * u, 0, 0, TAU);
  ctx.fill();
  const towel = shadeOf(s, 0x3a9ad8, depth);
  const ty0 = base - 1.2 * u;
  const tw = h * 0.6;
  const tcx = x - Math.sign(tilt) * tw * 0.35;
  ctx.fillStyle = css(towel);
  ctx.beginPath();
  ctx.moveTo(tcx - tw / 2 + 1.5 * u, ty0);
  ctx.lineTo(tcx + tw / 2 + 1.5 * u, ty0);
  ctx.lineTo(tcx + tw / 2 - 1 * u, ty0 + 3.2 * u);
  ctx.lineTo(tcx - tw / 2 - 1 * u, ty0 + 3.2 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(shadeOf(s, 0xfff4e0, depth));
  for (const f of [0.22, 0.78]) ctx.fillRect(tcx - tw / 2 + tw * f - 0.6 * u, ty0 + 0.2 * u, 1.2 * u, 2.8 * u);
  ctx.strokeStyle = css(shadeOf(s, 0xf4f0e8, depth));
  ctx.lineWidth = 0.8 * u;
  ctx.beginPath();
  ctx.moveTo(x, base + 1 * u);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(tilt);
  const n = 8;
  const a = shadeOf(s, stripe, depth);
  const b = shadeOf(s, 0xfaf6ee, depth);
  for (let i = 0; i < n; i++) {
    const xa = -rx + (2 * rx * i) / n;
    const xb = -rx + (2 * rx * (i + 1)) / n;
    ctx.fillStyle = css(i % 2 ? b : a);
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.quadraticCurveTo(xa * 0.8, -ry * 0.8, xa, 0);
    ctx.quadraticCurveTo((xa + xb) / 2, ry * 0.22, xb, 0);
    ctx.quadraticCurveTo(xb * 0.8, -ry * 0.8, 0, -ry);
    ctx.fill();
  }
  const sh = ctx.createLinearGradient(-rx, -ry, rx, 0);
  sh.addColorStop(0, "rgba(255,255,255,0.18)");
  sh.addColorStop(1, "rgba(0,0,0,0.16)");
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.quadraticCurveTo(-rx * 0.8, -ry * 0.8, 0, -ry);
  ctx.quadraticCurveTo(rx * 0.8, -ry * 0.8, rx, 0);
  ctx.closePath();
  ctx.fill();
  circle(ctx, 0, -ry - 0.6 * u, 0.8 * u, css(a));
  ctx.restore();
  return [tcx, ty0 + 1.6 * u];
}

/** A little sandcastle: a mound, two towers, a keep and a flag on top. */
function sandcastle(ctx: Ctx, s: Scene, x: number, base: number, k: number, depth: number) {
  const sand = shadeOf(s, 0xdcbc88, depth);
  const lit = lighten(sand, 0.12);
  const dark = darken(sand, 0.18);
  ctx.fillStyle = css(dark);
  ctx.beginPath();
  ctx.ellipse(x, base, 9 * k, 2 * k, 0, Math.PI, TAU);
  ctx.fill();
  const tower = (cx: number, w: number, h: number, c: RGB) => {
    ctx.fillStyle = css(c);
    ctx.fillRect(cx - w / 2, base - h, w, h);
    for (let i = 0; i < 3; i++) ctx.fillRect(cx - w / 2 + (i * w) / 2.5, base - h - 1.2 * k, w / 5, 1.2 * k);
    ctx.fillStyle = css(darken(c, 0.25));
    ctx.fillRect(cx - w * 0.15, base - h * 0.45, w * 0.3, h * 0.25);
  };
  tower(x - 5.5 * k, 3.4 * k, 5.5 * k, sand);
  tower(x + 5.5 * k, 3.4 * k, 5 * k, dark);
  tower(x, 5 * k, 8.5 * k, lit);
  ctx.fillStyle = css(darken(sand, 0.4));
  ctx.fillRect(x - 0.15 * k, base - 13.5 * k, 0.3 * k, 4 * k);
  ctx.fillStyle = css(shadeOf(s, 0xe8483a, depth));
  ctx.beginPath();
  ctx.moveTo(x + 0.15 * k, base - 13.5 * k);
  ctx.lineTo(x + 3 * k, base - 12.6 * k);
  ctx.lineTo(x + 0.15 * k, base - 11.7 * k);
  ctx.closePath();
  ctx.fill();
}

/** A shell or a starfish lying on the sand. */
function shell(ctx: Ctx, s: Scene, r: Rng, x: number, y: number, k: number) {
  const roll = r();
  if (roll < 0.45) {
    const c = s.tint(rgb(pick(r, [0xf8d4c4, 0xf4e6d2, 0xeebcae, 0xfff0e0])), 0.7);
    ctx.fillStyle = css(c);
    ctx.beginPath();
    ctx.moveTo(x, y + 0.5 * k);
    ctx.arc(x, y + 0.5 * k, 1.3 * k, Math.PI * 1.08, Math.PI * 1.92);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = css(darken(c, 0.25), 0.7);
    ctx.lineWidth = Math.max(0.3, 0.16 * k);
    ctx.beginPath();
    for (const a of [1.25, 1.42, 1.58, 1.75]) {
      ctx.moveTo(x, y + 0.5 * k);
      ctx.lineTo(x + Math.cos(a * Math.PI) * 1.2 * k, y + 0.5 * k + Math.sin(a * Math.PI) * 1.2 * k);
    }
    ctx.stroke();
  } else if (roll < 0.75) {
    const c = s.tint(rgb(pick(r, [0xe8d0b0, 0xd8b8a0, 0xf0e0d0])), 0.7);
    ctx.fillStyle = css(c);
    ctx.beginPath();
    ctx.ellipse(x, y, 1.4 * k, 0.6 * k, r() - 0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = css(darken(c, 0.3), 0.7);
    ctx.lineWidth = Math.max(0.3, 0.14 * k);
    ctx.beginPath();
    ctx.arc(x - 0.4 * k, y, 0.45 * k, 0, Math.PI * 1.5);
    ctx.stroke();
  } else {
    const c = s.tint(rgb(pick(r, [0xf08a4a, 0xe86a5a, 0xf2a040])), 0.7);
    ctx.fillStyle = css(c);
    ctx.beginPath();
    const rot = r() * TAU;
    for (let i = 0; i < 10; i++) {
      const a = rot + (i / 10) * TAU;
      const rad = (i % 2 ? 0.5 : 1.5) * k;
      ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.55);
    }
    ctx.closePath();
    ctx.fill();
  }
}

/** An outrigger canoe pulled up on the sand, its float behind it. */
function canoe(ctx: Ctx, s: Scene, x: number, base: number, len: number, depth: number) {
  const { u } = s;
  const wood = shadeOf(s, 0x8a5a3a, depth);
  const dark = shadeOf(s, 0x4a3a30, depth);
  ctx.strokeStyle = css(dark);
  ctx.lineWidth = 0.6 * u;
  ctx.beginPath();
  for (const f of [-0.18, 0.18]) {
    ctx.moveTo(x + f * len, base - 2 * u);
    ctx.lineTo(x + f * len + 1 * u, base - 4.6 * u);
  }
  ctx.stroke();
  ctx.fillStyle = css(shadeOf(s, 0xd8c8a8, depth));
  ctx.beginPath();
  ctx.ellipse(x + 1 * u, base - 4.4 * u, len * 0.32, 0.6 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(darken(shadeOf(s, 0xd8c4a0, depth), 0.3), 0.4);
  ctx.beginPath();
  ctx.ellipse(x, base + 0.3 * u, len * 0.5, 1 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = vgrad(ctx, base - 2.4 * u, base, lighten(wood, 0.1), darken(wood, 0.2));
  ctx.beginPath();
  ctx.moveTo(x - len / 2, base - 2.8 * u);
  ctx.quadraticCurveTo(x - len * 0.42, base, x - len * 0.28, base);
  ctx.lineTo(x + len * 0.28, base);
  ctx.quadraticCurveTo(x + len * 0.42, base, x + len / 2, base - 2.8 * u);
  ctx.lineTo(x + len * 0.44, base - 2 * u);
  ctx.lineTo(x - len * 0.44, base - 2 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(shadeOf(s, 0xe8b83a, depth));
  ctx.fillRect(x - len * 0.42, base - 1.9 * u, len * 0.84, 0.5 * u);
  ctx.strokeStyle = css(shadeOf(s, 0xc89a5a, depth));
  ctx.lineWidth = 0.5 * u;
  ctx.beginPath();
  ctx.moveTo(x - len * 0.1, base - 2 * u);
  ctx.lineTo(x + len * 0.3, base - 6 * u);
  ctx.stroke();
}

/** A small thatched hut on stilts whose window glows after dark. */
function hut(ctx: Ctx, s: Scene, lr: Rng, x: number, base: number, w: number, depth: number) {
  const { u, light: L } = s;
  const wall = shadeOf(s, 0xc8a46a, depth);
  const thatch = shadeOf(s, 0xb48c4c, depth);
  const post = css(shadeOf(s, 0x6a4a30, depth));
  ctx.fillStyle = post;
  for (const f of [-0.42, -0.14, 0.14, 0.42]) ctx.fillRect(x + f * w - 0.5 * u, base - 3.6 * u, 1 * u, 3.6 * u);
  const fl = base - 3.4 * u;
  const top = fl - w * 0.48;
  ctx.fillStyle = css(darken(wall, 0.25));
  ctx.fillRect(x - w / 2 - 1 * u, fl - 0.8 * u, w + 2 * u, 1.2 * u);
  ctx.fillStyle = css(wall);
  ctx.fillRect(x - w / 2, top, w, fl - top - 0.8 * u);
  ctx.fillStyle = css(darken(wall, 0.2), 0.6);
  for (let k = x - w / 2 + 1.4 * u; k < x + w / 2; k += 1.6 * u) ctx.fillRect(k, top, 0.3 * u, fl - top);
  const wx = x - w * 0.28;
  const wy = top + 2 * u;
  ctx.fillStyle = L.windows ? css(rgb(0xffd080)) : css(shadeOf(s, 0x3a3028, depth));
  ctx.fillRect(wx - 2 * u, wy, 4 * u, 3.4 * u);
  if (L.windows) lamp(s, wx, wy + 1.7 * u, lr, 0xffc870, 2.2, layerOf(ctx));
  ctx.fillStyle = css(shadeOf(s, 0x3a2a20, depth));
  ctx.fillRect(x + w * 0.12, top + 1.6 * u, 4 * u, fl - top - 2.4 * u);
  ctx.fillStyle = css(thatch);
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 4 * u, top + 2.4 * u);
  ctx.quadraticCurveTo(x - w * 0.2, top - w * 0.2, x, top - w * 0.5);
  ctx.quadraticCurveTo(x + w * 0.2, top - w * 0.2, x + w / 2 + 4 * u, top + 2.4 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(darken(thatch, 0.25), 0.7);
  ctx.lineWidth = 0.4 * u;
  ctx.beginPath();
  for (let k = -w / 2 - 3 * u; k < w / 2 + 4 * u; k += 1.4 * u) {
    ctx.moveTo(x + k, top + 2.6 * u);
    ctx.lineTo(x + k * 0.4, top - w * 0.2);
  }
  ctx.stroke();
  s.spots.push({ kind: "house", x, y: (top - w * 0.5 + base) / 2, w: w + 8 * u, h: base - top + w * 0.5, layer: layerOf(ctx) });
  s.perches.push({ x, y: top - w * 0.5, layer: layerOf(ctx) === "mid" ? "mid" : "near" });
}

/** A bamboo torch with a woven head; its flame burns after dark. */
function torch(ctx: Ctx, s: Scene, lr: Rng, x: number, base: number, h: number, depth: number) {
  const { u, light: L } = s;
  const cane = shadeOf(s, 0xb08a50, depth);
  ctx.fillStyle = css(cane);
  ctx.fillRect(x - 0.6 * u, base - h, 1.2 * u, h);
  ctx.fillStyle = css(darken(cane, 0.35));
  for (let y = base - h + 4 * u; y < base; y += 4.5 * u) ctx.fillRect(x - 0.6 * u, y, 1.2 * u, 0.4 * u);
  const top = base - h;
  ctx.fillStyle = css(shadeOf(s, 0x6a4a2a, depth));
  ctx.beginPath();
  ctx.moveTo(x - 1.8 * u, top - 3 * u);
  ctx.lineTo(x + 1.8 * u, top - 3 * u);
  ctx.lineTo(x + 0.9 * u, top + 0.4 * u);
  ctx.lineTo(x - 0.9 * u, top + 0.4 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(shadeOf(s, 0x3a2a18, depth), 0.7);
  ctx.lineWidth = 0.3 * u;
  ctx.beginPath();
  ctx.moveTo(x - 1.5 * u, top - 2 * u);
  ctx.lineTo(x + 1.5 * u, top - 1 * u);
  ctx.moveTo(x + 1.5 * u, top - 2 * u);
  ctx.lineTo(x - 1.5 * u, top - 1 * u);
  ctx.stroke();
  s.spots.push({ kind: "lamp", x, y: base - h / 2 - 2 * u, w: 7 * u, h: h + 6 * u });
  if (!L.lamps) return;
  lamp(s, x, top - 4 * u, lr, 0xffa040, 3.4, "near");
  const ph = lr() * TAU;
  s.anims.push({
    layer: "near",
    draw(c, t) {
      const f = 1 + 0.16 * Math.sin(t * 13 + ph) + 0.1 * Math.sin(t * 7.3 + ph * 2);
      const sway = Math.sin(t * 5 + ph) * 0.4 * u;
      for (const [col, k] of [[0xff7a2a, 1], [0xffd870, 0.55]] as const) {
        c.fillStyle = css(rgb(col), 0.92);
        c.beginPath();
        c.moveTo(x - 1.5 * u * k, top - 3 * u);
        c.quadraticCurveTo(x - 1.6 * u * k, top - 5 * u * k * f, x + sway, top - 3 * u - 6 * u * k * f);
        c.quadraticCurveTo(x + 1.6 * u * k, top - 5 * u * k * f, x + 1.5 * u * k, top - 3 * u);
        c.closePath();
        c.fill();
      }
    },
  });
}

const beach: PlaceDef = {
  kind: "beach",
  name: "Island beach",
  climate: "warm",
  paint({ sky, far, mid, near, front }: Paint, s: Scene) {
    const r = steady(s);
    const lr = seeded(Math.floor(r() * 1e9));
    const { W, H, horizon, groundTop, u, light: L } = s;
    const left = chance(r, 0.5);
    const side = left ? 1 : -1;
    if (chance(r, 0.6)) towerCloud(sky, s, lr);

    // Far: the open sea, the reef's line of surf, the lagoon, a far island and a jungle headland.
    const reefY = horizon + 9 * u;
    const shoreY = s.y(0.715);
    const sea = far.createLinearGradient(0, horizon, 0, shoreY);
    sea.addColorStop(0, css(mix(L.horizon, shadeOf(s, 0x2a6ab0, 0.3), 0.6)));
    sea.addColorStop((reefY - horizon) / (shoreY - horizon), css(shadeOf(s, 0x1a7ab8, 0.55)));
    sea.addColorStop(Math.min(0.99, (reefY - horizon + 2 * u) / (shoreY - horizon)), css(shadeOf(s, 0x28aec4, 0.6)));
    sea.addColorStop(1, css(shadeOf(s, 0x6adccc, 0.75)));
    far.fillStyle = sea;
    far.fillRect(-4, horizon, W + 8, H);
    far.fillStyle = css(shadeOf(s, 0x7ae6d6, 0.8));
    far.fillRect(-4, shoreY, W + 8, H);
    far.fillStyle = css(lighten(L.horizon, 0.3), 0.6);
    far.fillRect(-4, horizon, W + 8, 0.8);
    const c = s.celestial;
    if (s.wx.veil < 0.3) {
      const rows = 18;
      for (let i = 0; i < rows; i++) {
        const y = horizon + 2 + i * ((shoreY - horizon) / rows);
        const w = range(r, 3, 10) * (1 + i / 7) * u;
        far.fillStyle = css(L.glow, 0.45 * (1 - i / (rows + 6)));
        far.fillRect(c.x - w / 2 + range(r, -2, 2), y, w, 0.9);
      }
    }
    far.fillStyle = css(shadeOf(s, 0xffffff, 0.5), 0.75);
    for (let x = -4; x < W + 4; x += range(r, 4, 12) * u) far.fillRect(x, reefY + range(r, -0.4, 0.4) * u, range(r, 3, 9) * u, 0.6 * u);
    // The far island: two green humps with a white beach and a few palms against the sky.
    const ix = left ? W * range(r, 0.62, 0.8) : W * range(r, 0.2, 0.38);
    const iw = range(r, 34, 46) * u;
    const isle = new Path2D();
    isle.moveTo(ix - iw, horizon + 0.6);
    isle.quadraticCurveTo(ix - iw * 0.6, horizon - 4 * u, ix - iw * 0.3, horizon - 12 * u);
    isle.quadraticCurveTo(ix - iw * 0.12, horizon - 17 * u, ix + iw * 0.05, horizon - 10 * u);
    isle.quadraticCurveTo(ix + iw * 0.3, horizon - 8.5 * u, ix + iw * 0.55, horizon - 4 * u);
    isle.quadraticCurveTo(ix + iw * 0.8, horizon - 1 * u, ix + iw, horizon + 0.6);
    isle.closePath();
    far.fillStyle = vgrad(far, horizon - 17 * u, horizon, shadeOf(s, 0x4a8a6a, 0.16), shadeOf(s, 0x3a7458, 0.2));
    far.fill(isle);
    far.fillStyle = css(shadeOf(s, 0xf4ecd8, 0.25));
    far.fillRect(ix - iw * 0.7, horizon - 0.6 * u, iw * 1.4, 0.9 * u);
    for (let i = 0; i < 4; i++) {
      const px = ix + range(r, -0.65, 0.75) * iw;
      const pb = horizon - 1 * u;
      const ph = range(r, 4, 6.5) * u;
      far.strokeStyle = css(shadeOf(s, 0x3a5a48, 0.18));
      far.lineWidth = 0.5 * u;
      far.beginPath();
      far.moveTo(px, pb);
      far.quadraticCurveTo(px + 0.6 * u, pb - ph * 0.6, px + 1 * u, pb - ph);
      for (const a of [-2.6, -2, -1.2, -0.5, 0.1]) {
        far.moveTo(px + 1 * u, pb - ph);
        far.quadraticCurveTo(px + 1 * u + Math.cos(a) * 1.6 * u, pb - ph + Math.sin(a) * 1.6 * u - 0.6 * u, px + 1 * u + Math.cos(a) * 2.8 * u, pb - ph + Math.sin(a) * 2.2 * u + 1 * u);
      }
      far.stroke();
    }
    // The headland: jungle tumbling down to the water on the palm side.
    const hx0 = left ? -6 : W + 6;
    const hx1 = left ? W * 0.34 : W * 0.66;
    const head = new Path2D();
    head.moveTo(hx0, horizon - 30 * u);
    head.bezierCurveTo(hx0 + side * W * 0.1, horizon - 32 * u, hx0 + side * W * 0.18, horizon - 6 * u, hx1, horizon + 8 * u);
    head.lineTo(hx1, H);
    head.lineTo(hx0, H);
    head.closePath();
    far.fillStyle = vgrad(far, horizon - 30 * u, horizon + 8 * u, shadeOf(s, 0x3a8a4e, 0.34), shadeOf(s, 0x2e6e44, 0.42));
    far.fill(head);
    far.save();
    far.clip(head);
    for (let i = 0; i < 46; i++) {
      const t = r();
      const bx = hx0 + (hx1 - hx0) * t;
      const by = horizon - 30 * u + t * t * 36 * u + range(r, -2, 8) * u;
      circle(far, bx, by, range(r, 2.5, 5) * u, css(shadeOf(s, pick(r, [0x4a9a5a, 0x3e8a50, 0x5aa864]), 0.38)));
    }
    far.restore();
    for (let i = 0; i < 5; i++) {
      const bx = hx1 - side * range(r, 0, 14) * u;
      boulder(far, s, r, bx, horizon + range(r, 8, 12) * u, range(r, 5, 9) * u, range(r, 3, 5) * u, 0x6a6a6a, 0.4, false);
    }
    far.fillStyle = css(shadeOf(s, 0xffffff, 0.6), 0.7);
    far.beginPath();
    far.ellipse(hx1 - side * 6 * u, horizon + 12 * u, 12 * u, 0.9 * u, 0, 0, TAU);
    far.fill();
    for (let i = 0; i < 14; i++) {
      const gx = left ? range(r, hx1 + 4 * u, W) : range(r, 0, hx1 - 4 * u);
      s.glints.push({ x: gx, y: range(r, reefY + 2 * u, shoreY - 2 * u), w: range(r, 2, 5) * u, phase: r() * TAU });
    }
    s.water = { left: left ? hx1 + 4 * u : 0, right: left ? W : hx1 - 4 * u, top: horizon + 2, bottom: shoreY - 2 * u, layer: "far" };
    // Swells roll in across the lagoon, and the surf on the reef breathes.
    const foam = s.tint(rgb(0xffffff), 0.35);
    const swells = Array.from({ length: 12 }, () => ({ x: range(r, -0.1, 1) * W, len: range(r, 8, 20) * u, ph: r() }));
    const surf = Array.from({ length: 9 }, () => ({ x: r() * W, w: range(r, 5, 12) * u, ph: r() * TAU }));
    s.anims.push({
      layer: "far",
      draw(cx, t) {
        cx.lineWidth = 0.5 * u;
        for (const k of swells) {
          const q = (t * 0.05 + k.ph) % 1;
          const y = reefY + 2 * u + q * (shoreY - reefY - 3 * u);
          const len = k.len * (0.6 + q * 0.8);
          cx.strokeStyle = css(foam, Math.sin(Math.PI * q) * 0.45);
          cx.beginPath();
          cx.moveTo(k.x, y);
          cx.quadraticCurveTo(k.x + len / 2, y - 0.7 * u, k.x + len, y);
          cx.stroke();
        }
        for (const k of surf) {
          const a = Math.max(0, Math.sin(t * 1.1 + k.ph));
          if (a < 0.05) continue;
          cx.fillStyle = css(foam, a * 0.7);
          cx.beginPath();
          cx.ellipse(k.x, reefY - 0.2 * u, k.w * (0.6 + a * 0.4), 0.9 * u * a, 0, 0, TAU);
          cx.fill();
        }
      },
    });

    // Mid: the beach sloping down to the water's edge, a canoe, a hut and two palms.
    const sph = r() * TAU;
    const shore: Pt[] = [];
    for (let x = -8; x <= W + 8; x += 4) shore.push([x, shoreY + Math.sin(x * 0.014 + sph) * 1.6 * u]);
    mid.fillStyle = vgrad(mid, shoreY, groundTop, shadeOf(s, 0xd6c296, 0.62), shadeOf(s, 0xf2e4c2, 0.78));
    mid.fill(shape([...shore, [W + 8, H], [-8, H]]));
    mid.fillStyle = css(shadeOf(s, 0xbaa478, 0.64), 0.55);
    mid.fill(shape([...shore, ...[...shore].reverse().map(([x, y]): Pt => [x, y + 7.5 * u + Math.sin(x * 0.05) * 0.8 * u])]));
    for (let i = 0; i < 40; i++) circle(mid, r() * W, range(r, shoreY + 8 * u, groundTop), range(r, 0.3, 0.6) * u, css(shadeOf(s, pick(r, [0xc8b48a, 0xfff6e0]), 0.7), 0.7));
    const sheet = s.tint(rgb(0x9aeee0), 0.5);
    s.anims.push({
      layer: "mid",
      draw(cx, t) {
        const p = 0.5 + 0.5 * Math.sin(t * 0.5 + sph);
        const reach = (1.5 + p * 5.5) * u;
        const edgeY = (x: number, y: number) => y + reach + Math.sin(x * 0.06 + t * 0.9) * 0.8 * u;
        cx.fillStyle = css(sheet, 0.5);
        cx.beginPath();
        shore.forEach(([x, y], i) => (i ? cx.lineTo(x, y - 1) : cx.moveTo(x, y - 1)));
        for (let i = shore.length - 1; i >= 0; i--) cx.lineTo(shore[i][0], edgeY(shore[i][0], shore[i][1]));
        cx.fill();
        cx.strokeStyle = css(foam, 0.45 + 0.4 * p);
        cx.lineWidth = 0.9 * u;
        cx.beginPath();
        shore.forEach(([x, y], i) => (i ? cx.lineTo(x, edgeY(x, y)) : cx.moveTo(x, edgeY(x, y))));
        cx.stroke();
        cx.strokeStyle = css(foam, 0.3);
        cx.lineWidth = 0.6 * u;
        cx.beginPath();
        shore.forEach(([x, y], i) => {
          const yy = y - 2.5 * u - (1 - p) * 1.5 * u + Math.sin(x * 0.05 - t * 0.7) * 0.6 * u;
          return i ? cx.lineTo(x, yy) : cx.moveTo(x, yy);
        });
        cx.stroke();
      },
    });
    const palmsX = left ? [W * range(r, 0.06, 0.1), W * range(r, 0.15, 0.19)] : [W * range(r, 0.81, 0.85), W * range(r, 0.9, 0.94)];
    const hutX = left ? W * range(r, 0.26, 0.3) : W * range(r, 0.7, 0.74);
    hut(near, s, lr, hutX, groundTop - 0.5 * u, 18 * u, 0.78);
    for (const px of palmsX) {
      const top = palm(near, s, r, px, groundTop - range(r, 0, 1.5) * u, range(r, 40, 50) * u, side * range(r, 2, 9) * u, 0.74);
      s.perches.push({ x: top[0], y: top[1] - 1 * u, layer: "near" });
    }
    const boatX = left ? W * range(r, 0.62, 0.72) : W * range(r, 0.28, 0.38);
    canoe(near, s, boatX, groundTop + 0.5 * u, 30 * u, 0.84);
    s.spots.push({ kind: "boat", x: boatX, y: groundTop - 2 * u, w: 32 * u, h: 8 * u });

    // Near: white sand, footprints, shells, a sandcastle, a parasol, torches and the big palm.
    ground(near, s, 0xf6ead0, 0xe8d4aa);
    for (let i = 0; i < 70; i++) circle(near, r() * W, range(r, groundTop + 2, H), range(r, 0.3, 0.7) * u, css(shadeOf(s, pick(r, [0xd8c49a, 0xfffaf0, 0xc8b088]), 1), 0.6));
    const fy = range(r, s.bandTop, s.bandBottom);
    for (let x = -4 * u, k = 0; x < W + 4 * u; x += 4.2 * u, k++) {
      const y = fy + Math.sin(x * 0.02 + sph) * 5 * u + (k % 2 ? 1.4 : -1.4) * u;
      near.fillStyle = css(darken(shadeOf(s, 0xe8d4aa, 1), 0.18), 0.35);
      near.beginPath();
      near.ellipse(x, y, 1.1 * u, 0.6 * u, 0, 0, TAU);
      near.fill();
    }
    for (let i = 0, n = int(r, 12, 18); i < n; i++) {
      const y = range(r, groundTop + 3 * u, H - 2 * u);
      shell(near, s, r, r() * W, y, (1 + ((y - groundTop) / (H - groundTop)) * 0.7) * u);
    }
    const castleX = left ? W * range(r, 0.4, 0.5) : W * range(r, 0.5, 0.6);
    sandcastle(near, s, castleX, groundTop + 4 * u, 0.85 * u, 0.95);
    s.spots.push({ kind: "rock", x: castleX, y: groundTop - 1 * u, w: 18 * u, h: 13 * u });
    const umbX = left ? W * range(r, 0.78, 0.84) : W * range(r, 0.16, 0.22);
    const mat = parasol(near, s, umbX, groundTop + 3 * u, 26 * u, side * -0.16, 0.95, pick(r, [0xe8483a, 0x2a9ac8, 0xf2a83a]));
    s.spots.push({ kind: "bench", x: mat[0], y: mat[1], w: 18 * u, h: 6 * u });
    s.perches.push({ x: umbX + Math.sin(side * -0.16) * 26 * u, y: groundTop + 3 * u - Math.cos(0.16) * 26 * u - 26 * u * 0.26 - 1.2 * u, layer: "near" });
    const bigX = left ? W * range(r, 0.02, 0.05) : W * range(r, 0.95, 0.98);
    const crown = palm(near, s, r, bigX, groundTop + 3 * u, 76 * u, side * range(r, 16, 24) * u, 0.95);
    s.spots.push({ kind: "tree", x: crown[0], y: crown[1], w: 48 * u, h: 22 * u, color: shadeOf(s, 0x3c8c48, 0.95) });
    s.perches.push({ x: crown[0] + side * 8 * u, y: crown[1] + 2 * u, layer: "near" });
    torch(near, s, lr, bigX + side * 30 * u, groundTop + 3 * u, 18 * u, 0.95);
    torch(near, s, lr, umbX + side * 20 * u, groundTop + 3 * u, 16 * u, 0.95);

    // Front: fronds of a palm just out of view, and beach grass with morning glories.
    const fx = left ? W + 6 * u : -6 * u;
    const green = s.tint(rgb(0x2e7a3e), 0.5);
    for (const [a, len] of [[0.45, 50], [0.9, 42], [1.3, 36], [0.15, 30]] as const) {
      const ang = left ? Math.PI - a : a;
      frond(front, fx, -6 * u, ang, len * u, len * u * 0.35, 4.2 * u, darken(green, a * 0.12));
    }
    cornerTufts(front, s, r, 0x4a8a3a, [0xf0a0d0, 0xffffff, 0xc8a0f0], left ? "left" : "right");
    attachDiscovery(s, "beach", { x: castleX, y: s.bandBottom - 3 * u, altX: W * 0.5, altY: s.bandBottom - 3 * u });
    s.drift = "none";
    s.birds = !L.lamps;
    s.life = ["crabs", "gulls", "sails", "fish", "satellite"];
  },
};

// --- 6. Red canyon ------------------------------------------------------------------

const STRATA = [0xd8a070, 0xc0583a, 0xe6bc8c, 0xb0442e, 0xd47a4a, 0xc8603e, 0xeac49a, 0xa84a34];

/** Light from the side the sun or moon is on: +1 when it lies right of x. */
const lightSide = (s: Scene, x: number) => (s.celestial.x > x ? 1 : -1);

/** A flat-topped mesa: stepped cliffs over a talus skirt, banded with strata and shaded away from the light. */
function mesa(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, topW: number, h: number, skirt: number, depth: number) {
  const { u, light: L } = s;
  const hw = topW / 2;
  const top = base - h;
  const foot = base - h * 0.4;
  const steps = [0.25, 0.5, 0.75].map((f) => foot - (foot - top) * f + range(r, -1, 1) * u);
  const sideOf = (d: number): Pt[] => {
    const pts: Pt[] = [
      [x + d * (hw + skirt), base],
      [x + d * (hw + skirt * 0.5), base - (base - foot) * 0.5],
      [x + d * (hw + skirt * 0.12), foot + 1 * u],
    ];
    let w = hw + range(r, 1, 2.4) * u;
    pts.push([x + d * w, foot]);
    for (const y of steps) {
      pts.push([x + d * w, y]);
      w = Math.max(hw, w - range(r, 0.3, 1.2) * u);
      pts.push([x + d * w, y]);
    }
    pts.push([x + d * hw, top]);
    return pts;
  };
  const leftSide = sideOf(-1);
  const rightSide = sideOf(1).reverse();
  const crest: Pt[] = [];
  for (let i = 1; i < 6; i++) crest.push([x - hw + (topW * i) / 6, top - range(r, 0, 0.8) * u]);
  const body = shape([...leftSide, ...crest, ...rightSide]);
  ctx.save();
  ctx.clip(body);
  let i = int(r, 0, STRATA.length - 1);
  for (let y = top; y < base; i++) {
    const bh = h * range(r, 0.05, 0.12);
    ctx.fillStyle = css(shadeOf(s, STRATA[i % STRATA.length], depth));
    ctx.fillRect(x - hw - skirt - 2, y, topW + skirt * 2 + 4, bh + 0.5);
    y += bh;
  }
  ctx.fillStyle = vgrad(ctx, foot, base, mix(shadeOf(s, 0xb8664a, depth), shadeOf(s, 0xc8805a, depth), 0.3), shadeOf(s, 0xc8865a, depth));
  ctx.globalAlpha = 0.72;
  ctx.fillRect(x - hw - skirt - 2, foot, topW + skirt * 2 + 4, base - foot);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = css(darken(shadeOf(s, 0x8a3a2a, depth), 0.2), 0.22);
  ctx.lineWidth = Math.max(0.4, 0.4 * u);
  ctx.beginPath();
  for (let k = 0; k < topW / (2.4 * u); k++) {
    const sx = x - hw + r() * topW;
    const sy = top + range(r, 0, h * 0.2);
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + range(r, -0.5, 0.5) * u, sy + range(r, 0.15, 0.5) * (foot - top));
  }
  ctx.stroke();
  const d = lightSide(s, x);
  const shade = ctx.createLinearGradient(x - d * hw * 0.3, 0, x - d * (hw + skirt), 0);
  shade.addColorStop(0, "rgba(40,16,40,0)");
  shade.addColorStop(0.25, `rgba(40,16,40,${L.dark ? 0.12 : 0.3})`);
  shade.addColorStop(1, `rgba(40,16,40,${L.dark ? 0.16 : 0.36})`);
  ctx.fillStyle = shade;
  ctx.fillRect(x - hw - skirt - 2, top - 2, topW + skirt * 2 + 4, h + 4);
  ctx.restore();
  ctx.fillStyle = css(lighten(shadeOf(s, 0xe8c49a, depth), 0.1), 0.8);
  ctx.fillRect(x - hw, top - 0.3 * u, topW, Math.max(0.6, 0.6 * u));
}

/** A clump of prickly pear: flat round pads stacked on each other, a few in flower. */
function pricklyPear(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, k: number, depth: number) {
  const green = shadeOf(s, 0x6a9a58, depth);
  const pad = (px: number, py: number, a: number, size: number, n: number) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.fillStyle = css(darken(green, 0.15));
    ctx.beginPath();
    ctx.ellipse(0.3 * k, -size * 1.25 + 0.3 * k, size, size * 1.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(green);
    ctx.beginPath();
    ctx.ellipse(0, -size * 1.25, size * 0.95, size * 1.25, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(lighten(green, 0.35), 0.8);
    for (let i = 0; i < 4; i++) ctx.fillRect(range(r, -0.5, 0.5) * size, -size * range(r, 0.5, 2), 0.35 * k, 0.35 * k);
    if (n > 0) {
      const kids = int(r, 1, 2);
      for (let j = 0; j < kids; j++) pad(range(r, -0.6, 0.6) * size, -size * 2.3, range(r, -0.7, 0.7), size * range(r, 0.72, 0.9), n - 1);
    } else if (chance(r, 0.7)) {
      circle(ctx, 0, -size * 2.5, 0.9 * k, css(s.tint(rgb(pick(r, [0xf2d040, 0xf08aa8, 0xf6a040])), 0.5)));
      circle(ctx, 0, -size * 2.5, 0.35 * k, css(s.tint(rgb(0xfff4c0), 0.5)));
    }
    ctx.restore();
  };
  pad(x - 1.6 * k, base, -0.25, 2.4 * k, 2);
  pad(x + 1.8 * k, base, 0.3, 2.1 * k, 1);
}

/** A ring of stones and crossed logs; after dark a fire burns in it and sparks rise. */
function campfire(ctx: Ctx, s: Scene, lr: Rng, x: number, base: number) {
  const { u, light: L } = s;
  ctx.fillStyle = css(shadeOf(s, 0x3a2a22, 0.95), 0.35);
  ctx.beginPath();
  ctx.ellipse(x, base, 6.5 * u, 2 * u, 0, 0, TAU);
  ctx.fill();
  const log = shadeOf(s, 0x6a4430, 0.95);
  ctx.strokeStyle = css(log);
  ctx.lineWidth = 1.4 * u;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 3.6 * u, base + 0.2 * u);
  ctx.lineTo(x + 2.6 * u, base - 2.2 * u);
  ctx.moveTo(x + 3.6 * u, base + 0.2 * u);
  ctx.lineTo(x - 2.6 * u, base - 2.2 * u);
  ctx.stroke();
  ctx.lineCap = "butt";
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const sy = base + Math.sin(a) * 1.8 * u;
    if (Math.sin(a) < -0.2) continue;
    circle(ctx, x + Math.cos(a) * 6 * u, sy, 1.1 * u, css(shadeOf(s, i % 2 ? 0x8a8078 : 0x9a8e84, 0.95)));
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    if (Math.sin(a) >= -0.2) continue;
    circle(ctx, x + Math.cos(a) * 6 * u, base + Math.sin(a) * 1.8 * u, 1 * u, css(shadeOf(s, 0x8a8078, 0.92)));
  }
  s.spots.push({ kind: "lamp", x, y: base - 4 * u, w: 15 * u, h: 12 * u });
  if (!L.lamps) return;
  lamp(s, x, base - 4 * u, lr, 0xffa040, 6, "near");
  const ph = lr() * TAU;
  s.anims.push({
    layer: "near",
    draw(c, t) {
      for (const [col, k, a] of [[0xff6a20, 1, 0.9], [0xffb040, 0.7, 0.95], [0xfff0a0, 0.38, 1]] as const) {
        c.fillStyle = css(rgb(col), a);
        c.beginPath();
        c.moveTo(x - 3.2 * u * k, base - 1 * u);
        for (let j = 0; j <= 4; j++) {
          const fx = x + (j / 4 - 0.5) * 6.4 * u * k;
          const fh = (5 + 3 * Math.sin(j * 1.7 + t * 11 + ph) + 1.5 * Math.sin(t * 17 + j)) * u * k * (j === 0 || j === 4 ? 0.4 : 1);
          c.lineTo(fx + Math.sin(t * 6 + j) * 0.5 * u, base - 1 * u - fh);
          if (j < 4) c.lineTo(fx + 0.8 * u * k, base - 1 * u - fh * 0.45);
        }
        c.lineTo(x + 3.2 * u * k, base - 1 * u);
        c.closePath();
        c.fill();
      }
      for (let j = 0; j < 4; j++) {
        const p = (t * 0.45 + j / 4 + ph) % 1;
        c.fillStyle = css(rgb(0xffc060), 0.9 * (1 - p));
        c.fillRect(x + Math.sin(t * 2 + j * 2.1) * 3 * u * p, base - 6 * u - p * 22 * u, 0.6 * u, 0.6 * u);
      }
    },
  });
}

const canyon: PlaceDef = {
  kind: "canyon",
  name: "Red canyon",
  climate: "dry",
  paint({ sky, far, mid, near, front }: Paint, s: Scene) {
    const r = steady(s);
    const lr = seeded(Math.floor(r() * 1e9));
    const { W, H, horizon, groundTop, u, light: L } = s;
    milkyWay(sky, s, lr);
    const left = chance(r, 0.5);
    const side = left ? 1 : -1;

    // Far: a skyline of hazy mesas, two nearer buttes, and the plateau running out to them.
    const sky0: Pt[] = [[-6, H]];
    for (let x = -6; x < W + 6; ) {
      const w = range(r, 14, 46) * u;
      const y = horizon - (chance(r, 0.3) ? range(r, 1, 4) : range(r, 6, 16)) * u;
      sky0.push([x, y], [x + w - range(r, 1, 3) * u, y]);
      x += w;
    }
    sky0.push([W + 60 * u, horizon], [W + 60 * u, H]);
    far.fillStyle = vgrad(far, horizon - 16 * u, horizon, shadeOf(s, 0xc08a90, 0.06), shadeOf(s, 0xb48088, 0.08));
    far.fill(shape(sky0));
    for (let i = 0; i < 2; i++) {
      const bx = (left ? W * (0.45 + i * 0.3) : W * (0.25 + i * 0.3)) + range(r, -10, 10) * u;
      mesa(far, s, r, bx, horizon + 4 * u, range(r, 14, 26) * u, range(r, 22, 34) * u, range(r, 8, 12) * u, 0.24);
    }
    far.fillStyle = vgrad(far, horizon + 2 * u, groundTop, shadeOf(s, 0xc88a60, 0.3), shadeOf(s, 0xb87650, 0.45));
    far.fillRect(-4, horizon + 3 * u, W + 8, H);

    // Mid: the canyon's far wall in bands of rock, a great butte, and the river on the floor below.
    const wp = r() * TAU;
    const notch = W * range(r, 0.2, 0.8);
    const rimY = (x: number) => horizon + 5 * u + Math.sin(x * 0.02 + wp) * 1.4 * u + 5 * u * Math.exp(-(((x - notch) / (9 * u)) ** 2));
    const floorY = groundTop - 10 * u;
    const rim: Pt[] = [];
    for (let x = -6; x <= W + 6; x += 3) rim.push([x, rimY(x)]);
    const wall = shape([...rim, [W + 6, H], [-6, H]]);
    mid.save();
    mid.clip(wall);
    const bands: number[] = [];
    for (let d = 0; d < floorY - horizon; ) {
      bands.push(d);
      d += range(r, 1.2, 3.2) * u;
    }
    let bi = int(r, 0, STRATA.length - 1);
    for (const d of bands) {
      mid.fillStyle = css(shadeOf(s, STRATA[bi++ % STRATA.length], 0.58));
      mid.beginPath();
      rim.forEach(([x, y], i) => (i ? mid.lineTo(x, y + d) : mid.moveTo(x, y + d)));
      mid.lineTo(W + 6, H);
      mid.lineTo(-6, H);
      mid.closePath();
      mid.fill();
    }
    const ld = lightSide(s, W / 2);
    for (let x = range(r, 2, 10) * u; x < W; x += range(r, 9, 20) * u) {
      const gw = range(r, 3, 7) * u;
      const top = rimY(x) - 1;
      const bottom = floorY - range(r, 0, 5) * u;
      mid.fillStyle = `rgba(50,18,40,${L.dark ? 0.12 : 0.26})`;
      mid.beginPath();
      mid.moveTo(x - (ld * gw) / 2, top);
      mid.lineTo(x, top);
      mid.lineTo(x, bottom);
      mid.closePath();
      mid.fill();
      mid.fillStyle = `rgba(255,236,200,${L.dark ? 0.04 : 0.12})`;
      mid.beginPath();
      mid.moveTo(x + (ld * gw) / 2, top);
      mid.lineTo(x, top);
      mid.lineTo(x, bottom);
      mid.closePath();
      mid.fill();
    }
    mid.fillStyle = vgrad(mid, floorY - 6 * u, floorY + 1 * u, mix(shadeOf(s, 0xb8664a, 0.6), shadeOf(s, 0xc0704c, 0.6), 0.5), shadeOf(s, 0xc8865a, 0.62));
    mid.globalAlpha = 0.7;
    mid.fillRect(-6, floorY - 6 * u, W + 12, H);
    mid.globalAlpha = 1;
    mid.restore();
    mid.strokeStyle = css(lighten(shadeOf(s, 0xeac49a, 0.55), 0.12), 0.8);
    mid.lineWidth = 0.6 * u;
    mid.beginPath();
    rim.forEach(([x, y], i) => (i ? mid.lineTo(x, y) : mid.moveTo(x, y)));
    mid.stroke();
    const bx = left ? W * range(r, 0.14, 0.24) : W * range(r, 0.76, 0.86);
    const bH = range(r, 56, 64) * u;
    mesa(mid, s, r, bx, floorY + 3 * u, range(r, 30, 40) * u, bH, range(r, 16, 22) * u, 0.68);
    s.perches.push({ x: bx + range(r, -8, 8) * u, y: floorY + 3 * u - bH - 0.6 * u, layer: "mid" });
    const spire = bx + side * range(r, 34, 44) * u;
    mesa(mid, s, r, spire, floorY + 3 * u, range(r, 4, 6) * u, range(r, 26, 34) * u, range(r, 7, 10) * u, 0.66);
    // The canyon floor: sand and scrub along a winding river.
    const fp = r() * TAU;
    const riverY = (x: number) => floorY + 6 * u + Math.sin(x * 0.018 + fp) * 1.6 * u + Math.sin(x * 0.047 + fp * 2) * 0.6 * u;
    mid.fillStyle = vgrad(mid, floorY + 2 * u, groundTop, shadeOf(s, 0xc89a6a, 0.64), shadeOf(s, 0xb88a5c, 0.7));
    mid.beginPath();
    mid.moveTo(-6, floorY + 2.6 * u);
    for (let x = -6; x <= W + 6; x += 6) mid.lineTo(x, floorY + 2.6 * u + Math.sin(x * 0.09 + fp) * 0.5 * u);
    mid.lineTo(W + 6, H);
    mid.lineTo(-6, H);
    mid.closePath();
    mid.fill();
    const river: Pt[] = [];
    for (let x = -6; x <= W + 6; x += 3) river.push([x, riverY(x)]);
    const rw = (x: number) => (1.4 + 0.4 * Math.sin(x * 0.03 + fp)) * u;
    const water = shadeOf(s, 0x3e9a94, 0.66);
    mid.fillStyle = css(darken(shadeOf(s, 0xa07850, 0.66), 0.1));
    mid.fill(shape([...river.map(([x, y]): Pt => [x, y - rw(x) - 0.8 * u]), ...[...river].reverse().map(([x, y]): Pt => [x, y + rw(x) + 0.7 * u])]));
    mid.fillStyle = vgrad(mid, floorY + 3 * u, floorY + 9 * u, mix(L.horizon, water, 0.5), darken(water, 0.1));
    mid.fill(shape([...river.map(([x, y]): Pt => [x, y - rw(x)]), ...[...river].reverse().map(([x, y]): Pt => [x, y + rw(x)])]));
    const scrub = [0x5a7a48, 0x6a8a50, 0x4e6e40];
    for (let i = 0; i < 70; i++) {
      const x = r() * W;
      const up = chance(r, 0.5);
      const y = riverY(x) + (up ? -rw(x) - range(r, 0.6, 2.2) * u : rw(x) + range(r, 0.8, 2.8) * u);
      circle(mid, x, y, range(r, 0.6, 1.4) * u, css(shadeOf(s, pick(r, scrub), 0.68)));
    }
    for (let i = 0; i < 10; i++) {
      const x = r() * W;
      s.glints.push({ x, y: riverY(x) - 0.3 * u, w: range(r, 1.5, 3) * u, phase: r() * TAU, layer: "mid" });
    }
    s.water = { left: 0, right: W, top: floorY + 3 * u, bottom: floorY + 9 * u, layer: "mid" };
    const flow = Math.sign(s.wind) || 1;
    const sparkle = lighten(mix(L.horizon, water, 0.3), 0.45);
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        c.fillStyle = css(sparkle, 0.55);
        for (let k = 0; k < 9; k++) {
          const x = ((((k / 9) * (W + 20) + t * 5 * u * flow) % (W + 20)) + W + 20) % (W + 20) - 10;
          c.fillRect(x, riverY(x) - 0.2 * u, 2.2 * u, 0.4 * u);
        }
      },
    });

    // Near: the rim we stand on, slickrock and sand, cacti, a boulder, a sign and a campfire.
    ground(near, s, 0xd48c5a, 0xa8623e);
    near.fillStyle = css(darken(shadeOf(s, 0x8a4a30, 0.95), 0.1));
    near.beginPath();
    near.moveTo(-4, groundTop + 2.2 * u);
    for (let x = -4; x <= W + 4; x += 5) near.lineTo(x, groundTop + 1.4 * u + Math.sin(x * 0.13 + fp) * 0.7 * u);
    for (let x = W + 4; x >= -4; x -= 5) near.lineTo(x, groundTop - 0.2 * u + Math.sin(x * 0.07 + wp) * 0.5 * u);
    near.closePath();
    near.fill();
    for (let i = 0; i < 12; i++) {
      near.fillStyle = css(shadeOf(s, pick(r, [0xe0a070, 0xe8c090, 0xc87a50]), 1), 0.35);
      near.beginPath();
      near.ellipse(r() * W, range(r, groundTop + 5 * u, H), range(r, 8, 24) * u, range(r, 1.2, 2.6) * u, 0, 0, TAU);
      near.fill();
    }
    near.strokeStyle = css(darken(shadeOf(s, 0x8a4a30, 1), 0.2), 0.35);
    near.lineWidth = 0.5 * u;
    near.beginPath();
    for (let i = 0; i < 16; i++) {
      const x = r() * W;
      const y = range(r, groundTop + 4 * u, H);
      near.moveTo(x, y);
      near.quadraticCurveTo(x + range(r, 3, 6) * u, y + range(r, -1, 1) * u, x + range(r, 6, 14) * u, y + range(r, -1.5, 1.5) * u);
    }
    near.stroke();
    scatter(near, s, r, [0x8a5a40, 0xe8c49a, 0x6a4a3a, 0xc89a70], 40, 1);
    const sage = [0x8a9a78, 0x9aa888, 0x7a8a6a];
    for (let i = 0; i < 6; i++) {
      const x = r() * W;
      const y = chance(r, 0.6) ? groundTop + range(r, 2, 5) * u : range(r, s.bandBottom + 2 * u, H - 1 * u);
      for (let k = 0; k < 5; k++) circle(near, x + range(r, -3, 3) * u, y - range(r, 0, 2) * u, range(r, 1, 2) * u, css(shadeOf(s, pick(r, sage), 1)));
    }
    const cx = left ? W * range(r, 0.88, 0.94) : W * range(r, 0.06, 0.12);
    cactus(near, s, r, cx, groundTop + 3 * u, range(r, 30, 36) * u, 0.95);
    s.spots.push({ kind: "tree", x: cx, y: groundTop - 13 * u, w: 16 * u, h: 32 * u, color: shadeOf(s, 0x5a8a4e, 0.95) });
    s.perches.push({ x: cx, y: groundTop + 3 * u - 34 * u, layer: "near" });
    const ppx = left ? W * range(r, 0.36, 0.44) : W * range(r, 0.56, 0.64);
    pricklyPear(near, s, r, ppx, groundTop + 3 * u, 1.1 * u, 0.95);
    s.spots.push({ kind: "flowers", x: ppx, y: groundTop - 4 * u, w: 14 * u, h: 14 * u });
    const rx = left ? W * range(r, 0.7, 0.76) : W * range(r, 0.24, 0.3);
    boulder(near, s, r, rx, groundTop + 3.5 * u, 15 * u, 9 * u, 0xb8603e, 0.95, false);
    boulder(near, s, r, rx + side * 7 * u, groundTop + 4 * u, 8 * u, 5 * u, 0xa85a3a, 0.95, false);
    s.spots.push({ kind: "rock", x: rx + side * 2 * u, y: groundTop - 1 * u, w: 20 * u, h: 11 * u });
    s.perches.push({ x: rx, y: groundTop - 5.4 * u, layer: "near" });
    const sgx = left ? W * range(r, 0.56, 0.62) : W * range(r, 0.38, 0.44);
    near.fillStyle = css(shadeOf(s, 0x6a4a30, 0.95));
    near.fillRect(sgx - 0.7 * u, groundTop - 13 * u, 1.4 * u, 16 * u);
    near.fillStyle = css(shadeOf(s, 0xb48a5a, 0.95));
    near.beginPath();
    near.moveTo(sgx - 8 * u, groundTop - 12.6 * u);
    near.lineTo(sgx + 7 * u, groundTop - 12.6 * u);
    near.lineTo(sgx + 9 * u, groundTop - 10.4 * u);
    near.lineTo(sgx + 7 * u, groundTop - 8.2 * u);
    near.lineTo(sgx - 8 * u, groundTop - 8.2 * u);
    near.closePath();
    near.fill();
    near.fillStyle = css(shadeOf(s, 0x5a3420, 0.95), 0.75);
    near.fillRect(sgx - 6.4 * u, groundTop - 10.8 * u, 9 * u, 0.6 * u);
    circle(near, sgx + 4.6 * u, groundTop - 10.5 * u, 0.9 * u, css(shadeOf(s, 0xc8402e, 0.95)));
    s.spots.push({ kind: "sign", x: sgx, y: groundTop - 6 * u, w: 20 * u, h: 18 * u });
    s.perches.push({ x: sgx, y: groundTop - 13 * u, layer: "near" });
    const fx = left ? W * range(r, 0.14, 0.2) : W * range(r, 0.8, 0.86);
    campfire(near, s, lr, fx, groundTop + 4.5 * u);
    const logX = fx - side * 11 * u;
    const bark = shadeOf(s, 0x7a5236, 0.95);
    near.fillStyle = vgrad(near, groundTop + 0.5 * u, groundTop + 4.5 * u, lighten(bark, 0.12), darken(bark, 0.2));
    near.beginPath();
    near.roundRect(logX - 7 * u, groundTop + 0.6 * u, 14 * u, 3.8 * u, 1.9 * u);
    near.fill();
    near.fillStyle = css(shadeOf(s, 0xd8b088, 0.95));
    near.beginPath();
    near.ellipse(logX + side * 7 * u, groundTop + 2.5 * u, 1.2 * u, 1.9 * u, 0, 0, TAU);
    near.fill();
    s.spots.push({ kind: "bench", x: logX, y: groundTop + 2 * u, w: 16 * u, h: 6 * u });

    // Front: a gnarled juniper reaching in overhead, and a red rock with a barrel cactus in a corner.
    cornerBranch(front, s, r, left, 0x5a4434, s.tint(rgb(0x6a8a6a), 0.5), 12);
    const ex = left ? W + 4 * u : -4 * u;
    boulder(front, s, r, ex - side * 4 * u, H + 3 * u, 34 * u, 16 * u, 0xb05a3a, 1, false);
    const bcx = ex - side * 22 * u;
    const barrel = shadeOf(s, 0x5a8a4e, 1);
    front.fillStyle = vgrad(front, H - 9 * u, H, lighten(barrel, 0.1), darken(barrel, 0.15));
    front.beginPath();
    front.ellipse(bcx, H - 3.5 * u, 4 * u, 5.5 * u, 0, 0, TAU);
    front.fill();
    front.strokeStyle = css(darken(barrel, 0.3), 0.6);
    front.lineWidth = 0.4 * u;
    front.beginPath();
    for (const k of [0.25, 0.6]) {
      front.moveTo(bcx - k * 4 * u, H - 3.5 * u);
      front.ellipse(bcx, H - 3.5 * u, k * 4 * u, 5.5 * u, 0, Math.PI, TAU);
    }
    front.moveTo(bcx, H - 9 * u);
    front.lineTo(bcx, H);
    front.stroke();
    for (const k of [-1.4, 0, 1.4]) circle(front, bcx + k * u, H - 9 * u, 0.9 * u, css(s.tint(rgb(0xf06a8a), 0.5)));
    attachDiscovery(s, "canyon", { x: rx + side * 2 * u, y: s.bandBottom - 4 * u, altX: W * 0.5, altY: s.bandBottom - 4 * u });
    s.drift = "sand";
    s.birds = !L.lamps;
    s.life = ["tumbleweed", "crows", "bats", "satellite"];
  },
};

// @@END

export const PLACES_B: readonly PlaceDef[] = [ginkgo, observatory, station, onsen, beach, canyon];
