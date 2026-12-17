// Brushes every place painter shares: ridges, trees, houses, ground, scatter.
// A painter draws far things on `far`, middle things on `mid`, the walking
// ground on `near`, and a few things in front of the walkers on `front`.

import { type RGB, TAU, css, darken, lighten, mix, rgb } from "./color";
import { type Rng, chance, pick, range } from "./rng";
import type { LayerName, Scene } from "./world";

export type Ctx = CanvasRenderingContext2D;

/** The canvases a place paints into, back to front. `sky` is over the sky gradient and its sun or moon. */
export type Paint = { sky: Ctx; far: Ctx; mid: Ctx; near: Ctx; front: Ctx };

export type Puff = { x: number; y: number; r: number };

export function saveClipAbove(ctx: Ctx, s: Scene, bottom: number) {
  const path = new Path2D();
  path.rect(-s.W, -s.H, 3 * s.W, s.H + bottom);
  ctx.save();
  ctx.clip(path);
}

/** Which depth layer each painting context belongs to, so lamps and spots painted on it move with it. */
export const LAYER_OF = new WeakMap<Ctx, LayerName>();
export const layerOf = (ctx: Ctx): LayerName => LAYER_OF.get(ctx) ?? "near";

export function vgrad(ctx: Ctx, y0: number, y1: number, c0: RGB, c1: RGB) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, css(c0));
  g.addColorStop(1, css(c1));
  return g;
}

/** A color at a depth: 0 the farthest, 1 the nearest; far things sink into the horizon's haze and fog. */
export function shadeOf(s: Scene, c: number | RGB, depth: number): RGB {
  const base = typeof c === "number" ? rgb(c) : c;
  const fogFade = depth < 0.65 ? s.wx.fog * (1 - depth) * 0.28 : 0;
  return mix(s.tint(base), s.haze, Math.min(0.88, (1 - depth) * 0.62 + fogFade));
}

/** A rolling or peaky skyline as y values every 2 px from x = -4 to W + 4. */
export function ridge(r: Rng, W: number, base: number, amp: number, peaky: boolean): number[] {
  const f1 = range(r, 1.2, 2.2);
  const f2 = range(r, 3, 5);
  const f3 = range(r, 8, 12);
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  const p3 = r() * TAU;
  const ys: number[] = [];
  for (let x = -4; x <= W + 4; x += 2) {
    const t = x / W;
    const a = peaky ? 1 - Math.abs(((t * f1 + p1 / TAU) % 1) * 2 - 1) : 0.5 + 0.5 * Math.sin(t * f1 * TAU + p1);
    const b = 0.5 + 0.5 * Math.sin(t * f2 * TAU + p2);
    const c = 0.5 + 0.5 * Math.sin(t * f3 * TAU + p3);
    ys.push(base - amp * (0.62 * a + 0.28 * b + 0.1 * c));
  }
  return ys;
}

/** The y of a ridge from `ridge()` at x. */
export const ridgeAt = (ys: number[], x: number, fallback: number) => ys[Math.round((x + 4) / 2)] ?? fallback;

export function fillRidge(ctx: Ctx, ys: number[], bottom: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.moveTo(-4, bottom);
  ys.forEach((y, i) => ctx.lineTo(-4 + i * 2, y));
  ctx.lineTo(-4 + (ys.length - 1) * 2, bottom);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function circle(ctx: Ctx, x: number, y: number, rad: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, rad), 0, TAU);
  ctx.fill();
}

export function canopy(ctx: Ctx, r: Rng, x: number, y: number, w: number, h: number, base: RGB, count: number) {
  const blobs: Puff[] = [];
  for (let i = 0; i < count; i++) {
    blobs.push({ x: x + range(r, -w / 2, w / 2), y: y + range(r, -h / 2, h / 2), r: range(r, 0.22, 0.36) * Math.min(w, h * 1.6) });
  }
  for (const b of blobs) circle(ctx, b.x + b.r * 0.12, b.y + b.r * 0.22, b.r, css(darken(base, 0.22)));
  for (const b of blobs) circle(ctx, b.x, b.y, b.r * 0.92, css(base));
  for (const b of blobs) circle(ctx, b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.5, css(lighten(base, 0.22), 0.8));
}

export function trunk(ctx: Ctx, x: number, base: number, top: number, width: number, color: RGB, lean: number) {
  ctx.fillStyle = css(color);
  ctx.beginPath();
  ctx.moveTo(x - width / 2, base);
  ctx.quadraticCurveTo(x - width * 0.3 + lean * 0.5, (base + top) / 2, x - width * 0.18 + lean, top);
  ctx.lineTo(x + width * 0.18 + lean, top);
  ctx.quadraticCurveTo(x + width * 0.3 + lean * 0.5, (base + top) / 2, x + width / 2, base);
  ctx.closePath();
  ctx.fill();
}

