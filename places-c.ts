// Four more places, painted in depth layers like the first eight: a canal
// town, an alpine lake, a lantern market and a tea garden.

import { type RGB, TAU, css, darken, lighten, mix, rgb } from "./color";
import { attachDiscovery } from "./discoveries";
import { type Ctx, type Paint, canopy, circle, cornerBranch, cornerTufts, ground, lamp, layerOf, shadeOf, trunk, vgrad } from "./paint-kit";
import { type Rng, chance, pick, range, seeded } from "./rng";
import type { LayerName, PlaceDef, Scene } from "./world";

// --- shared brushes ---------------------------------------------------------------

/**
 * The painter's own seeded source. The scene's source has already drawn a
 * different number of stars at each hour, so a place seeded from the scene's
 * seed alone keeps the same streets and shores while the hours change.
 */
const placeRng = (s: Scene): Rng => seeded((Math.imul(s.seed | 0, 0x2c1b3c6d) ^ 0x5bd1e995) >>> 0);

/** Save only the strip reflected into the water, before the painter covers it. */
function snapshot(ctx: Ctx, s: Scene, axis: number) {
  const d = s.layers.sky.height / s.H;
  const bottom = s.groundTop + 2 * s.u;
  const origin = s.layerTop[layerOf(ctx)];
  // The last one-unit ripple can cross bottom. Keep two extra pixels for fractional sampling.
  const first = Math.max(origin, Math.floor((2 * axis - bottom - 1) * d) - 2);
  const end = Math.min(origin + ctx.canvas.height, Math.ceil(axis * d) + 2);
  if (end <= first) return null;
  const img = document.createElement("canvas");
  img.width = ctx.canvas.width;
  img.height = end - first;
  (img.getContext("2d") as Ctx).drawImage(ctx.canvas, 0, first - origin, img.width, img.height, 0, 0, img.width, img.height);
  return { img, first, d, axis, bottom };
}

/**
 * Mirrors what lies above `axis` into the band from `top` to `bottom` under it,
 * one thin strip at a time, each nudged sideways so the reflection ripples.
 */
function mirror(dst: Ctx, src: ReturnType<typeof snapshot>, s: Scene, top: number, alpha: number, wobble: number, phase: number) {
  if (!src) return;
  const { img, first, d, axis, bottom } = src;
  dst.save();
  dst.globalAlpha = alpha;
  for (let y = top; y < bottom; y += 1) {
    const sy = 2 * axis - y - 1;
    if (sy < 0) break;
    const k = (y - axis) / Math.max(1, bottom - axis);
    // Bands a little over a unit tall slide as one, as calm water breaks a reflection.
    const band = Math.floor((y - axis) / (1.3 * s.u));
    const dx = (Math.sin(band * 2.3 + phase) * 0.7 + Math.sin(band * 0.61 + phase * 2) * 0.3) * wobble * (0.35 + k);
    dst.drawImage(img, 0, sy * d - first, img.width, d, dx, y, s.W, 1);
  }
  dst.restore();
  img.width = 0;
}

/** Short broken dashes under a light, as its reflection trembles on the water. */
function lightColumn(ctx: Ctx, s: Scene, r: Rng, x: number, y0: number, y1: number, color: RGB, width: number, alpha: number) {
  const { u } = s;
  for (let y = y0; y < y1; y += range(r, 1.1, 1.8) * u) {
    const k = (y - y0) / Math.max(1, y1 - y0);
    const w = width * range(r, 0.4, 1.1) * (1 - k * 0.5);
    ctx.fillStyle = css(color, alpha * (1 - k * 0.8));
    ctx.fillRect(x - w / 2 + range(r, -0.6, 0.6) * u, y, w, 0.7 * u);
  }
}

