// Two more places, painted in depth layers like the first eight: a mushroom
// forest whose caps glow after dark, and a town square under a clock tower
// that tells the scene's hour.

import { type RGB, TAU, css, darken, lighten, mix, rgb } from "./color";
import { attachDiscovery } from "./discoveries";
import { type Ctx, type Paint, blades, canopy, circle, fillRidge, ground, lamp, ridge, ridgeAt, scatter, shadeOf, trunk, vgrad } from "./paint-kit";
import { type Rng, chance, int, pick, range } from "./rng";
import type { Hour, LayerName, PlaceDef, Scene } from "./world";

// --- shared brushes ---------------------------------------------------------------

/** A soft round glow painted once, so a glow drawn every frame is a single drawImage. */
function glowDisc(color: RGB): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, css(color, 0.85));
  grad.addColorStop(0.4, css(color, 0.34));
  grad.addColorStop(1, css(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** A glow that breathes slowly, drawn each frame on its layer. */
function pulse(s: Scene, layer: LayerName, x: number, y: number, rx: number, ry: number, color: RGB, k: number, phase: number, speed = 0.9) {
  const img = glowDisc(color);
  s.anims.push({
    layer,
    draw(c, t) {
      c.globalAlpha = Math.max(0, k * (0.34 + 0.16 * Math.sin(t * speed + phase)));
      c.drawImage(img, x - rx, y - ry, rx * 2, ry * 2);
      c.globalAlpha = 1;
    },
  });
}

/** A small fern: a curling stem with leaflets on both sides. */
function fern(ctx: Ctx, x: number, base: number, len: number, ang: number, color: string, w: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  const n = 7;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = ang + t * t * 0.9 * Math.sign(Math.cos(ang) || 1);
    const px = x + Math.cos(ang) * len * t + Math.cos(a) * len * 0.12 * t * t;
    const py = base + Math.sin(ang) * len * t + Math.sin(a) * len * 0.12 * t * t;
    pts.push([px, py]);
  }
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  ctx.lineWidth = w * 0.8;
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    const [px, py] = pts[i];
    const [qx, qy] = pts[i + 1];
    const dx = qx - px;
    const dy = qy - py;
    const d = Math.hypot(dx, dy) || 1;
    const leaf = len * 0.22 * (1 - i / (n + 1));
    for (const side of [-1, 1]) {
      ctx.moveTo(px, py);
      ctx.lineTo(px + (-dy / d) * leaf * side + (dx / d) * leaf * 0.5, py + (dx / d) * leaf * side + (dy / d) * leaf * 0.5);
    }
  }
  ctx.stroke();
}

// --- the mushroom forest -------------------------------------------------------------

type Cap = { cap: number; dot: number; gill: number; glow: number };

const CAPS: readonly Cap[] = [
  { cap: 0xd4543c, dot: 0xfff0dc, gill: 0xf0d8c0, glow: 0xffa88a },
  { cap: 0x8462c8, dot: 0xeadcff, gill: 0xdccbf0, glow: 0xc8a0ff },
  { cap: 0x2f94aa, dot: 0xd8fff4, gill: 0xcde8e4, glow: 0x8af0e0 },
  { cap: 0xdca04a, dot: 0xfff6dc, gill: 0xf2e0c0, glow: 0xffe08a },
];

type Shroom = { x: number; rim: number; cw: number; ch: number; sw: number };

/** How strongly the caps glow at this hour: not at all by day, softly at dusk, fully at night. */
const glowOf = (s: Scene) => (s.light.dark ? 1 : s.light.lamps ? 0.55 : 0);