/** The walking ground, from groundTop to the bottom, with a soft wavy top edge. */
export function ground(ctx: Ctx, s: Scene, top: number | RGB, bottom: number | RGB) {
  ctx.fillStyle = vgrad(ctx, s.groundTop, s.H, shadeOf(s, top, 0.95), shadeOf(s, bottom, 1));
  ctx.beginPath();
  ctx.moveTo(0, s.groundTop + 1);
  for (let x = 0; x <= s.W; x += 6) ctx.lineTo(x, s.groundTop + Math.sin(x * 0.05 + s.seed) * 0.8);
  ctx.lineTo(s.W, s.H);
  ctx.lineTo(0, s.H);
  ctx.closePath();
  ctx.fill();
  if (s.hour === "sunset" || s.hour === "golden") {
    const rim = ctx.createLinearGradient(0, s.groundTop - 1, 0, s.groundTop + 7 * s.u);
    rim.addColorStop(0, css([255, 198, 148], 0.22));
    rim.addColorStop(1, css([255, 198, 148], 0));
    ctx.fillStyle = rim;
    ctx.fill();
  }
  if (s.climate === "cold" || s.wx.precip === "snow") {
    const cool = ctx.createLinearGradient(0, s.groundTop - 1, 0, s.H);
    cool.addColorStop(0, css([118, 152, 214], 0));
    cool.addColorStop(1, css([108, 140, 206], 0.16));
    ctx.fillStyle = cool;
    ctx.fill();
  }
  if (s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm") {
    const sheen = ctx.createLinearGradient(0, s.groundTop - 1, 0, s.H);
    sheen.addColorStop(0, css(s.light.horizon, 0.16));
    sheen.addColorStop(1, css(s.light.horizon, 0.03));
    ctx.fillStyle = sheen;
    ctx.fill();
  }
}

/** Small flecks over the ground: flowers, pebbles, fallen leaves. */
export function scatter(ctx: Ctx, s: Scene, r: Rng, colors: number[], count: number, size: number) {
  for (let i = 0; i < count; i++) {
    const y = range(r, s.groundTop + 3, s.H - 1);
    const depth = (y - s.groundTop) / (s.H - s.groundTop);
    ctx.fillStyle = css(s.tint(rgb(pick(r, colors)), 0.8), 0.9);
    ctx.beginPath();
    ctx.ellipse(r() * s.W, y, size * (0.6 + depth * 0.6), size * 0.45 * (0.6 + depth * 0.6), r() * TAU, 0, TAU);
    ctx.fill();
  }
}

/** Grass blades over a strip of ground. */
export function blades(ctx: Ctx, s: Scene, r: Rng, color: number, count: number, top = s.groundTop + 2, bottom = s.H, tall = 1) {
  ctx.strokeStyle = css(shadeOf(s, color, 1), 0.7);
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = r() * s.W;
    const y = range(r, top, bottom);
    ctx.moveTo(x, y);
    ctx.lineTo(x + range(r, -1.5, 1.5), y - range(r, 2, 4) * tall);
  }
  ctx.stroke();
}

/** Tiny windows over a block, lit after dark. */
export function windowsOf(ctx: Ctx, s: Scene, r: Rng, x: number, y: number, w: number, h: number, step: number) {
  for (let wy = y + 3; wy < y + h - 2; wy += step) {
    for (let wx = x + 2; wx < x + w - 2; wx += step) {
      if (s.light.lamps) {
        if (chance(r, 0.38)) {
          ctx.fillStyle = css(rgb(chance(r, 0.8) ? 0xffd27a : 0xbfe6ff), range(r, 0.6, 0.95));
          ctx.fillRect(wx, wy, 1.4, 1.4);
          if (chance(r, 0.05)) s.lamps.push({ x: wx + 0.7, y: wy + 0.7, phase: r() * TAU, color: rgb(0xffd27a), size: 1.4, blink: false, on: true, layer: layerOf(ctx) });
        }
      } else if (chance(r, 0.25)) {
        ctx.fillStyle = css(rgb(0xe4f2ff), 0.28);
        ctx.fillRect(wx, wy, 1.4, 1.4);
      }
    }
  }
}