/** A cast-iron lamp post with a lantern head; it glows after dark. */
function postLamp(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, depth: number, layer: LayerName) {
  const { u, light: L } = s;
  const k = h / (30 * u);
  const iron = css(shadeOf(s, 0x262a30, depth));
  ctx.fillStyle = iron;
  ctx.fillRect(x - 0.6 * u * k, base - h, 1.2 * u * k, h);
  ctx.fillRect(x - 1.4 * u * k, base - 2.5 * u * k, 2.8 * u * k, 2.5 * u * k);
  ctx.fillRect(x - 2.4 * u * k, base - h - 0.6 * u * k, 4.8 * u * k, 0.9 * u * k);
  ctx.beginPath();
  ctx.moveTo(x - 2.6 * u * k, base - h - 4.6 * u * k);
  ctx.lineTo(x, base - h - 7 * u * k);
  ctx.lineTo(x + 2.6 * u * k, base - h - 4.6 * u * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = L.lamps ? css(rgb(0xffe2a0)) : css(shadeOf(s, 0xcfd8d8, depth));
  ctx.fillRect(x - 1.9 * u * k, base - h - 4.6 * u * k, 3.8 * u * k, 4 * u * k);
  if (L.lamps) lamp(s, x, base - h - 2.6 * u * k, r, 0xffd890, 2.6 * k, layer);
}

// --- 1. Canal town ----------------------------------------------------------------

type Gable = "step" | "bell" | "neck" | "point" | "flat";
const CANAL_WALLS = [0x8a4636, 0x6e3a30, 0xe6d8bc, 0x8e9e94, 0x5a463e, 0xc8ac86, 0x76889a, 0xf0e6d2, 0xa85a3e];
const CANAL_DOORS = [0x2a5a48, 0x8a2a2a, 0x2a3a5a, 0x3a3030, 0x2a4a3a];

/** The outline of a tall canal house with its gable, as a path. Returns it and the gable's height. */
function facadePath(x: number, base: number, w: number, h: number, gable: Gable): [Path2D, number] {
  const p = new Path2D();
  const top = base - h;
  const gh = gable === "flat" ? w * 0.12 : w * (gable === "point" ? 0.55 : 0.62);
  p.moveTo(x, base);
  p.lineTo(x, top);
  if (gable === "step") {
    const n = 3;
    const sw = w / (2 * n + 1);
    for (let i = 0; i < n; i++) {
      p.lineTo(x + i * sw, top - ((i + 1) * gh) / (n + 1));
      p.lineTo(x + (i + 1) * sw, top - ((i + 1) * gh) / (n + 1));
    }
    p.lineTo(x + n * sw, top - gh);
    p.lineTo(x + (n + 1) * sw, top - gh);
    for (let i = n - 1; i >= 0; i--) {
      p.lineTo(x + w - i * sw - sw, top - ((i + 1) * gh) / (n + 1));
      p.lineTo(x + w - i * sw, top - ((i + 1) * gh) / (n + 1));
    }
  } else if (gable === "bell") {
    p.quadraticCurveTo(x + w * 0.04, top - gh * 0.5, x + w * 0.24, top - gh * 0.62);
    p.quadraticCurveTo(x + w * 0.3, top - gh * 0.95, x + w * 0.5, top - gh);
    p.quadraticCurveTo(x + w * 0.7, top - gh * 0.95, x + w * 0.76, top - gh * 0.62);
    p.quadraticCurveTo(x + w * 0.96, top - gh * 0.5, x + w, top);
  } else if (gable === "neck") {
    p.quadraticCurveTo(x + w * 0.22, top, x + w * 0.24, top - gh * 0.4);
    p.lineTo(x + w * 0.26, top - gh * 0.82);
    p.lineTo(x + w * 0.5, top - gh);
    p.lineTo(x + w * 0.74, top - gh * 0.82);
    p.lineTo(x + w * 0.76, top - gh * 0.4);
    p.quadraticCurveTo(x + w * 0.78, top, x + w, top);
  } else if (gable === "point") {
    p.lineTo(x + w * 0.5, top - gh);
  } else {
    p.lineTo(x - w * 0.04, top);
    p.lineTo(x - w * 0.04, top - gh);
    p.lineTo(x + w * 1.04, top - gh);
    p.lineTo(x + w * 1.04, top);
  }
  p.lineTo(x + w, top);
  p.lineTo(x + w, base);
  p.closePath();
  return [p, gh];
}

/**
 * A narrow canal house facing the water: a gabled front, rows of white-framed
 * windows that light up after dark, a door up a few steps and a hoist beam.
 */
function canalHouse(ctx: Ctx, s: Scene, r: Rng, lr: Rng, x: number, base: number, w: number, h: number, depth: number, layer: LayerName, detail: boolean) {
  const { u, light: L } = s;
  const gable = pick(r, ["step", "bell", "neck", "point", "flat", "bell", "step"] as const);
  const wall = shadeOf(s, pick(r, CANAL_WALLS), depth);
  const trim = shadeOf(s, 0xf2eee4, depth);
  const [path, gh] = facadePath(x, base, w, h, gable);
  ctx.fillStyle = vgrad(ctx, base - h - gh, base, lighten(wall, 0.06), darken(wall, 0.1));
  ctx.fill(path);
  // A thin shadow down one side, so neighbours read as separate houses.
  ctx.fillStyle = css(darken(wall, 0.35), 0.35);
  ctx.fillRect(x + w - 0.8 * u, base - h, 0.8 * u, h);
  ctx.strokeStyle = css(trim, 0.85);
  ctx.lineWidth = 0.6 * u;
  ctx.stroke(path);
  // A cornice under the gable and a hoist beam at its top.
  ctx.fillStyle = css(trim);
  ctx.fillRect(x, base - h - 0.3 * u, w, 0.8 * u);
  if (gable !== "flat") {
    ctx.fillStyle = css(shadeOf(s, 0x2a2220, depth));
    ctx.fillRect(x + w / 2 - 0.4 * u, base - h - gh * 0.72, 0.8 * u, 2.4 * u);
    ctx.fillRect(x + w / 2 - 0.4 * u, base - h - gh * 0.72, 2.6 * u, 0.6 * u);
  }
  const glass = shadeOf(s, 0x40506a, depth);
  const sky = mix(glass, L.mid, 0.35);
  const lit = (roll: number) => L.windows && roll < 0.38;
  const pane = (wx: number, wy: number, ww: number, wh: number, roll: number) => {
    ctx.fillStyle = css(trim);
    ctx.fillRect(wx - 0.4 * u, wy - 0.4 * u, ww + 0.8 * u, wh + 0.8 * u);
    if (lit(roll)) {
      const warm = roll < 0.36 ? rgb(0xffd27e) : rgb(0xffe8b8);
      ctx.fillStyle = css(warm);
      ctx.fillRect(wx, wy, ww, wh);
      if (roll < 0.12) lamp(s, wx + ww / 2, wy + wh / 2, lr, 0xffd27e, Math.max(0.8, ww / u) * 0.6, layer);
    } else {
      ctx.fillStyle = vgrad(ctx, wy, wy + wh, sky, glass);
      ctx.fillRect(wx, wy, ww, wh);
    }
    ctx.fillStyle = css(trim, 0.9);
    ctx.fillRect(wx, wy + wh * 0.48, ww, 0.35 * u);
    ctx.fillRect(wx + ww / 2 - 0.17 * u, wy, 0.35 * u, wh);
  };
  const cols = w > 15 * u ? 3 : 2;
  const ww = Math.min(3 * u, (w - 2 * u) / cols - 1.6 * u);
  const wh = ww * 1.45;
  const gap = (w - cols * ww) / (cols + 1);
  const floors = Math.max(1, Math.floor((h - 9 * u) / (wh + 2.6 * u)));
  for (let f = 0; f < floors; f++) {
    const wy = base - h + 2.4 * u + f * (wh + 2.6 * u);
    for (let c = 0; c < cols; c++) pane(x + gap + c * (ww + gap), wy, ww, wh, r());
  }
  // A small window up in the gable.
  if (gable !== "flat") pane(x + w / 2 - ww * 0.4, base - h - gh * 0.5, ww * 0.8, ww * 0.9, r());
  else r();
  // The door up its steps, and a window beside it.
  const dx = chance(r, 0.5) ? x + gap : x + w - gap - ww * 1.2;
  const door = shadeOf(s, pick(r, CANAL_DOORS), depth);
  ctx.fillStyle = css(trim);
  ctx.fillRect(dx - 0.5 * u, base - 7.6 * u, ww * 1.2 + 1 * u, 6.6 * u);
  ctx.fillStyle = css(door);
  ctx.fillRect(dx, base - 6 * u, ww * 1.2, 5 * u);
  const fan = r();
  ctx.fillStyle = lit(fan) ? css(rgb(0xffd27e)) : css(sky);
  ctx.fillRect(dx, base - 7.2 * u, ww * 1.2, 0.9 * u);
  ctx.fillStyle = css(shadeOf(s, 0x9a9488, depth));
  ctx.fillRect(dx - 1.4 * u, base - 1 * u, ww * 1.2 + 2.8 * u, 1 * u);
  if (detail) pane(dx > x + w / 2 ? x + gap : x + w - gap - ww, base - 6.4 * u, ww, wh * 0.85, r());
  else r();
  const ridgeY = base - h - gh;
  if (detail) s.spots.push({ kind: "house", x: x + w / 2, y: (ridgeY + Math.max(0, w - 4) * 0.225 + base) / 2, w, h: base - ridgeY - Math.max(0, w - 4) * 0.225, layer });
  if (gable === "flat" || gable === "point") s.chimneys.push({ x: x + w * 0.78, y: ridgeY + 1 * u, layer });
  return ridgeY;
}

/** A small bicycle leaning on something, for a quay. */
function bicycle(ctx: Ctx, s: Scene, x: number, base: number, k: number, color: RGB) {
  const { u } = s;
  const R = 1.9 * u * k;
  ctx.strokeStyle = css(color);
  ctx.lineWidth = Math.max(0.4, 0.45 * u * k);
  ctx.beginPath();
  ctx.arc(x - 2.6 * u * k, base - R, R, 0, TAU);
  ctx.moveTo(x + 2.6 * u * k + R, base - R);
  ctx.arc(x + 2.6 * u * k, base - R, R, 0, TAU);
  ctx.moveTo(x - 2.6 * u * k, base - R);
  ctx.lineTo(x - 0.4 * u * k, base - R);
  ctx.lineTo(x + 1.4 * u * k, base - R * 2.2);
  ctx.lineTo(x - 1.2 * u * k, base - R * 2.2);
  ctx.closePath();
  ctx.moveTo(x - 0.4 * u * k, base - R);
  ctx.lineTo(x - 1.4 * u * k, base - R * 2.6);
  ctx.moveTo(x + 1.4 * u * k, base - R * 2.2);
  ctx.lineTo(x + 2.6 * u * k, base - R);
  ctx.moveTo(x + 1.4 * u * k, base - R * 2.2);
  ctx.lineTo(x + 1.8 * u * k, base - R * 2.9);
  ctx.stroke();
}

const canal: PlaceDef = {
  kind: "canal",
  name: "Canal town",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene) {
    const r = placeRng(s);
    const { W, H, horizon, groundTop, u, light: L } = s;
    // Whatever only some hours paint draws from its own source, so the place keeps its shape all day.
    const lr = seeded(Math.floor(r() * 1e9));
    const qy = horizon + 3 * u;
    const wy = qy + 3.5 * u;

    // Far: a hazy roofline over the canal houses and a church tower with its spire.
    const roofs = css(shadeOf(s, 0x7a849c, 0.14));
    far.fillStyle = roofs;
    for (let x = -6; x < W + 6; ) {
      const w = range(r, 8, 16) * u;
      const h = range(r, 28, 46) * u;
      far.fillRect(x, qy - h, w - 0.6, h + 4 * u);
      far.beginPath();
      far.moveTo(x - 0.5, qy - h);
      far.lineTo(x + w / 2, qy - h - w * 0.5);
      far.lineTo(x + w, qy - h);
      far.fill();
      x += w;
    }
    const cx = W * (chance(r, 0.5) ? range(r, 0.12, 0.3) : range(r, 0.7, 0.88));
    const towerTop = qy - 66 * u;
    far.fillStyle = css(shadeOf(s, 0x6a7490, 0.2));
    far.fillRect(cx - 5 * u, towerTop, 10 * u, qy - towerTop);
    far.fillRect(cx - 6 * u, towerTop + 10 * u, 12 * u, 1.2 * u);
    far.fillRect(cx - 4 * u, towerTop - 6 * u, 8 * u, 6 * u);
    far.beginPath();
    far.moveTo(cx - 4.4 * u, towerTop - 6 * u);
    far.lineTo(cx, towerTop - 24 * u);
    far.lineTo(cx + 4.4 * u, towerTop - 6 * u);
    far.closePath();
    far.fill();
    far.fillRect(cx - 0.3 * u, towerTop - 28 * u, 0.6 * u, 4 * u);
    far.fillStyle = css(shadeOf(s, 0xe8e0c8, 0.22));
    circle(far, cx, towerTop + 5 * u, 2.4 * u, css(L.lamps ? rgb(0xffe0a0) : shadeOf(s, 0xe8e0c8, 0.22)));
    if (L.lamps) lamp(s, cx, towerTop + 5 * u, lr, 0xffe0a0, 1.6, "far");
    s.perches.push({ x: cx, y: towerTop - 28 * u, layer: "mid" });

    // Mid: the far quay. A back row of smaller houses down the side canal, then the canal houses
    // with a gap where an arched bridge carries the quay over the side canal.
    const gx = W * range(r, 0.34, 0.66);
    const gw = 17 * u;
    for (let x = gx - gw - 4 * u; x < gx + gw + 4 * u; ) {
      const w = range(r, 8, 11) * u;
      canalHouse(mid, s, r, lr, x, qy - 3 * u, w, range(r, 18, 26) * u, 0.42, "mid", false);
      x += w + 0.4 * u;
    }
    const houseAt = (x0: number, x1: number) => {
      for (let x = x0; x < x1; ) {
        const w = Math.min(range(r, 13, 20) * u, Math.max(10 * u, x1 - x));
        canalHouse(mid, s, r, lr, x, qy, w, range(r, 32, 48) * u, 0.66, "mid", true);
        x += w;
      }
    };
    houseAt(-6 * u, gx - gw - 2 * u);
    houseAt(gx + gw + 2 * u, W + 6 * u);
    // The quay wall the whole way along.
    const stone = shadeOf(s, 0x8a8076, 0.7);
    mid.fillStyle = css(stone);
    mid.fillRect(-6, qy, W + 12, wy - qy + 1);
    mid.fillStyle = css(lighten(stone, 0.25));
    mid.fillRect(-6, qy, W + 12, 0.8 * u);
    // The bridge: a humped brick arch with an iron rail and a lamp at each end.
    const b0 = gx - gw - 6 * u;
    const b1 = gx + gw + 6 * u;
    const crown = qy - 7 * u;
    const brick = shadeOf(s, 0x9a5a44, 0.68);
    const deck = new Path2D();
    deck.moveTo(b0, wy + 1);
    deck.lineTo(b0, qy);
    deck.quadraticCurveTo(gx, crown - 4 * u, b1, qy);
    deck.lineTo(b1, wy + 1);
    deck.closePath();
    mid.fillStyle = vgrad(mid, crown, wy, lighten(brick, 0.05), darken(brick, 0.12));
    mid.fill(deck);
    const span = gw * 0.82;
    const rise = wy - (qy - 2.6 * u);
    const arch = new Path2D();
    arch.moveTo(gx - span, wy + 1);
    arch.ellipse(gx, wy, span, rise, 0, Math.PI, TAU);
    arch.closePath();
    mid.save();
    mid.clip(arch);
    mid.fillStyle = vgrad(mid, wy - rise, wy, shadeOf(s, 0x1a2228, 0.7), shadeOf(s, 0x2a3a40, 0.7));
    mid.fillRect(gx - span, wy - rise, span * 2, rise + 1);
    // The far end of the side canal, a little light through the arch.
    mid.fillStyle = css(mix(L.horizon, shadeOf(s, 0x8aa0a8, 0.4), 0.5), 0.8);
    mid.beginPath();
    mid.ellipse(gx + span * 0.12, wy, span * 0.3, rise * 0.34, 0, Math.PI, TAU);
    mid.fill();
    mid.restore();
    mid.strokeStyle = css(shadeOf(s, 0xd8cdb8, 0.68));
    mid.lineWidth = 1.2 * u;
    mid.setLineDash([1.6 * u, 0.8 * u]);
    mid.beginPath();
    mid.ellipse(gx, wy, span + 0.6 * u, rise + 0.6 * u, 0, Math.PI, TAU);
    mid.stroke();
    mid.setLineDash([]);
    // Rail along the hump.
    const deckY = (x: number) => {
      const t = (x - b0) / (b1 - b0);
      return (1 - t) * (1 - t) * qy + 2 * (1 - t) * t * (crown - 4 * u) + t * t * qy;
    };
    const iron = css(shadeOf(s, 0x2a2e34, 0.7));
    mid.strokeStyle = iron;
    mid.lineWidth = 0.5 * u;
    mid.beginPath();
    for (let x = b0 + 1 * u; x <= b1 - 1 * u; x += 1.6 * u) {
      mid.moveTo(x, deckY(x));
      mid.lineTo(x, deckY(x) - 3.4 * u);
    }
    mid.stroke();
    mid.lineWidth = 0.7 * u;
    mid.beginPath();
    for (let x = b0; x <= b1; x += 1) (x === b0 ? mid.moveTo(x, deckY(x) - 3.6 * u) : mid.lineTo(x, deckY(x) - 3.6 * u));
    mid.stroke();
    for (const lx of [b0 + 1.5 * u, b1 - 1.5 * u]) {
      postLamp(mid, s, lr, lx, qy, 13 * u, 0.68, "mid");
      s.spots.push({ kind: "lamp", x: lx, y: qy - 9 * u, w: 7 * u, h: 18 * u, layer: "mid" });
    }
    s.perches.push({ x: gx, y: deckY(gx) - 3.6 * u, layer: "mid" });
    bicycle(mid, s, gx + range(r, -0.5, 0.5) * gw, deckY(gx) + 0.2 * u, 0.9, shadeOf(s, pick(r, [0x2a4a7a, 0x8a2a2a, 0x2a2a2a]), 0.68));
    // Elms along the quay, and a lamp or a bicycle here and there.
    const elms = [W * range(r, 0.04, 0.2), W * range(r, 0.8, 0.96)];
    for (const ex of elms) {
      if (Math.abs(ex - gx) < gw + 14 * u) continue;
      trunk(mid, ex, qy + 0.5 * u, qy - 22 * u, 2.6 * u, shadeOf(s, 0x4a3e36, 0.7), range(r, -2, 2) * u);
      const leaf = shadeOf(s, 0x4e8a48, 0.7);
      canopy(mid, r, ex, qy - 30 * u, 26 * u, 18 * u, leaf, 12);
      s.spots.push({ kind: "tree", x: ex, y: qy - 30 * u, w: 26 * u, h: 20 * u, color: leaf, layer: "mid" });
    }
    for (let i = 0; i < 2; i++) {
      const px = gx + (i ? 1 : -1) * (gw + range(r, 14, 30) * u);
      postLamp(mid, s, lr, px, qy, 12 * u, 0.66, "mid");
      bicycle(mid, s, px + (i ? 4 : -4) * u, qy, 0.8, shadeOf(s, pick(r, [0x2a2a2a, 0x3a6a5a, 0xa04a3a]), 0.66));
    }

    // The canal: sky-coloured water holding the houses upside down, rippling a little.
    const src = snapshot(mid, s, wy);
    const water = new Path2D();
    water.rect(-6, wy, W + 12, H - wy);
    mid.fillStyle = vgrad(mid, wy, groundTop, mix(shadeOf(s, 0x3a6a72, 0.7), L.mid, 0.3), mix(shadeOf(s, 0x24484e, 0.85), L.top, 0.2));
    mid.fill(water);
    mirror(mid, src, s, wy, 0.5, 1.1 * u, r() * TAU);
    mid.fillStyle = vgrad(mid, wy, groundTop, shadeOf(s, 0x24505a, 0.72), shadeOf(s, 0x1a3c44, 0.85));
    mid.globalAlpha = 0.34;
    mid.fill(water);
    mid.globalAlpha = 1;
    mid.fillStyle = css(lighten(L.horizon, 0.25), 0.7);
    mid.fillRect(-6, wy, W + 12, 0.5 * u);
    mid.fillStyle = css(lighten(L.horizon, 0.2), 0.28);
    for (let i = 0; i < 30; i++) mid.fillRect(range(r, -4, W), range(r, wy + 1, groundTop), range(r, 4, 16) * u, 0.45 * u);
    // Every light on the far quay trembles down the water toward us.
    for (const lp of s.lamps) {
      if (lp.layer !== "mid" || lp.y > wy) continue;
      lightColumn(mid, s, lr, lp.x, 2 * wy - lp.y - 1 * u, Math.min(groundTop, 2 * wy - lp.y + 10 * u), lp.color, lp.size * 1.6 + 1.2 * u, 0.55);
    }
    for (let i = 0; i < 20; i++) s.glints.push({ x: r() * W, y: range(r, wy + 2 * u, groundTop - 2 * u), w: range(r, 2, 5) * u, phase: r() * TAU, layer: "mid" });
    s.water = { left: 0, right: W, top: wy + 3 * u, bottom: groundTop - 1 * u, layer: "mid" };
    s.spots.push({ kind: "water", x: W / 2, y: (wy + groundTop) / 2, w: W, h: groundTop - wy - 2 * u, layer: "mid" });

    // A long canal boat moored at the near quay, flowers on its roof and a stove pipe.
    const left = chance(r, 0.5);
    const bx = left ? W * range(r, 0.56, 0.72) : W * range(r, 0.28, 0.44);
    const bl = 50 * u;
    const wl = groundTop - 0.5 * u;
    const hull = new Path2D();
    hull.moveTo(bx - bl / 2, wl - 4 * u);
    hull.lineTo(bx + bl / 2 - 3 * u, wl - 4 * u);
    hull.quadraticCurveTo(bx + bl / 2 + 1 * u, wl - 4.6 * u, bx + bl / 2 + 1.6 * u, wl - 5.4 * u);
    hull.quadraticCurveTo(bx + bl / 2, wl, bx + bl / 2 - 6 * u, wl);
    hull.lineTo(bx - bl / 2 + 2 * u, wl);
    hull.quadraticCurveTo(bx - bl / 2 - 0.5 * u, wl - 1.5 * u, bx - bl / 2, wl - 4 * u);
    hull.closePath();
    const hullC = shadeOf(s, pick(r, [0x2a5a4a, 0x2a3a5a, 0x7a2a2a]), 0.85);
    mid.fillStyle = css(hullC);
    mid.fill(hull);
    mid.fillStyle = css(shadeOf(s, 0xe8c050, 0.85));
    mid.fillRect(bx - bl / 2 + 1 * u, wl - 3.2 * u, bl - 3 * u, 0.6 * u);
    const cab0 = bx - bl / 2 + 8 * u;
    const cabW = 30 * u;
    mid.fillStyle = css(shadeOf(s, 0xece2cc, 0.85));
    mid.fillRect(cab0, wl - 9 * u, cabW, 5 * u);
    mid.fillStyle = css(darken(hullC, 0.1));
    mid.fillRect(cab0 - 0.6 * u, wl - 9.8 * u, cabW + 1.2 * u, 1 * u);
    for (let i = 0; i < 5; i++) {
      const px = cab0 + 3 * u + i * 6 * u;
      const roll = lr();
      const on = L.windows && roll < 0.7;
      circle(mid, px, wl - 6.4 * u, 1.3 * u, css(shadeOf(s, 0x3a3a3a, 0.85)));
      circle(mid, px, wl - 6.4 * u, 0.9 * u, on ? css(rgb(0xffd890)) : css(mix(shadeOf(s, 0x5a7088, 0.85), L.mid, 0.3)));
      if (on && i % 2 === 0) lamp(s, px, wl - 6.4 * u, lr, 0xffd890, 0.9, "mid");
    }
    const pipeX = cab0 + cabW - 4 * u;
    mid.fillStyle = css(shadeOf(s, 0x2a2a2a, 0.85));
    mid.fillRect(pipeX, wl - 13 * u, 1.2 * u, 3.4 * u);
    s.chimneys.push({ x: pipeX + 0.6 * u, y: wl - 13 * u, layer: "mid" });
    for (let i = 0; i < 4; i++) {
      const fx = cab0 + 2 * u + i * 5.5 * u;
      mid.fillStyle = css(shadeOf(s, 0xa8603a, 0.85));
      mid.fillRect(fx, wl - 11.2 * u, 2.6 * u, 1.4 * u);
      for (let k = 0; k < 3; k++) circle(mid, fx + range(r, 0.3, 2.3) * u, wl - range(r, 11.6, 12.8) * u, 0.8 * u, css(shadeOf(s, pick(r, [0xe84a4a, 0xf2a2c0, 0xf8e070, 0x5a9a4a]), 0.85)));
    }
    s.spots.push({ kind: "boat", x: bx, y: wl - 6 * u, w: bl + 4 * u, h: 13 * u, layer: "mid" });
    s.perches.push({ x: cab0 + cabW * 0.4, y: wl - 9.8 * u, layer: "mid" });
    // A pennant at the stern, fluttering.
    const sternX = left ? bx + bl / 2 - 1 * u : bx - bl / 2 + 1 * u;
    const flagC = shadeOf(s, pick(r, [0xe84a3a, 0x3a7ad0, 0xf2c040]), 0.85);
    mid.fillStyle = css(shadeOf(s, 0x3a3a3a, 0.85));
    mid.fillRect(sternX - 0.25 * u, wl - 12 * u, 0.5 * u, 8 * u);
    const fdir = s.wind >= 0 ? 1 : -1;
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        c.fillStyle = css(flagC);
        c.beginPath();
        c.moveTo(sternX, wl - 12 * u);
        for (let i = 1; i <= 4; i++) c.lineTo(sternX + fdir * i * 1.3 * u, wl - 12 * u + 0.25 * i * u + Math.sin(t * 6 - i) * 0.4 * u);
        for (let i = 4; i >= 0; i--) c.lineTo(sternX + fdir * i * 1.3 * u, wl - 10 * u - 0.25 * i * u + Math.sin(t * 6 - i) * 0.4 * u);
        c.closePath();
        c.fill();
      },
    });

    // Near: the quay we walk on, stone coping at the water's edge and brick paving.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0xa88a76, 0.95), shadeOf(s, 0x7a6052, 1));
    near.fillRect(0, groundTop, W, H - groundTop);
    near.strokeStyle = css(darken(shadeOf(s, 0x7a6052, 1), 0.35), 0.4);
    near.lineWidth = 0.5;
    let rowY = groundTop + 3 * u;
    for (let row = 0; rowY < H; row++) {
      const rh = (2.2 + (rowY - groundTop) / (H - groundTop) * 2.6) * u;
      near.beginPath();
      near.moveTo(0, rowY);
      near.lineTo(W, rowY);
      const bw = rh * 2.2;
      for (let x = (row % 2) * bw * 0.5; x < W; x += bw) {
        near.moveTo(x, rowY);
        near.lineTo(x, rowY + rh);
      }
      near.stroke();
      rowY += rh;
    }
    near.fillStyle = css(shadeOf(s, 0xc8c2b6, 0.95));
    near.fillRect(0, groundTop - 1 * u, W, 2.6 * u);
    near.fillStyle = css(darken(shadeOf(s, 0x8a8278, 0.95), 0.1));
    near.fillRect(0, groundTop + 1.6 * u, W, 0.8 * u);
    if ((s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm") && L.windows) {
      for (let i = 0; i < 6; i++) {
        const rx = W * (0.1 + i * 0.16);
        const streak = near.createLinearGradient(0, groundTop + 2 * u, 0, Math.min(H, groundTop + 18 * u));
        streak.addColorStop(0, css(rgb(0xffd484), 0.22));
        streak.addColorStop(1, css(rgb(0xffd484), 0));
        near.fillStyle = streak;
        near.fillRect(rx - 2 * u, groundTop + 2 * u, 4 * u, Math.min(H - groundTop - 2 * u, 16 * u));
      }
    }
    // Iron bollards along the edge; one holds the boat's rope.
    const ironN = css(shadeOf(s, 0x2a2c30, 0.95));
    const tie = left ? bx - bl / 2 - 4 * u : bx + bl / 2 + 4 * u;
    for (const px of [W * 0.08, W * 0.3, W * 0.52, W * 0.74, W * 0.94, tie]) {
      near.fillStyle = ironN;
      near.fillRect(px - 1.2 * u, groundTop - 3.6 * u, 2.4 * u, 4 * u);
      near.beginPath();
      near.ellipse(px, groundTop - 3.6 * u, 1.6 * u, 0.8 * u, 0, 0, TAU);
      near.fill();
      if (px !== tie) s.perches.push({ x: px, y: groundTop - 4.2 * u, layer: "near" });
    }
    near.strokeStyle = css(shadeOf(s, 0xc8b48a, 0.95));
    near.lineWidth = 0.6 * u;
    near.beginPath();
    near.moveTo(tie, groundTop - 2.6 * u);
    near.quadraticCurveTo((tie + (left ? bx - bl / 2 : bx + bl / 2)) / 2, groundTop - 0.6 * u, left ? bx - bl / 2 + 1 * u : bx + bl / 2 - 1 * u, wl - 4 * u);
    near.stroke();
    // Flower tubs by the water.
    for (const fx of [W * range(r, 0.15, 0.25), W * range(r, 0.6, 0.7)]) {
      near.fillStyle = css(shadeOf(s, 0x8a5a3a, 0.95));
      near.fillRect(fx - 3 * u, groundTop - 1.5 * u, 6 * u, 3.4 * u);
      for (let k = 0; k < 7; k++) circle(near, fx + range(r, -3, 3) * u, groundTop - range(r, 1.6, 3.6) * u, range(r, 0.8, 1.3) * u, css(shadeOf(s, pick(r, [0xe84a5a, 0xf8d040, 0xffffff, 0x4a8a3a, 0x4a8a3a]), 0.95)));
      s.spots.push({ kind: "flowers", x: fx, y: groundTop, w: 8 * u, h: 6 * u });
    }

    // Front: a tall quay lamp with a hanging flower basket at one edge, and elm leaves in the other corner.
    const fx = left ? 7 * u : W - 7 * u;
    const lh = 58 * u;
    front.fillStyle = css(shadeOf(s, 0x22262c, 1));
    front.fillRect(fx - 1.1 * u, H - lh, 2.2 * u, lh);
    front.fillRect(fx - 2.2 * u, H - 8 * u, 4.4 * u, 8 * u);
    const arm = left ? 1 : -1;
    front.fillRect(Math.min(fx, fx + arm * 9 * u), H - lh + 2 * u, 9 * u, 1 * u);
    front.beginPath();
    front.moveTo(fx - 3.4 * u, H - lh - 1 * u);
    front.lineTo(fx, H - lh - 6 * u);
    front.lineTo(fx + 3.4 * u, H - lh - 1 * u);
    front.closePath();
    front.fill();
    front.fillStyle = L.lamps ? css(rgb(0xffe6a8)) : css(shadeOf(s, 0xd8e0e0, 1));
    front.fillRect(fx - 2.4 * u, H - lh - 1 * u, 4.8 * u, 5 * u);
    if (L.lamps) lamp(s, fx, H - lh + 1.5 * u, lr, 0xffe6a8, 4, "front");
    const bkx = fx + arm * 7.5 * u;
    const bky = H - lh + 9 * u;
    front.strokeStyle = css(shadeOf(s, 0x22262c, 1));
    front.lineWidth = 0.5 * u;
    front.beginPath();
    front.moveTo(bkx - 2.6 * u, bky - 2 * u);
    front.lineTo(bkx, H - lh + 3 * u);
    front.lineTo(bkx + 2.6 * u, bky - 2 * u);
    front.stroke();
    front.fillStyle = css(shadeOf(s, 0x7a5a3a, 1));
    front.beginPath();
    front.ellipse(bkx, bky - 1 * u, 3.4 * u, 2.2 * u, 0, 0, Math.PI);
    front.fill();
    for (let k = 0; k < 12; k++) {
      const a = range(r, Math.PI * 0.95, Math.PI * 2.05);
      circle(front, bkx + Math.cos(a) * 3.2 * u, bky - 1.5 * u + Math.sin(a) * 1.6 * u + range(r, 0, 2.5) * u, range(r, 0.8, 1.3) * u, css(s.tint(rgb(pick(r, [0xe84a6a, 0xf8a0c0, 0xffffff, 0x5a9a4a, 0x5a9a4a])), 0.6)));
    }
    s.spots.push({ kind: "lamp", x: fx, y: H - lh + 6 * u, w: 10 * u, h: 16 * u, layer: "front" });
    cornerBranch(front, s, r, !left, 0x3e3430, s.tint(rgb(0x5a9a52), 0.55), 12);
    attachDiscovery(s, "canal", { x: left ? Math.min(W - 20 * u, bx + bl * 0.65) : Math.max(20 * u, bx - bl * 0.65), y: groundTop - 7 * u, layer: "mid", ignoreWater: true, altX: W * 0.5, altY: groundTop - 7 * u });
    s.drift = L.lamps ? "motes" : "leaves";
    s.birds = !L.lamps;
    s.life = ["ducks", "gulls", "cat", "smoke", "bats"];
  },
};