/** A giant mushroom: a pale flaring stem with a skirt, gills under the rim, a dotted dome of a cap. */
function giantShroom(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, cw: number, cap: Cap, depth: number, lean: number, layer: LayerName): Shroom {
  const { u } = s;
  const gk = glowOf(s);
  const rim = base - h;
  const cx = x + lean;
  const ch = cw * range(r, 0.36, 0.46);
  const sw = cw * 0.17;
  const glow = s.tint(rgb(cap.glow), 0.12);
  // The stem, shaded on its far side.
  const pale = shadeOf(s, 0xeee4cc, depth);
  const g = ctx.createLinearGradient(x - sw, 0, x + sw, 0);
  g.addColorStop(0, css(darken(pale, 0.3)));
  g.addColorStop(0.45, css(pale));
  g.addColorStop(0.7, css(lighten(pale, 0.08)));
  g.addColorStop(1, css(darken(pale, 0.22)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - sw * 0.95, base + 1);
  ctx.quadraticCurveTo(x - sw * 0.42 + lean * 0.4, base - h * 0.45, cx - sw * 0.42, rim + ch * 0.05);
  ctx.lineTo(cx + sw * 0.42, rim + ch * 0.05);
  ctx.quadraticCurveTo(x + sw * 0.42 + lean * 0.4, base - h * 0.45, x + sw * 0.95, base + 1);
  ctx.closePath();
  ctx.fill();
  // Roots and moss around the foot.
  ctx.fillStyle = css(darken(pale, 0.2));
  ctx.beginPath();
  ctx.ellipse(x, base, sw * 1.15, Math.max(1, sw * 0.18), 0, 0, TAU);
  ctx.fill();
  const moss = shadeOf(s, 0x5a8a3e, depth);
  for (let i = 0; i < 7; i++) circle(ctx, x + range(r, -1.1, 1.1) * sw, base - range(r, 0, 0.25) * sw, range(r, 0.14, 0.3) * sw, css(i % 2 ? moss : lighten(moss, 0.12)));
  // The skirt high on the stem.
  const ky = rim + (base - rim) * 0.16;
  const kx = cx + (x - cx) * 0.16;
  ctx.fillStyle = css(lighten(pale, 0.06));
  ctx.beginPath();
  ctx.moveTo(kx - sw * 0.5, ky);
  ctx.quadraticCurveTo(kx, ky - sw * 0.16, kx + sw * 0.5, ky);
  ctx.lineTo(kx + sw * 0.68, ky + sw * 0.32);
  for (let i = 1; i <= 5; i++) ctx.quadraticCurveTo(kx + sw * (0.68 - (i - 0.5) * 0.272), ky + sw * 0.44, kx + sw * (0.68 - i * 0.272), ky + sw * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(darken(pale, 0.18), 0.6);
  ctx.fillRect(kx - sw * 0.5, ky - 0.2, sw, Math.max(0.5, sw * 0.06));
  // The gills under the rim, glowing after dark.
  const gill = mix(shadeOf(s, cap.gill, depth), glow, gk * 0.75);
  ctx.fillStyle = css(darken(gill, 0.12));
  ctx.beginPath();
  ctx.ellipse(cx, rim + ch * 0.05, cw * 0.47, ch * 0.17, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(darken(gill, 0.32), 0.55);
  ctx.lineWidth = Math.max(0.4, 0.4 * u);
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * (i / 14);
    ctx.moveTo(cx + Math.cos(a) * sw * 0.45, rim + ch * 0.05 + Math.sin(a) * ch * 0.05);
    ctx.lineTo(cx + Math.cos(a) * cw * 0.45, rim + ch * 0.05 + Math.sin(a) * ch * 0.15);
  }
  ctx.stroke();
  // The dome of the cap.
  const capC = shadeOf(s, cap.cap, depth);
  const dome = new Path2D();
  dome.moveTo(cx - cw / 2, rim + ch * 0.04);
  dome.bezierCurveTo(cx - cw * 0.52, rim - ch * 0.75, cx - cw * 0.28, rim - ch, cx, rim - ch);
  dome.bezierCurveTo(cx + cw * 0.28, rim - ch, cx + cw * 0.52, rim - ch * 0.75, cx + cw / 2, rim + ch * 0.04);
  dome.quadraticCurveTo(cx, rim + ch * 0.2, cx - cw / 2, rim + ch * 0.04);
  ctx.fillStyle = vgrad(ctx, rim - ch, rim + ch * 0.1, lighten(capC, 0.14), darken(capC, 0.24));
  ctx.fill(dome);
  ctx.save();
  ctx.clip(dome);
  ctx.fillStyle = css([255, 255, 255], 0.22 * (1 - s.light.amount));
  ctx.beginPath();
  ctx.ellipse(cx - cw * 0.17, rim - ch * 0.72, cw * 0.2, ch * 0.13, -0.25, 0, TAU);
  ctx.fill();
  const dotC = mix(shadeOf(s, cap.dot, depth), glow, gk);
  const dots: [number, number, number][] = [];
  const n = int(r, 6, 10);
  for (let i = 0; i < n; i++) {
    const fx = range(r, -0.42, 0.42);
    const top = rim - ch * Math.sqrt(Math.max(0, 1 - fx * fx * 4)) * 0.95;
    const py = range(r, top + ch * 0.12, rim - ch * 0.05);
    const rad = range(r, 0.035, 0.07) * cw;
    dots.push([cx + fx * cw, py, rad]);
    ctx.fillStyle = css(dotC);
    ctx.beginPath();
    ctx.ellipse(cx + fx * cw, py, rad * (1 - Math.abs(fx) * 0.9), rad * 0.72, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = css(darken(capC, 0.4), 0.6);
  ctx.lineWidth = Math.max(0.5, 0.6 * u);
  ctx.beginPath();
  ctx.moveTo(cx - cw / 2, rim + ch * 0.04);
  ctx.quadraticCurveTo(cx, rim + ch * 0.2, cx + cw / 2, rim + ch * 0.04);
  ctx.stroke();
  if (gk > 0) {
    for (const [dx, dy, rad] of dots) circle(ctx, dx, dy, rad * 2.2, css(glow, 0.16 * gk));
    pulse(s, layer, cx, rim + ch * 0.1, cw * 0.78, ch * 1.1, glow, gk, r() * TAU, range(r, 0.6, 1.1));
    if (layer === "near" || layer === "mid") s.lamps.push({ x: cx, y: rim + ch * 0.16, phase: r() * TAU, color: glow, size: 1.4 * u, blink: false, on: true, layer });
  }
  return { x: cx, rim, cw, ch, sw };
}

/** A tall, slender parasol mushroom far off, half lost in the haze. */
function parasol(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, cw: number, cap: Cap, depth: number) {
  const { u } = s;
  const gk = glowOf(s);
  const rim = base - h;
  const sw = Math.max(1.2 * u, cw * 0.08);
  const lean = range(r, -4, 4) * u;
  const stem = shadeOf(s, 0xd8d0bc, depth);
  ctx.fillStyle = css(stem);
  ctx.beginPath();
  ctx.moveTo(x - sw * 1.3, base);
  ctx.quadraticCurveTo(x - sw * 0.5 - lean, base - h * 0.5, x - sw * 0.5 + lean * 0.2, rim);
  ctx.lineTo(x + sw * 0.5 + lean * 0.2, rim);
  ctx.quadraticCurveTo(x + sw * 0.5 - lean, base - h * 0.5, x + sw * 1.3, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(lighten(stem, 0.08));
  ctx.beginPath();
  ctx.ellipse(x + lean * 0.15, rim + h * 0.14, sw * 1.2, sw * 0.4, 0, 0, TAU);
  ctx.fill();
  const ch = cw * range(r, 0.2, 0.28);
  ctx.fillStyle = css(shadeOf(s, cap.cap, depth));
  ctx.beginPath();
  ctx.moveTo(x - cw / 2, rim + ch * 0.1);
  ctx.quadraticCurveTo(x - cw * 0.3, rim - ch * 0.9, x, rim - ch);
  ctx.quadraticCurveTo(x + cw * 0.3, rim - ch * 0.9, x + cw / 2, rim + ch * 0.1);
  ctx.quadraticCurveTo(x, rim, x - cw / 2, rim + ch * 0.1);
  ctx.fill();
  circle(ctx, x, rim - ch * 0.95, ch * 0.22, css(shadeOf(s, darken(rgb(cap.cap), 0.2), depth)));
  if (gk > 0) {
    const glow = s.tint(rgb(cap.glow), 0.25);
    for (let i = 0; i < 4; i++) circle(ctx, x + range(r, -0.36, 0.36) * cw, rim - range(r, 0.15, 0.6) * ch, range(r, 0.5, 0.9) * u, css(glow, 0.7 * gk));
    const g = ctx.createRadialGradient(x, rim, 0, x, rim, cw * 0.6);
    g.addColorStop(0, css(glow, 0.28 * gk));
    g.addColorStop(1, css(glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - cw * 0.6, rim - cw * 0.6, cw * 1.2, cw * 1.2);
  }
}

/** A cluster of little mushrooms on the ground, a few of them glowing after dark. */
function littleShrooms(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, n: number, k: number, depth: number, glows: boolean) {
  const { u } = s;
  const gk = glowOf(s);
  const list: [number, number, number, Cap][] = [];
  for (let i = 0; i < n; i++) list.push([x + range(r, -6, 6) * u * k, base + range(r, -0.8, 0.8) * u * k, range(r, 0.6, 1.25), pick(r, CAPS)]);
  list.sort((a, b) => a[1] - b[1]);
  for (const [px, py, size, cap] of list) {
    const h = 5 * u * k * size;
    const cw = 4.2 * u * k * size;
    const lean = range(r, -0.8, 0.8) * u * k;
    ctx.strokeStyle = css(shadeOf(s, 0xeee2c8, depth));
    ctx.lineWidth = Math.max(0.6, 0.9 * u * k * size);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + lean * 0.2, py - h * 0.5, px + lean, py - h);
    ctx.stroke();
    const lit = glows && gk > 0;
    const glow = s.tint(rgb(cap.glow), 0.1);
    const capC = lit ? mix(shadeOf(s, cap.cap, depth), glow, 0.55 * gk) : shadeOf(s, cap.cap, depth);
    ctx.fillStyle = css(capC);
    ctx.beginPath();
    ctx.ellipse(px + lean, py - h, cw / 2, cw * 0.42, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    circle(ctx, px + lean - cw * 0.15, py - h - cw * 0.2, cw * 0.09, css(lighten(capC, 0.5), 0.8));
    if (lit) {
      const g = ctx.createRadialGradient(px + lean, py - h, 0, px + lean, py - h, cw * 1.6);
      g.addColorStop(0, css(glow, 0.42 * gk));
      g.addColorStop(1, css(glow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(px + lean - cw * 1.6, py - h - cw * 1.6, cw * 3.2, cw * 3.2);
    }
  }
}

/** A round tiny door at the foot of a stem, its round window lit when windows are. */
function tinyDoor(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, k: number, depth: number, layer: LayerName) {
  const { u, light: L } = s;
  const dw = 5 * u * k;
  const dh = 8 * u * k;
  const fr = 0.8 * u * k;
  const arch = (half: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(x - half, base);
    ctx.lineTo(x - half, base - h + half);
    ctx.arc(x, base - h + half, half, Math.PI, 0);
    ctx.lineTo(x + half, base);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = css(shadeOf(s, 0x5a3a26, depth));
  arch(dw / 2 + fr, dh + fr);
  ctx.fillStyle = css(shadeOf(s, 0xa8643a, depth));
  arch(dw / 2, dh);
  ctx.fillStyle = css(shadeOf(s, 0x6a3e24, depth), 0.7);
  ctx.fillRect(x - 0.25 * u * k, base - dh + 0.6 * u * k, 0.5 * u * k, dh - 0.6 * u * k);
  circle(ctx, x + dw * 0.28, base - dh * 0.42, 0.55 * u * k, css(shadeOf(s, 0xf2c84a, depth)));
  ctx.fillStyle = css(shadeOf(s, 0x9a968a, depth));
  ctx.beginPath();
  ctx.ellipse(x, base + 0.4 * u * k, dw * 0.85, 1 * u * k, 0, 0, TAU);
  ctx.fill();
  // The round window above.
  const wy = base - dh - 4.2 * u * k;
  const wr = 2.1 * u * k;
  circle(ctx, x, wy, wr + 0.7 * u * k, css(shadeOf(s, 0x5a3a26, depth)));
  const lit = L.windows;
  if (lit) {
    const g = ctx.createRadialGradient(x, wy, 0, x, wy, wr * 4);
    g.addColorStop(0, css(rgb(0xffc870), 0.5));
    g.addColorStop(1, css(rgb(0xffc870), 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - wr * 4, wy - wr * 4, wr * 8, wr * 8);
    s.lamps.push({ x, y: wy, phase: r() * TAU, color: rgb(0xffd890), size: wr * 0.9, blink: false, on: true, layer });
  }
  circle(ctx, x, wy, wr, css(lit ? rgb(0xffd890) : shadeOf(s, 0x3a4a5e, depth)));
  ctx.fillStyle = css(shadeOf(s, 0x5a3a26, depth));
  ctx.fillRect(x - wr, wy - 0.25 * u * k, wr * 2, 0.5 * u * k);
  ctx.fillRect(x - 0.25 * u * k, wy - wr, 0.5 * u * k, wr * 2);
  s.spots.push({ kind: "house", x, y: base - (dh + 6 * u * k) / 2, w: dw + 10 * u * k, h: dh + 9 * u * k, layer });
}

const mushroom: PlaceDef = {
  kind: "mushroom",
  name: "Mushroom forest",
  climate: "wet",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const gk = glowOf(s);
    const left = chance(r, 0.5);
    const side = (f: number) => (left ? W * f : W * (1 - f));
    // Far: a misty ridge and tall parasols standing in the haze.
    fillRidge(far, ridge(r, W, horizon + 2, 10 * u, false), H, css(shadeOf(s, 0x587a78, 0.18)));
    const farCount = int(r, 6, 8);
    for (let i = 0; i < farCount; i++) {
      const x = W * ((i + range(r, 0.15, 0.85)) / farCount);
      const depth = range(r, 0.1, 0.3);
      parasol(far, s, r, x, horizon + 4 * u, range(r, 26, 58) * u, range(r, 18, 34) * u, pick(r, CAPS), depth);
    }
    const bank = ridge(r, W, horizon + 6 * u, 6 * u, false);
    fillRidge(far, bank, H, css(shadeOf(s, 0x4e7062, 0.3)));
    far.fillStyle = vgrad(far, horizon - 14 * u, horizon + 8 * u, mix(s.haze, L.horizon, 0.5), s.haze);
    far.globalAlpha = 0.35;
    far.fillRect(-4, horizon - 14 * u, W + 8, 22 * u);
    far.globalAlpha = 1;
    // Mid: the forest floor rising behind, a pond in a clearing, a few giants.
    const floorY = horizon + (groundTop - horizon) * 0.42;
    const floor = ridge(r, W, floorY, 8 * u, false);
    fillRidge(mid, floor, H, vgrad(mid, floorY - 8 * u, groundTop, shadeOf(s, 0x5e8c4c, 0.5), shadeOf(s, 0x46703e, 0.62)));
    if (!L.dark && s.wx.precip === "none" && s.wx.veil < 0.3) {
      // Shafts of light slanting through the forest.
      const dir = s.celestial.x < W / 2 ? 1 : -1;
      for (let i = 0; i < 4; i++) {
        const x0 = W * range(r, 0.05, 0.95);
        const w = range(r, 6, 16) * u;
        const top = Math.min(0, s.y(0.1));
        const g = mid.createLinearGradient(0, top, 0, groundTop);
        g.addColorStop(0, css(L.glow, 0));
        g.addColorStop(0.5, css(L.glow, range(r, 0.07, 0.13)));
        g.addColorStop(1, css(L.glow, 0));
        mid.fillStyle = g;
        mid.beginPath();
        mid.moveTo(x0, top);
        mid.lineTo(x0 + w, top);
        mid.lineTo(x0 + w + dir * (groundTop - top) * 0.35, groundTop);
        mid.lineTo(x0 + dir * (groundTop - top) * 0.35, groundTop);
        mid.closePath();
        mid.fill();
      }
    }
    const pondX = side(range(r, 0.5, 0.56));
    const midXs = [side(range(r, 0.3, 0.36)), side(range(r, 0.84, 0.94))];
    // Moss mounds and a darker band of floor nearer the walkers, for depth.
    for (let x = -8; x < W + 8; x += range(r, 9, 16) * u) {
      const y = ridgeAt(floor, x, floorY) + range(r, 1, 5) * u;
      const moss = shadeOf(s, pick(r, [0x4e7c40, 0x5a8a46, 0x426c3a]), 0.56);
      circle(mid, x, y, range(r, 4, 8) * u, css(moss));
      circle(mid, x - 1.5 * u, y - 1.5 * u, range(r, 2, 3.5) * u, css(lighten(moss, 0.1), 0.8));
    }
    const lower = ridge(r, W, groundTop - 5 * u, 3 * u, false);
    fillRidge(mid, lower, H, css(shadeOf(s, 0x3e6436, 0.66)));
    const capPicks = [...CAPS].sort(() => r() - 0.5);
    midXs.forEach((x, i) => {
      const base = ridgeAt(floor, x, floorY) + 3 * u;
      const sh = giantShroom(mid, s, r, x, base, range(r, 38, 52) * u, range(r, 34, 46) * u, capPicks[i], 0.58, range(r, -3, 3) * u, "mid");
      s.perches.push({ x: sh.x + range(r, -0.15, 0.15) * sh.cw, y: sh.rim - sh.ch * 0.9, layer: "mid" });
      if (i === 0) tinyDoor(mid, s, r, x + sh.sw * 0.1, base - 1, 0.7, 0.6, "mid");
    });
    littleShrooms(mid, s, r, pondX - W * 0.2, ridgeAt(floor, pondX - W * 0.2, floorY) + 4 * u, 4, 0.6, 0.6, true);
    // The pond, with reeds at its ends.
    const py = floorY + (groundTop - floorY) * 0.52;
    const prx = W * 0.14;
    const pry = 5 * u;
    mid.fillStyle = css(shadeOf(s, 0x3e5e3a, 0.62));
    mid.beginPath();
    mid.ellipse(pondX, py + 0.8 * u, prx + 3 * u, pry + 2 * u, 0, 0, TAU);
    mid.fill();
    mid.fillStyle = vgrad(mid, py - pry, py + pry, mix(L.horizon, shadeOf(s, 0x4a8a90, 0.6), 0.45), shadeOf(s, 0x1e4a56, 0.7));
    mid.beginPath();
    mid.ellipse(pondX, py, prx, pry, 0, 0, TAU);
    mid.fill();
    mid.fillStyle = css(lighten(L.horizon, 0.3), 0.35);
    mid.fillRect(pondX - prx * 0.6, py - pry * 0.55, prx * 1.2, 0.6);
    for (let i = 0; i < 6; i++) s.glints.push({ x: pondX + range(r, -0.7, 0.7) * prx, y: py + range(r, -0.5, 0.6) * pry, w: range(r, 2, 4) * u, phase: r() * TAU, layer: "mid" });
    s.water = { left: pondX - prx * 0.85, right: pondX + prx * 0.85, top: py - pry * 0.7, bottom: py + pry * 0.8, layer: "mid" };
    const reed = css(shadeOf(s, 0x4e7a3a, 0.65));
    mid.strokeStyle = reed;
    mid.lineWidth = Math.max(0.5, 0.6 * u);
    mid.beginPath();
    for (const end of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const x = pondX + end * (prx - range(r, -2, 6) * u);
        const yb = py + range(r, -1, 3) * u;
        mid.moveTo(x, yb);
        mid.lineTo(x + range(r, -1.5, 1.5) * u, yb - range(r, 5, 10) * u);
      }
    }
    mid.stroke();
    // Near: mossy ground, a giant with a tiny door at one side, a fallen log at the other.
    ground(near, s, 0x6a9a4e, 0x3c6436);
    scatter(near, s, r, [0x86c05e, 0x4a7a3a, 0x9ad070, 0x3a6a34], 60, 1.6);
    scatter(near, s, r, [0xb8b0a0, 0x8a8478], 10, 1.2);
    for (let i = 0; i < 6; i++) {
      // Flat stepping stones across the moss.
      const x = W * (0.12 + i * 0.16) + range(r, -6, 6) * u;
      const y = range(r, s.bandTop, s.bandBottom);
      near.fillStyle = css(shadeOf(s, 0x8a8a80, 1), 0.85);
      near.beginPath();
      near.ellipse(x, y, range(r, 4, 6) * u, range(r, 1.4, 2) * u, 0, 0, TAU);
      near.fill();
      near.fillStyle = css(shadeOf(s, 0xb4b2a4, 1), 0.6);
      near.beginPath();
      near.ellipse(x - 0.6 * u, y - 0.5 * u, range(r, 2.5, 3.5) * u, 0.8 * u, 0, 0, TAU);
      near.fill();
    }
    blades(near, s, r, 0x3e7a3a, 70);
    const gx = side(range(r, 0.08, 0.13));
    const gBase = groundTop + 4 * u;
    const gCap = capPicks[2];
    const giant = giantShroom(near, s, r, gx, gBase, gBase - s.y(0.41), range(r, 74, 84) * u, gCap, 0.95, (left ? 4 : -4) * u, "near");
    s.spots.push({ kind: "tree", x: giant.x, y: giant.rim - giant.ch * 0.45, w: giant.cw, h: giant.ch * 1.2, color: lighten(s.tint(rgb(gCap.glow), 0.3), 0.1) });
    s.perches.push({ x: giant.x + (left ? 0.18 : -0.18) * giant.cw, y: giant.rim - giant.ch * 0.92, layer: "near" });
    const doorX = gx + (left ? 1 : -1) * giant.sw * 0.12;
    tinyDoor(near, s, r, doorX, gBase - 1 * u, 1, 0.95, "near");
    // A tiny lantern on a stick beside the door.
    const lx = doorX + (left ? 1 : -1) * giant.sw * 0.95;
    const ly = gBase - 11 * u;
    near.fillStyle = css(shadeOf(s, 0x5a3a26, 0.95));
    near.fillRect(lx - 0.4 * u, ly, 0.8 * u, gBase - ly);
    near.fillRect(lx - 0.4 * u, ly, 2.6 * u * (left ? 1 : -1), 0.7 * u);
    const lanX = lx + 2.2 * u * (left ? 1 : -1);
    near.fillRect(lanX - 1.4 * u, ly + 0.8 * u, 2.8 * u, 0.7 * u);
    near.fillStyle = css(L.lamps ? rgb(0xffe0a0) : shadeOf(s, 0xd8e0d0, 0.95));
    near.fillRect(lanX - 1.1 * u, ly + 1.5 * u, 2.2 * u, 2.6 * u);
    if (L.lamps) lamp(s, lanX, ly + 2.8 * u, r, 0xffd890, 2.4, "near");
    s.spots.push({ kind: "lamp", x: lanX, y: ly + 3 * u, w: 8 * u, h: 12 * u });
    littleShrooms(near, s, r, gx + (left ? -1 : 1) * giant.sw * 1.3, gBase + 1 * u, 5, 0.9, 0.95, true);
    // A mossy fallen log with shelf fungi.
    const logX = side(range(r, 0.78, 0.83));
    const logY = groundTop + 2 * u;
    const logW = 34 * u;
    const logH = 6.5 * u;
    near.fillStyle = vgrad(near, logY - logH, logY, shadeOf(s, 0x7a5a3e, 0.95), shadeOf(s, 0x4a3426, 0.95));
    near.beginPath();
    near.roundRect(logX - logW / 2, logY - logH, logW, logH, logH / 2);
    near.fill();
    near.fillStyle = css(shadeOf(s, 0xc8a878, 0.95));
    near.beginPath();
    near.ellipse(logX + (left ? 1 : -1) * logW / 2, logY - logH / 2, logH * 0.3, logH / 2, 0, 0, TAU);
    near.fill();
    near.strokeStyle = css(shadeOf(s, 0x8a6a48, 0.95));
    near.lineWidth = 0.4 * u;
    near.beginPath();
    near.ellipse(logX + (left ? 1 : -1) * logW / 2, logY - logH / 2, logH * 0.15, logH * 0.25, 0, 0, TAU);
    near.stroke();
    const mossTop = shadeOf(s, 0x6aa04a, 0.95);
    for (let i = 0; i < 9; i++) circle(near, logX - logW * 0.42 + (i / 8) * logW * 0.8, logY - logH + range(r, -0.2, 0.8) * u, range(r, 1.4, 2.4) * u, css(i % 3 ? mossTop : lighten(mossTop, 0.15)));
    for (let i = 0; i < 3; i++) {
      const fx = logX + range(r, -0.35, 0.3) * logW;
      const fy = logY - logH * range(r, 0.2, 0.55);
      const cap = pick(r, CAPS);
      const shelf = gk > 0 ? mix(shadeOf(s, cap.cap, 0.95), s.tint(rgb(cap.glow), 0.1), 0.5 * gk) : shadeOf(s, cap.cap, 0.95);
      near.fillStyle = css(shelf);
      near.beginPath();
      near.ellipse(fx, fy, 3 * u, 1.3 * u, 0, Math.PI, TAU);
      near.closePath();
      near.fill();
    }
    littleShrooms(near, s, r, logX + (left ? -1 : 1) * logW * 0.3, logY - logH + 0.6 * u, 3, 0.7, 0.95, true);
    s.spots.push({ kind: "rock", x: logX, y: logY - logH / 2, w: logW, h: logH + 6 * u });
    s.perches.push({ x: logX - logW * 0.2, y: logY - logH - 0.6 * u, layer: "near" });
    for (let i = 0; i < 4; i++) {
      const x = W * range(r, 0.2, 0.8);
      littleShrooms(near, s, r, x, groundTop + range(r, 1, 4) * u, int(r, 2, 3), 0.75, 0.95, chance(r, 0.6));
    }
    const fernC = css(shadeOf(s, 0x4e8a3e, 0.95));
    for (let i = 0; i < 5; i++) {
      const fx = W * range(r, 0, 1);
      fern(near, fx, groundTop + range(r, 1, 3) * u, range(r, 8, 12) * u, -Math.PI / 2 + range(r, -0.9, 0.9), fernC, 0.6 * u);
    }
    // Front: a cluster of mushrooms and ferns in each bottom corner.
    const frontFern = css(shadeOf(s, 0x2e5a2e, 1));
    for (const k of [0, 1]) {
      const big = (k === 0) === left ? 0.85 : 1.25;
      const cx = k ? W - range(r, 6, 14) * u : range(r, 6, 14) * u;
      for (let i = 0; i < 5; i++) fern(front, cx + range(r, -10, 10) * u, H + 2, range(r, 14, 22) * u * big, -Math.PI / 2 + (k ? -1 : 1) * range(r, 0.1, 0.8), frontFern, 1.1 * u);
      littleShrooms(front, s, r, cx + (k ? -4 : 4) * u, H - 1 * u, 4, 2 * big, 1, true);
    }
    s.drift = "spores";
    attachDiscovery(s, "mushroom", { x: doorX, y: s.bandBottom - 3 * u, layer: "near", altX: doorX + (left ? 30 : -30) * u, altY: s.bandBottom - 3 * u });
    s.birds = !L.lamps && s.wx.precip === "none";
    s.life = ["snail", "frogs", "moths", "owl", "bats"];
  },
};

// --- the clock tower square -----------------------------------------------------------

/** The time the tower's clock shows at each hour of the scene, in hours after midnight. */
const TOWER_TIME: Record<Hour, number> = {
  predawn: 4.5,
  dawn: 5.25,
  sunrise: 6.2,
  morning: 8.75,
  day: 12,
  afternoon: 15.5,
  golden: 17.4,
  sunset: 18.5,
  violet: 19,
  dusk: 19.55,
  bluehour: 20.1,
  evening: 21,
  moonrise: 22.25,
  night: 23.3,
  midnight: 0,
};

const FACADES = [0xf2e2c4, 0xf4c6a4, 0xcfe4d2, 0xc8d8ee, 0xf6e09a, 0xf0c4c8, 0xe4d4ee];
const ROOFS = [0x6a4038, 0x3a4a5e, 0x7a5040, 0x3e5a52];
const FLAGS = [0xe0503e, 0xf6c83a, 0x3e8ad0, 0x58b06a, 0xfff4e4, 0xf08aa8];

/** A window that glows when windows are lit; now and then it adds a lamp glow. */
function townWindow(ctx: Ctx, s: Scene, r: Rng, x: number, y: number, w: number, h: number, depth: number, layer: LayerName, lampChance: number) {
  const { u, light: L } = s;
  const lit = L.windows && chance(r, L.dark ? 0.62 : 0.4);
  ctx.fillStyle = css(shadeOf(s, 0x5a4a44, depth));
  ctx.fillRect(x - 0.5 * u, y - 0.5 * u, w + 1 * u, h + 1 * u);
  if (lit) {
    const warm = rgb(chance(r, 0.85) ? 0xffd27a : 0xffe8b8);
    ctx.fillStyle = vgrad(ctx, y, y + h, lighten(warm, 0.25), warm);
    ctx.fillRect(x, y, w, h);
    if (chance(r, lampChance)) s.lamps.push({ x: x + w / 2, y: y + h / 2, phase: r() * TAU, color: warm, size: w * 0.7, blink: false, on: true, layer });
  } else {
    ctx.fillStyle = vgrad(ctx, y, y + h, shadeOf(s, 0x8aa8c8, depth), shadeOf(s, 0x3a4a66, depth));
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = css([255, 255, 255], 0.22 * (1 - s.light.amount));
    ctx.fillRect(x + w * 0.15, y + h * 0.1, w * 0.2, h * 0.5);
  }
  ctx.fillStyle = css(shadeOf(s, 0x5a4a44, depth), 0.8);
  ctx.fillRect(x + w / 2 - 0.25 * u, y, 0.5 * u, h);
}

/** A row-house facing the square, with a roof of one of three kinds and rows of windows. */
function townhouse(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, w: number, h: number, depth: number) {
  const { u } = s;
  const wall = shadeOf(s, pick(r, FACADES), depth);
  const roof = shadeOf(s, pick(r, ROOFS), depth);
  const top = base - h;
  ctx.fillStyle = css(wall);
  ctx.fillRect(x, top, w, h + 2 * u);
  ctx.fillStyle = css(darken(wall, 0.18));
  ctx.fillRect(x, top, 0.8 * u, h + 2 * u);
  ctx.fillRect(x, base - 10 * u, w, 0.7 * u);
  const style = int(r, 0, 2);
  ctx.fillStyle = css(roof);
  if (style === 0) {
    // A pointed gable facing the square.
    ctx.beginPath();
    ctx.moveTo(x - 1 * u, top + 0.5 * u);
    ctx.lineTo(x + w / 2, top - w * 0.42);
    ctx.lineTo(x + w + 1 * u, top + 0.5 * u);
    ctx.closePath();
    ctx.fill();
    circle(ctx, x + w / 2, top - w * 0.18, 1.6 * u, css(shadeOf(s, 0x3a4a66, depth)));
    s.perches.push({ x: x + w / 2, y: top - w * 0.42, layer: "mid" });
  } else if (style === 1) {
    // A stepped gable.
    const steps = 3;
    ctx.beginPath();
    ctx.moveTo(x, top + 0.5 * u);
    for (let i = 0; i < steps; i++) {
      const sx = x + (w / 2) * (i / steps) + 1.5 * u;
      const sy = top - (i + 1) * 4.5 * u;
      ctx.lineTo(sx, top - i * 4.5 * u);
      ctx.lineTo(sx, sy);
    }
    for (let i = steps - 1; i >= 0; i--) {
      const sx = x + w - (w / 2) * (i / steps) - 1.5 * u;
      ctx.lineTo(sx, top - (i + 1) * 4.5 * u);
      ctx.lineTo(sx, top - i * 4.5 * u);
    }
    ctx.lineTo(x + w, top + 0.5 * u);
    ctx.closePath();
    ctx.fillStyle = css(darken(wall, 0.06));
    ctx.fill();
    ctx.fillStyle = css(roof);
    ctx.fillRect(x + w / 2 - 2.5 * u, top - steps * 4.5 * u - 1 * u, 5 * u, 1.2 * u);
    s.perches.push({ x: x + w / 2, y: top - steps * 4.5 * u - 1 * u, layer: "mid" });
  } else {
    // A sloped mansard with a dormer.
    ctx.beginPath();
    ctx.moveTo(x - 1 * u, top + 0.5 * u);
    ctx.lineTo(x + 2 * u, top - 8 * u);
    ctx.lineTo(x + w - 2 * u, top - 8 * u);
    ctx.lineTo(x + w + 1 * u, top + 0.5 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = css(darken(wall, 0.1));
    ctx.fillRect(x - 1 * u, top - 0.6 * u, w + 2 * u, 1.4 * u);
    townWindow(ctx, s, r, x + w / 2 - 1.6 * u, top - 6.5 * u, 3.2 * u, 4 * u, depth, "mid", 0);
    if (chance(r, 0.5)) s.perches.push({ x: x + w * 0.3, y: top - 8 * u, layer: "mid" });
  }
  // Rows of windows, some with flower boxes.
  const cols = Math.max(1, Math.floor(w / (8 * u)));
  const gap = w / cols;
  for (let y = top + 4 * u; y < base - 17 * u; y += 10 * u) {
    for (let i = 0; i < cols; i++) {
      const wx = x + gap * (i + 0.5) - 1.7 * u;
      townWindow(ctx, s, r, wx, y, 3.4 * u, 5.2 * u, depth, "mid", 0.06);
      if (chance(r, 0.3)) {
        ctx.fillStyle = css(shadeOf(s, 0x7a5a3a, depth));
        ctx.fillRect(wx - 0.6 * u, y + 5.4 * u, 4.6 * u, 1.2 * u);
        for (let k = 0; k < 4; k++) circle(ctx, wx - 0.2 * u + k * 1.3 * u, y + 5.2 * u, 0.75 * u, css(shadeOf(s, pick(r, [0xe0503e, 0xf08aa8, 0xffffff]), depth)));
      }
    }
  }
  // A door or a little shopfront on the ground floor.
  const dx = x + w * range(r, 0.3, 0.6);
  ctx.fillStyle = css(shadeOf(s, pick(r, [0x5a3a2e, 0x2e5a4a, 0x3a3a5e]), depth));
  ctx.beginPath();
  ctx.roundRect(dx - 2.2 * u, base - 8 * u, 4.4 * u, 8 * u, [2.2 * u, 2.2 * u, 0, 0]);
  ctx.fill();
  if (w > 18 * u) townWindow(ctx, s, r, dx + (dx - x > w / 2 ? -9 : 4) * u, base - 7.5 * u, 5 * u, 4.5 * u, depth, "mid", 0.25);
}

/** Bunting strung from (x0, y0) to (x1, y1), sagging between; its flags sway in the wind. */
function bunting(ctx: Ctx, s: Scene, r: Rng, x0: number, y0: number, x1: number, y1: number, sag: number, depth: number, layer: LayerName) {
  const { u } = s;
  const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag];
  ctx.strokeStyle = css(shadeOf(s, 0x4a4240, depth), 0.8);
  ctx.lineWidth = Math.max(0.4, 0.4 * u);
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const [px, py] = at(i / 24);
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.stroke();
  const n = Math.max(3, Math.floor(Math.abs(x1 - x0) / (5 * u)));
  const flags: { x: number; y: number; c: string; ph: number }[] = [];
  const start = int(r, 0, FLAGS.length - 1);
  for (let i = 1; i < n; i++) {
    const [px, py] = at(i / n);
    flags.push({ x: px, y: py, c: css(shadeOf(s, FLAGS[(start + i) % FLAGS.length], depth)), ph: r() * TAU });
  }
  const fw = 1.7 * u;
  const fh = 3.6 * u;
  const gust = Math.min(1, Math.abs(s.wind) / (8 * u));
  s.anims.push({
    layer,
    draw(c, t) {
      for (const f of flags) {
        const sw = Math.sin(t * (1.6 + gust * 3) + f.ph) * (0.6 + gust * 1.6) * u + s.wind * 0.08;
        c.fillStyle = f.c;
        c.beginPath();
        c.moveTo(f.x - fw, f.y);
        c.lineTo(f.x + fw, f.y);
        c.lineTo(f.x + sw, f.y + fh);
        c.closePath();
        c.fill();
      }
    },
  });
}

/** The tower's clock hands: the hour the scene shows, the minute hand creeping on, a red second hand sweeping. */
function clockHands(s: Scene, x: number, y: number, R: number, layer: LayerName) {
  const start = TOWER_TIME[s.hour];
  const ink = css(shadeOf(s, 0x26242e, 0.75));
  const red = css(s.tint(rgb(0xc8302a), 0.4));
  const hand = (c: Ctx, a: number, len: number, w: number, tail: number) => {
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x - Math.cos(a) * tail, y - Math.sin(a) * tail);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  };
  s.anims.push({
    layer,
    draw(c, t) {
      const now = start + t / 3600;
      c.lineCap = "round";
      c.strokeStyle = ink;
      hand(c, ((now % 12) / 12) * TAU - Math.PI / 2, R * 0.5, Math.max(0.8, R * 0.16), R * 0.1);
      hand(c, (now % 1) * TAU - Math.PI / 2, R * 0.78, Math.max(0.6, R * 0.1), R * 0.1);
      c.strokeStyle = red;
      hand(c, ((t % 60) / 60) * TAU - Math.PI / 2, R * 0.82, Math.max(0.35, R * 0.04), R * 0.2);
      c.fillStyle = ink;
      c.beginPath();
      c.arc(x, y, Math.max(0.5, R * 0.1), 0, TAU);
      c.fill();
    },
  });
}

/** A stone fountain: a wide basin, a pedestal and bowl, water arcing down; tapping it splashes. */
function fountain(ctx: Ctx, s: Scene, r: Rng, fx: number, fy: number) {
  const { u, light: L } = s;
  const brx = 19 * u;
  const bry = 3.6 * u;
  const stone = shadeOf(s, 0xd8d0c0, 0.95);
  const water = mix(L.horizon, shadeOf(s, 0x4a9ab0, 0.9), 0.5);
  ctx.fillStyle = css([20, 24, 40], 0.18);
  ctx.beginPath();
  ctx.ellipse(fx, fy + 3.6 * u, brx + 2 * u, bry + 1.4 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(darken(stone, 0.22));
  ctx.beginPath();
  ctx.ellipse(fx, fy + 3 * u, brx, bry, 0, 0, Math.PI);
  ctx.lineTo(fx - brx, fy);
  ctx.ellipse(fx, fy, brx, bry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(darken(stone, 0.32), 0.6);
  for (let i = 1; i < 6; i++) ctx.fillRect(fx - brx + (i / 6) * brx * 2, fy + 0.6 * u + Math.sin((i / 6) * Math.PI) * bry, 0.5 * u, 2.4 * u);
  ctx.fillStyle = css(stone);
  ctx.beginPath();
  ctx.ellipse(fx, fy, brx, bry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = vgrad(ctx, fy - bry, fy + bry, lighten(water, 0.15), darken(water, 0.2));
  ctx.beginPath();
  ctx.ellipse(fx, fy + 0.3 * u, brx - 1.8 * u, bry - 1.1 * u, 0, 0, TAU);
  ctx.fill();
  if (L.lamps) {
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, brx);
    g.addColorStop(0, css(rgb(0xc8f0ff), 0.5));
    g.addColorStop(1, css(rgb(0xc8f0ff), 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 0.3 * u, brx - 1.8 * u, bry - 1.1 * u, 0, 0, TAU);
    ctx.fill();
    s.lamps.push({ x: fx, y: fy - 6 * u, phase: r() * TAU, color: rgb(0xbfe8ff), size: 2.4 * u, blink: false, on: true, layer: "near" });
  }
  // Pedestal, upper bowl and finial.
  const bowlY = fy - 13 * u;
  ctx.fillStyle = vgrad(ctx, bowlY, fy, stone, darken(stone, 0.2));
  ctx.beginPath();
  ctx.moveTo(fx - 3 * u, fy);
  ctx.quadraticCurveTo(fx - 1.2 * u, fy - 6 * u, fx - 1.4 * u, bowlY);
  ctx.lineTo(fx + 1.4 * u, bowlY);
  ctx.quadraticCurveTo(fx + 1.2 * u, fy - 6 * u, fx + 3 * u, fy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(darken(stone, 0.12));
  ctx.beginPath();
  ctx.ellipse(fx, bowlY, 7.5 * u, 3 * u, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = css(stone);
  ctx.beginPath();
  ctx.ellipse(fx, bowlY, 7.5 * u, 1.6 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(lighten(water, 0.1));
  ctx.beginPath();
  ctx.ellipse(fx, bowlY + 0.2 * u, 6.2 * u, 1 * u, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(stone);
  ctx.fillRect(fx - 0.7 * u, bowlY - 4 * u, 1.4 * u, 4 * u);
  circle(ctx, fx, bowlY - 4.6 * u, 1.4 * u, css(stone));
  // Sheets of water falling from the bowl into the basin.
  const arcs: [number, number, number, number][] = [];
  for (const side of [-1, 1]) for (const k of [0.55, 0.8, 1]) arcs.push([fx + side * 7 * u * k, bowlY + 0.6 * u, fx + side * (10 + 4 * k) * u, fy - 0.4 * u + (1 - k) * 1.2 * u]);
  ctx.strokeStyle = css(lighten(water, 0.55), 0.45);
  ctx.lineWidth = 0.7 * u;
  for (const [ax, ay, bx, by] of arcs) {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(bx, ay, bx, by);
    ctx.stroke();
  }
  const drop = lighten(water, 0.7);
  s.anims.push({
    layer: "near",
    draw(c, t) {
      c.fillStyle = css(drop, 0.9);
      for (let i = 0; i < arcs.length; i++) {
        const [ax, ay, bx, by] = arcs[i];
        for (let k = 0; k < 3; k++) {
          const p = (t * 0.9 + k / 3 + i * 0.17) % 1;
          const q = 1 - p;
          const px = q * q * ax + 2 * q * p * bx + p * p * bx;
          const py = q * q * ay + 2 * q * p * ay + p * p * by;
          c.fillRect(px - 0.4 * u, py - 0.4 * u, 0.8 * u, 0.8 * u);
        }
      }
      // The little jet on top, rising and falling back into the bowl.
      for (let k = 0; k < 4; k++) {
        const p = (t * 1.3 + k / 4) % 1;
        const side = k % 2 ? 1 : -1;
        c.fillRect(fx + side * p * 3 * u - 0.35 * u, bowlY - 6 * u - Math.sin(p * Math.PI) * 4 * u + p * 5 * u, 0.7 * u, 0.7 * u);
      }
      // Rings where the water lands.
      c.strokeStyle = css(drop, 0.35);
      c.lineWidth = 0.4 * u;
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.6 + i * 0.5) % 1;
        for (const side of [-1, 1]) {
          c.beginPath();
          c.ellipse(fx + side * 13 * u, fy, (0.6 + k * 2.4) * u, (0.2 + k * 0.6) * u, 0, 0, TAU);
          c.globalAlpha = 1 - k;
          c.stroke();
        }
      }
      c.globalAlpha = 1;
    },
  });
  s.spots.push({ kind: "fountain", x: fx, y: fy - 7 * u, w: brx * 2, h: 22 * u });
}

const square: PlaceDef = {
  kind: "square",
  name: "Clock tower square",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const left = chance(r, 0.5);
    const side = (f: number) => (left ? W * f : W * (1 - f));
    // Far: hills and the roofs of the rest of the town, with a dome among them.
    const hills = ridge(r, W, horizon - 4 * u, 12 * u, false);
    fillRidge(far, hills, H, css(shadeOf(s, 0x7c9cb0, 0.12)));
    s.opaqueFloor.far = Math.max(...hills);
    const farRoof = shadeOf(s, 0x8a8aa8, 0.22);
    const domeX = W * range(r, 0.15, 0.85);
    far.fillStyle = css(farRoof);
    far.beginPath();
    far.arc(domeX, horizon - 14 * u, 9 * u, Math.PI, TAU);
    far.fill();
    far.fillRect(domeX - 9 * u, horizon - 14 * u, 18 * u, 20 * u);
    far.fillRect(domeX - 0.5 * u, horizon - 28 * u, 1 * u, 6 * u);
    for (let x = -6; x < W + 6; ) {
      const w = range(r, 8, 15) * u;
      const h = range(r, 6, 16) * u;
      const top = horizon + 4 * u - h;
      far.fillStyle = css(farRoof);
      far.fillRect(x, top, w, h + 20 * u);
      far.beginPath();
      far.moveTo(x - 0.5, top + 0.5);
      far.lineTo(x + w / 2, top - w * 0.4);
      far.lineTo(x + w + 0.5, top + 0.5);
      far.closePath();
      far.fill();
      if (L.windows) {
        for (let k = 0; k < 2; k++) {
          if (chance(r, 0.5)) {
            far.fillStyle = css(rgb(0xffd27a), range(r, 0.5, 0.85));
            far.fillRect(x + range(r, 1.5, w - 3), top + range(r, 2, h), 1.2, 1.2);
          }
        }
      }
      x += w;
    }
    // Mid: the row of houses around the square, the clock tower among them.
    const tw = 26 * u;
    const tx = W * range(r, 0.44, 0.56);
    const rowBase = groundTop + 2 * u;
    const houseRow = (x0: number, x1: number) => {
      for (let x = x0; x < x1 - 0.5; ) {
        let w = range(r, 22, 32) * u;
        if (x1 - x - w < 12 * u) w = x1 - x;
        townhouse(mid, s, r, x, rowBase, w, range(r, 36, 52) * u, 0.6);
        x += w;
      }
    };
    houseRow(-6, tx - tw / 2);
    houseRow(tx + tw / 2, W + 6);
    // The tower: sandstone with corner stones, a clock, a belfry and a green copper spire.
    const sand = shadeOf(s, 0xe0cca4, 0.66);
    const tTop = s.y(0.3);
    mid.fillStyle = vgrad(mid, tTop, rowBase, lighten(sand, 0.05), darken(sand, 0.08));
    mid.fillRect(tx - tw / 2, tTop, tw, rowBase - tTop + 2 * u);
    mid.fillStyle = css(darken(sand, 0.14));
    for (let y = tTop + 2 * u, i = 0; y < rowBase; y += 3 * u, i++) {
      mid.fillRect(tx - tw / 2, y, (i % 2 ? 3 : 4.5) * u, 2.2 * u);
      mid.fillRect(tx + tw / 2 - (i % 2 ? 4.5 : 3) * u, y, (i % 2 ? 4.5 : 3) * u, 2.2 * u);
    }
    mid.fillStyle = css(darken(sand, 0.2));
    for (const fy of [s.y(0.5), s.y(0.6)]) mid.fillRect(tx - tw / 2 - 1 * u, fy, tw + 2 * u, 1.2 * u);
    // A tall door and a slit window.
    mid.fillStyle = css(shadeOf(s, 0x4a3226, 0.66));
    mid.beginPath();
    mid.roundRect(tx - 4.5 * u, rowBase - 14 * u, 9 * u, 14 * u, [4.5 * u, 4.5 * u, 0, 0]);
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0x6a4a34, 0.66));
    mid.fillRect(tx - 0.3 * u, rowBase - 13 * u, 0.6 * u, 13 * u);
    townWindow(mid, s, r, tx - 1.6 * u, s.y(0.53), 3.2 * u, 6 * u, 0.66, "mid", 1);
    // The clock face.
    const cy = s.y(0.4);
    const R = 8.6 * u;
    mid.fillStyle = css(darken(sand, 0.22));
    mid.fillRect(tx - tw / 2 - 1.5 * u, cy - R - 3.5 * u, tw + 3 * u, 1.6 * u);
    circle(mid, tx, cy, R + 1.6 * u, css(shadeOf(s, 0x2e3a44, 0.7)));
    const face = L.lamps ? rgb(0xfff2c8) : shadeOf(s, 0xfaf4e4, 0.72);
    if (L.lamps) {
      const g = mid.createRadialGradient(tx, cy, R * 0.5, tx, cy, R * 3);
      g.addColorStop(0, css(rgb(0xffe8a8), 0.4));
      g.addColorStop(1, css(rgb(0xffe8a8), 0));
      mid.fillStyle = g;
      mid.fillRect(tx - R * 3, cy - R * 3, R * 6, R * 6);
      s.lamps.push({ x: tx, y: cy, phase: r() * TAU, color: rgb(0xffeab0), size: R * 0.5, blink: false, on: true, layer: "mid" });
    }
    circle(mid, tx, cy, R, css(face));
    mid.fillStyle = css(shadeOf(s, 0x2e3a44, 0.72));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const len = i % 3 ? 1 * u : 1.8 * u;
      mid.save();
      mid.translate(tx + Math.cos(a) * (R - len / 2 - 0.5 * u), cy + Math.sin(a) * (R - len / 2 - 0.5 * u));
      mid.rotate(a);
      mid.fillRect(-len / 2, -0.3 * u, len, 0.6 * u);
      mid.restore();
    }
    clockHands(s, tx, cy, R, "mid");
    s.perches.push({ x: tx - tw / 2 + 1 * u, y: cy - R - 3.5 * u, layer: "mid" }, { x: tx + tw / 2 - 1 * u, y: cy - R - 3.5 * u, layer: "mid" });
    // The belfry with its bell, then the spire.
    const bTop = s.y(0.22);
    mid.fillStyle = css(sand);
    mid.fillRect(tx - tw / 2 + 1 * u, bTop, tw - 2 * u, tTop - bTop + 1);
    const archW = tw - 10 * u;
    mid.fillStyle = css(shadeOf(s, 0x2a2430, 0.7));
    mid.beginPath();
    mid.roundRect(tx - archW / 2, bTop + 3 * u, archW, tTop - bTop - 4 * u, [archW / 2, archW / 2, 0, 0]);
    mid.fill();
    const bellY = bTop + 3 * u + archW / 2 + 1 * u;
    mid.fillStyle = css(shadeOf(s, 0xd8a83a, 0.72));
    mid.beginPath();
    mid.moveTo(tx - 4 * u, bellY + 5 * u);
    mid.quadraticCurveTo(tx - 3.4 * u, bellY - 2 * u, tx, bellY - 2.4 * u);
    mid.quadraticCurveTo(tx + 3.4 * u, bellY - 2 * u, tx + 4 * u, bellY + 5 * u);
    mid.closePath();
    mid.fill();
    circle(mid, tx, bellY + 5.4 * u, 0.9 * u, css(shadeOf(s, 0xa8782a, 0.72)));
    s.spots.push({ kind: "bell", x: tx, y: bellY + 1.5 * u, w: 12 * u, h: 12 * u, layer: "mid" });
    mid.fillStyle = css(darken(sand, 0.22));
    mid.fillRect(tx - tw / 2 - 1.5 * u, bTop - 1.2 * u, tw + 3 * u, 1.8 * u);
    const copper = shadeOf(s, 0x4e9a86, 0.68);
    const spireTop = s.y(0.07);
    mid.fillStyle = vgrad(mid, spireTop, bTop, lighten(copper, 0.12), darken(copper, 0.15));
    mid.beginPath();
    mid.moveTo(tx - tw / 2 - 1 * u, bTop - 1 * u);
    mid.quadraticCurveTo(tx - tw * 0.18, bTop - (bTop - spireTop) * 0.4, tx, spireTop);
    mid.quadraticCurveTo(tx + tw * 0.18, bTop - (bTop - spireTop) * 0.4, tx + tw / 2 + 1 * u, bTop - 1 * u);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(darken(copper, 0.3), 0.5);
    mid.beginPath();
    mid.moveTo(tx, spireTop);
    mid.quadraticCurveTo(tx + tw * 0.18, bTop - (bTop - spireTop) * 0.4, tx + tw / 2 + 1 * u, bTop - 1 * u);
    mid.lineTo(tx + 2 * u, bTop - 1 * u);
    mid.closePath();
    mid.fill();
    // A weathervane arrow on the tip.
    mid.fillStyle = css(shadeOf(s, 0x2e3a44, 0.7));
    mid.fillRect(tx - 0.3 * u, spireTop - 6 * u, 0.6 * u, 6 * u);
    mid.fillRect(tx - 4 * u, spireTop - 4.6 * u, 8 * u, 0.6 * u);
    mid.beginPath();
    mid.moveTo(tx + 4.6 * u, spireTop - 4.3 * u);
    mid.lineTo(tx + 3 * u, spireTop - 5.5 * u);
    mid.lineTo(tx + 3 * u, spireTop - 3.1 * u);
    mid.closePath();
    mid.fill();
    s.perches.push({ x: tx, y: spireTop - 6 * u, layer: "mid" });
    // Two clipped linden trees in front of the houses.
    for (const f of [0.24, 0.8]) {
      const x = side(f) + range(r, -6, 6) * u;
      if (Math.abs(x - tx) < tw) continue;
      trunk(mid, x, rowBase, rowBase - 16 * u, 2.4 * u, shadeOf(s, 0x5a4232, 0.62), 0);
      const leaf = shadeOf(s, 0x5a9a4a, 0.62);
      canopy(mid, r, x, rowBase - 22 * u, 18 * u, 13 * u, leaf, 9);
      mid.fillStyle = css(shadeOf(s, 0x9a8a78, 0.62));
      mid.fillRect(x - 4 * u, rowBase - 3 * u, 8 * u, 3 * u);
      s.spots.push({ kind: "tree", x, y: rowBase - 22 * u, w: 20 * u, h: 16 * u, color: leaf, layer: "mid" });
    }
    // Bunting from the tower out to both edges of the square.
    const by = s.y(0.47);
    bunting(mid, s, r, tx - tw / 2 - 1 * u, by, -8, by - 6 * u, 7 * u, 0.62, "mid");
    bunting(mid, s, r, tx + tw / 2 + 1 * u, by, W + 8, by - 6 * u, 7 * u, 0.62, "mid");
    // Near: the cobbled square.
    ground(near, s, 0xb8aa98, 0x8e8070);
    const seam = css(darken(shadeOf(s, 0x8e8070, 1), 0.3), 0.32);
    const lit = css(lighten(shadeOf(s, 0xc8baa8, 1), 0.1), 0.35);
    for (let row = 0, y = groundTop + 2 * u; y < H + 4; row++) {
      const depth = (y - groundTop) / Math.max(1, H - groundTop);
      const cw = (3.6 + depth * 3.4) * u;
      const chh = (1.6 + depth * 1.6) * u;
      for (let x = -cw + (row % 2) * cw * 0.5; x < W + cw; x += cw) {
        near.fillStyle = seam;
        near.beginPath();
        near.ellipse(x, y + 0.3 * u, cw * 0.48, chh * 0.5, 0, 0, Math.PI);
        near.fill();
        near.fillStyle = lit;
        near.beginPath();
        near.ellipse(x, y - 0.2 * u, cw * 0.34, chh * 0.28, 0, Math.PI, TAU);
        near.fill();
      }
      y += chh * 1.05;
    }
    near.fillStyle = css(shadeOf(s, 0xcfc4b0, 0.95));
    near.fillRect(-4, groundTop - 0.5 * u, W + 8, 1.6 * u);
    // The fountain, off to one side of the tower.
    fountain(near, s, r, side(range(r, 0.68, 0.74)), groundTop + 1.5 * u);
    // The cafe on the near edge: a striped awning, a sign, warm windows, a table outside.
    const cafeW = 58 * u;
    const cx0 = left ? -6 : W + 6 - cafeW;
    const inner = left ? cx0 + cafeW : cx0;
    const dir = left ? 1 : -1;
    const cb = groundTop + 3 * u;
    const cTop = cb - 70 * u;
    const cWall = shadeOf(s, 0xf0dcc0, 0.94);
    near.fillStyle = css(cWall);
    near.fillRect(cx0, cTop, cafeW, cb - cTop);
    near.fillStyle = css(darken(cWall, 0.2));
    near.fillRect(left ? inner - 2.4 * u : inner, cTop, 2.4 * u, cb - cTop);
    near.fillRect(cx0 - 1.5 * u, cTop - 1.5 * u, cafeW + 3 * u, 2.4 * u);
    near.fillStyle = css(shadeOf(s, 0x4a5466, 0.94));
    near.beginPath();
    near.moveTo(cx0 - 1 * u, cTop - 1.5 * u);
    near.lineTo(cx0 + 3 * u, cTop - 12 * u);
    near.lineTo(cx0 + cafeW - 3 * u, cTop - 12 * u);
    near.lineTo(cx0 + cafeW + 1 * u, cTop - 1.5 * u);
    near.closePath();
    near.fill();
    s.perches.push({ x: inner - dir * 8 * u, y: cTop - 12 * u, layer: "near" });
    townWindow(near, s, r, inner - dir * 16 * u - 3 * u, cTop - 10 * u, 6 * u, 6.5 * u, 0.94, "near", 0);
    const shutter = shadeOf(s, 0x3e7a5a, 0.94);
    for (const row of [0, 1]) {
      const wy = cTop + 5 * u + row * 17 * u;
      for (const k of [0, 1]) {
        const wx = inner - dir * (11 + k * 22) * u - 3.5 * u;
        townWindow(near, s, r, wx, wy, 7 * u, 10 * u, 0.94, "near", 0.4);
        near.fillStyle = css(shutter);
        near.fillRect(wx - 3.2 * u, wy, 2.6 * u, 10 * u);
        near.fillRect(wx + 7.6 * u, wy, 2.6 * u, 10 * u);
        near.fillStyle = css(shadeOf(s, 0x7a5a3a, 0.94));
        near.fillRect(wx - 1 * u, wy + 10.2 * u, 9 * u, 1.8 * u);
        for (let f = 0; f < 6; f++) circle(near, wx - 0.4 * u + f * 1.6 * u, wy + 10 * u, 1 * u, css(shadeOf(s, pick(r, [0xe0503e, 0xf06a8a, 0xffffff, 0xe0503e]), 0.94)));
      }
    }
    // The shopfront under the awning.
    const sfTop = cb - 24 * u;
    near.fillStyle = css(shadeOf(s, 0x2e5e48, 0.94));
    near.fillRect(cx0, sfTop, cafeW - 2.4 * u, cb - sfTop);
    const doorX = inner - dir * 9 * u;
    const glowWarm = rgb(0xffd890);
    const inside = L.windows ? glowWarm : shadeOf(s, 0x40506a, 0.94);
    const winX0 = left ? cx0 + 4 * u : doorX + 6 * u;
    const winX1 = left ? doorX - 6 * u : cx0 + cafeW - 6 * u;
    near.fillStyle = L.windows ? vgrad(near, sfTop + 4 * u, cb - 6 * u, lighten(glowWarm, 0.25), glowWarm) : vgrad(near, sfTop + 4 * u, cb - 6 * u, shadeOf(s, 0x8aa8c8, 0.94), shadeOf(s, 0x40506a, 0.94));
    near.fillRect(winX0, sfTop + 4 * u, winX1 - winX0, cb - 6 * u - sfTop - 4 * u);
    near.fillStyle = css(shadeOf(s, 0x2e5e48, 0.94));
    near.fillRect((winX0 + winX1) / 2 - 0.4 * u, sfTop + 4 * u, 0.8 * u, cb - sfTop - 10 * u);
    if (!L.windows) {
      near.fillStyle = css([255, 255, 255], 0.2 * (1 - L.amount));
      near.beginPath();
      near.moveTo(winX0 + 3 * u, cb - 6 * u);
      near.lineTo(winX0 + 9 * u, sfTop + 4 * u);
      near.lineTo(winX0 + 12 * u, sfTop + 4 * u);
      near.lineTo(winX0 + 6 * u, cb - 6 * u);
      near.closePath();
      near.fill();
    } else {
      s.lamps.push({ x: (winX0 + winX1) / 2, y: cb - 12 * u, phase: r() * TAU, color: glowWarm, size: 4 * u, blink: false, on: true, layer: "near" });
      // Cups and a cake stand on the counter, seen through the glass.
      near.fillStyle = css(shadeOf(s, 0x6a4a3a, 0.94), 0.7);
      near.fillRect(winX0, cb - 9 * u, winX1 - winX0, 1 * u);
      for (let i = 0; i < 3; i++) near.fillRect(winX0 + (3 + i * 6) * u, cb - 11 * u, 2 * u, 2 * u);
    }
    near.fillStyle = css(shadeOf(s, 0x6a4a3a, 0.94));
    near.fillRect(doorX - 3.5 * u, cb - 15 * u, 7 * u, 15 * u);
    near.fillStyle = css(inside);
    near.fillRect(doorX - 2.5 * u, cb - 14 * u, 5 * u, 7 * u);
    circle(near, doorX + dir * -2.2 * u, cb - 6.5 * u, 0.6 * u, css(shadeOf(s, 0xf2c84a, 0.94)));
    s.spots.push({ kind: "house", x: (doorX + (winX0 + winX1) / 2) / 2, y: cb - 12 * u, w: cafeW * 0.8, h: 22 * u });
    if ((s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm") && L.windows) {
      const streak = near.createLinearGradient(0, cb, 0, Math.min(H, cb + 20 * u));
      streak.addColorStop(0, css(rgb(0xffd484), 0.28));
      streak.addColorStop(1, css(rgb(0xffd484), 0));
      near.fillStyle = streak;
      near.fillRect(winX0, cb, winX1 - winX0, Math.min(H - cb, 20 * u));
    }
    // The sign board and the striped, scalloped awning.
    near.fillStyle = css(shadeOf(s, 0x2a2a30, 0.94));
    near.fillRect(cx0 + 4 * u, sfTop - 15 * u, cafeW - 10 * u, 6 * u);
    near.fillStyle = css(shadeOf(s, 0xf2d48a, 0.94));
    const letters = int(r, 5, 7);
    for (let i = 0; i < letters; i++) near.fillRect(cx0 + (9 + i * ((cafeW - 22 * u) / letters / u)) * u, sfTop - 13 * u, ((cafeW - 22 * u) / letters) * 0.62, 2 * u);
    const awTop = sfTop - 8 * u;
    const awBot = sfTop + 1 * u;
    const stripes = Math.round(cafeW / (4.4 * u));
    const sw2 = (cafeW + 4 * u) / stripes;
    const red = shadeOf(s, 0xd84a3e, 0.95);
    const cream = shadeOf(s, 0xfff2dc, 0.95);
    near.fillStyle = css([20, 20, 30], 0.2);
    near.fillRect(cx0, awBot, cafeW - 2.4 * u, 3 * u);
    for (let i = 0; i < stripes; i++) {
      const x = cx0 - 2 * u + i * sw2;
      near.fillStyle = css(i % 2 ? cream : red);
      near.beginPath();
      near.moveTo(x + 1 * u, awTop);
      near.lineTo(x + sw2 + 1 * u, awTop);
      near.lineTo(x + sw2, awBot);
      near.quadraticCurveTo(x + sw2 / 2, awBot + 2.6 * u, x, awBot);
      near.closePath();
      near.fill();
    }
    near.fillStyle = css(darken(red, 0.25), 0.35);
    near.fillRect(cx0 - 1 * u, awTop, cafeW + 2 * u, 1.2 * u);
    // String lights under the awning, lit after dark.
    for (let i = 0; i < stripes; i++) {
      const x = cx0 - 2 * u + (i + 0.5) * sw2;
      const yb = awBot + 3.4 * u;
      circle(near, x, yb, 0.7 * u, css(L.lamps ? rgb(0xfff0b0) : shadeOf(s, 0xe8e4d8, 0.95)));
      if (L.lamps && i % 4 === 1) s.lamps.push({ x, y: yb, phase: r() * TAU, color: rgb(0xffe0a0), size: 1.6 * u, blink: false, on: true, layer: "near" });
    }
    s.perches.push({ x: cx0 + cafeW * 0.5, y: awTop - 0.5 * u, layer: "near" });
    // A table with two chairs outside, and a chalkboard by the door.
    const tbX = inner + dir * 12 * u;
    const tbY = groundTop + 5 * u;
    const iron = css(shadeOf(s, 0x2e3438, 0.95));
    near.fillStyle = iron;
    for (const k of [-1, 1]) {
      const chx = tbX + k * 6 * u;
      near.fillRect(chx - 1.8 * u, tbY - 4 * u, 3.6 * u, 0.8 * u);
      near.fillRect(chx - 1.6 * u, tbY - 4 * u, 0.5 * u, 4 * u);
      near.fillRect(chx + 1.1 * u, tbY - 4 * u, 0.5 * u, 4 * u);
      near.fillRect(chx + k * 1.4 * u - 0.3 * u, tbY - 9 * u, 0.6 * u, 5 * u);
      near.beginPath();
      near.arc(chx + k * 1.4 * u - k * 1.6 * u, tbY - 9 * u, 1.6 * u, Math.PI, TAU);
      near.lineWidth = 0.5 * u;
      near.strokeStyle = iron;
      near.stroke();
    }
    near.fillRect(tbX - 0.4 * u, tbY - 6 * u, 0.8 * u, 6 * u);
    near.fillRect(tbX - 2 * u, tbY - 0.6 * u, 4 * u, 0.6 * u);
    near.fillStyle = css(shadeOf(s, 0xf4f0e8, 0.95));
    near.beginPath();
    near.ellipse(tbX, tbY - 6 * u, 4.4 * u, 1.2 * u, 0, 0, TAU);
    near.fill();
    near.fillStyle = css(shadeOf(s, 0xffffff, 0.95));
    near.fillRect(tbX - 1.6 * u, tbY - 8 * u, 1.6 * u, 1.8 * u);
    s.anims.push({
      layer: "near",
      draw(c, t) {
        // Steam curling up from the cup.
        c.strokeStyle = css([255, 255, 255], 0.35);
        c.lineWidth = 0.4 * u;
        for (let k = 0; k < 2; k++) {
          const p = (t * 0.4 + k * 0.5) % 1;
          c.globalAlpha = Math.sin(p * Math.PI);
          c.beginPath();
          c.moveTo(tbX - 0.8 * u, tbY - 8.4 * u - p * 4 * u);
          c.quadraticCurveTo(tbX - 0.8 * u + Math.sin(t * 2 + k) * 1.2 * u, tbY - 9.6 * u - p * 4 * u, tbX - 0.8 * u, tbY - 10.8 * u - p * 4 * u);
          c.stroke();
        }
        c.globalAlpha = 1;
      },
    });
    s.spots.push({ kind: "bench", x: tbX, y: tbY - 4.5 * u, w: 16 * u, h: 10 * u });
    const cbX = doorX + dir * 9 * u;
    near.fillStyle = css(shadeOf(s, 0x8a6a48, 0.95));
    near.beginPath();
    near.moveTo(cbX - 3.4 * u, tbY);
    near.lineTo(cbX - 2.4 * u, tbY - 10 * u);
    near.lineTo(cbX + 2.4 * u, tbY - 10 * u);
    near.lineTo(cbX + 3.4 * u, tbY);
    near.lineTo(cbX + 2.6 * u, tbY);
    near.lineTo(cbX + 1.8 * u, tbY - 3 * u);
    near.lineTo(cbX - 1.8 * u, tbY - 3 * u);
    near.lineTo(cbX - 2.6 * u, tbY);
    near.closePath();
    near.fill();
    near.fillStyle = css(shadeOf(s, 0x2a3430, 0.95));
    near.fillRect(cbX - 2 * u, tbY - 9.2 * u, 4 * u, 5.6 * u);
    near.strokeStyle = css(shadeOf(s, 0xf4f0e4, 0.95), 0.85);
    near.lineWidth = 0.4 * u;
    near.beginPath();
    near.moveTo(cbX - 1.4 * u, tbY - 8.2 * u);
    near.lineTo(cbX + 1.4 * u, tbY - 8.2 * u);
    near.moveTo(cbX - 1 * u, tbY - 6.8 * u);
    near.lineTo(cbX + 1.2 * u, tbY - 6.8 * u);
    near.moveTo(cbX - 1.4 * u, tbY - 5.2 * u);
    near.lineTo(cbX + 0.6 * u, tbY - 5.2 * u);
    near.stroke();
    s.spots.push({ kind: "sign", x: cbX, y: tbY - 5 * u, w: 9 * u, h: 12 * u });
    // Front: an iron street lamp on the far edge, a box of geraniums in the cafe's corner.
    const px = left ? W - 7 * u : 7 * u;
    const ironF = css(shadeOf(s, 0x262a34, 1));
    front.fillStyle = ironF;
    front.fillRect(px - 1.1 * u, H - 58 * u, 2.2 * u, 58 * u);
    front.fillRect(px - 2.4 * u, H - 8 * u, 4.8 * u, 8 * u);
    front.fillRect(px - 9 * u, H - 54 * u, 18 * u, 1.2 * u);
    for (const k of [-1, 1]) {
      const hx = px + k * 8 * u;
      front.fillStyle = ironF;
      front.beginPath();
      front.moveTo(hx - 3.2 * u, H - 59 * u);
      front.lineTo(hx, H - 62 * u);
      front.lineTo(hx + 3.2 * u, H - 59 * u);
      front.closePath();
      front.fill();
      front.fillRect(hx - 2.6 * u, H - 53 * u, 5.2 * u, 1 * u);
      front.fillStyle = css(L.lamps ? rgb(0xffe6a0) : shadeOf(s, 0xd8e0e8, 1));
      front.fillRect(hx - 2 * u, H - 59 * u, 4 * u, 6 * u);
      if (L.lamps) lamp(s, hx, H - 56 * u, r, 0xffe6a0, 4, "front");
      s.spots.push({ kind: "lamp", x: hx, y: H - 56 * u, w: 8 * u, h: 10 * u, layer: "front" });
    }
    const bx = left ? 14 * u : W - 14 * u;
    const box = shadeOf(s, 0xb4a48e, 1);
    front.fillStyle = vgrad(front, H - 9 * u, H, box, darken(box, 0.2));
    front.fillRect(bx - 15 * u, H - 9 * u, 30 * u, 10 * u);
    front.fillStyle = css(darken(box, 0.25));
    front.fillRect(bx - 15.5 * u, H - 9.5 * u, 31 * u, 1.4 * u);
    for (let i = 0; i < 16; i++) circle(front, bx + range(r, -14, 14) * u, H - range(r, 10, 15) * u, range(r, 2.2, 3.4) * u, css(shadeOf(s, pick(r, [0x3e7a3a, 0x4e8a42, 0x2e6a32]), 1)));
    for (let i = 0; i < 9; i++) {
      const fx = bx + range(r, -12, 12) * u;
      const fy = H - range(r, 13, 18) * u;
      const petal = shadeOf(s, pick(r, [0xe0403a, 0xf06a8a, 0xe0403a]), 1);
      for (let k = 0; k < 4; k++) circle(front, fx + Math.cos(k * 1.6) * 1.1 * u, fy + Math.sin(k * 1.6) * 1.1 * u, 1.2 * u, css(petal));
      circle(front, fx, fy, 0.6 * u, css(lighten(petal, 0.4)));
    }
    s.drift = L.dark ? "motes" : "leaves";
    attachDiscovery(s, "square", { x: left ? cx0 + 12 * u : cx0 + cafeW - 12 * u, y: cb - 33 * u, layer: "near", altX: (winX0 + winX1) / 2, altY: cb - 33 * u });
    s.birds = !L.lamps;
    s.life = ["crows", "cat", "moths", "balloons"];
  },
};

export const PLACES_D: readonly PlaceDef[] = [mushroom, square];