/** A small house with a pitched roof and one window; registers itself as a tappable house. */
export function house(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, w: number, h: number, wall: RGB, roof: RGB, depth: number, snow: boolean) {
  ctx.fillStyle = css(shadeOf(s, wall, depth));
  ctx.fillRect(x, base - h, w, h);
  ctx.fillStyle = css(shadeOf(s, roof, depth));
  ctx.beginPath();
  ctx.moveTo(x - 2, base - h + 0.5);
  ctx.lineTo(x + w / 2, base - h - w * 0.45);
  ctx.lineTo(x + w + 2, base - h + 0.5);
  ctx.closePath();
  ctx.fill();
  if (snow) {
    ctx.fillStyle = css(shadeOf(s, 0xf4f8ff, depth));
    ctx.beginPath();
    ctx.moveTo(x - 2.5, base - h + 0.5);
    ctx.lineTo(x + w / 2, base - h - w * 0.5);
    ctx.lineTo(x + w + 2.5, base - h + 0.5);
    ctx.lineTo(x + w + 1, base - h + 2);
    ctx.lineTo(x + w / 2, base - h - w * 0.32);
    ctx.lineTo(x - 1, base - h + 2);
    ctx.closePath();
    ctx.fill();
  }
  const wx = x + w * 0.3;
  const wy = base - h * 0.62;
  const ww = Math.max(1.6, w * 0.22);
  if (s.light.windows && chance(r, 0.85)) {
    const glow = ctx.createRadialGradient(wx + ww / 2, wy + ww / 2, 0, wx + ww / 2, wy + ww / 2, ww * 3);
    glow.addColorStop(0, css(rgb(0xffc870), 0.54));
    glow.addColorStop(1, css(rgb(0xffc870), 0));
    ctx.fillStyle = glow;
    ctx.fillRect(wx - ww * 3, wy - ww * 3, ww * 7, ww * 7);
    ctx.fillStyle = css(rgb(0xffd890));
    ctx.fillRect(wx, wy, ww, ww);
    s.lamps.push({ x: wx + ww / 2, y: wy + ww / 2, phase: r() * TAU, color: rgb(0xffd890), size: ww * 0.8, blink: false, on: true, layer: layerOf(ctx) });
    if (s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm") {
      const streak = ctx.createLinearGradient(0, base, 0, base + 9 * s.u);
      streak.addColorStop(0, css(rgb(0xffd484), 0.24));
      streak.addColorStop(1, css(rgb(0xffd484), 0));
      ctx.fillStyle = streak;
      ctx.fillRect(wx, base, ww, 9 * s.u);
    }
  } else {
    ctx.fillStyle = css(shadeOf(s, 0x3a4a66, depth));
    ctx.fillRect(wx, wy, ww, ww);
  }
  if (depth > 0.55) s.spots.push({ kind: "house", x: x + w / 2, y: base - h / 2, w: w + 4, h: h + w * 0.45, layer: layerOf(ctx) });
  if (chance(r, 0.5)) s.chimneys.push({ x: x + w * 0.75, y: base - h - w * 0.22, layer: layerOf(ctx) });
}

/** A soft cloud from overlapping puffs with a lit top and softer base. */
export function paintPuffs(ctx: Ctx, puffs: Puff[], baseY: number, lit: RGB, shade: RGB, top: number, bottom: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(-1000, -1000, 4000, baseY + 1000);
  ctx.clip();
  // Clip all interior shading to the puff silhouette so drawing onto an opaque sky never paints outside the cloud.
  ctx.beginPath();
  for (const p of puffs) {
    ctx.moveTo(p.x + p.r, p.y);
    ctx.arc(p.x, p.y, p.r, 0, TAU);
  }
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, css(lit));
  g.addColorStop(0.45, css(mix(lit, shade, 0.25)));
  g.addColorStop(1, css(shade));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  const cap = lighten(lit, 0.38);
  for (const p of puffs) {
    const cx = p.x - p.r * 0.2;
    const cy = p.y - p.r * 0.28;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, p.r * 0.88);
    glow.addColorStop(0, css(cap, 0.68));
    glow.addColorStop(0.58, css(cap, 0.36));
    glow.addColorStop(1, css(cap, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, p.r * 0.88, 0, TAU);
    ctx.fill();
  }
  const rimH = Math.max(3, (bottom - top) * 0.22);
  const topRim = ctx.createLinearGradient(0, top, 0, top + rimH);
  topRim.addColorStop(0, css(lighten(lit, 0.42), 0.34));
  topRim.addColorStop(1, css(lighten(lit, 0.42), 0));
  ctx.fillStyle = topRim;
  ctx.fillRect(-1000, top, 4000, rimH);
  const softH = Math.max(4, (bottom - top) * 0.24);
  const baseSoft = ctx.createLinearGradient(0, baseY - softH, 0, baseY);
  baseSoft.addColorStop(0, css(shade, 0));
  baseSoft.addColorStop(1, css(darken(shade, 0.12), 0.32));
  ctx.fillStyle = baseSoft;
  ctx.fillRect(-1000, baseY - softH, 4000, softH + 2);
  ctx.restore();
}