// --- 2. Alpine lake ---------------------------------------------------------------

type Peak = { x: number; h: number; w: number };

/** A crisp mountain range: jagged peaks, snow caps and the shadow side of each face. */
function range3(ctx: Ctx, s: Scene, r: Rng, base: number, list: Peak[], rock: number, snow: number, depth: number, cap: number) {
  const { W, u } = s;
  const c = s.celestial;
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  const p = new Path2D();
  p.moveTo(-6, base + 4 * u);
  for (let x = -6; x <= W + 6; x += 2) {
    let y = base;
    for (const k of list) y = Math.min(y, base - k.h + (Math.abs(x - k.x) * k.h) / k.w);
    y += (Math.sin(x * 0.21 + p1) * 0.8 + Math.sin(x * 0.57 + p2) * 0.5) * u;
    p.lineTo(x, Math.min(base, y));
  }
  p.lineTo(W + 6, base + 4 * u);
  p.closePath();
  const top = Math.min(...list.map((k) => base - k.h));
  const rockC = shadeOf(s, rock, depth);
  ctx.fillStyle = vgrad(ctx, top, base, lighten(rockC, 0.05), darken(rockC, 0.05));
  ctx.fill(p);
  ctx.save();
  ctx.clip(p);
  ctx.fillStyle = css(shadeOf(s, snow, depth));
  for (const k of list) {
    const d = k.h * cap * range(r, 0.8, 1.2);
    const half = (d * k.w) / k.h + 4 * u;
    ctx.beginPath();
    ctx.moveTo(k.x - half, base - k.h - 4 * u);
    ctx.lineTo(k.x - half, base - k.h + d * 0.7);
    const n = 7;
    for (let i = 0; i <= n; i++) ctx.lineTo(k.x - half + (i / n) * half * 2, base - k.h + d * (i % 2 ? 1.05 : 0.72) + range(r, -1, 1) * u);
    ctx.lineTo(k.x + half, base - k.h - 4 * u);
    ctx.closePath();
    ctx.fill();
  }
  // The face turned from the sun or moon sits in shadow, split down a crooked ridge.
  ctx.fillStyle = css(shadeOf(s, 0x2a3a6a, depth), 0.32);
  for (const k of list) {
    const side = c.x < k.x ? 1 : -1;
    const ax = k.x;
    const ay = base - k.h;
    ctx.beginPath();
    ctx.moveTo(ax, ay - 1);
    ctx.lineTo(ax + side * k.w * 0.08, ay + k.h * 0.3);
    ctx.lineTo(ax - side * k.w * 0.04, ay + k.h * 0.62);
    ctx.lineTo(ax + side * k.w * 0.1, base + 2 * u);
    ctx.lineTo(ax + side * k.w * 1.3, base + 2 * u);
    ctx.lineTo(ax + side * k.w * 1.3, ay - 1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A fir in tiers, each tier carrying a cap of snow. */
function fir(ctx: Ctx, s: Scene, x: number, base: number, h: number, depth: number, snowy: boolean) {
  const { u } = s;
  const green = shadeOf(s, 0x2a5246, depth);
  const white = shadeOf(s, 0xf2f6ff, depth);
  ctx.fillStyle = css(shadeOf(s, 0x3a2a22, depth));
  ctx.fillRect(x - Math.max(0.4, h * 0.03), base - h * 0.14, Math.max(0.8, h * 0.06), h * 0.14 + 0.5 * u);
  const tiers = h > 18 * u ? 5 : 4;
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const ty = base - h * 0.1 - f * h * 0.74;
    const tw = h * 0.27 * (1 - f * 0.72);
    const th = h * 0.34;
    ctx.fillStyle = css(t % 2 ? lighten(green, 0.04) : green);
    ctx.beginPath();
    ctx.moveTo(x - tw, ty);
    ctx.lineTo(x - tw * 0.5, ty - th * 0.12);
    ctx.lineTo(x - tw * 0.25, ty + th * 0.04);
    ctx.lineTo(x, ty - th);
    ctx.lineTo(x + tw * 0.25, ty + th * 0.04);
    ctx.lineTo(x + tw * 0.5, ty - th * 0.12);
    ctx.lineTo(x + tw, ty);
    ctx.lineTo(x, ty - th * 0.1);
    ctx.closePath();
    ctx.fill();
    if (snowy) {
      ctx.fillStyle = css(white);
      ctx.beginPath();
      ctx.moveTo(x - tw * 0.7, ty - th * 0.2);
      ctx.lineTo(x, ty - th);
      ctx.lineTo(x + tw * 0.7, ty - th * 0.2);
      ctx.lineTo(x + tw * 0.3, ty - th * 0.36);
      ctx.lineTo(x, ty - th * 0.5);
      ctx.lineTo(x - tw * 0.3, ty - th * 0.36);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** A fir bough reaching in from a top corner of the front layer, needles combed down, snow along its top. */
function firBough(ctx: Ctx, s: Scene, r: Rng, left: boolean) {
  const { W, u } = s;
  const x0 = left ? -4 : W + 4;
  const dir = left ? 1 : -1;
  const y0 = s.H * range(r, 0.02, 0.08);
  const len = W * range(r, 0.24, 0.32);
  const at = (t: number): [number, number] => [x0 + dir * len * t, y0 + Math.sin(t * 2.2) * 7 * u + t * 6 * u];
  const bark = shadeOf(s, 0x3a2a20, 1);
  const green = s.tint(rgb(0x24483e), 0.5);
  ctx.strokeStyle = css(bark);
  ctx.lineCap = "round";
  ctx.lineWidth = 1.8 * u;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const [x, y] = at(i / 20);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  // Twigs off the bough, each a comb of needles.
  const twigs: [number, number, number][] = [];
  for (let i = 0; i < 7; i++) twigs.push([range(r, 0.15, 1), range(r, -0.9, 0.7), range(r, 6, 11) * u]);
  for (const [t, a0, tl] of [[0, 0, len * 0.95] as [number, number, number], ...twigs]) {
    const [bx, by] = at(t);
    const ang = t === 0 ? Math.atan2(at(1)[1] - by, at(1)[0] - bx) : (left ? 0 : Math.PI) + dir * a0 + dir * 0.3;
    const steps = Math.round(tl / (1.1 * u));
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      const px = t === 0 ? at(f)[0] : bx + Math.cos(ang) * tl * f;
      const py = t === 0 ? at(f)[1] : by + Math.sin(ang) * tl * f;
      const nl = (t === 0 ? 4.4 : 3.6) * u * (1 - f * 0.45);
      ctx.strokeStyle = css(k % 3 === 0 ? lighten(green, 0.08) : green);
      ctx.lineWidth = 0.8 * u;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - dir * 0.6 * u, py + nl);
      ctx.moveTo(px, py);
      ctx.lineTo(px + dir * 1.6 * u, py + nl * 0.8);
      ctx.moveTo(px, py);
      ctx.lineTo(px - dir * 1.8 * u, py - nl * 0.45);
      ctx.stroke();
    }
    // Snow resting along the top.
    ctx.fillStyle = css(s.tint(rgb(0xf6f9ff), 0.4));
    for (let k = 0; k < 4; k++) {
      const f = range(r, 0.1, 0.9);
      const px = t === 0 ? at(f)[0] : bx + Math.cos(ang) * tl * f;
      const py = t === 0 ? at(f)[1] : by + Math.sin(ang) * tl * f;
      ctx.beginPath();
      ctx.ellipse(px, py - 1 * u, range(r, 1.6, 2.8) * u, 0.9 * u, ang, 0, TAU);
      ctx.fill();
    }
  }
  ctx.lineCap = "butt";
}

/** A small wooden rowboat side on, with its oars shipped. */
function rowboat(ctx: Ctx, s: Scene, x: number, wl: number, len: number, hull: RGB, depth: number, reflect: boolean) {
  const { u } = s;
  const k = len / (20 * u);
  const p = new Path2D();
  p.moveTo(x - len / 2, wl - 3.4 * u * k);
  p.quadraticCurveTo(x, wl - 2.2 * u * k, x + len / 2, wl - 3.8 * u * k);
  p.quadraticCurveTo(x + len * 0.38, wl + 0.4 * u * k, x + len * 0.2, wl);
  p.lineTo(x - len * 0.28, wl);
  p.quadraticCurveTo(x - len * 0.44, wl - 0.4 * u * k, x - len / 2, wl - 3.4 * u * k);
  p.closePath();
  if (reflect) {
    ctx.save();
    ctx.translate(0, wl * 2);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = css(darken(hull, 0.3));
    ctx.fill(p);
    ctx.restore();
  }
  ctx.fillStyle = css(hull);
  ctx.fill(p);
  ctx.fillStyle = css(shadeOf(s, 0xf0e6d0, depth));
  ctx.beginPath();
  ctx.moveTo(x - len / 2, wl - 3.4 * u * k);
  ctx.quadraticCurveTo(x, wl - 2.2 * u * k, x + len / 2, wl - 3.8 * u * k);
  ctx.lineTo(x + len / 2 - 0.4 * u, wl - 3 * u * k);
  ctx.quadraticCurveTo(x, wl - 1.4 * u * k, x - len / 2 + 0.6 * u, wl - 2.7 * u * k);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(shadeOf(s, 0xb08a58, depth));
  ctx.lineWidth = 0.6 * u * k;
  ctx.beginPath();
  ctx.moveTo(x - len * 0.3, wl - 4.4 * u * k);
  ctx.lineTo(x + len * 0.22, wl - 2.8 * u * k);
  ctx.moveTo(x - len * 0.18, wl - 4.6 * u * k);
  ctx.lineTo(x + len * 0.34, wl - 3.2 * u * k);
  ctx.stroke();
}

const lake: PlaceDef = {
  kind: "lake",
  name: "Alpine lake",
  climate: "cold",
  paint({ far, mid, near, front }: Paint, s: Scene) {
    const r = placeRng(s);
    const { W, H, horizon, groundTop, u, light: L } = s;
    const lr = seeded(Math.floor(r() * 1e9));
    const ys = horizon - 10 * u;

    // Far: two ranges of peaks, the back one paler, then a dark fringe of forest on the far shore.
    const back: Peak[] = [];
    for (let i = 0; i < 4; i++) back.push({ x: W * (i / 3) + range(r, -20, 20) * u, h: range(r, 34, 50) * u, w: range(r, 34, 50) * u });
    range3(far, s, r, ys + 2 * u, back, 0x8a9cc4, 0xeef2ff, 0.12, 0.42);
    const front3: Peak[] = [];
    const n = 3;
    for (let i = 0; i < n; i++) front3.push({ x: W * ((i + 0.5) / n) + range(r, -24, 24) * u, h: range(r, 28, 42) * u, w: range(r, 40, 56) * u });
    range3(far, s, r, ys + 1 * u, front3, 0x5a6e98, 0xf6f8ff, 0.28, 0.5);
    const forest = css(shadeOf(s, 0x26443e, 0.42));
    far.fillStyle = forest;
    far.fillRect(-6, ys - 1.5 * u, W + 12, 2 * u);
    for (let x = -6; x < W + 6; x += range(r, 1.4, 2.6) * u) {
      const h = range(r, 2.5, 6.5) * u;
      far.beginPath();
      far.moveTo(x - h * 0.3, ys);
      far.lineTo(x, ys - h);
      far.lineTo(x + h * 0.3, ys);
      far.closePath();
      far.fill();
    }

    // The lake: the sky and the peaks held upside down in still water.
    const srcFar = snapshot(far, s, ys);
    far.fillStyle = vgrad(far, ys, groundTop, mix(L.horizon, shadeOf(s, 0x4a7a8a, 0.4), 0.45), mix(L.top, shadeOf(s, 0x1a3a4a, 0.8), 0.5));
    far.fillRect(-6, ys, W + 12, H - ys);
    mirror(far, srcFar, s, ys, 0.72, 0.35 * u, r() * TAU);
    far.fillStyle = vgrad(far, ys, groundTop, shadeOf(s, 0x3a6070, 0.4), shadeOf(s, 0x1a3444, 0.8));
    far.globalAlpha = 0.22;
    far.fillRect(-6, ys, W + 12, H - ys);
    far.globalAlpha = 1;
    far.fillStyle = css(lighten(L.horizon, 0.3), 0.55);
    far.fillRect(-6, ys, W + 12, 0.5 * u);
    far.fillStyle = css(lighten(L.horizon, 0.25), 0.22);
    for (let i = 0; i < 18; i++) far.fillRect(range(r, -4, W), range(r, ys + 3 * u, groundTop), range(r, 6, 22) * u, 0.4 * u);
    const c = s.celestial;
    if (s.wx.veil < 0.3 && (L.dark || L.band > 0)) lightColumn(far, s, lr, c.x, ys + 2 * u, groundTop, lighten(L.glow, 0.2), 7 * u, L.dark ? 0.4 : 0.5);
    for (let i = 0; i < 12; i++) s.glints.push({ x: r() * W, y: range(r, ys + 4 * u, groundTop - 3 * u), w: range(r, 2, 4) * u, phase: r() * TAU, layer: "far" });
    s.water = { left: 0, right: W, top: ys + 4 * u, bottom: groundTop - 2 * u, layer: "far" };
    s.spots.push({ kind: "water", x: W / 2, y: (ys + groundTop) / 2, w: W, h: groundTop - ys - 4 * u, layer: "far" });

    // Mid: a wooded point on one side with a log cabin, a few firs on the other shore.
    const left = chance(r, 0.5);
    const ym = ys + 15 * u;
    const edge = left ? -6 : W + 6;
    const tip = left ? W * 0.36 : W * 0.64;
    const dir = left ? 1 : -1;
    const land = new Path2D();
    land.moveTo(edge, ym + 2 * u);
    land.lineTo(edge, ys + 1 * u);
    land.bezierCurveTo(edge + dir * W * 0.16, ys + 2 * u, tip - dir * W * 0.08, ym - 6 * u, tip, ym);
    land.lineTo(edge, ym);
    land.closePath();
    mid.fillStyle = vgrad(mid, ys, ym, shadeOf(s, 0xf4f8ff, 0.66), shadeOf(s, 0xc8d4e8, 0.7));
    mid.fill(land);
    // Dark stones where the point meets the water, thinning toward its tip.
    mid.fillStyle = css(shadeOf(s, 0x4a4a52, 0.7));
    mid.beginPath();
    mid.moveTo(edge, ym + 0.4 * u);
    mid.lineTo(edge, ym - 2 * u);
    mid.quadraticCurveTo((edge + tip) / 2, ym - 1.6 * u, tip, ym);
    mid.lineTo(tip - dir * 2 * u, ym + 0.4 * u);
    mid.closePath();
    mid.fill();
    for (let i = 0; i < 14; i++) {
      const t = r();
      circle(mid, edge + (tip - edge) * t * 0.95, ym - (1 - t) * 1.6 * u - 0.2 * u, range(r, 0.4, 0.9) * u, css(shadeOf(s, pick(r, [0x6a6e78, 0x5a5c66, 0x7a7e88]), 0.7)));
    }
    const surf = (x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge) / (tip - edge)));
      return ys + 1 * u + (ym - ys - 1 * u) * Math.pow(t, 1.6);
    };
    // The cabin, two thirds of the way out on the point.
    const hx = edge + (tip - edge) * 0.58;
    const hb = surf(hx) + 2 * u;
    const hw = 20 * u;
    const hh = 9 * u;
    const logs = shadeOf(s, 0x7a4a30, 0.72);
    mid.fillStyle = css(logs);
    mid.fillRect(hx - hw / 2, hb - hh, hw, hh);
    mid.fillStyle = css(darken(logs, 0.3), 0.6);
    for (let y = hb - hh + 1.6 * u; y < hb; y += 1.6 * u) mid.fillRect(hx - hw / 2, y, hw, 0.4 * u);
    const chimX = hx + dir * hw * 0.28;
    mid.fillStyle = css(shadeOf(s, 0x6a625e, 0.72));
    mid.fillRect(chimX - 1.4 * u, hb - hh - 9 * u, 2.8 * u, 7 * u);
    s.chimneys.push({ x: chimX, y: hb - hh - 9.5 * u, layer: "mid" });
    mid.fillStyle = css(shadeOf(s, 0x4a3430, 0.72));
    mid.beginPath();
    mid.moveTo(hx - hw / 2 - 2.5 * u, hb - hh + 0.5 * u);
    mid.lineTo(hx, hb - hh - 8 * u);
    mid.lineTo(hx + hw / 2 + 2.5 * u, hb - hh + 0.5 * u);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0xf6f9ff, 0.72));
    mid.beginPath();
    mid.moveTo(hx - hw / 2 - 2.8 * u, hb - hh + 0.6 * u);
    mid.lineTo(hx, hb - hh - 8.6 * u);
    mid.lineTo(hx + hw / 2 + 2.8 * u, hb - hh + 0.6 * u);
    mid.lineTo(hx + hw / 2 + 1 * u, hb - hh + 1.6 * u);
    mid.lineTo(hx, hb - hh - 6.2 * u);
    mid.lineTo(hx - hw / 2 - 1 * u, hb - hh + 1.6 * u);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0x3a2620, 0.72));
    mid.fillRect(hx - dir * 6 * u - 1.6 * u, hb - 6 * u, 3.2 * u, 6 * u);
    const winX = hx + dir * 3 * u;
    const winY = hb - 6.4 * u;
    if (L.windows) {
      const glow = mid.createRadialGradient(winX, winY, 0, winX, winY, 8 * u);
      glow.addColorStop(0, css(rgb(0xffc870), 0.45));
      glow.addColorStop(1, css(rgb(0xffc870), 0));
      mid.fillStyle = glow;
      mid.fillRect(winX - 8 * u, winY - 8 * u, 16 * u, 16 * u);
      lamp(s, winX, winY, lr, 0xffd890, 1.6, "mid");
    }
    mid.fillStyle = css(shadeOf(s, 0xe8dcc0, 0.72));
    mid.fillRect(winX - 2.4 * u, winY - 2 * u, 4.8 * u, 4 * u);
    mid.fillStyle = L.windows ? css(rgb(0xffd890)) : css(mix(shadeOf(s, 0x3a4a60, 0.72), L.mid, 0.3));
    mid.fillRect(winX - 1.9 * u, winY - 1.5 * u, 3.8 * u, 3 * u);
    mid.fillStyle = css(shadeOf(s, 0xe8dcc0, 0.72));
    mid.fillRect(winX - 0.2 * u, winY - 1.5 * u, 0.4 * u, 3 * u);
    // Firewood stacked by the wall.
    for (let i = 0; i < 6; i++) circle(mid, hx + dir * (hw / 2 + 1.4 * u) + (i % 3) * 1.2 * u * dir, hb - 0.8 * u - Math.floor(i / 3) * 1.2 * u, 0.65 * u, css(shadeOf(s, 0xc89868, 0.72)));
    s.spots.push({ kind: "house", x: hx, y: hb - hh / 2 - 2 * u, w: hw + 4 * u, h: hh + 10 * u, layer: "mid" });
    // Firs on the point, tallest toward the edge, leaving the cabin clear.
    for (let i = 0; i < 9; i++) {
      const t = range(r, 0.02, 0.95);
      const x = edge + (tip - edge) * t;
      if (Math.abs(x - hx) < hw * 0.7) continue;
      const h = (34 - t * 20) * u * range(r, 0.75, 1.1);
      fir(mid, s, x, surf(x) + 1.5 * u, h, 0.7, true);
      if (i < 3) s.spots.push({ kind: "tree", x, y: surf(x) - h * 0.5, w: h * 0.5, h, color: shadeOf(s, 0x2a5246, 0.7), layer: "mid" });
      if (i === 1) s.perches.push({ x, y: surf(x) + 1.5 * u - h + 0.5 * u, layer: "mid" });
    }
    // The other shore: a rocky bank with three firs.
    const oEdge = left ? W + 6 : -6;
    const oTip = left ? W * 0.88 : W * 0.12;
    mid.fillStyle = css(shadeOf(s, 0x5a5e6a, 0.7));
    mid.beginPath();
    mid.moveTo(oEdge, ym);
    mid.lineTo(oEdge, ym - 7 * u);
    mid.quadraticCurveTo(oTip - dir * 4 * u, ym - 6 * u, oTip, ym);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0xf0f4fc, 0.7));
    mid.beginPath();
    mid.moveTo(oEdge, ym - 7 * u);
    mid.quadraticCurveTo(oTip - dir * 4 * u, ym - 6.5 * u, oTip + dir * 1 * u, ym - 1 * u);
    mid.lineTo(oTip - dir * 6 * u, ym - 4 * u);
    mid.lineTo(oEdge, ym - 5 * u);
    mid.closePath();
    mid.fill();
    for (let i = 0; i < 3; i++) {
      const x = oEdge - dir * (4 + i * 7 + range(r, -2, 2)) * u;
      fir(mid, s, x, ym - 5 * u, range(r, 22, 32) * u * (1 - i * 0.15), 0.7, true);
    }
    // The point and its firs mirrored below, and the cabin's light on the water.
    const srcMid = snapshot(mid, s, ym);
    mid.save();
    mid.beginPath();
    mid.rect(-6, ym + 0.4 * u, W + 12, H);
    mid.clip();
    mirror(mid, srcMid, s, ym + 0.4 * u, 0.42, 0.3 * u, r() * TAU);
    mid.restore();
    if (L.windows) lightColumn(mid, s, lr, winX, 2 * ym - winY, Math.min(groundTop, 2 * ym - winY + 8 * u), rgb(0xffd890), 3 * u, 0.5);

    // Near: the snowy shore with wet stones at the water, a dock reaching out and the rowboat.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0xf2f6fc, 0.95), shadeOf(s, 0xcad6ea, 1));
    near.beginPath();
    near.moveTo(-2, groundTop + 1 * u);
    for (let x = -2; x <= W + 2; x += 4) near.lineTo(x, groundTop - 0.6 * u + Math.sin(x * 0.07 + s.seed) * 0.8 * u);
    near.lineTo(W + 2, H);
    near.lineTo(-2, H);
    near.closePath();
    near.fill();
    // Cool blue snow shadows across Alpine lake's near shore.
    const snowCool = near.createLinearGradient(0, groundTop - 1 * u, 0, H);
    snowCool.addColorStop(0, css([118, 152, 214], 0));
    snowCool.addColorStop(1, css([108, 140, 206], 0.18));
    near.fillStyle = snowCool;
    near.fill();
    for (let i = 0; i < 70; i++) {
      const x = r() * W;
      circle(near, x, groundTop + range(r, -0.2, 1.6) * u, range(r, 0.5, 1.3) * u, css(shadeOf(s, pick(r, [0x6a6e78, 0x8a8a90, 0x5a5c66, 0x9aa0aa]), 0.95)));
    }
    for (let i = 0; i < 10; i++) {
      near.fillStyle = css(s.tint(rgb(0xffffff), 0.6), 0.5);
      near.beginPath();
      near.ellipse(r() * W, range(r, groundTop + 6 * u, H), range(r, 8, 18) * u, 1.4 * u, 0, 0, TAU);
      near.fill();
    }
    near.strokeStyle = css(shadeOf(s, 0x8a7a50, 0.95), 0.8);
    near.lineWidth = 0.5 * u;
    near.beginPath();
    for (let i = 0; i < 40; i++) {
      const x = r() * W;
      const y = range(r, groundTop + 4 * u, H);
      near.moveTo(x, y);
      near.lineTo(x + range(r, -1.4, 1.4) * u, y - range(r, 2, 4) * u);
    }
    near.stroke();
    // The dock, seen from its shore end, narrowing toward the water.
    const dx = left ? W * range(r, 0.62, 0.74) : W * range(r, 0.26, 0.38);
    const d0 = groundTop + 3 * u;
    const d1 = groundTop - 12 * u;
    const nw = 9 * u;
    const fw = 6 * u;
    const wood = shadeOf(s, 0xa88458, 0.95);
    near.fillStyle = css(darken(wood, 0.45));
    for (const sx of [-1, 1]) {
      near.fillRect(dx + sx * fw - 0.7 * u, d1, 1.4 * u, 4.6 * u);
      near.fillStyle = css(darken(wood, 0.45), 0.3);
      near.fillRect(dx + sx * fw - 0.7 * u, d1 + 4.6 * u, 1.4 * u, 3 * u);
      near.fillStyle = css(darken(wood, 0.45));
    }
    near.fillStyle = css(darken(wood, 0.3));
    near.fillRect(dx - fw, d1, fw * 2, 1.6 * u);
    near.fillStyle = vgrad(near, d1, d0, lighten(wood, 0.05), darken(wood, 0.05));
    near.beginPath();
    near.moveTo(dx - fw, d1);
    near.lineTo(dx + fw, d1);
    near.lineTo(dx + nw, d0);
    near.lineTo(dx - nw, d0);
    near.closePath();
    near.fill();
    near.fillStyle = css(darken(wood, 0.3), 0.55);
    for (let k = 1; k < 10; k++) {
      const t = Math.pow(k / 10, 1.25);
      const y = d1 + (d0 - d1) * t;
      const hw2 = fw + (nw - fw) * t;
      near.fillRect(dx - hw2, y, hw2 * 2, 0.35 * u);
    }
    near.fillStyle = css(shadeOf(s, 0xf6f9ff, 0.95), 0.8);
    near.fillRect(dx - fw, d1 - 0.2 * u, fw * 2, 0.5 * u);
    const postC = css(darken(wood, 0.4));
    near.fillStyle = postC;
    for (const sx of [-1, 1]) near.fillRect(dx + sx * fw - 0.8 * u, d1 - 3.4 * u, 1.6 * u, 3.6 * u);
    s.perches.push({ x: dx - fw, y: d1 - 3.6 * u, layer: "near" }, { x: dx + fw, y: d1 - 3.6 * u, layer: "near" });
    // A lantern hung on the far post, lit after dark.
    const lx = dx + dir * fw;
    near.fillStyle = postC;
    near.fillRect(lx - 0.3 * u, d1 - 7.4 * u, 0.6 * u, 4.2 * u);
    near.fillRect(lx - 1.4 * u, d1 - 7.6 * u, 2.8 * u, 0.6 * u);
    near.fillStyle = L.lamps ? css(rgb(0xffd890)) : css(shadeOf(s, 0xd8dcd8, 0.95));
    near.fillRect(lx + dir * 1.1 * u - 0.9 * u, d1 - 7 * u, 1.8 * u, 2.4 * u);
    if (L.lamps) {
      lamp(s, lx + dir * 1.1 * u, d1 - 5.8 * u, lr, 0xffd890, 1.8, "near");
      lightColumn(near, s, lr, lx + dir * 1.1 * u, d1 + 2 * u, groundTop - 0.5 * u, rgb(0xffd890), 2.4 * u, 0.5);
    }
    s.spots.push({ kind: "lamp", x: lx, y: d1 - 5 * u, w: 6 * u, h: 8 * u });
    // The rowboat, tied alongside.
    const rbx = dx - dir * (fw + 13 * u);
    const rwl = groundTop - 6 * u;
    rowboat(near, s, rbx, rwl, 20 * u, shadeOf(s, pick(r, [0xb8402e, 0x2e6a8a, 0x3a7a5a]), 0.95), 0.95, true);
    near.strokeStyle = css(shadeOf(s, 0xd8c8a0, 0.95));
    near.lineWidth = 0.5 * u;
    near.beginPath();
    near.moveTo(rbx + dir * 9 * u, rwl - 3.4 * u);
    near.quadraticCurveTo(rbx + dir * 12 * u, rwl - 1 * u, dx - dir * fw, d1 - 2 * u);
    near.stroke();
    s.spots.push({ kind: "boat", x: rbx, y: rwl - 2 * u, w: 22 * u, h: 8 * u });
    // A snowy boulder at the far end from the dock.
    const bx = left ? W * range(r, 0.08, 0.2) : W * range(r, 0.8, 0.92);
    const bw = 13 * u;
    near.fillStyle = vgrad(near, groundTop - 7 * u, groundTop + 3 * u, shadeOf(s, 0x8a8c96, 0.95), shadeOf(s, 0x5a5c66, 0.95));
    near.beginPath();
    near.moveTo(bx - bw / 2, groundTop + 3 * u);
    near.bezierCurveTo(bx - bw * 0.6, groundTop - 4 * u, bx - bw * 0.1, groundTop - 8 * u, bx + bw * 0.2, groundTop - 7 * u);
    near.bezierCurveTo(bx + bw * 0.5, groundTop - 6 * u, bx + bw * 0.6, groundTop, bx + bw / 2, groundTop + 3 * u);
    near.closePath();
    near.fill();
    near.fillStyle = css(shadeOf(s, 0xf6f9ff, 0.95));
    near.beginPath();
    near.ellipse(bx - bw * 0.02, groundTop - 6.6 * u, bw * 0.38, 1.6 * u, -0.08, 0, TAU);
    near.fill();
    s.spots.push({ kind: "rock", x: bx, y: groundTop - 2 * u, w: bw, h: 11 * u });
    s.perches.push({ x: bx, y: groundTop - 7.6 * u, layer: "near" });

    // Front: a snowy fir bough over one corner.
    firBough(front, s, r, !left);
    attachDiscovery(s, "lake", { x: dx, y: d1 + 1 * u, layer: "near", altX: dx + (left ? -14 : 14) * u, altY: d1 + 1 * u });
    s.drift = "snow";
    s.birds = !L.lamps;
    s.life = ["ducks", "fish", "deer", "owl", "smoke"];
  },
};

// --- 3. Lantern market ------------------------------------------------------------

const LANTERNS = [0xd8402a, 0xe8602a, 0xf2a03a, 0xf4e6c4, 0xe86a8a, 0xd8402a];

/** A paper lantern hung from (x, y): caps, a ribbed body and a tassel; lit from inside after dark. */
function paperLantern(ctx: Ctx, s: Scene, x: number, y: number, w: number, h: number, color: number, depth: number, lit: boolean) {
  const { u } = s;
  const cap = css(shadeOf(s, 0x2a2220, depth));
  const cy = y + h / 2;
  ctx.fillStyle = cap;
  ctx.fillRect(x - w * 0.28, y, w * 0.56, h * 0.12);
  ctx.fillRect(x - w * 0.28, y + h * 0.88, w * 0.56, h * 0.12);
  const body = lit ? mix(rgb(color), rgb(0xffa040), 0.3) : shadeOf(s, color, depth);
  if (lit) {
    const halo = ctx.createRadialGradient(x, cy, 0, x, cy, w * 2.4);
    halo.addColorStop(0, css(rgb(0xffb860), 0.42));
    halo.addColorStop(1, css(rgb(0xffb860), 0));
    ctx.fillStyle = halo;
    ctx.fillRect(x - w * 2.4, cy - w * 2.4, w * 4.8, w * 4.8);
    const g = ctx.createRadialGradient(x, cy, 0, x, cy, w * 0.55);
    g.addColorStop(0, css(rgb(0xfff2c8)));
    g.addColorStop(0.45, css(lighten(body, 0.3)));
    g.addColorStop(1, css(body));
    ctx.fillStyle = g;
  } else ctx.fillStyle = css(body);
  ctx.beginPath();
  ctx.ellipse(x, cy, w / 2, h * 0.42, 0, 0, TAU);
  ctx.fill();
  if (w > 2.6 * u) {
    ctx.strokeStyle = css(darken(body, 0.35), 0.35);
    ctx.lineWidth = Math.max(0.3, 0.25 * u);
    ctx.beginPath();
    for (const f of [-0.5, 0, 0.5]) {
      ctx.moveTo(x - w * 0.46 * Math.sqrt(1 - f * f * 0.8), cy + f * h * 0.36);
      ctx.lineTo(x + w * 0.46 * Math.sqrt(1 - f * f * 0.8), cy + f * h * 0.36);
    }
    ctx.stroke();
    ctx.fillStyle = css(lighten(body, 0.4), lit ? 0.5 : 0.35);
    ctx.beginPath();
    ctx.ellipse(x - w * 0.18, cy - h * 0.1, w * 0.1, h * 0.24, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = cap;
  ctx.lineWidth = Math.max(0.3, 0.3 * u);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h + h * 0.3);
  ctx.stroke();
}

/** A string of lanterns sagging between two points; returns where each one hangs. */
function lanternString(ctx: Ctx, s: Scene, r: Rng, x0: number, y0: number, x1: number, y1: number, sag: number, step: number, lw: number, depth: number, layer: LayerName) {
  const { u, light: L } = s;
  const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag];
  ctx.strokeStyle = css(shadeOf(s, 0x2a2420, depth), 0.9);
  ctx.lineWidth = Math.max(0.35, 0.35 * u);
  ctx.beginPath();
  for (let i = 0; i <= 30; i++) {
    const [x, y] = at(i / 30);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  const count = Math.max(2, Math.round(Math.abs(x1 - x0) / step));
  const lit = L.lamps;
  for (let i = 1; i < count; i++) {
    const t = (i + range(r, -0.15, 0.15)) / count;
    const [x, y] = at(t);
    const c = pick(r, LANTERNS);
    const k = range(r, 0.85, 1.1);
    ctx.strokeStyle = css(shadeOf(s, 0x2a2420, depth));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 1 * u);
    ctx.stroke();
    paperLantern(ctx, s, x, y + 1 * u, lw * k, lw * 1.25 * k, c, depth, lit);
    if (lit) s.lamps.push({ x, y: y + 1 * u + lw * 0.62 * k, phase: (x * 0.37) % TAU, color: mix(rgb(c), rgb(0xffc070), 0.6), size: lw * 0.9 * k, blink: false, on: true, layer });
  }
}