/** A lamp glow point that flickers, for a lantern, a lit window or a street lamp. */
export function lamp(s: Scene, x: number, y: number, r: Rng, color = 0xffcf70, size = 3, layer: LayerName = "near") {
  s.lamps.push({ x, y, phase: r() * TAU, color: rgb(color), size: size * s.u, blink: false, on: true, layer });
}

/** Overhanging leaves or blossoms reaching in from a top corner of the front layer. */
export function cornerBranch(ctx: Ctx, s: Scene, r: Rng, left: boolean, bark: number, leaf: RGB, count = 16) {
  const { W, u } = s;
  const x0 = left ? -4 : W + 4;
  const dir = left ? 1 : -1;
  const y0 = s.H * range(r, 0.02, 0.1);
  const len = W * range(r, 0.18, 0.28);
  ctx.strokeStyle = css(shadeOf(s, bark, 1));
  ctx.lineCap = "round";
  ctx.lineWidth = 2.2 * u;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(x0 + dir * len * 0.5, y0 + 6 * u, x0 + dir * len, y0 + range(r, 2, 10) * u);
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const t = r();
    const bx = x0 + dir * len * t;
    const by = y0 + 3 * u * Math.sin(t * Math.PI) + range(r, -5, 7) * u;
    circle(ctx, bx + 0.6 * u, by + 0.8 * u, range(r, 2.4, 4.2) * u, css(darken(leaf, 0.2)));
    circle(ctx, bx, by, range(r, 2, 3.8) * u, css(leaf));
    circle(ctx, bx - 0.8 * u, by - 0.8 * u, range(r, 0.8, 1.6) * u, css(lighten(leaf, 0.25), 0.8));
  }
}

/** Tufts of grass or flowers rising from a bottom corner of the front layer. */
export function cornerTufts(ctx: Ctx, s: Scene, r: Rng, color: number, flowers: number[], side: "left" | "right" | "both" = "both") {
  const { W, H, u } = s;
  const sides = side === "both" ? [0, 1] : side === "left" ? [0] : [1];
  for (const k of sides) {
    const cx = k ? W - range(r, 4, 16) * u : range(r, 4, 16) * u;
    const stroke = css(shadeOf(s, color, 1));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1 * u;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const x = cx + range(r, -12, 12) * u;
      const h = range(r, 9, 22) * u;
      ctx.moveTo(x, H + 2);
      ctx.quadraticCurveTo(x + range(r, -3, 3) * u, H - h * 0.6, x + range(r, -5, 5) * u, H - h);
    }
    ctx.stroke();
    for (let i = 0; i < flowers.length * 2; i++) {
      const x = cx + range(r, -10, 10) * u;
      const y = H - range(r, 8, 18) * u;
      circle(ctx, x, y, range(r, 1.4, 2.2) * u, css(s.tint(rgb(pick(r, flowers)), 0.5)));
    }
  }
}

/** A tall summer cloud standing behind the hills; places may paint one on their sky layer. */
export function towerCloud(ctx: Ctx, s: Scene, r: Rng) {
  const { W, horizon, light: L } = s;
  if (L.dark || s.wx.precip !== "none") return;
  const w = W * 0.55;
  const h = Math.min(horizon * 0.82, s.H0 * 0.5);
  const x = chance(r, 0.5) ? W * 0.05 : W * 0.42;
  const puffs: Puff[] = [];
  const levels = 6;
  for (let lv = 0; lv < levels; lv++) {
    const t = lv / (levels - 1);
    const n = Math.max(2, Math.round(6 - lv * 0.7));
    const spread = w * (0.48 - t * 0.28);
    for (let i = 0; i < n; i++) {
      puffs.push({
        x: x + w / 2 + (i / (n - 1) - 0.5) * 2 * spread + range(r, -4, 4),
        y: horizon - 6 - t * h * 0.78,
        r: (h * 0.16 + (1 - t) * h * 0.08) * range(r, 0.85, 1.15),
      });
    }
  }
  paintPuffs(ctx, puffs, horizon + 2, L.cloudLit, L.cloudShade, horizon - h, horizon);
}