/** Abstract brush marks on a sign, standing in for lettering. */
function glyphs(ctx: Ctx, x: number, y: number, w: number, h: number, n: number, color: string, vertical: boolean, r: Rng) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.4, Math.min(w, h) * (vertical ? 0.12 : 0.1));
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const cx = vertical ? x + w / 2 : x + ((i + 0.5) / n) * w;
    const cy = vertical ? y + ((i + 0.5) / n) * h : y + h / 2;
    const sz = (vertical ? w : h) * 0.32;
    for (let k = 0; k < 3; k++) {
      const a = r() * TAU;
      const ox = range(r, -0.4, 0.4) * sz;
      const oy = range(r, -0.4, 0.4) * sz;
      ctx.moveTo(cx + ox - Math.cos(a) * sz * 0.6, cy + oy - Math.sin(a) * sz * 0.6);
      ctx.lineTo(cx + ox + Math.cos(a) * sz * 0.6, cy + oy + Math.sin(a) * sz * 0.6);
    }
  }
  ctx.stroke();
  ctx.lineCap = "butt";
}

type Goods = "fruit" | "lanterns" | "pottery" | "sweets" | "toys" | "grill" | "flowers";

/**
 * A market stall: two posts, a counter with a cloth front, its goods, a striped
 * awning with a scalloped edge and a signboard over it.
 */
function stall(ctx: Ctx, s: Scene, r: Rng, lr: Rng, x0: number, x1: number, base: number, goods: Goods, wheels: [number, number, RGB][]) {
  const { u, light: L } = s;
  const depth = 0.95;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const top = base - 25 * u;
  const counter = base - 9 * u;
  const wood = shadeOf(s, 0x6a4a32, depth);
  // The shaded inside, a shelf, and a lantern lighting it.
  ctx.fillStyle = css(shadeOf(s, 0x3a2a22, depth));
  ctx.fillRect(x0 + 1 * u, top, w - 2 * u, counter - top);
  ctx.fillStyle = css(darken(wood, 0.15));
  ctx.fillRect(x0 + 1 * u, counter - 9 * u, w - 2 * u, 0.8 * u);
  if (L.lamps) {
    const g = ctx.createRadialGradient(cx, top + 6 * u, 0, cx, top + 6 * u, w * 0.6);
    g.addColorStop(0, css(rgb(0xffc870), 0.85));
    g.addColorStop(1, css(rgb(0xffa850), 0.25));
    ctx.fillStyle = g;
    ctx.fillRect(x0 + 1 * u, top, w - 2 * u, counter - top);
  }
  // Goods on the shelf at the back.
  for (let x = x0 + 3 * u; x < x1 - 3 * u; x += 3.2 * u) {
    const c = shadeOf(s, pick(r, [0xc8a070, 0x8aa0c0, 0xd06a4a, 0xe8d8b0, 0x7a9a6a]), depth);
    ctx.fillStyle = css(darken(c, 0.25));
    ctx.fillRect(x, counter - 9 * u - range(r, 2, 3.4) * u, 2.4 * u, 3.4 * u);
  }
  // Posts.
  ctx.fillStyle = css(wood);
  ctx.fillRect(x0, top - 2 * u, 1.6 * u, base - top + 2 * u);
  ctx.fillRect(x1 - 1.6 * u, top - 2 * u, 1.6 * u, base - top + 2 * u);
  // Goods on the counter.
  const ct = counter;
  if (goods === "fruit") {
    for (let b = 0; b < 3; b++) {
      const bx = x0 + w * (0.2 + b * 0.3);
      ctx.fillStyle = css(shadeOf(s, 0xb88a50, depth));
      ctx.fillRect(bx - 5 * u, ct - 2 * u, 10 * u, 2 * u);
      const fc = pick(r, [0xf08a2a, 0xd8302a, 0xf2d040, 0x8ac040, 0xa04a8a]);
      for (let k = 0; k < 9; k++) {
        const row = k < 5 ? 0 : k < 8 ? 1 : 2;
        const n = [5, 3, 1][row];
        const i = row === 0 ? k : row === 1 ? k - 5 : 0;
        circle(ctx, bx + (i - (n - 1) / 2) * 1.9 * u, ct - 2.4 * u - row * 1.6 * u, 1.05 * u, css(shadeOf(s, fc, depth)));
      }
      circle(ctx, bx - 1.5 * u, ct - 3 * u, 0.4 * u, css(lighten(shadeOf(s, fc, depth), 0.5), 0.8));
    }
  } else if (goods === "pottery") {
    for (let x = x0 + 4 * u; x < x1 - 4 * u; x += range(r, 4, 6) * u) {
      const c = shadeOf(s, pick(r, [0xe8eef4, 0x3a5a9a, 0xc8a070, 0x6a8a7a, 0xa84a3a]), depth);
      const tall = chance(r, 0.4);
      ctx.fillStyle = css(c);
      ctx.beginPath();
      if (tall) {
        ctx.ellipse(x, ct - 3 * u, 1.7 * u, 3 * u, 0, 0, TAU);
        ctx.fill();
        ctx.fillRect(x - 0.7 * u, ct - 7 * u, 1.4 * u, 1.6 * u);
      } else {
        ctx.ellipse(x, ct - 1.4 * u, 2.2 * u, 1.4 * u, 0, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = css(lighten(c, 0.4), 0.5);
      ctx.fillRect(x - 1 * u, ct - (tall ? 4 : 1.2) * u, 0.5 * u, 1.2 * u);
    }
  } else if (goods === "sweets") {
    for (let x = x0 + 4 * u; x < x1 - 4 * u; x += 5 * u) {
      ctx.fillStyle = css(shadeOf(s, 0xdfeef0, depth), 0.75);
      ctx.fillRect(x - 1.8 * u, ct - 5.4 * u, 3.6 * u, 5.4 * u);
      ctx.fillStyle = css(shadeOf(s, 0xc8a050, depth));
      ctx.fillRect(x - 1.9 * u, ct - 6.2 * u, 3.8 * u, 0.9 * u);
      for (let k = 0; k < 7; k++) circle(ctx, x + range(r, -1.2, 1.2) * u, ct - range(r, 0.6, 3.6) * u, 0.55 * u, css(shadeOf(s, pick(r, [0xf08aa0, 0xf2d040, 0x8ad0f0, 0xa0e070, 0xffffff]), depth)));
    }
  } else if (goods === "toys") {
    // Pinwheels on sticks; they turn in the breeze.
    for (let x = x0 + 5 * u; x < x1 - 4 * u; x += range(r, 5, 7) * u) {
      const hy = ct - range(r, 7, 11) * u;
      ctx.strokeStyle = css(shadeOf(s, 0xc8b080, depth));
      ctx.lineWidth = 0.4 * u;
      ctx.beginPath();
      ctx.moveTo(x, ct);
      ctx.lineTo(x, hy);
      ctx.stroke();
      wheels.push([x, hy, shadeOf(s, pick(r, [0xe84a4a, 0x3a8ad8, 0xf2c040, 0x4ab06a, 0xe86ab0]), depth)]);
    }
    ctx.fillStyle = css(shadeOf(s, 0xb88a50, depth));
    ctx.fillRect(x0 + 2 * u, ct - 1.4 * u, w - 4 * u, 1.4 * u);
  } else if (goods === "grill") {
    const gx = x0 + w * 0.35;
    ctx.fillStyle = css(shadeOf(s, 0x2a2a2e, depth));
    ctx.fillRect(gx - 9 * u, ct - 2.6 * u, 18 * u, 2.6 * u);
    const coal = L.lamps ? rgb(0xff8a3a) : shadeOf(s, 0xc8502a, depth);
    ctx.fillStyle = css(coal);
    ctx.fillRect(gx - 8 * u, ct - 2.6 * u, 16 * u, 0.8 * u);
    ctx.strokeStyle = css(shadeOf(s, 0xd8c09a, depth));
    ctx.lineWidth = 0.35 * u;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      ctx.moveTo(gx - 7 * u + k * 2.8 * u, ct - 2.8 * u);
      ctx.lineTo(gx - 6 * u + k * 2.8 * u, ct - 7 * u);
    }
    ctx.stroke();
    for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) circle(ctx, gx - 6.8 * u + k * 2.8 * u + j * 0.25 * u, ct - 3.6 * u - j * 1.1 * u, 0.55 * u, css(shadeOf(s, 0xa8603a, depth)));
    if (L.lamps) lamp(s, gx, ct - 2.4 * u, lr, 0xff9a4a, 2.2, "near");
    s.chimneys.push({ x: gx, y: ct - 6 * u, layer: "near" });
    // Bottles at the other end.
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = css(shadeOf(s, pick(r, [0x3a6a4a, 0x8a5a2a, 0xe8e0d0]), depth));
      ctx.fillRect(x1 - 8 * u + k * 2 * u, ct - 4.4 * u, 1.2 * u, 4.4 * u);
    }
  } else if (goods === "flowers") {
    for (let x = x0 + 5 * u; x < x1 - 4 * u; x += 6 * u) {
      ctx.fillStyle = css(shadeOf(s, 0x8a96a0, depth));
      ctx.fillRect(x - 2 * u, ct - 3 * u, 4 * u, 3 * u);
      const fc = pick(r, [0xf2c040, 0xe84a6a, 0xffffff, 0xb08ae0, 0xf08a3a]);
      for (let k = 0; k < 6; k++) circle(ctx, x + range(r, -2.2, 2.2) * u, ct - range(r, 3.6, 6.4) * u, range(r, 0.8, 1.2) * u, css(shadeOf(s, fc, depth)));
      for (let k = 0; k < 3; k++) circle(ctx, x + range(r, -2, 2) * u, ct - range(r, 3, 4.4) * u, 0.7 * u, css(shadeOf(s, 0x4a8a3a, depth)));
    }
  } else {
    // A lantern seller: lanterns for sale hung along the front.
    for (let x = x0 + 5 * u; x < x1 - 4 * u; x += 5.6 * u) {
      const lc = pick(r, LANTERNS);
      const lit = L.lamps && lr() < 0.7;
      ctx.strokeStyle = css(shadeOf(s, 0x2a2420, depth));
      ctx.lineWidth = 0.3 * u;
      ctx.beginPath();
      ctx.moveTo(x, top + 1 * u);
      ctx.lineTo(x, top + 3 * u);
      ctx.stroke();
      paperLantern(ctx, s, x, top + 3 * u, 4 * u, 5 * u, lc, depth, lit);
      if (lit) s.lamps.push({ x, y: top + 5.8 * u, phase: lr() * TAU, color: mix(rgb(lc), rgb(0xffd890), 0.5), size: 3.2 * u, blink: false, on: true, layer: "near" });
    }
    for (let x = x0 + 4 * u; x < x1 - 4 * u; x += 4.6 * u) {
      ctx.fillStyle = css(shadeOf(s, pick(r, LANTERNS), depth));
      ctx.fillRect(x - 1.6 * u, ct - 2 * u, 3.2 * u, 2 * u);
    }
  }
  // The counter and its cloth.
  const cloth = shadeOf(s, pick(r, [0x2a4a7a, 0x8a2a2a, 0x3a5a3a, 0xe8dcc4, 0x5a3a6a]), depth);
  ctx.fillStyle = css(shadeOf(s, 0x8a6440, depth));
  ctx.fillRect(x0 - 0.6 * u, ct, w + 1.2 * u, 1.2 * u);
  ctx.fillStyle = vgrad(ctx, ct + 1.2 * u, base, cloth, darken(cloth, 0.2));
  ctx.fillRect(x0 + 0.4 * u, ct + 1.2 * u, w - 0.8 * u, base - ct - 1.2 * u);
  ctx.fillStyle = css(lighten(cloth, 0.5), 0.5);
  for (let x = x0 + 3 * u; x < x1 - 2 * u; x += 6 * u) circle(ctx, x, ct + 4.6 * u, 0.9 * u, css(lighten(cloth, 0.5), 0.45));
  // The striped awning with a scalloped edge.
  const a0 = top - 6 * u;
  const a1 = top + 1 * u;
  const stripe = shadeOf(s, pick(r, [0xd8402a, 0x2a6ab0, 0x3a8a5a, 0xe8902a, 0x8a3a7a]), depth);
  const pale = shadeOf(s, 0xf6efe0, depth);
  const sw = 3.2 * u;
  const left = x0 - 3 * u;
  const right = x1 + 3 * u;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0 - 1 * u, a0);
  ctx.lineTo(x1 + 1 * u, a0);
  ctx.lineTo(right, a1);
  for (let x = right; x > left; x -= sw) ctx.arc(x - sw / 2, a1, sw / 2, 0, Math.PI);
  ctx.closePath();
  ctx.clip();
  for (let x = left, i = 0; x < right; x += sw, i++) {
    ctx.fillStyle = css(i % 2 ? pale : stripe);
    ctx.beginPath();
    ctx.moveTo(cx + (x - cx) * 0.9, a0 - 1);
    ctx.lineTo(cx + (x + sw - cx) * 0.9, a0 - 1);
    ctx.lineTo(x + sw, a1 + sw);
    ctx.lineTo(x, a1 + sw);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = css(darken(stripe, 0.4), 0.18);
  ctx.fillRect(left, a1 - 1.6 * u, right - left, 3.4 * u);
  ctx.restore();
  // The signboard on top.
  const sbw = Math.min(w * 0.6, 26 * u);
  const sbh = 5 * u;
  const sby = a0 - sbh - 0.6 * u;
  ctx.fillStyle = css(darken(wood, 0.2));
  ctx.fillRect(cx - sbw / 2 + 1.5 * u, sby + sbh - 0.2 * u, 0.8 * u, 1.2 * u);
  ctx.fillRect(cx + sbw / 2 - 2.3 * u, sby + sbh - 0.2 * u, 0.8 * u, 1.2 * u);
  ctx.fillStyle = css(shadeOf(s, pick(r, [0xe8d4a8, 0x2a2420, 0xb8402a]), depth));
  ctx.fillRect(cx - sbw / 2, sby, sbw, sbh);
  ctx.strokeStyle = css(darken(wood, 0.3));
  ctx.lineWidth = 0.5 * u;
  ctx.strokeRect(cx - sbw / 2, sby, sbw, sbh);
  glyphs(ctx, cx - sbw / 2 + 1.5 * u, sby + 0.6 * u, sbw - 3 * u, sbh - 1.2 * u, Math.max(2, Math.round(sbw / (5 * u))), css(shadeOf(s, 0x4a2a1a, depth), 0.85), false, r);
  s.spots.push({ kind: "sign", x: cx, y: sby + sbh / 2, w: sbw + 2 * u, h: sbh + 3 * u });
  s.perches.push({ x: cx + range(r, -0.3, 0.3) * sbw, y: sby, layer: "near" });
}

/** A two storey shop front behind the stalls: a tiled eave, a lattice window above, a curtain in the door. */
function shopFront(ctx: Ctx, s: Scene, r: Rng, lr: Rng, x: number, base: number, w: number, h: number, depth: number) {
  const { u, light: L } = s;
  const wood = shadeOf(s, 0x4a3428, depth);
  const plaster = shadeOf(s, pick(r, [0xe8dcc4, 0xd8c8a8, 0xc8b8a0]), depth);
  const tile = shadeOf(s, 0x3a4252, depth);
  const mid = base - h * 0.5;
  ctx.fillStyle = css(wood);
  ctx.fillRect(x, base - h, w, h);
  ctx.fillStyle = css(plaster);
  ctx.fillRect(x + 1.2 * u, base - h + 2 * u, w - 2.4 * u, h * 0.5 - 4 * u);
  // Lattice window upstairs.
  const lw = w * 0.56;
  const lx = x + (w - lw) / 2;
  const ly = base - h + 4 * u;
  const lh = h * 0.5 - 8 * u;
  const lit = L.windows && lr() < 0.8;
  ctx.fillStyle = lit ? css(rgb(0xffd890)) : css(shadeOf(s, 0x3a2e28, depth));
  ctx.fillRect(lx, ly, lw, lh);
  if (lit) lamp(s, lx + lw / 2, ly + lh / 2, lr, 0xffc870, 2.4, "mid");
  ctx.fillStyle = css(wood);
  for (let k = lx; k < lx + lw; k += 1.4 * u) ctx.fillRect(k, ly, 0.45 * u, lh);
  // The eave between the storeys and the roof.
  const eave = (y: number, over: number) => {
    ctx.fillStyle = css(tile);
    ctx.beginPath();
    ctx.moveTo(x - over, y);
    ctx.quadraticCurveTo(x + w / 2, y - 1 * u, x + w + over, y);
    ctx.lineTo(x + w + over * 0.6, y - 3.4 * u);
    ctx.lineTo(x - over * 0.6, y - 3.4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = css(lighten(tile, 0.18));
    ctx.fillRect(x - over * 0.6, y - 3.6 * u, w + over * 1.2, 0.7 * u);
  };
  // Ground floor: an open front in shadow and a curtain across the door.
  ctx.fillStyle = css(shadeOf(s, 0x241c18, depth));
  ctx.fillRect(x + 1.2 * u, mid + 1 * u, w - 2.4 * u, h * 0.5 - 1 * u);
  if (L.windows) {
    ctx.fillStyle = css(rgb(0xffc870), 0.5);
    ctx.fillRect(x + 1.2 * u, mid + 1 * u, w - 2.4 * u, h * 0.5 - 1 * u);
  }
  const curtain = shadeOf(s, pick(r, [0x2a3a6a, 0x6a2a2a, 0x2a4a3a, 0x4a3a5a]), depth);
  const cw = w * 0.6;
  const cx0 = x + (w - cw) / 2;
  ctx.fillStyle = css(curtain);
  ctx.fillRect(cx0, mid + 1 * u, cw, h * 0.22);
  ctx.fillStyle = css(shadeOf(s, 0x241c18, depth));
  ctx.fillRect(cx0 + cw / 2 - 0.3 * u, mid + 3 * u, 0.6 * u, h * 0.22 - 2 * u);
  circle(ctx, cx0 + cw / 2, mid + 1 * u + h * 0.1, Math.min(cw, h * 0.2) * 0.22, css(lighten(curtain, 0.7), 0.9));
  eave(mid + 1 * u, 2 * u);
  eave(base - h + 1 * u, 3 * u);
  ctx.fillStyle = css(tile);
  ctx.beginPath();
  ctx.moveTo(x - 1 * u, base - h - 2.4 * u);
  ctx.lineTo(x + w * 0.1, base - h - 7 * u);
  ctx.lineTo(x + w * 0.9, base - h - 7 * u);
  ctx.lineTo(x + w + 1 * u, base - h - 2.4 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x + w * 0.08, base - h - 8 * u, w * 0.84, 1.2 * u);
  s.spots.push({ kind: "house", x: x + w / 2, y: base - h / 2, w: w - 2 * u, h: h - 4 * u, layer: "mid" });
  s.perches.push({ x: x + w * range(r, 0.2, 0.8), y: base - h - 8 * u, layer: "mid" });
}

const market: PlaceDef = {
  kind: "market",
  name: "Lantern market",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene) {
    const r = placeRng(s);
    const { W, H, horizon, groundTop, u, light: L } = s;
    const lr = seeded(Math.floor(r() * 1e9));

    // Far: blue hills and the roofs of the old town, a tall gate tower above them.
    const hills: number[] = [];
    for (let x = -4, p = r() * TAU; x <= W + 4; x += 2) hills.push(horizon - 18 * u - Math.sin(x / W * 5 + p) * 6 * u - Math.sin(x / W * 13 + p * 2) * 2 * u);
    far.fillStyle = css(shadeOf(s, 0x7a8cb0, 0.08));
    far.beginPath();
    far.moveTo(-4, H);
    hills.forEach((y, i) => far.lineTo(-4 + i * 2, y));
    far.lineTo(W + 4, H);
    far.closePath();
    far.fill();
    const roofC = shadeOf(s, 0x5a6684, 0.22);
    for (let x = -6; x < W + 6; ) {
      const w = range(r, 14, 26) * u;
      const top = horizon - range(r, 4, 14) * u;
      far.fillStyle = css(roofC);
      far.beginPath();
      far.moveTo(x - 2 * u, top + 3 * u);
      far.quadraticCurveTo(x + w / 2, top + 1 * u, x + w + 2 * u, top + 3 * u);
      far.lineTo(x + w * 0.85, top - 2 * u);
      far.lineTo(x + w * 0.15, top - 2 * u);
      far.closePath();
      far.fill();
      far.fillRect(x, top + 2.5 * u, w, horizon + 20 * u - top);
      x += w + range(r, -1, 2) * u;
    }
    const tx = W * (chance(r, 0.5) ? range(r, 0.15, 0.35) : range(r, 0.65, 0.85));
    const towerC = css(shadeOf(s, 0x4a5272, 0.3));
    far.fillStyle = towerC;
    for (let i = 0; i < 3; i++) {
      const y = horizon - 12 * u - i * 11 * u;
      const tw = (16 - i * 3) * u;
      far.fillRect(tx - tw * 0.35, y - 9 * u, tw * 0.7, 10 * u);
      far.beginPath();
      far.moveTo(tx - tw * 0.75, y - 8 * u);
      far.quadraticCurveTo(tx, y - 11 * u, tx + tw * 0.75, y - 8 * u);
      far.lineTo(tx + tw * 0.4, y - 12 * u);
      far.lineTo(tx - tw * 0.4, y - 12 * u);
      far.closePath();
      far.fill();
    }
    far.fillRect(tx - 0.3 * u, horizon - 52 * u, 0.6 * u, 8 * u);
    for (let i = 0; i < 3; i++) {
      const y = horizon - 12 * u - i * 11 * u - 5 * u;
      far.fillStyle = L.windows ? css(rgb(0xffcf80), 0.9) : css(shadeOf(s, 0x2a3048, 0.3));
      far.fillRect(tx - 1.6 * u, y, 3.2 * u, 2 * u);
    }
    if (L.lamps) lamp(s, tx, horizon - 40 * u, lr, 0xffcf80, 1.6, "far");

    // Mid: shop fronts along the back of the street, a string of small lanterns before them.
    for (let x = -8 * u; x < W + 8 * u; ) {
      const w = range(r, 26, 36) * u;
      shopFront(mid, s, r, lr, x, groundTop + 1 * u, w, range(r, 34, 44) * u, 0.66);
      x += w + range(r, 0, 3) * u;
    }
    lanternString(mid, s, r, -6, groundTop - 33 * u, W + 6, groundTop - 31 * u, 5 * u, 9 * u, 2.6 * u, 0.7, "mid");

    // Near: stone paving and a row of stalls along the back of it.
    ground(near, s, 0xb4a690, 0x8a7c68);
    near.strokeStyle = css(darken(shadeOf(s, 0x8a7c68, 1), 0.3), 0.3);
    near.lineWidth = 0.5;
    for (let row = 0, y = groundTop + 4 * u; y < H; row++) {
      const rh = (4 + ((y - groundTop) / (H - groundTop)) * 4) * u;
      near.beginPath();
      near.moveTo(0, y);
      near.lineTo(W, y);
      for (let x = (row % 2) * 7 * u; x < W; x += 14 * u) {
        near.moveTo(x, y);
        near.lineTo(x, y + rh);
      }
      near.stroke();
      y += rh;
    }
    const base = groundTop + 2 * u;
    const kinds: Goods[] = ["fruit", "lanterns", "pottery", "sweets", "toys", "flowers"];
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    const wheels: [number, number, RGB][] = [];
    const count = W > 300 * u ? 4 : 3;
    const slot = W / count;
    const grillAt = Math.floor(r() * count);
    for (let i = 0; i < count; i++) {
      const sw = range(r, 0.6, 0.72) * slot;
      const x0 = slot * i + (slot - sw) / 2 + range(r, -4, 4) * u;
      stall(near, s, r, lr, x0, x0 + sw, base, i === grillAt ? "grill" : kinds[i], wheels);
      if (L.lamps) {
        const g = near.createRadialGradient(x0 + sw / 2, base + 4 * u, 0, x0 + sw / 2, base + 4 * u, sw * 0.7);
        g.addColorStop(0, css(rgb(0xffc070), 0.4));
        g.addColorStop(1, css(rgb(0xffc070), 0));
        near.fillStyle = g;
        near.fillRect(x0 - sw * 0.2, base - 2 * u, sw * 1.4, sw * 0.7);
        if (s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm") {
          const streak = near.createLinearGradient(0, base, 0, Math.min(H, base + 18 * u));
          streak.addColorStop(0, css(rgb(0xffd078), 0.26));
          streak.addColorStop(1, css(rgb(0xffd078), 0));
          near.fillStyle = streak;
          near.fillRect(x0 + sw * 0.28, base, sw * 0.44, Math.min(H - base, 18 * u));
        }
      }
    }
    s.spots.push({ kind: "lamp", x: W / 2, y: groundTop - 32 * u, w: W, h: 8 * u, layer: "mid" });
    if (wheels.length) {
      s.anims.push({
        layer: "near",
        draw(c, t) {
          for (const [x, y, col] of wheels) {
            const a0 = t * 4 + x;
            c.fillStyle = css(col);
            for (let k = 0; k < 4; k++) {
              const a = a0 + (k * Math.PI) / 2;
              c.beginPath();
              c.moveTo(x, y);
              c.lineTo(x + Math.cos(a) * 2.2 * u, y + Math.sin(a) * 2.2 * u);
              c.lineTo(x + Math.cos(a + 0.9) * 1.6 * u, y + Math.sin(a + 0.9) * 1.6 * u);
              c.closePath();
              c.fill();
            }
            c.fillStyle = "rgba(255,255,255,0.9)";
            c.fillRect(x - 0.3 * u, y - 0.3 * u, 0.6 * u, 0.6 * u);
          }
        },
      });
    }

    // A string of big lanterns over the street, hung between two poles at the edges.
    lanternString(near, s, r, -8, groundTop - 50 * u, W + 8, groundTop - 47 * u, 7 * u, 16 * u, 4.4 * u, 0.95, "near");

    // Front: a banner pole at one edge and big lanterns swinging in from the other top corner.
    const left = chance(r, 0.5);
    const px = left ? 5 * u : W - 5 * u;
    const ph = 74 * u;
    front.fillStyle = css(shadeOf(s, 0x5a4030, 1));
    front.fillRect(px - 0.9 * u, H - ph, 1.8 * u, ph);
    front.fillRect(px - 0.9 * u, H - ph, (left ? 9 : -9) * u, 1 * u);
    const banner = shadeOf(s, pick(r, [0xb8302a, 0x2a4a8a, 0xe8d8b8]), 1);
    const bx0 = left ? px + 0.9 * u : px - 8.9 * u;
    front.fillStyle = css(banner);
    front.fillRect(bx0, H - ph + 1 * u, 8 * u, 34 * u);
    front.fillStyle = css(lighten(banner, 0.6), 0.85);
    circle(front, bx0 + 4 * u, H - ph + 7 * u, 2.4 * u, css(lighten(banner, 0.65)));
    glyphs(front, bx0 + 1.5 * u, H - ph + 11 * u, 5 * u, 20 * u, 4, css(lighten(banner, 0.7), 0.9), true, r);
    s.spots.push({ kind: "sign", x: bx0 + 4 * u, y: H - ph + 18 * u, w: 10 * u, h: 36 * u, layer: "front" });
    const cx0 = left ? W + 6 : -6;
    const sy0 = Math.min(s.H * 0.04, 8 * u) + 2 * u;
    lanternString(front, s, r, cx0, sy0, cx0 + (left ? -1 : 1) * W * 0.36, sy0 - 4 * u, 8 * u, 13 * u, 6 * u, 1, "front");
    s.spots.push({ kind: "lamp", x: left ? W - W * 0.18 : W * 0.18, y: sy0 + 8 * u, w: W * 0.36, h: 16 * u, layer: "front" });
    attachDiscovery(s, "market", { x: slot, y: base - 20 * u, layer: "near", altX: W * 0.5, altY: base - 20 * u });
    s.drift = L.lamps ? "motes" : "none";
    s.birds = !L.lamps;
    s.life = ["cat", "crows", "smoke", "moths", "bats"];
  },
};

// --- 4. Tea garden ----------------------------------------------------------------

/** A pine pruned into flat clouds of needles; returns the tops of its pads for birds to land on. */
function cloudPine(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, lean: number, depth: number): [number, number][] {
  const { u } = s;
  const bark = shadeOf(s, 0x4a3a32, depth);
  const tx = x + lean;
  const ty = base - h;
  const qx = x - lean * 0.4;
  const qy = base - h * 0.55;
  const at = (t: number): [number, number] => [(1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * tx, (1 - t) * (1 - t) * base + 2 * (1 - t) * t * qy + t * t * ty];
  ctx.fillStyle = css(bark);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const [px, py] = at(t);
    circle(ctx, px, py, (2.6 - 1.6 * t) * u * (h / (60 * u)), css(bark));
  }
  const green = shadeOf(s, 0x2e5a3a, depth);
  const tops: [number, number][] = [];
  const pads: [number, number, number][] = [];
  const spots = [0.42, 0.6, 0.76, 0.9, 1];
  spots.forEach((t, i) => {
    const [px, py] = at(t);
    const side = i === spots.length - 1 ? 0 : i % 2 ? -1 : 1;
    const reach = side === 0 ? 0 : range(r, 0.22, 0.34) * h;
    const ex = px + side * reach + (lean > 0 ? 1 : -1) * reach * 0.3;
    const ey = py - range(r, 1, 3) * u;
    ctx.strokeStyle = css(bark);
    ctx.lineWidth = 1.1 * u * (h / (60 * u));
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo((px + ex) / 2, py + 2 * u, ex, ey);
    ctx.stroke();
    pads.push([ex, ey, (side === 0 ? 0.2 : 0.17) * h * range(r, 0.85, 1.15)]);
  });
  ctx.lineCap = "butt";
  for (const [px, py, pw] of pads) {
    const ph = pw * 0.36;
    ctx.fillStyle = css(darken(green, 0.25));
    ctx.beginPath();
    ctx.ellipse(px, py + ph * 0.25, pw, ph, 0, 0, TAU);
    ctx.fill();
    for (let k = 0; k < 5; k++) {
      const ox = range(r, -0.6, 0.6) * pw;
      circle(ctx, px + ox, py - ph * 0.1 - (1 - Math.abs(ox) / pw) * ph * 0.4, ph * range(r, 0.55, 0.8), css(green));
    }
    ctx.fillStyle = css(lighten(green, 0.18), 0.85);
    ctx.beginPath();
    ctx.ellipse(px - pw * 0.15, py - ph * 0.55, pw * 0.55, ph * 0.3, 0, 0, TAU);
    ctx.fill();
    tops.push([px, py - ph * 0.8]);
  }
  return tops;
}

/** A maple twig reaching in from a top corner of the front layer, hung with small five-lobed leaves. */
function mapleBranch(ctx: Ctx, s: Scene, r: Rng, left: boolean) {
  const { W, u } = s;
  const x0 = left ? -4 : W + 4;
  const dir = left ? 1 : -1;
  const y0 = s.H * range(r, 0.02, 0.08);
  const len = W * range(r, 0.22, 0.3);
  const at = (t: number): [number, number] => [x0 + dir * len * t, y0 + Math.sin(t * 2.6) * 6 * u + t * 4 * u];
  ctx.strokeStyle = css(shadeOf(s, 0x4a3430, 1));
  ctx.lineCap = "round";
  ctx.lineWidth = 1.6 * u;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const [x, y] = at(i / 20);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  const reds = [0xe0502a, 0xd8402a, 0xf08a30, 0xc83a3a, 0xf2a03a];
  ctx.lineWidth = 0.4 * u;
  for (let i = 0; i < 22; i++) {
    const t = range(r, 0.08, 1);
    const [bx, by] = at(t);
    const hang = range(r, 1.5, 5) * u;
    const lx = bx + range(r, -2, 2) * u;
    const ly = by + hang;
    ctx.strokeStyle = css(shadeOf(s, 0x6a3a2a, 1));
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    const c = s.tint(rgb(pick(r, reds)), 0.5);
    const sz = range(r, 2, 3) * u;
    const rot = range(r, -0.6, 0.6);
    ctx.fillStyle = css(c);
    for (let k = 0; k < 5; k++) {
      const a = rot + Math.PI / 2 + ((k - 2) * Math.PI) / 3.2;
      ctx.beginPath();
      ctx.ellipse(lx + Math.cos(a) * sz * 0.5, ly + Math.sin(a) * sz * 0.5, sz * 0.55, sz * 0.2, a, 0, TAU);
      ctx.fill();
    }
    circle(ctx, lx, ly + sz * 0.2, sz * 0.3, css(c));
  }
  ctx.lineCap = "butt";
}

/** A stone lantern: a footing, a post, a lamp box with a window, a curled roof and a jewel on top. */
function stoneLantern(ctx: Ctx, s: Scene, x: number, base: number, k: number, depth: number, lit: boolean) {
  const { u } = s;
  const stone = shadeOf(s, 0x9a968c, depth);
  const dark = darken(stone, 0.25);
  const U = u * k;
  ctx.fillStyle = css(dark);
  ctx.fillRect(x - 4.4 * U, base - 2 * U, 8.8 * U, 2 * U);
  ctx.fillStyle = css(stone);
  ctx.fillRect(x - 1.5 * U, base - 9 * U, 3 * U, 7 * U);
  ctx.fillRect(x - 3.6 * U, base - 10.4 * U, 7.2 * U, 1.6 * U);
  ctx.fillRect(x - 2.8 * U, base - 15 * U, 5.6 * U, 4.6 * U);
  ctx.fillStyle = lit ? css(rgb(0xffcf70)) : css(shadeOf(s, 0x2a2a2a, depth));
  ctx.fillRect(x - 1.4 * U, base - 14 * U, 2.8 * U, 2.6 * U);
  ctx.fillStyle = css(stone);
  ctx.beginPath();
  ctx.moveTo(x - 6.4 * U, base - 14.6 * U);
  ctx.quadraticCurveTo(x - 5 * U, base - 15.2 * U, x - 3 * U, base - 17.6 * U);
  ctx.lineTo(x + 3 * U, base - 17.6 * U);
  ctx.quadraticCurveTo(x + 5 * U, base - 15.2 * U, x + 6.4 * U, base - 14.6 * U);
  ctx.lineTo(x + 6.6 * U, base - 15.8 * U);
  ctx.lineTo(x - 6.6 * U, base - 15.8 * U);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 1.2 * U, base - 18.8 * U, 2.4 * U, 1.4 * U);
  circle(ctx, x, base - 19.8 * U, 1.1 * U, css(stone));
  // Moss on the roof and the footing.
  ctx.fillStyle = css(shadeOf(s, 0x6a8a4a, depth), 0.7);
  ctx.fillRect(x - 3 * U, base - 17.8 * U, 4 * U, 0.6 * U);
  ctx.fillRect(x - 4.4 * U, base - 2.2 * U, 3 * U, 0.6 * U);
}

const garden: PlaceDef = {
  kind: "garden",
  name: "Tea garden",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene) {
    const r = placeRng(s);
    const { W, H, horizon, groundTop, u, light: L } = s;
    const lr = seeded(Math.floor(r() * 1e9));
    const left = chance(r, 0.5);
    const dir = left ? 1 : -1;
    const X = (f: number) => (left ? W * f : W * (1 - f));

    // Far: soft blue hills and a wood of round trees and tall cedars beyond the garden wall.
    const hills: number[] = [];
    for (let x = -4, p = r() * TAU; x <= W + 4; x += 2) hills.push(horizon - 14 * u - Math.sin((x / W) * 4 + p) * 7 * u - Math.sin((x / W) * 11 + p) * 2 * u);
    far.fillStyle = css(shadeOf(s, 0x7c94b4, 0.1));
    far.beginPath();
    far.moveTo(-4, H);
    hills.forEach((y, i) => far.lineTo(-4 + i * 2, y));
    far.lineTo(W + 4, H);
    far.closePath();
    far.fill();
    for (let i = 0; i < 6; i++) {
      const cx = r() * W;
      const ch = range(r, 26, 40) * u;
      far.fillStyle = css(shadeOf(s, 0x2e5040, 0.36));
      far.beginPath();
      far.moveTo(cx - 6 * u, horizon);
      far.quadraticCurveTo(cx - 5 * u, horizon - ch * 0.7, cx, horizon - ch);
      far.quadraticCurveTo(cx + 5 * u, horizon - ch * 0.7, cx + 6 * u, horizon);
      far.closePath();
      far.fill();
    }
    const wood = [0x3e6a48, 0x4a7a4e, 0x36604a];
    for (let x = -10; x < W + 10; x += 7 * u) circle(far, x, horizon - range(r, 4, 16) * u, range(r, 8, 12) * u, css(shadeOf(s, pick(r, wood), 0.42)));
    far.fillStyle = css(shadeOf(s, 0x3e6a48, 0.42));
    far.fillRect(-6, horizon - 6 * u, W + 12, groundTop - horizon + 6 * u);

    // Mid: a white garden wall under a tiled cap.
    const wb = horizon + 5 * u;
    const wt = wb - 12 * u;
    mid.fillStyle = vgrad(mid, wt, wb, shadeOf(s, 0xf0eadc, 0.62), shadeOf(s, 0xd8d0c0, 0.64));
    mid.fillRect(-6, wt, W + 12, wb - wt);
    // A moss lawn between the wall and the pond, the wall standing on a stone footing.
    mid.fillStyle = vgrad(mid, wb, wb + 10 * u, shadeOf(s, 0x5e8a4a, 0.64), shadeOf(s, 0x6e9a52, 0.68));
    mid.fillRect(-6, wb, W + 12, 12 * u);
    for (let i = 0; i < 40; i++) circle(mid, r() * W, wb + range(r, 1, 10) * u, range(r, 1, 2.6) * u, css(shadeOf(s, pick(r, [0x4e7a40, 0x7aa85a, 0x5a8a44]), 0.66), 0.6));
    mid.fillStyle = css(shadeOf(s, 0x8a8478, 0.64));
    mid.fillRect(-6, wb - 2.4 * u, W + 12, 2.4 * u);
    mid.fillStyle = css(shadeOf(s, 0x5a4636, 0.62));
    for (let x = 4 * u; x < W; x += 24 * u) mid.fillRect(x, wt, 1.4 * u, wb - wt);
    const tile = shadeOf(s, 0x3c4450, 0.62);
    mid.fillStyle = css(tile);
    mid.beginPath();
    mid.moveTo(-6, wt + 1 * u);
    mid.lineTo(W + 6, wt + 1 * u);
    mid.lineTo(W + 6, wt - 2.6 * u);
    mid.lineTo(-6, wt - 2.6 * u);
    mid.closePath();
    mid.fill();
    mid.fillRect(-6, wt - 3.8 * u, W + 12, 1.2 * u);
    mid.fillStyle = css(lighten(tile, 0.2), 0.6);
    for (let x = 0; x < W; x += 2.2 * u) mid.fillRect(x, wt - 2.4 * u, 0.6 * u, 3.2 * u);
    for (let x = 10 * u; x < W - 4 * u; x += 30 * u) s.perches.push({ x, y: wt - 3.8 * u, layer: "mid" });

    // A maple over the wall on the far side of the pond.
    const mx = X(range(r, 0.7, 0.84));
    trunk(mid, mx, wb + 4 * u, wt - 8 * u, 3 * u, shadeOf(s, 0x4a3430, 0.66), dir * -3 * u);
    const maple = shadeOf(s, pick(r, [0xd8442a, 0xe8602a, 0xc83a3a]), 0.66);
    canopy(mid, r, mx - dir * 3 * u, wt - 14 * u, 40 * u, 20 * u, maple, 16);
    canopy(mid, r, mx - dir * 10 * u, wt - 6 * u, 20 * u, 10 * u, shadeOf(s, 0xf09a3a, 0.66), 6);
    s.spots.push({ kind: "tree", x: mx - dir * 4 * u, y: wt - 12 * u, w: 42 * u, h: 24 * u, color: maple, layer: "mid" });

    // The tea house on the near side: a deep roof, paper doors, a round window and a veranda.
    const hx = X(0.17);
    const hb = horizon + 15 * u;
    const hw = 42 * u;
    const hh = 12 * u;
    const x0 = hx - hw / 2;
    const post = shadeOf(s, 0x5a4232, 0.68);
    const paper = L.windows ? rgb(0xffe0a0) : shadeOf(s, 0xf4efe2, 0.68);
    mid.fillStyle = css(shadeOf(s, 0xc8b898, 0.68));
    mid.fillRect(x0, hb - hh, hw, hh);
    if (L.windows) {
      const glow = mid.createRadialGradient(hx, hb - hh / 2, 0, hx, hb - hh / 2, hw * 0.7);
      glow.addColorStop(0, css(rgb(0xffc870), 0.4));
      glow.addColorStop(1, css(rgb(0xffc870), 0));
      mid.fillStyle = glow;
      mid.fillRect(hx - hw * 0.7, hb - hh - hw * 0.4, hw * 1.4, hw * 0.9);
    }
    // Paper doors in a frame.
    const doors = 4;
    const dw = (hw * 0.66) / doors;
    const d0 = left ? x0 + hw * 0.3 : x0 + hw * 0.04;
    for (let i = 0; i < doors; i++) {
      const dx = d0 + i * dw;
      mid.fillStyle = css(paper);
      mid.fillRect(dx, hb - hh + 1 * u, dw, hh - 1 * u);
      mid.fillStyle = css(darken(post, 0.1), 0.7);
      for (let gy = hb - hh + 1 * u; gy < hb; gy += 2 * u) mid.fillRect(dx, gy, dw, 0.25 * u);
      mid.fillRect(dx + dw / 2 - 0.12 * u, hb - hh + 1 * u, 0.25 * u, hh - 1 * u);
      mid.fillStyle = css(post);
      mid.fillRect(dx, hb - hh + 1 * u, 0.5 * u, hh - 1 * u);
    }
    if (L.windows) lamp(s, d0 + dw * 2, hb - hh / 2, lr, 0xffd890, 2.6, "mid");
    // The round window in the side wall.
    const rwx = left ? x0 + hw * 0.15 : x0 + hw * 0.86;
    circle(mid, rwx, hb - hh * 0.55, 3.6 * u, css(post));
    circle(mid, rwx, hb - hh * 0.55, 3 * u, css(paper));
    mid.fillStyle = css(darken(post, 0.1), 0.6);
    mid.fillRect(rwx - 3 * u, hb - hh * 0.55 - 0.15 * u, 6 * u, 0.3 * u);
    mid.fillRect(rwx - 0.15 * u, hb - hh * 0.55 - 3 * u, 0.3 * u, 6 * u);
    mid.fillStyle = css(post);
    for (const px of [x0, x0 + hw * 0.29, x0 + hw - 1 * u]) mid.fillRect(px, hb - hh - 1 * u, 1.2 * u, hh + 1 * u);
    // Veranda.
    mid.fillStyle = css(shadeOf(s, 0x8a6a4a, 0.7));
    mid.fillRect(x0 - 3 * u, hb, hw + 6 * u, 1.6 * u);
    mid.fillStyle = css(shadeOf(s, 0x4a3428, 0.7));
    mid.fillRect(x0 - 3 * u, hb + 1.6 * u, hw + 6 * u, 2.6 * u);
    mid.fillStyle = css(shadeOf(s, 0x8a6a4a, 0.7));
    for (let px = x0 - 2 * u; px < x0 + hw + 3 * u; px += 8 * u) mid.fillRect(px, hb + 1.6 * u, 1 * u, 2.6 * u);
    // The roof: a thick thatch with a tiled ridge.
    const roofC = shadeOf(s, 0x6a5a48, 0.68);
    const rb = hb - hh;
    mid.fillStyle = vgrad(mid, rb - 13 * u, rb, lighten(roofC, 0.08), darken(roofC, 0.12));
    mid.beginPath();
    mid.moveTo(x0 - 7 * u, rb + 1.5 * u);
    mid.quadraticCurveTo(x0 - 2 * u, rb - 2 * u, x0 + 6 * u, rb - 11 * u);
    mid.lineTo(x0 + hw - 6 * u, rb - 11 * u);
    mid.quadraticCurveTo(x0 + hw + 2 * u, rb - 2 * u, x0 + hw + 7 * u, rb + 1.5 * u);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(darken(roofC, 0.3), 0.5);
    mid.fillRect(x0 - 6 * u, rb + 0.2 * u, hw + 12 * u, 1.3 * u);
    mid.fillStyle = css(shadeOf(s, 0x3c4450, 0.68));
    mid.fillRect(x0 + 4 * u, rb - 13 * u, hw - 8 * u, 2.4 * u);
    mid.fillRect(x0 + 3 * u, rb - 13.6 * u, 2 * u, 3 * u);
    mid.fillRect(x0 + hw - 5 * u, rb - 13.6 * u, 2 * u, 3 * u);
    s.spots.push({ kind: "house", x: hx, y: hb - hh / 2 - 2 * u, w: hw, h: hh + 10 * u, layer: "mid" });
    s.perches.push({ x: hx + dir * 8 * u, y: rb - 13 * u, layer: "mid" });
    // A wind chime under the eave on the pond side.
    const chx = left ? x0 + hw + 2 * u : x0 - 2 * u;
    const chy = rb + 1 * u;
    const glass = shadeOf(s, 0x9ad0e8, 0.7);
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        const sw = Math.sin(t * 1.7) * 0.18 + Math.sin(t * 4.1) * 0.05;
        c.save();
        c.translate(chx, chy);
        c.rotate(sw);
        c.fillStyle = css(glass, 0.9);
        c.beginPath();
        c.arc(0, 1.8 * u, 1.5 * u, Math.PI, TAU);
        c.lineTo(1.5 * u, 2.4 * u);
        c.lineTo(-1.5 * u, 2.4 * u);
        c.closePath();
        c.fill();
        c.fillStyle = "rgba(255,255,255,0.8)";
        c.fillRect(-0.15 * u, 2.4 * u, 0.3 * u, 1.2 * u);
        c.fillStyle = "rgba(240,90,80,0.9)";
        c.fillRect(-0.7 * u, 3.6 * u, 1.4 * u, 2.6 * u);
        c.restore();
      },
    });
    s.spots.push({ kind: "chime", x: chx, y: chy + 3 * u, w: 6 * u, h: 8 * u, layer: "mid" });

    // The koi pond, holding the wall and the maple upside down.
    const p0 = X(0.38);
    const p1 = X(0.97);
    const pl = Math.min(p0, p1);
    const pr = Math.max(p0, p1);
    const py0 = wb + 6 * u;
    const pond = new Path2D();
    pond.moveTo(pl + 6 * u, py0);
    pond.bezierCurveTo(pl + (pr - pl) * 0.3, py0 - 1.5 * u, pl + (pr - pl) * 0.6, py0 + 1.5 * u, pr - 8 * u, py0);
    pond.quadraticCurveTo(pr + 2 * u, py0 + 2 * u, pr, groundTop - 2 * u);
    pond.lineTo(pr, H);
    pond.lineTo(pl, H);
    pond.lineTo(pl, groundTop - 4 * u);
    pond.quadraticCurveTo(pl - 2 * u, py0 + 2 * u, pl + 6 * u, py0);
    pond.closePath();
    const src = snapshot(mid, s, py0);
    mid.save();
    mid.clip(pond);
    mid.fillStyle = vgrad(mid, py0, groundTop, mix(shadeOf(s, 0x3a6a6a, 0.7), L.mid, 0.25), mix(shadeOf(s, 0x1e4044, 0.8), L.top, 0.15));
    mid.fillRect(pl - 4 * u, py0 - 4 * u, pr - pl + 8 * u, H);
    mirror(mid, src, s, py0, 0.4, 0.5 * u, r() * TAU);
    mid.fillStyle = css(shadeOf(s, 0x1e4a4a, 0.75), 0.25);
    mid.fillRect(pl - 4 * u, py0 - 4 * u, pr - pl + 8 * u, H);
    mid.fillStyle = css(lighten(L.horizon, 0.25), 0.25);
    for (let i = 0; i < 14; i++) mid.fillRect(range(r, pl, pr), range(r, py0 + 2 * u, groundTop), range(r, 3, 10) * u, 0.4 * u);
    mid.restore();
    // Rounded stones along its far rim.
    const rim = [0x8a8a82, 0x9a968c, 0x7a7a74, 0xa8a49a];
    for (let x = pl + 2 * u; x < pr - 2 * u; x += range(r, 3, 5) * u) {
      const t = (x - pl) / (pr - pl);
      const y = py0 + Math.sin(t * Math.PI * 2) * 0.8 * u;
      const c = shadeOf(s, pick(r, rim), 0.68);
      mid.fillStyle = css(c);
      mid.beginPath();
      mid.ellipse(x, y, range(r, 2, 3.2) * u, range(r, 1.2, 1.8) * u, 0, 0, TAU);
      mid.fill();
      mid.fillStyle = css(lighten(c, 0.25), 0.6);
      mid.fillRect(x - 1 * u, y - 1 * u, 1.6 * u, 0.4 * u);
    }
    // And down both its ends to the gravel.
    for (const [ex, k] of [[pl, 6], [pr, -8]] as const) {
      for (let t = 0.1; t < 1.05; t += 0.16) {
        const x = ex + k * u * Math.pow(1 - t, 2) + range(r, -0.6, 0.6) * u;
        const y = py0 + t * (groundTop - py0);
        const c = shadeOf(s, pick(r, rim), 0.68 + t * 0.2);
        const sz = 1 + t * 0.5;
        mid.fillStyle = css(c);
        mid.beginPath();
        mid.ellipse(x, y, range(r, 2, 2.8) * u * sz, range(r, 1.3, 1.8) * u * sz, 0, 0, TAU);
        mid.fill();
        mid.fillStyle = css(lighten(c, 0.25), 0.6);
        mid.fillRect(x - 1 * u * sz, y - 1 * u * sz, 1.6 * u * sz, 0.4 * u);
      }
    }
    // Stepping stones across the water to the veranda.
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const sx = (left ? pl + 8 * u : pr - 8 * u) + dir * (1 - t) * 6 * u - dir * t * 2 * u + dir * Math.sin(t * 3) * 3 * u;
      const sy = groundTop - 2 * u - t * (groundTop - py0 - 4 * u);
      const k = 1 - t * 0.35;
      const c = shadeOf(s, 0xa8a296, 0.7 + (1 - t) * 0.1);
      mid.fillStyle = css(darken(c, 0.35), 0.5);
      mid.beginPath();
      mid.ellipse(sx, sy + 0.8 * u * k, 3.6 * u * k, 1.4 * u * k, 0, 0, TAU);
      mid.fill();
      mid.fillStyle = css(c);
      mid.beginPath();
      mid.ellipse(sx, sy, 3.6 * u * k, 1.3 * u * k, 0, 0, TAU);
      mid.fill();
    }
    for (let i = 0; i < 4; i++) s.glints.push({ x: range(r, pl + 6 * u, pr - 6 * u), y: range(r, py0 + 3 * u, groundTop - 3 * u), w: range(r, 2, 4) * u, phase: r() * TAU, layer: "mid" });
    const wl = pl + 10 * u;
    const wr = pr - 8 * u;
    s.water = { left: left ? wl + 10 * u : wl, right: left ? wr : wr - 10 * u, top: py0 + 3 * u, bottom: groundTop - 1.5 * u, layer: "mid" };
    s.spots.push({ kind: "water", x: (pl + pr) / 2, y: (py0 + groundTop) / 2, w: pr - pl - 8 * u, h: groundTop - py0 - 3 * u, layer: "mid" });

    // Near: raked gravel, ripples raked around a mossy rock, a stone lantern and a water basin.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0xe6e2d6, 0.95), shadeOf(s, 0xc6c0b0, 1));
    near.beginPath();
    near.moveTo(-2, groundTop + 0.5 * u);
    near.lineTo(W + 2, groundTop + 0.5 * u);
    near.lineTo(W + 2, H);
    near.lineTo(-2, H);
    near.closePath();
    near.fill();
    // Cool blue snow shadows across Alpine lake's near shore.
    const snowCool = near.createLinearGradient(0, groundTop - 1 * u, 0, H);
    snowCool.addColorStop(0, css([118, 152, 214], 0));
    snowCool.addColorStop(1, css([108, 140, 206], 0.18));
    near.fillStyle = snowCool;
    near.fill();
    for (let x = pl; x < pr; x += range(r, 2.6, 4) * u) {
      const c = shadeOf(s, pick(r, rim), 0.95);
      near.fillStyle = css(c);
      near.beginPath();
      near.ellipse(x, groundTop + 0.6 * u, range(r, 1.6, 2.6) * u, range(r, 1, 1.5) * u, 0, 0, TAU);
      near.fill();
    }
    const rx = X(range(r, 0.62, 0.74));
    const ry = groundTop + 13 * u;
    const ring = (k: number): [number, number] => [(9 + k * 3.2) * u, (2.6 + k * 1.1) * u];
    const [ow, oh] = ring(3);
    const line = css(darken(shadeOf(s, 0xc6c0b0, 1), 0.16), 0.42);
    const shine = css(lighten(shadeOf(s, 0xe6e2d6, 1), 0.4), 0.42);
    for (let y = groundTop + 4 * u; y < H; y += (2.6 + ((y - groundTop) / (H - groundTop)) * 1.4) * u) {
      const dy = (y - ry) / oh;
      const gap = Math.abs(dy) < 1 ? ow * Math.sqrt(1 - dy * dy) : 0;
      for (const [col, off] of [[line, 0], [shine, 0.6 * u]] as const) {
        near.strokeStyle = col;
        near.lineWidth = 0.45 * u;
        near.beginPath();
        if (gap > 0) {
          near.moveTo(0, y + off);
          near.lineTo(rx - gap, y + off);
          near.moveTo(rx + gap, y + off);
          near.lineTo(W, y + off);
        } else {
          near.moveTo(0, y + off);
          near.lineTo(W, y + off);
        }
        near.stroke();
      }
    }
    for (let k = 0; k <= 3; k++) {
      const [ew, eh] = ring(k);
      near.strokeStyle = line;
      near.lineWidth = 0.45 * u;
      near.beginPath();
      near.ellipse(rx, ry, ew, eh, 0, 0, TAU);
      near.stroke();
      near.strokeStyle = shine;
      near.beginPath();
      near.ellipse(rx, ry + 0.6 * u, ew, eh, 0, 0, TAU);
      near.stroke();
    }
    const rock = shadeOf(s, 0x7a7870, 0.97);
    near.fillStyle = vgrad(near, ry - 8 * u, ry + 2 * u, lighten(rock, 0.1), darken(rock, 0.25));
    near.beginPath();
    near.moveTo(rx - 7 * u, ry + 1.5 * u);
    near.bezierCurveTo(rx - 7 * u, ry - 4 * u, rx - 3 * u, ry - 9 * u, rx + 1 * u, ry - 8 * u);
    near.bezierCurveTo(rx + 5 * u, ry - 7 * u, rx + 7.5 * u, ry - 2 * u, rx + 6.5 * u, ry + 1.5 * u);
    near.closePath();
    near.fill();
    near.fillStyle = css(shadeOf(s, 0x5a8a3a, 0.97), 0.85);
    near.beginPath();
    near.ellipse(rx - 1 * u, ry - 7.4 * u, 3.6 * u, 1.3 * u, -0.2, 0, TAU);
    near.fill();
    s.spots.push({ kind: "rock", x: rx, y: ry - 3 * u, w: 15 * u, h: 11 * u });
    s.perches.push({ x: rx, y: ry - 8.4 * u, layer: "near" });
    // Flat stepping stones curving through the gravel toward the pond.
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const sx = X(0.3 + t * 0.12) + Math.sin(t * 5) * 3 * u;
      const sy = H - 3 * u - t * (H - groundTop - 7 * u);
      const k = 1 - t * 0.35;
      const c = shadeOf(s, 0x9a948a, 0.97);
      near.fillStyle = css(darken(c, 0.3), 0.45);
      near.beginPath();
      near.ellipse(sx, sy + 0.7 * u * k, 4.4 * u * k, 1.8 * u * k, 0, 0, TAU);
      near.fill();
      near.fillStyle = css(c);
      near.beginPath();
      near.ellipse(sx, sy, 4.4 * u * k, 1.6 * u * k, 0, 0, TAU);
      near.fill();
    }
    // The stone lantern and, beside it, a stone basin fed by a bamboo spout.
    const lx = X(0.07);
    const lb = groundTop + 4 * u;
    stoneLantern(near, s, lx, lb, 1.15, 0.97, L.lamps);
    if (L.lamps) lamp(s, lx, lb - 15.6 * u, lr, 0xffcf70, 3, "near");
    s.spots.push({ kind: "lamp", x: lx, y: lb - 12 * u, w: 14 * u, h: 24 * u });
    const bx = X(0.2);
    const bb = groundTop + 5 * u;
    const basin = shadeOf(s, 0x8a8880, 0.97);
    near.fillStyle = vgrad(near, bb - 6 * u, bb, lighten(basin, 0.1), darken(basin, 0.2));
    near.beginPath();
    near.ellipse(bx, bb - 3 * u, 5 * u, 3.4 * u, 0, 0, TAU);
    near.fill();
    near.fillStyle = css(mix(shadeOf(s, 0x2a4a50, 0.97), L.mid, 0.3));
    near.beginPath();
    near.ellipse(bx, bb - 5.2 * u, 3 * u, 0.9 * u, 0, 0, TAU);
    near.fill();
    const bamboo = shadeOf(s, 0x8aa84a, 0.97);
    const sx0 = bx - dir * 9 * u;
    near.fillStyle = css(darken(bamboo, 0.1));
    near.fillRect(sx0 - 0.8 * u, bb - 12 * u, 1.6 * u, 12 * u);
    near.strokeStyle = css(bamboo);
    near.lineWidth = 1.1 * u;
    near.beginPath();
    near.moveTo(sx0, bb - 11 * u);
    near.lineTo(bx - dir * 1.5 * u, bb - 9.5 * u);
    near.stroke();
    s.spots.push({ kind: "fountain", x: bx, y: bb - 5 * u, w: 14 * u, h: 12 * u });
    const dropX = bx - dir * 1.2 * u;
    s.anims.push({
      layer: "near",
      draw(c, t) {
        // A thin trickle from the spout and the ring it makes in the basin.
        c.fillStyle = "rgba(220,240,255,0.7)";
        c.fillRect(dropX - 0.2 * u, bb - 9.4 * u, 0.4 * u, 4 * u);
        const p = (t * 0.8) % 1;
        c.strokeStyle = `rgba(230,245,255,${(0.7 * (1 - p)).toFixed(3)})`;
        c.lineWidth = 0.4 * u;
        c.beginPath();
        c.ellipse(dropX, bb - 5.2 * u, (0.6 + p * 2.2) * u, (0.2 + p * 0.6) * u, 0, 0, TAU);
        c.stroke();
      },
    });

    // A pruned pine on the far side, leaning out over the pond.
    const pnx = X(0.93);
    const tops = cloudPine(near, s, r, pnx, groundTop + 3 * u, 62 * u, -dir * 18 * u, 0.95);
    for (const [px, py] of tops.slice(1, 4)) s.perches.push({ x: px, y: py, layer: "near" });
    s.spots.push({ kind: "tree", x: pnx - dir * 14 * u, y: groundTop - 40 * u, w: 40 * u, h: 40 * u, color: shadeOf(s, 0x2e5a3a, 0.95) });

    // Front: maple leaves over the corner by the tea house, ferns in the other corner.
    mapleBranch(front, s, r, left);
    cornerTufts(front, s, r, 0x3a6a3a, [], left ? "right" : "left");
    attachDiscovery(s, "garden", { x: left ? pl + 16 * u : pr - 16 * u, y: groundTop + 2 * u, layer: "near", altX: W * 0.5, altY: groundTop + 2 * u });
    s.drift = L.dark ? "fireflies" : "maple";
    s.birds = !L.lamps;
    s.life = ["koi", "dragonflies", "frogs", "butterflies", "moths"];
  },
};

export const PLACES_C: readonly PlaceDef[] = [canal, lake, market, garden];
