// Four more places, painted in depth layers like the first eight: a bamboo
// grove, lavender fields, a desert oasis and rainforest falls.

import { type RGB, TAU, css, darken, lighten, mix, rgb } from "./color";
import { attachDiscovery } from "./discoveries";
import { type Ctx, type Paint, blades, canopy, circle, fillRidge, ground, lamp, ridge, ridgeAt, scatter, shadeOf, towerCloud, trunk, vgrad } from "./paint-kit";
import { type Rng, chance, int, pick, range } from "./rng";
import type { PlaceDef, Scene } from "./world";

// --- shared brushes ---------------------------------------------------------------

/** Adds one pointed leaf to the current path: from its stem at x, y toward angle ang. */
function blade(ctx: Ctx, x: number, y: number, ang: number, len: number, wid: number) {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const mx = x + ca * len * 0.42;
  const my = y + sa * len * 0.42;
  const nx = -sa * wid;
  const ny = ca * wid;
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mx + nx, my + ny, x + ca * len, y + sa * len);
  ctx.quadraticCurveTo(mx - nx, my - ny, x, y);
}

type Leaf = { a: number; l: number; w: number; lit: boolean; at: number };
/** A fan of narrow leaves on a twig, kept as numbers so it can sway each frame. */
type Spray = { x: number; y: number; dir: number; size: number; leaves: Leaf[]; phase: number };

function makeSpray(r: Rng, x: number, y: number, dir: number, size: number, count = int(r, 4, 7)): Spray {
  const leaves: Leaf[] = [];
  for (let i = 0; i < count; i++) {
    const out = range(r, -0.25, 1.25);
    leaves.push({ a: dir > 0 ? out : Math.PI - out, l: size * range(r, 0.7, 1.1), w: size * range(r, 0.1, 0.14), lit: chance(r, 0.4), at: range(r, 0.45, 1) });
  }
  return { x, y, dir, size, leaves, phase: r() * TAU };
}

/** Draws a spray: its twig from the stalk, then its leaves turned by `sway` radians. */
function drawSpray(ctx: Ctx, sp: Spray, sway: number, leaf: RGB, lit: RGB, twig: RGB) {
  const hx = sp.x + sp.dir * sp.size * 0.7 + sway * sp.size * 0.3;
  const hy = sp.y - sp.size * 0.22 + Math.abs(sway) * sp.size * 0.1;
  ctx.strokeStyle = css(twig);
  ctx.lineWidth = Math.max(0.4, sp.size * 0.05);
  ctx.beginPath();
  ctx.moveTo(sp.x, sp.y);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  for (const pass of [false, true]) {
    ctx.fillStyle = css(pass ? lit : leaf);
    ctx.beginPath();
    for (const l of sp.leaves) {
      if (l.lit !== pass) continue;
      const bx = sp.x + (hx - sp.x) * l.at;
      const by = sp.y + (hy - sp.y) * l.at;
      blade(ctx, bx, by, l.a + sway * (0.6 + l.at * 0.6), l.l, l.w);
    }
    ctx.fill();
  }
}

/** A bamboo stalk from its base up to `top`, ringed with nodes, lit on the side the sun or moon is on. */
function stalk(ctx: Ctx, s: Scene, x: number, base: number, top: number, w: number, color: RGB, gap: number, lean: number) {
  const lit = s.celestial.x > x ? 1 : -1;
  const at = (y: number) => x + lean * ((base - y) / Math.max(1, base - top));
  ctx.fillStyle = css(color);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base);
  ctx.lineTo(at(top) - w * 0.42, top);
  ctx.lineTo(at(top) + w * 0.42, top);
  ctx.lineTo(x + w / 2, base);
  ctx.closePath();
  ctx.fill();
  // A lit stripe and a shaded edge give it roundness.
  ctx.fillStyle = css(lighten(color, 0.28), 0.7);
  ctx.beginPath();
  ctx.moveTo(x + lit * w * 0.12, base);
  ctx.lineTo(at(top) + lit * w * 0.1, top);
  ctx.lineTo(at(top) + lit * w * 0.26, top);
  ctx.lineTo(x + lit * w * 0.3, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = css(darken(color, 0.3), 0.55);
  ctx.beginPath();
  ctx.moveTo(x - lit * w * 0.5, base);
  ctx.lineTo(at(top) - lit * w * 0.42, top);
  ctx.lineTo(at(top) - lit * w * 0.24, top);
  ctx.lineTo(x - lit * w * 0.3, base);
  ctx.closePath();
  ctx.fill();
  // Nodes: a dark ring with a pale lip above it.
  const nodes: number[] = [];
  for (let y = base - gap * 0.6; y > top; y -= gap) nodes.push(y);
  const ring = Math.max(0.5, w * 0.14);
  for (const y of nodes) {
    const cx = at(y);
    ctx.fillStyle = css(darken(color, 0.38));
    ctx.fillRect(cx - w * 0.52, y, w * 1.04, ring);
    ctx.fillStyle = css(lighten(color, 0.35), 0.8);
    ctx.fillRect(cx - w * 0.5, y - ring * 0.7, w, ring * 0.6);
  }
  return { nodes, at };
}

/** A soft round glow painted once, for mist and haze drawn each frame. */
function softBlob(color: RGB, size = 48): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const h = size / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, css(color, 0.85));
  grad.addColorStop(0.5, css(color, 0.38));
  grad.addColorStop(1, css(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** A band of haze across the layer, thickest at `y`. */
function hazeBand(ctx: Ctx, s: Scene, y: number, h: number, color: RGB, alpha: number) {
  const g = ctx.createLinearGradient(0, y - h, 0, y + h);
  g.addColorStop(0, css(color, 0));
  g.addColorStop(0.5, css(color, alpha));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-8, y - h, s.W + 16, h * 2);
}

// --- bamboo grove ----------------------------------------------------------------------

const bamboo: PlaceDef = {
  kind: "bamboo",
  name: "Bamboo grove",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const sway = (t: number, phase: number, k: number) => Math.sin(t * (0.9 + k * 0.3) + phase) * (0.05 + Math.min(0.12, Math.abs(s.wind) / u / 90)) + (s.wind / u) * 0.004;

    // The far grove: a misty floor and pale ranks of stalks fading into it.
    const floor = ridge(r, W, horizon + 3 * u, 4 * u, false);
    fillRidge(far, floor, H, vgrad(far, horizon, groundTop, shadeOf(s, 0x9cc08a, 0.15), shadeOf(s, 0x7ea870, 0.3)));
    for (const [step, depth, w0, w1] of [
      [4.2, 0.08, 0.9, 1.4],
      [7.5, 0.2, 1.4, 2.2],
    ] as const) {
      const color = shadeOf(s, 0x8ab872, depth);
      const leaf = shadeOf(s, 0x6aa04e, depth);
      for (let x = -6; x < W + 6; x += step * u * range(r, 0.6, 1.4)) {
        const base = ridgeAt(floor, x, horizon) + range(r, 0, 3) * u;
        const lean = range(r, -3, 3) * u;
        const { at } = stalk(far, s, x, base, -2, range(r, w0, w1) * u, color, range(r, 10, 14) * u, lean);
        far.fillStyle = css(leaf, 0.85);
        far.beginPath();
        for (let y = horizon - range(r, 14, 24) * u; y > -6 * u; y -= range(r, 7, 13) * u) {
          const dir = chance(r, 0.5) ? 1 : -1;
          const cx = at(y) + dir * range(r, 1, 3) * u;
          for (let k = 0; k < 4; k++) blade(far, cx, y, dir > 0 ? range(r, -0.2, 1.2) : Math.PI - range(r, -0.2, 1.2), range(r, 2.5, 4.5) * u, 0.5 * u);
        }
        far.fill();
      }
    }
    // High up the leaves close into a canopy, thinning toward the light.
    const canopyLeaves = (ctx: Ctx, color: RGB, count: number, size: number) => {
      const lowest = Math.max(s.y(0.24), 20 * u);
      ctx.fillStyle = css(color, 0.9);
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x = range(r, -6, W + 6);
        const y = -6 * u + Math.pow(r(), 1.7) * (lowest + 6 * u);
        for (let k = 0; k < 5; k++) blade(ctx, x, y, range(r, -0.3, Math.PI + 0.3), range(r, 0.7, 1.2) * size, size * 0.14);
      }
      ctx.fill();
    };
    canopyLeaves(far, shadeOf(s, 0x6aa04e, 0.22), Math.round((W / u) * 0.9 * (1 + Math.max(0, s.y(0)) / s.H0)), 5 * u);
    hazeBand(far, s, horizon + 2 * u, 12 * u, s.haze, 0.55);

    // The middle grove on a mossy bank, with the path winding back between the stalks.
    const bank = ridge(r, W, horizon + (groundTop - horizon) * 0.42, 5 * u, false);
    fillRidge(mid, bank, H, vgrad(mid, horizon, groundTop, shadeOf(s, 0x7cae5c, 0.5), shadeOf(s, 0x5e9448, 0.62)));
    const pathX = W * range(r, 0.38, 0.62);
    const backX = pathX + range(r, -22, 22) * u;
    const backY = ridgeAt(bank, backX, horizon) + 2 * u;
    const trail = shadeOf(s, 0xc8b088, 0.6);
    mid.fillStyle = css(trail);
    mid.beginPath();
    mid.moveTo(pathX - 9 * u, groundTop + 2);
    mid.bezierCurveTo(pathX - 6 * u, groundTop - 6 * u, backX - 6 * u, backY + 5 * u, backX - 1.2 * u, backY);
    mid.lineTo(backX + 1.2 * u, backY);
    mid.bezierCurveTo(backX + 6 * u, backY + 5 * u, pathX + 6 * u, groundTop - 6 * u, pathX + 9 * u, groundTop + 2);
    mid.closePath();
    mid.fill();
    // A small lantern far along the path, lit after dark.
    const fx = backX + (chance(r, 0.5) ? 5 : -5) * u;
    const fy = ridgeAt(bank, fx, horizon) + 3 * u;
    mid.fillStyle = css(shadeOf(s, 0x8a8a80, 0.55));
    mid.fillRect(fx - 0.5 * u, fy - 5 * u, 1 * u, 5 * u);
    mid.fillRect(fx - 1.4 * u, fy - 7 * u, 2.8 * u, 2 * u);
    mid.beginPath();
    mid.moveTo(fx - 2.4 * u, fy - 7 * u);
    mid.lineTo(fx, fy - 9 * u);
    mid.lineTo(fx + 2.4 * u, fy - 7 * u);
    mid.closePath();
    mid.fill();
    if (L.lamps) {
      mid.fillStyle = css(rgb(0xffd890));
      mid.fillRect(fx - 0.8 * u, fy - 6.8 * u, 1.6 * u, 1.4 * u);
      lamp(s, fx, fy - 6 * u, r, 0xffcf70, 1.6, "mid");
    }
    const trailAt = (y: number) => backX + (pathX - backX) * Math.min(1, Math.max(0, (y - backY) / (groundTop - backY)));
    for (const [depth, step, w0, w1, drop] of [
      [0.36, [5, 11], 1.8, 2.6, [0, 3]],
      [0.55, [10, 20], 2.6, 3.8, [3, 8]],
    ] as const) {
      const stalkColor = shadeOf(s, 0x6aa84c, depth);
      const leaf = shadeOf(s, 0x4e8c3c, depth);
      const lit = shadeOf(s, 0x7cbc58, depth);
      const twig = shadeOf(s, 0x5a7a3a, depth);
      for (let x = -6; x < W + 6; x += range(r, step[0], step[1]) * u) {
        const base = ridgeAt(bank, x, horizon) + range(r, drop[0], drop[1]) * u;
        if (Math.abs(x - trailAt(base)) < 5 * u) continue;
        const { nodes, at } = stalk(mid, s, x, base, -2, range(r, w0, w1) * u, stalkColor, range(r, 11, 15) * u, range(r, -4, 4) * u);
        for (const y of nodes) {
          if (y > horizon - 6 * u || chance(r, 0.4)) continue;
          drawSpray(mid, makeSpray(r, at(y), y, chance(r, 0.5) ? 1 : -1, range(r, 4, 7) * u * (depth + 0.5)), 0, leaf, lit, twig);
        }
      }
      // Low bamboo grass around the stalks' feet.
      mid.fillStyle = css(shadeOf(s, 0x4e8a3a, depth + 0.05));
      mid.beginPath();
      for (let x = -6; x < W + 6; x += range(r, 3, 7) * u) {
        const y = ridgeAt(bank, x, horizon) + range(r, drop[0], drop[1] + 2) * u;
        if (Math.abs(x - trailAt(y)) < 7 * u) continue;
        for (let k = 0; k < 4; k++) blade(mid, x, y + 1 * u, -range(r, 0.4, Math.PI - 0.4), range(r, 2.5, 4.5) * u * (depth + 0.5), 0.5 * u);
      }
      mid.fill();
    }
    canopyLeaves(mid, shadeOf(s, 0x4e8c3c, 0.45), Math.round((W / u) * 0.35 * (1 + Math.max(0, s.y(0)) / s.H0)), 7 * u);
    hazeBand(mid, s, ridgeAt(bank, W / 2, horizon) + 2 * u, 6 * u, s.haze, 0.25);

    // Light falls through the leaves in slanting shafts on a clear day.
    if (!L.dark && s.wx.veil < 0.3 && s.wx.precip === "none") {
      const slant = (s.celestial.x < W / 2 ? 1 : -1) * (groundTop * 0.32);
      const shafts = Array.from({ length: 4 }, () => ({ x: range(r, -0.1, 1) * W - slant / 2, w: range(r, 5, 12) * u, phase: r() * TAU }));
      const col = mix(L.glow, rgb(0xffffff), 0.35);
      let grad: CanvasGradient | null = null;
      s.anims.push({
        layer: "mid",
        draw(c, t) {
          if (!grad) {
            grad = c.createLinearGradient(0, 0, 0, groundTop);
            grad.addColorStop(0, css(col, 0.5));
            grad.addColorStop(0.7, css(col, 0.22));
            grad.addColorStop(1, css(col, 0));
          }
          c.fillStyle = grad;
          for (const sh of shafts) {
            c.globalAlpha = 0.28 + 0.2 * Math.sin(t * 0.35 + sh.phase);
            c.beginPath();
            c.moveTo(sh.x, -2);
            c.lineTo(sh.x + sh.w, -2);
            c.lineTo(sh.x + sh.w * 1.9 + slant, groundTop);
            c.lineTo(sh.x + slant, groundTop);
            c.closePath();
            c.fill();
          }
          c.globalAlpha = 1;
        },
      });
    }

    // The walking ground: moss, and the narrow path the walkers follow.
    ground(near, s, 0x78a85a, 0x4e7e40);
    const pTop = s.y(0.812);
    const pBot = s.y(0.962);
    const path = new Path2D();
    path.moveTo(-6, pTop + 1 * u);
    for (let x = -6; x <= W + 6; x += 8) path.lineTo(x, pTop + Math.sin(x * 0.045 + s.seed) * 1.2 * u);
    for (let x = W + 6; x >= -6; x -= 8) path.lineTo(x, pBot + Math.sin(x * 0.06 + s.seed * 2) * 1.4 * u);
    path.closePath();
    near.fillStyle = vgrad(near, pTop, pBot, shadeOf(s, 0xc8b490, 0.95), shadeOf(s, 0xae9674, 1));
    near.fill(path);
    near.fillStyle = css(shadeOf(s, 0xc8b490, 0.95));
    near.beginPath();
    near.moveTo(pathX - 9 * u, groundTop);
    near.quadraticCurveTo(pathX - 10 * u, pTop, pathX - 16 * u, pTop + 2 * u);
    near.lineTo(pathX + 16 * u, pTop + 2 * u);
    near.quadraticCurveTo(pathX + 10 * u, pTop, pathX + 9 * u, groundTop);
    near.closePath();
    near.fill();
    // Flat stepping stones and grit along it.
    for (let x = range(r, 0, 20) * u; x < W; x += range(r, 18, 30) * u) {
      const y = range(r, s.bandTop + 2 * u, s.bandBottom);
      near.fillStyle = css(shadeOf(s, 0x8e8a80, 1), 0.55);
      near.beginPath();
      near.ellipse(x, y + 0.6 * u, range(r, 4, 6) * u, 1.6 * u, 0, 0, TAU);
      near.fill();
      near.fillStyle = css(shadeOf(s, 0xb8b2a4, 1), 0.7);
      near.beginPath();
      near.ellipse(x, y, range(r, 3.5, 5) * u, 1.3 * u, 0, 0, TAU);
      near.fill();
    }
    scatter(near, s, r, [0xd8c8a0, 0x9a8a70], 40, 0.7);
    // Fallen leaves on the moss, grass along the path's edges.
    near.fillStyle = css(shadeOf(s, 0xc8c070, 0.95), 0.75);
    near.beginPath();
    for (let i = 0; i < 40; i++) {
      const y = chance(r, 0.5) ? range(r, groundTop + 1, pTop) : range(r, pBot, H);
      blade(near, r() * W, y, r() * TAU, range(r, 1.8, 3) * u, 0.4 * u);
    }
    near.fill();
    blades(near, s, r, 0x3e7a34, 50, groundTop + 1, pTop + 1);
    blades(near, s, r, 0x3e7a34, 60, pBot - 1, H, 1.4);

    // Two clumps of tall green stalks behind the path.
    const nearStalk = shadeOf(s, 0x58a03e, 0.88);
    const nearLeaf = shadeOf(s, 0x3e8030, 0.9);
    const nearLit = shadeOf(s, 0x78c050, 0.9);
    const nearTwig = shadeOf(s, 0x4a6e2e, 0.9);
    const swaying: Spray[] = [];
    const left = chance(r, 0.5);
    const clumps = [W * range(r, 0.05, 0.2), W * range(r, 0.8, 0.95)];
    let chimeAt: { x: number; y: number } | null = null;
    clumps.forEach((cx, ci) => {
      const n = int(r, 2, 3);
      for (let k = 0; k < n; k++) {
        const x = cx + (k - (n - 1) / 2) * range(r, 6, 9) * u;
        const w = range(r, 4.6, 6.4) * u;
        const base = groundTop + range(r, 0.5, 2.5) * u;
        const { nodes, at } = stalk(near, s, x, base, -2, w, nearStalk, range(r, 13, 17) * u, range(r, -6, 6) * u);
        nodes.forEach((y, i) => {
          if (y > horizon - 4 * u || i % 2 === k % 2) return;
          const sp = makeSpray(r, at(y), y, chance(r, 0.5) ? 1 : -1, range(r, 8, 12) * u);
          if (y < s.y(0.4) && swaying.length < 8) swaying.push(sp);
          else drawSpray(near, sp, 0, nearLeaf, nearLit, nearTwig);
        });
        if (k === 0 && ci === (left ? 0 : 1)) chimeAt = { x: at(s.y(0.42)) + (ci === 0 ? 1 : -1) * w * 0.5, y: s.y(0.42) };
      }
      // A young shoot pushing up at the clump's foot.
      const sx = cx + range(r, -10, 10) * u;
      near.fillStyle = css(shadeOf(s, 0x8a6a3a, 0.9));
      near.beginPath();
      near.moveTo(sx - 2 * u, groundTop + 3 * u);
      near.quadraticCurveTo(sx - 1 * u, groundTop - 3 * u, sx + 0.4 * u, groundTop - 6 * u);
      near.quadraticCurveTo(sx + 1 * u, groundTop - 2 * u, sx + 2 * u, groundTop + 3 * u);
      near.closePath();
      near.fill();
      s.spots.push({ kind: "tree", x: cx, y: s.y(0.45), w: 26 * u, h: s.y(0.4), color: nearLeaf });
    });
    s.anims.push({
      layer: "near",
      draw(c, t) {
        for (const sp of swaying) drawSpray(c, sp, sway(t, sp.phase, 0), nearLeaf, nearLit, nearTwig);
      },
    });

    // A stone lantern beside the path, and a low fence of split bamboo.
    const lx = pathX + (left ? -1 : 1) * range(r, 20, 28) * u;
    const lb = groundTop + 3.5 * u;
    const stone = shadeOf(s, 0xa8a496, 0.9);
    const stoneDark = shadeOf(s, 0x7a776c, 0.9);
    near.fillStyle = css(stoneDark);
    near.fillRect(lx - 4.5 * u, lb - 2 * u, 9 * u, 2 * u);
    near.fillStyle = css(stone);
    near.fillRect(lx - 1.4 * u, lb - 10 * u, 2.8 * u, 8 * u);
    near.fillRect(lx - 3.6 * u, lb - 11.5 * u, 7.2 * u, 1.6 * u);
    near.fillRect(lx - 3 * u, lb - 16.5 * u, 6 * u, 5 * u);
    near.beginPath();
    near.moveTo(lx - 7 * u, lb - 16 * u);
    near.quadraticCurveTo(lx - 3 * u, lb - 17 * u, lx, lb - 21 * u);
    near.quadraticCurveTo(lx + 3 * u, lb - 17 * u, lx + 7 * u, lb - 16 * u);
    near.closePath();
    near.fill();
    circle(near, lx, lb - 21.6 * u, 1.3 * u, css(stone));
    near.fillStyle = css(shadeOf(s, 0x6a9a4a, 0.9), 0.8);
    near.beginPath();
    near.ellipse(lx - 2 * u, lb - 17.6 * u, 3 * u, 1 * u, -0.3, 0, TAU);
    near.fill();
    near.fillStyle = L.lamps ? css(rgb(0xffd27a)) : css(shadeOf(s, 0x3a3a34, 0.9));
    near.fillRect(lx - 1.6 * u, lb - 15.4 * u, 3.2 * u, 2.8 * u);
    if (L.lamps) lamp(s, lx, lb - 14 * u, r, 0xffcf70, 3.2);
    s.spots.push({ kind: "lamp", x: lx, y: lb - 11 * u, w: 14 * u, h: 22 * u });
    s.perches.push({ x: lx, y: lb - 22.6 * u, layer: "near" });
    const fenceLen = range(r, 34, 50) * u;
    const fenceFrom = left ? pathX + 14 * u : Math.max(clumps[0] + 12 * u, pathX - 14 * u - fenceLen);
    const fenceTo = left ? Math.min(clumps[1] - 12 * u, fenceFrom + fenceLen) : pathX - 14 * u;
    if (fenceTo - fenceFrom > 16 * u) {
      const pole = shadeOf(s, 0xc8b878, 0.9);
      const tie = shadeOf(s, 0x5a4030, 0.9);
      near.fillStyle = css(pole);
      for (const fy of [groundTop - 6 * u, groundTop - 2.6 * u]) near.fillRect(fenceFrom, fy, fenceTo - fenceFrom, 1.2 * u);
      for (let x = fenceFrom + 2 * u; x < fenceTo - 1 * u; x += 9 * u) {
        near.fillStyle = css(pole);
        near.fillRect(x - 0.8 * u, groundTop - 9 * u, 1.6 * u, 10.5 * u);
        near.fillStyle = css(darken(pole, 0.3));
        near.fillRect(x - 0.8 * u, groundTop - 9 * u, 1.6 * u, 0.5 * u);
        near.fillStyle = css(tie);
        near.fillRect(x - 1 * u, groundTop - 5.8 * u, 2 * u, 0.7 * u);
        s.perches.push({ x, y: groundTop - 9 * u, layer: "near" });
      }
    }

    // A wind chime of hollow bamboo, hung from a stalk.
    if (chimeAt) {
      const { x: cx0, y: cy0 } = chimeAt as { x: number; y: number };
      const dir = cx0 < W / 2 ? 1 : -1;
      const hx = cx0 + dir * 5 * u;
      const tube = shadeOf(s, 0xd8c890, 0.9);
      const cord = shadeOf(s, 0x4a3a2a, 0.9);
      near.strokeStyle = css(nearTwig);
      near.lineWidth = 0.7 * u;
      near.beginPath();
      near.moveTo(cx0, cy0);
      near.lineTo(hx + dir * 1 * u, cy0 - 1 * u);
      near.stroke();
      s.anims.push({
        layer: "near",
        draw(c, t) {
          const a = Math.sin(t * 1.7) * 0.06 + (s.wind / u) * 0.006;
          c.save();
          c.translate(hx, cy0);
          c.rotate(a);
          c.strokeStyle = css(cord);
          c.lineWidth = 0.4 * u;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(0, 5 * u);
          c.stroke();
          c.fillStyle = css(cord);
          c.fillRect(-3 * u, 5 * u, 6 * u, 0.7 * u);
          for (let k = 0; k < 4; k++) {
            const tx = -2.4 * u + k * 1.6 * u;
            const swing = Math.sin(t * 2.3 + k * 1.3) * 0.6 * u * (0.5 + Math.abs(s.wind) / u / 20);
            c.fillStyle = css(k % 2 ? darken(tube, 0.12) : tube);
            c.fillRect(tx - 0.5 * u + swing, 6 * u, 1 * u, (5 + ((k * 7) % 4)) * u);
          }
          c.restore();
        },
      });
      s.spots.push({ kind: "chime", x: hx, y: cy0 + 7 * u, w: 10 * u, h: 14 * u });
    }

    // Two great stalks frame the view at the edges, their leaves stirring in the air.
    const frontStalk = shadeOf(s, 0x4a8c34, 1);
    const frontLeaf = shadeOf(s, 0x2f6e26, 1);
    const frontLit = shadeOf(s, 0x5aa040, 1);
    const frontTwig = shadeOf(s, 0x3a5a24, 1);
    const frontSprays: Spray[] = [];
    for (const side of [0, 1]) {
      const fat = side === (left ? 1 : 0) ? 11 : 8;
      const x = side ? W + range(r, -1, 2) * u : range(r, -2, 1) * u;
      const { at } = stalk(front, s, x, H + 2, -2, fat * u, frontStalk, range(r, 22, 28) * u, (side ? -1 : 1) * range(r, 1, 4) * u);
      for (let y = s.y(0.3); y > -12 * u; y -= range(r, 16, 26) * u) {
        frontSprays.push(makeSpray(r, at(y) + (side ? -1 : 1) * fat * 0.4 * u, y, side ? -1 : 1, range(r, 12, 17) * u, int(r, 5, 7)));
      }
    }
    s.anims.push({
      layer: "front",
      draw(c, t) {
        for (const sp of frontSprays) drawSpray(c, sp, sway(t, sp.phase, 1), frontLeaf, frontLit, frontTwig);
      },
    });

    attachDiscovery(s, "bamboo", { x: lx + (lx < W * 0.5 ? 20 : -20) * u, y: s.bandBottom - 3 * u, altX: W * 0.5, altY: s.bandBottom - 3 * u });
    s.drift = L.dark ? "fireflies" : "bamboo";
    s.birds = !L.lamps;
    s.life = ["butterflies", "snail", "owl", "moths", "deer"];
  },
};

// --- lavender fields ------------------------------------------------------------------

/** A rounded lavender bush: grey-green stems fanning up, each tipped with a purple spike. */
function lavenderBush(ctx: Ctx, r: Rng, x: number, base: number, w: number, h: number, stem: RGB, bloom: RGB, lit: RGB) {
  ctx.fillStyle = css(darken(stem, 0.25));
  ctx.beginPath();
  ctx.ellipse(x, base - h * 0.12, w * 0.5, h * 0.26, 0, 0, TAU);
  ctx.fill();
  const n = Math.max(6, Math.round(w * 1.6));
  ctx.strokeStyle = css(stem);
  ctx.lineWidth = Math.max(0.35, w * 0.025);
  ctx.beginPath();
  const tips: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const tx = x + t * w * 1.05 + range(r, -0.6, 0.6);
    const ty = base - h * (1 - t * t * 2.2) * range(r, 0.8, 1.05);
    ctx.moveTo(x + t * w * 0.4, base);
    ctx.lineTo(tx, ty);
    tips.push([tx, ty]);
  }
  ctx.stroke();
  for (const [tx, ty] of tips) {
    ctx.fillStyle = css(chance(r, 0.35) ? lit : bloom);
    ctx.beginPath();
    ctx.ellipse(tx, ty - h * 0.08, Math.max(0.45, w * 0.035), h * 0.13, 0, 0, TAU);
    ctx.fill();
  }
}

const lavender: PlaceDef = {
  kind: "lavender",
  name: "Lavender fields",
  climate: "warm",
  paint({ sky, far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    if (!L.dark && chance(r, 0.6)) towerCloud(sky, s, r);
    // Blue hills far off, then a green ridge with a line of cypresses.
    fillRidge(far, ridge(r, W, horizon - 1 * u, 18 * u, false), H, css(shadeOf(s, 0x7a86b8, 0.08)));
    const hills = ridge(r, W, horizon + 3 * u, 9 * u, false);
    fillRidge(far, hills, H, vgrad(far, horizon - 8 * u, horizon + 6 * u, shadeOf(s, 0x88a870, 0.24), shadeOf(s, 0x76946a, 0.3)));
    // Patchwork strips of wheat and green on the ridge.
    far.save();
    far.beginPath();
    far.moveTo(-4, H);
    hills.forEach((y, i) => far.lineTo(-4 + i * 2, y));
    far.lineTo(W + 4, H);
    far.closePath();
    far.clip();
    for (let i = 0; i < 5; i++) {
      const x = range(r, -10, W);
      const w = range(r, 20, 50) * u;
      const y = ridgeAt(hills, x + w / 2, horizon) + range(r, 0.5, 3) * u;
      far.fillStyle = css(shadeOf(s, pick(r, [0xd8c070, 0xa8b860, 0xb894c8]), 0.26));
      far.beginPath();
      far.moveTo(x, y + 4 * u);
      far.lineTo(x + w * 0.2, y);
      far.lineTo(x + w, y);
      far.lineTo(x + w * 0.85, y + 4 * u);
      far.closePath();
      far.fill();
    }
    far.restore();
    const cypress = css(shadeOf(s, 0x2e5034, 0.32));
    const cx0 = W * range(r, 0.1, 0.7);
    for (let i = 0, n = int(r, 5, 8); i < n; i++) {
      const x = cx0 + i * range(r, 4, 7) * u;
      const y = ridgeAt(hills, x, horizon) + 1 * u;
      const h = range(r, 6, 10) * u;
      far.fillStyle = cypress;
      far.beginPath();
      far.moveTo(x - 1.1 * u, y);
      far.quadraticCurveTo(x - 1.4 * u, y - h * 0.6, x, y - h);
      far.quadraticCurveTo(x + 1.4 * u, y - h * 0.6, x + 1.1 * u, y);
      far.closePath();
      far.fill();
    }

    // The field: purple rows running away to a point on the horizon.
    const fieldTop = ridge(r, W, horizon + 7 * u, 2.5 * u, false);
    const bottom = groundTop + 6 * u;
    const field = new Path2D();
    field.moveTo(-8, H);
    fieldTop.forEach((y, i) => field.lineTo(-4 + i * 2, y));
    field.lineTo(W + 8, H);
    field.closePath();
    mid.fillStyle = vgrad(mid, horizon, bottom, shadeOf(s, 0x8a9a70, 0.3), shadeOf(s, 0x6a7a48, 0.66));
    mid.fill(field);
    mid.save();
    mid.clip(field);
    const vx = W * range(r, 0.35, 0.65);
    const vy = horizon - 2 * u;
    const pitch = 15 * u;
    const rows = mid.createLinearGradient(0, horizon, 0, bottom);
    rows.addColorStop(0, css(shadeOf(s, 0xa890c8, 0.28)));
    rows.addColorStop(0.35, css(shadeOf(s, 0x8a64c0, 0.48)));
    rows.addColorStop(1, css(shadeOf(s, 0x6a3ea8, 0.7)));
    mid.fillStyle = rows;
    const span = Math.ceil((W * 1.3) / pitch);
    for (let i = -span; i <= span; i++) {
      const bx = vx + i * pitch;
      mid.beginPath();
      mid.moveTo(vx + i * 0.02 * u, vy);
      mid.lineTo(bx - pitch * 0.34, bottom);
      mid.lineTo(bx + pitch * 0.34, bottom);
      mid.closePath();
      mid.fill();
    }
    // The near ends of the rows break into rounded bushes, lit on the sun's side.
    const lightSide = s.celestial.x > vx ? 1 : -1;
    const deep = shadeOf(s, 0x50288a, 0.7);
    const bright = shadeOf(s, 0xb08ae0, 0.65);
    for (let i = -span; i <= span; i++) {
      const bx = vx + i * pitch;
      for (let y = horizon + 4 * u; y < bottom; ) {
        const d = (y - vy) / (bottom - vy);
        const x = vx + (bx - vx) * d;
        const hw = pitch * 0.34 * d;
        if (x > -10 * u && x < W + 10 * u && hw > 0.6) {
          circle(mid, x - lightSide * hw * 0.35, y + hw * 0.1, hw * 0.55, css(deep, 0.55));
          circle(mid, x + lightSide * hw * 0.3, y - hw * 0.15, hw * 0.4, css(bright, 0.5));
        }
        y += 0.8 * u + d * 4.5 * u;
      }
    }
    mid.restore();

    // The farmhouse at the far end of the field, and the windmill on the other side.
    const left = chance(r, 0.5);
    const hx = left ? W * range(r, 0.1, 0.24) : W * range(r, 0.62, 0.76);
    const hb = ridgeAt(fieldTop, hx, horizon) + 3 * u;
    const wall = shadeOf(s, 0xeadcc0, 0.6);
    const wallShade = shadeOf(s, 0xc8b898, 0.6);
    const roof = shadeOf(s, 0xc8623a, 0.6);
    const shutter = shadeOf(s, 0x6a8ab0, 0.6);
    const tree = shadeOf(s, 0x5a8a48, 0.58);
    trunk(mid, hx + 30 * u, hb, hb - 9 * u, 2.4 * u, shadeOf(s, 0x5a4434, 0.6), 0);
    canopy(mid, r, hx + 30 * u, hb - 13 * u, 16 * u, 11 * u, tree, 8);
    const house = (x: number, w: number, h: number, ridgeUp: number) => {
      mid.fillStyle = css(wall);
      mid.fillRect(x, hb - h, w, h);
      mid.fillStyle = css(wallShade);
      mid.fillRect(x + w * 0.82, hb - h, w * 0.18, h);
      mid.fillStyle = css(roof);
      mid.beginPath();
      mid.moveTo(x - 1.5 * u, hb - h + 0.5);
      mid.lineTo(x + w / 2, hb - h - ridgeUp);
      mid.lineTo(x + w + 1.5 * u, hb - h + 0.5);
      mid.closePath();
      mid.fill();
      mid.fillStyle = css(darken(roof, 0.25));
      mid.fillRect(x - 1.5 * u, hb - h, w + 3 * u, 0.8 * u);
    };
    house(hx + 15 * u, 11 * u, 7 * u, 3 * u);
    house(hx, 17 * u, 12 * u, 4.5 * u);
    mid.fillStyle = css(shadeOf(s, 0x9a6a4a, 0.6));
    mid.fillRect(hx + 12 * u, hb - 19 * u, 2.2 * u, 4 * u);
    s.chimneys.push({ x: hx + 13.1 * u, y: hb - 19 * u, layer: "mid" });
    const windows = [
      [hx + 3 * u, hb - 9.5 * u],
      [hx + 11 * u, hb - 9.5 * u],
      [hx + 18 * u, hb - 5 * u],
    ];
    for (const [wx, wy] of windows) {
      mid.fillStyle = css(shutter);
      mid.fillRect(wx - 1.2 * u, wy, 0.9 * u, 2.6 * u);
      mid.fillRect(wx + 2.2 * u, wy, 0.9 * u, 2.6 * u);
      mid.fillStyle = L.windows ? css(rgb(0xffd890)) : css(shadeOf(s, 0x3a4a5a, 0.6));
      mid.fillRect(wx - 0.2 * u, wy, 2.4 * u, 2.6 * u);
      if (L.windows) lamp(s, wx + 1 * u, wy + 1.3 * u, r, 0xffc870, 1.2, "mid");
    }
    mid.fillStyle = css(shadeOf(s, 0x7a5236, 0.6));
    mid.fillRect(hx + 6.5 * u, hb - 5 * u, 2.6 * u, 5 * u);
    s.spots.push({ kind: "house", x: hx + 13 * u, y: hb - 8 * u, w: 30 * u, h: 18 * u, layer: "mid" });
    s.perches.push({ x: hx + 8.5 * u, y: hb - 16.5 * u, layer: "mid" });

    const mx = left ? W * range(r, 0.72, 0.86) : W * range(r, 0.14, 0.28);
    const mb = ridgeAt(fieldTop, mx, horizon) + 2 * u;
    const mh = 24 * u;
    const tower = shadeOf(s, 0xf0e8da, 0.6);
    const towerShade = shadeOf(s, 0xc8bca8, 0.6);
    mid.fillStyle = css(tower);
    mid.beginPath();
    mid.moveTo(mx - 5.5 * u, mb);
    mid.lineTo(mx - 3.6 * u, mb - mh);
    mid.lineTo(mx + 3.6 * u, mb - mh);
    mid.lineTo(mx + 5.5 * u, mb);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(towerShade);
    mid.beginPath();
    mid.moveTo(mx + 2.4 * u, mb);
    mid.lineTo(mx + 1.6 * u, mb - mh);
    mid.lineTo(mx + 3.6 * u, mb - mh);
    mid.lineTo(mx + 5.5 * u, mb);
    mid.closePath();
    mid.fill();
    const cap = shadeOf(s, 0x6a4038, 0.6);
    mid.fillStyle = css(cap);
    mid.beginPath();
    mid.moveTo(mx - 4.6 * u, mb - mh + 0.5);
    mid.quadraticCurveTo(mx - 4 * u, mb - mh - 6 * u, mx, mb - mh - 7 * u);
    mid.quadraticCurveTo(mx + 4 * u, mb - mh - 6 * u, mx + 4.6 * u, mb - mh + 0.5);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0x5a3a2a, 0.6));
    mid.beginPath();
    mid.arc(mx, mb - 2.4 * u, 1.6 * u, Math.PI, TAU);
    mid.fillRect(mx - 1.6 * u, mb - 2.4 * u, 3.2 * u, 2.4 * u);
    mid.fill();
    mid.fillStyle = L.windows ? css(rgb(0xffd890)) : css(shadeOf(s, 0x3a4a5a, 0.6));
    mid.fillRect(mx - 0.8 * u, mb - 14 * u, 1.6 * u, 2.2 * u);
    if (L.windows) lamp(s, mx, mb - 13 * u, r, 0xffc870, 1.1, "mid");
    s.spots.push({ kind: "house", x: mx, y: mb - mh / 2, w: 14 * u, h: mh + 6 * u, layer: "mid" });
    s.perches.push({ x: mx, y: mb - mh - 7 * u, layer: "mid" });
    const hubX = mx;
    const hubY = mb - mh - 1.5 * u;
    const sail = shadeOf(s, 0xf6f0e2, 0.62);
    const spar = shadeOf(s, 0x5a3a2a, 0.62);
    const turn = (0.5 + Math.min(1.6, Math.abs(s.wind) / u / 8)) * (s.wind < 0 ? -1 : 1);
    const start = r() * TAU;
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        c.save();
        c.translate(hubX, hubY);
        c.rotate(start + t * turn);
        for (let k = 0; k < 4; k++) {
          c.rotate(TAU / 4);
          c.fillStyle = css(sail, 0.92);
          c.fillRect(2.4 * u, 0.2 * u, 12 * u, 3.4 * u);
          c.strokeStyle = css(spar, 0.8);
          c.lineWidth = 0.35 * u;
          c.beginPath();
          for (let q = 1; q < 4; q++) {
            c.moveTo(2.4 * u + q * 3 * u, 0.2 * u);
            c.lineTo(2.4 * u + q * 3 * u, 3.6 * u);
          }
          c.moveTo(2.4 * u, 1.9 * u);
          c.lineTo(14.4 * u, 1.9 * u);
          c.stroke();
          c.fillStyle = css(spar);
          c.fillRect(0, -0.5 * u, 15 * u, 1 * u);
        }
        c.fillStyle = css(spar);
        c.beginPath();
        c.arc(0, 0, 1.4 * u, 0, TAU);
        c.fill();
        c.restore();
      },
    });

    // The farm track the walkers follow, between two hedges of lavender.
    ground(near, s, 0x8a8a5a, 0x6a6a42);
    const pTop = s.y(0.815);
    const pBot = s.y(0.962);
    near.fillStyle = vgrad(near, pTop, pBot, shadeOf(s, 0xdcc49a, 0.95), shadeOf(s, 0xc4a67c, 1));
    near.beginPath();
    near.moveTo(-6, pTop);
    for (let x = -6; x <= W + 6; x += 8) near.lineTo(x, pTop + Math.sin(x * 0.05 + s.seed) * 0.8 * u);
    for (let x = W + 6; x >= -6; x -= 8) near.lineTo(x, pBot + Math.sin(x * 0.07 + s.seed) * 1 * u);
    near.closePath();
    near.fill();
    near.strokeStyle = css(shadeOf(s, 0xb0946a, 1), 0.6);
    near.lineWidth = 1.2 * u;
    for (const ty of [s.y(0.86), s.y(0.92)]) {
      near.beginPath();
      near.moveTo(-6, ty);
      for (let x = -6; x <= W + 6; x += 10) near.lineTo(x, ty + Math.sin(x * 0.03 + ty) * 0.6 * u);
      near.stroke();
    }
    scatter(near, s, r, [0xb8a078, 0xe8d8b0], 30, 0.7);
    const stem = shadeOf(s, 0x7a9a6a, 0.92);
    const bloom = shadeOf(s, 0x7a4ac0, 0.92);
    const bloomLit = shadeOf(s, 0xa880e0, 0.92);
    for (let x = -4; x < W + 8; x += range(r, 7, 10) * u) lavenderBush(near, r, x, pTop + 1 * u, range(r, 9, 12) * u, range(r, 6, 8) * u, stem, bloom, bloomLit);
    // Beehives at the field's edge, opposite the windmill's side.
    const bx = left ? W * range(r, 0.06, 0.16) : W * range(r, 0.84, 0.94);
    for (let k = 0; k < 2; k++) {
      const x = bx + (k ? (left ? 8 : -8) : 0) * u;
      const y = pTop + (k ? 0.5 : 1.5) * u;
      near.fillStyle = css(shadeOf(s, 0x6a5a44, 0.95));
      near.fillRect(x - 3.4 * u, y - 2 * u, 0.8 * u, 2 * u);
      near.fillRect(x + 2.6 * u, y - 2 * u, 0.8 * u, 2 * u);
      near.fillStyle = css(shadeOf(s, k ? 0x88b0d0 : 0xf2ead8, 0.95));
      near.fillRect(x - 3.6 * u, y - 9 * u, 7.2 * u, 7 * u);
      near.fillStyle = css(darken(shadeOf(s, k ? 0x88b0d0 : 0xf2ead8, 0.95), 0.15));
      near.fillRect(x - 3.6 * u, y - 6.2 * u, 7.2 * u, 0.5 * u);
      near.fillStyle = css(shadeOf(s, 0x8a6a4a, 0.95));
      near.fillRect(x - 4.2 * u, y - 10.4 * u, 8.4 * u, 1.6 * u);
      near.fillStyle = css(shadeOf(s, 0x2a2420, 0.95));
      near.fillRect(x - 1.4 * u, y - 2.9 * u, 2.8 * u, 0.6 * u);
      s.perches.push({ x, y: y - 10.4 * u, layer: "near" });
      s.spots.push({ kind: "rock", x, y: y - 5 * u, w: 10 * u, h: 12 * u });
    }
    // A bench under the lavender on the windmill's side.
    const benchX = left ? W * range(r, 0.6, 0.74) : W * range(r, 0.26, 0.4);
    const wood = shadeOf(s, 0x9a7048, 0.95);
    near.fillStyle = css(darken(wood, 0.35));
    near.fillRect(benchX - 7 * u, pTop - 4 * u, 1 * u, 5 * u);
    near.fillRect(benchX + 6 * u, pTop - 4 * u, 1 * u, 5 * u);
    near.fillStyle = css(wood);
    near.fillRect(benchX - 8 * u, pTop - 4.4 * u, 16 * u, 1.4 * u);
    near.fillRect(benchX - 8 * u, pTop - 9 * u, 16 * u, 1.2 * u);
    near.fillRect(benchX - 8 * u, pTop - 7 * u, 16 * u, 1.2 * u);
    near.fillStyle = css(darken(wood, 0.35));
    near.fillRect(benchX - 7 * u, pTop - 9 * u, 1 * u, 5 * u);
    near.fillRect(benchX + 6 * u, pTop - 9 * u, 1 * u, 5 * u);
    s.spots.push({ kind: "bench", x: benchX, y: pTop - 4 * u, w: 18 * u, h: 10 * u });
    s.perches.push({ x: benchX + 4 * u, y: pTop - 9 * u, layer: "near" });
    // A lower hedge in front of the track.
    for (let x = -6; x < W + 8; x += range(r, 9, 13) * u) lavenderBush(near, r, x, H + 3 * u, range(r, 12, 15) * u, range(r, 7, 9) * u, stem, bloom, bloomLit);
    s.spots.push({ kind: "flowers", x: W * range(r, 0.3, 0.7), y: H - 4 * u, w: W * 0.4, h: 8 * u });

    // Tall sprigs of lavender at the bottom corners, nodding in the breeze.
    const sprigs = Array.from({ length: 14 }, (_, i) => {
      const side = i % 2;
      const x = side ? W - range(r, 0, 18) * u : range(r, 0, 18) * u;
      return { x, h: range(r, 18, 34) * u, lean: (side ? -1 : 1) * range(r, 0, 5) * u, phase: r() * TAU };
    });
    const sprigStem = shadeOf(s, 0x6a8a58, 1);
    const sprigHead = shadeOf(s, 0x6a3cb0, 1);
    const sprigLit = shadeOf(s, 0x9a70d8, 1);
    s.anims.push({
      layer: "front",
      draw(c, t) {
        c.lineWidth = 0.7 * u;
        c.strokeStyle = css(sprigStem);
        for (const sp of sprigs) {
          const sw = Math.sin(t * 1.3 + sp.phase) * 1.6 * u + (s.wind / u) * 0.12 * u;
          const tx = sp.x + sp.lean + sw;
          const ty = H - sp.h;
          c.beginPath();
          c.moveTo(sp.x, H + 2);
          c.quadraticCurveTo(sp.x + sp.lean * 0.3, H - sp.h * 0.5, tx, ty);
          c.stroke();
          for (let k = 0; k < 5; k++) {
            c.fillStyle = css(k % 2 ? sprigLit : sprigHead);
            c.beginPath();
            c.ellipse(tx + sw * k * 0.04, ty + k * 1.4 * u, 1 * u, 1.3 * u, 0, 0, TAU);
            c.fill();
          }
        }
      },
    });

    attachDiscovery(s, "lavender", { x: benchX + (benchX < W * 0.5 ? 24 : -24) * u, y: groundTop + 4 * u, altX: W * 0.5, altY: groundTop + 4 * u });
    s.drift = L.dark ? "fireflies" : "lavender";
    s.birds = !L.lamps;
    s.life = ["bees", "butterflies", "balloons", "moths", "bats"];
  },
};

// --- desert oasis ---------------------------------------------------------------------

/**
 * A row of dunes as y values every 2 px from x = -4 to W + 4, like ridge(): each dune
 * rises gently on its windward side to a sharp crest and drops steeply on its lee side.
 */
function duneRow(r: Rng, W: number, base: number, amp: number, step: number, lee: number) {
  const dunes: { p: number; h: number; wl: number; wr: number }[] = [];
  for (let x = range(r, -0.6, 0) * step; x < W + step; x += step * range(r, 0.7, 1.2)) {
    const h = amp * range(r, 0.55, 1);
    const windward = h * range(r, 3.2, 4.6);
    const leeward = h * range(r, 1.6, 2.2);
    dunes.push({ p: x, h, wl: lee > 0 ? windward : leeward, wr: lee > 0 ? leeward : windward });
  }
  const ys: number[] = [];
  const ph = r() * TAU;
  for (let x = -4; x <= W + 4; x += 2) {
    let top = 0;
    for (const d of dunes) {
      const k = x < d.p ? (d.p - x) / d.wl : (x - d.p) / d.wr;
      if (k >= 1) continue;
      const windSide = (x < d.p ? -1 : 1) !== lee;
      const y = windSide ? d.h * (1 - k * k) : d.h * Math.pow(1 - k, 1.5);
      top = Math.max(top, y);
    }
    ys.push(base - top - amp * 0.12 * (1 + Math.sin(x * 0.02 + ph)));
  }
  return { ys, dunes };
}

/** Paints a dune row: lit sand, then the shaded lee faces under each crest. */
function paintDunes(ctx: Ctx, s: Scene, row: ReturnType<typeof duneRow>, lee: number, bottom: number, sand: number, shade: number, depth: number, top: number) {
  const fill = new Path2D();
  fill.moveTo(-4, bottom);
  row.ys.forEach((y, i) => fill.lineTo(-4 + i * 2, y));
  fill.lineTo(-4 + (row.ys.length - 1) * 2, bottom);
  fill.closePath();
  ctx.fillStyle = vgrad(ctx, top, bottom, shadeOf(s, sand, depth), shadeOf(s, darken(rgb(sand), 0.12), depth + 0.05));
  ctx.fill(fill);
  ctx.save();
  ctx.clip(fill);
  ctx.fillStyle = css(shadeOf(s, shade, depth), 0.85);
  for (const d of row.dunes) {
    const crestY = ridgeAt(row.ys, d.p, bottom);
    const reach = lee > 0 ? d.wr : d.wl;
    // Above the crest the clip trims it to the dune's own lee slope; below, a soft curve
    // runs from the crest down across the face to the dune's foot.
    ctx.beginPath();
    ctx.moveTo(d.p, crestY - d.h);
    ctx.lineTo(d.p + lee * reach, crestY - d.h);
    ctx.lineTo(d.p + lee * reach, crestY + d.h * 1.1);
    ctx.quadraticCurveTo(d.p + lee * reach * 0.12, crestY + d.h * 0.95, d.p - lee * 0.5, crestY + 0.2);
    ctx.lineTo(d.p, crestY - d.h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // A pale rim of light along every crest.
  ctx.strokeStyle = css(lighten(shadeOf(s, sand, depth), 0.25), 0.6);
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  row.ys.forEach((y, i) => (i ? ctx.lineTo(-4 + i * 2, y + 0.3) : ctx.moveTo(-4, y + 0.3)));
  ctx.stroke();
}

/** One feathered palm frond along a curved spine; leaflets hang from both sides. */
function palmFrond(ctx: Ctx, x: number, y: number, ang: number, len: number, droop: number, u: number) {
  const ex = x + Math.cos(ang) * len;
  const ey = y + Math.sin(ang) * len + droop;
  const qx = x + Math.cos(ang) * len * 0.5;
  const qy = y + Math.sin(ang) * len * 0.5 - len * 0.18;
  const n = 12;
  ctx.moveTo(x, y);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * ex;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * qy + t * t * ey;
    const dx = 2 * (1 - t) * (qx - x) + 2 * t * (ex - qx);
    const dy = 2 * (1 - t) * (qy - y) + 2 * t * (ey - qy);
    const a = Math.atan2(dy, dx);
    const l = len * 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.6 * u;
    blade(ctx, px, py, a + 1.05 + (Math.cos(a) > 0 ? 0.3 : -0.3), l, l * 0.16);
    blade(ctx, px, py, a - 1.05 + (Math.cos(a) > 0 ? 0.3 : -0.3), l, l * 0.16);
  }
}

/** A date palm: a ringed, curving trunk and a crown of fronds. Returns where its crown sits. */
function palm(ctx: Ctx, s: Scene, r: Rng, x: number, base: number, h: number, lean: number, depth: number, size: number) {
  const { u } = s;
  const tx = x + lean;
  const ty = base - h;
  const bark = shadeOf(s, 0x8a6a48, depth);
  const w0 = 2.6 * size * u;
  const w1 = 1.5 * size * u;
  ctx.fillStyle = css(bark);
  ctx.beginPath();
  ctx.moveTo(x - w0 / 2, base);
  ctx.quadraticCurveTo(x + lean * 0.1 - w0 / 2, base - h * 0.5, tx - w1 / 2, ty);
  ctx.lineTo(tx + w1 / 2, ty);
  ctx.quadraticCurveTo(x + lean * 0.1 + w0 / 2, base - h * 0.5, x + w0 / 2, base);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = css(darken(bark, 0.3), 0.8);
  ctx.lineWidth = Math.max(0.4, 0.35 * size * u);
  ctx.beginPath();
  for (let t = 0.06; t < 0.98; t += 0.07) {
    const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * (x + lean * 0.1) + t * t * tx;
    const py = base - h * t;
    const w = w0 + (w1 - w0) * t;
    ctx.moveTo(px - w / 2, py);
    ctx.quadraticCurveTo(px, py + 0.8 * size * u, px + w / 2, py);
  }
  ctx.stroke();
  const green = shadeOf(s, 0x4a8a3a, depth);
  const lit = shadeOf(s, 0x6aa84a, depth);
  const fronds = int(r, 8, 10);
  const len = 13 * size * u;
  for (const pass of [0, 1]) {
    ctx.fillStyle = css(pass ? lit : green);
    ctx.beginPath();
    for (let i = 0; i < fronds; i++) {
      if (i % 2 !== pass) continue;
      const a = -Math.PI / 2 + ((i + 0.5) / fronds - 0.5) * Math.PI * 1.9 + range(r, -0.15, 0.15);
      palmFrond(ctx, tx, ty, a, len * range(r, 0.8, 1.1), len * (0.25 + Math.abs(Math.cos(a)) * 0.45), u);
    }
    ctx.fill();
  }
  for (let i = 0; i < 5; i++) circle(ctx, tx + range(r, -2, 2) * size * u, ty + range(r, 1, 2.6) * size * u, 0.8 * size * u, css(shadeOf(s, 0xc87a2a, depth)));
  return { x: tx, y: ty };
}

/** A camel of the far caravan at x, standing on y, walking `dir`; `step` swings its legs. */
function camel(c: Ctx, x: number, y: number, dir: number, k: number, step: number, rider: boolean) {
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  c.lineWidth = 0.6 * k;
  c.beginPath();
  for (const [lx, ph] of [
    [-2, 0],
    [-1.4, Math.PI],
    [1.8, Math.PI],
    [2.4, 0],
  ]) {
    const sw = Math.sin(step + ph) * 0.8 * k;
    c.moveTo(lx * k, -4 * k);
    c.lineTo(lx * k + sw, 0);
  }
  c.stroke();
  c.beginPath();
  c.ellipse(0, -5 * k, 3.2 * k, 1.5 * k, 0, 0, TAU);
  c.ellipse(-0.3 * k, -6.2 * k, 1.8 * k, 1.4 * k, 0, 0, TAU);
  c.moveTo(2.4 * k, -5.8 * k);
  c.quadraticCurveTo(4.4 * k, -5.6 * k, 4.2 * k, -8.4 * k);
  c.lineTo(5.6 * k, -8.2 * k);
  c.lineTo(5.6 * k, -7.4 * k);
  c.lineTo(4.6 * k, -7.4 * k);
  c.quadraticCurveTo(4.4 * k, -4.6 * k, 2.6 * k, -4.4 * k);
  if (rider) {
    c.moveTo(-1.4 * k, -7 * k);
    c.lineTo(-0.9 * k, -10 * k);
    c.lineTo(0.5 * k, -10 * k);
    c.lineTo(0.8 * k, -7 * k);
    c.moveTo(0.6 * k, -10.6 * k);
    c.arc(-0.2 * k, -10.6 * k, 0.8 * k, 0, TAU);
  }
  c.fill();
  c.restore();
}

const desert: PlaceDef = {
  kind: "desert",
  name: "Desert oasis",
  climate: "dry",
  paint({ sky, far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const lee = s.celestial.x > W / 2 ? -1 : 1;

    // A big desert sky after dark: many more stars, a river of them, a few bright ones.
    if (L.stars > 0.25) {
      const c = s.celestial;
      const a = L.stars;
      const away = (x: number, y: number) => Math.hypot(x - c.x, y - c.y) > c.r * 2.2;
      for (let i = 0; i < Math.round(220 * a * (W / 276) * (horizon / (s.H0 * 0.6))); i++) {
        const x = r() * W;
        const y = Math.pow(r(), 1.2) * horizon;
        if (!away(x, y)) continue;
        sky.fillStyle = css(pick(r, [rgb(0xffffff), rgb(0xfff0d0), rgb(0xd0e0ff)]), range(r, 0.2, 0.85) * Math.min(1, a) * (1 - (y / horizon) * 0.6));
        sky.fillRect(x, y, range(r, 0.4, 0.9), range(r, 0.4, 0.9));
      }
      sky.save();
      sky.translate(W * range(r, 0.35, 0.65), horizon * 0.5);
      sky.rotate(range(r, 0.5, 0.9) * (chance(r, 0.5) ? 1 : -1));
      const band = sky.createLinearGradient(0, -horizon * 0.16, 0, horizon * 0.16);
      band.addColorStop(0, css([210, 200, 255], 0));
      band.addColorStop(0.5, css([230, 215, 255], 0.1 * Math.min(1, a)));
      band.addColorStop(1, css([210, 200, 255], 0));
      sky.fillStyle = band;
      sky.fillRect(-W * 1.5, -horizon * 0.16, W * 3, horizon * 0.32);
      sky.fillStyle = css([40, 30, 60], 0.1 * Math.min(1, a));
      for (let i = 0; i < 6; i++) {
        sky.beginPath();
        sky.ellipse(range(r, -W, W), range(r, -2, 2) * u, range(r, 10, 26) * u, range(r, 1, 2.4) * u, 0, 0, TAU);
        sky.fill();
      }
      for (let i = 0; i < 260 * Math.min(1, a); i++) {
        sky.fillStyle = css([255, 250, 240], range(r, 0.2, 0.75));
        sky.fillRect(range(r, -W * 1.2, W * 1.2), (r() + r() + r() - 1.5) * horizon * 0.1, 0.55, 0.55);
      }
      sky.restore();
      for (let i = 0; i < 5; i++) {
        const x = range(r, 0.05, 0.95) * W;
        const y = range(r, 0.05, 0.6) * horizon;
        if (!away(x, y)) continue;
        const rad = range(r, 2, 3.4) * u;
        sky.strokeStyle = css([255, 250, 235], 0.55 * Math.min(1, a));
        sky.lineWidth = 0.5;
        sky.beginPath();
        sky.moveTo(x - rad, y);
        sky.lineTo(x + rad, y);
        sky.moveTo(x, y - rad);
        sky.lineTo(x, y + rad);
        sky.stroke();
        circle(sky, x, y, 0.8, css([255, 255, 245], Math.min(1, a)));
      }
      for (let i = 0; i < Math.round(12 * Math.min(1, a)); i++) s.twinkles.push({ x: r() * W, y: Math.pow(r(), 1.2) * horizon * 0.8, r: range(r, 0.8, 1.6), phase: r() * TAU });
    }

    // Far dunes in two ranks, the farther one palest.
    const back = duneRow(r, W, horizon + 1 * u, 14 * u, 60 * u, lee);
    paintDunes(far, s, back, lee, H, 0xf2cc96, 0xd09460, 0.2, horizon - 14 * u);
    const front2 = duneRow(r, W, horizon + 7 * u, 12 * u, 48 * u, lee);
    paintDunes(far, s, front2, lee, H, 0xf0c080, 0xc88050, 0.36, horizon - 6 * u);

    // A caravan crossing the crest, small and slow.
    const caravanColor = shadeOf(s, 0x4a3426, 0.3);
    const cdir = chance(r, 0.5) ? 1 : -1;
    const cx0 = r() * W;
    const loop = W + 80 * u;
    s.anims.push({
      layer: "far",
      draw(c, t) {
        const lead = ((((cx0 + cdir * t * 1.6 * u) % loop) + loop) % loop) - 40 * u;
        c.fillStyle = css(caravanColor);
        c.strokeStyle = css(caravanColor);
        for (let i = 0; i < 4; i++) {
          const x = lead - cdir * i * 9 * u;
          if (x < -10 * u || x > W + 10 * u) continue;
          camel(c, x, ridgeAt(front2.ys, x, horizon) + 0.6 * u, cdir, 0.7 * u, t * 3 + i * 1.1, i % 2 === 0);
        }
      },
    });

    // Heat shimmer over the far sand on a bright day.
    if (!L.dark && !L.lamps) {
      const strength = s.weather === "haze" ? 1.6 : 1;
      const mirage = mix(L.horizon, L.mid, 0.3);
      s.anims.push({
        layer: "far",
        draw(c, t) {
          const img = s.layers.far;
          const d = s.layers.sky.height / s.H;
          const rowH = 1.5 * u;
          c.globalAlpha = 0.45;
          for (let y = horizon - 10 * u; y < horizon + 10 * u; y += rowH) {
            const off = Math.sin(t * 2.6 + y * 0.7) * 0.45 * u * strength;
            c.drawImage(img, 0, y * d - s.layerTop.far, img.width, rowH * d, off, y, s.W, rowH);
          }
          c.globalAlpha = 1;
          c.fillStyle = css(mirage, (0.18 + 0.08 * Math.sin(t * 1.7)) * strength);
          for (let k = 0; k < 3; k++) {
            const y = horizon + 6 * u + k * 1.2 * u;
            c.fillRect(-6 + Math.sin(t * 2 + k) * 2 * u, y, s.W + 12, 0.7 * u);
          }
        },
      });
    }

    // The oasis: a dune behind it, a green ring and a pool that holds the sky.
    const ridgeRow = duneRow(r, W, horizon + (groundTop - horizon) * 0.42, 11 * u, 70 * u, lee);
    paintDunes(mid, s, ridgeRow, lee, H, 0xeebc80, 0xc88050, 0.5, horizon);
    const left = chance(r, 0.5);
    const px = W * range(r, 0.42, 0.58);
    const py = s.y(0.722);
    const rx = W * 0.2;
    const ry = 6 * u;
    // Damp sand and clumps of green around the water's edge.
    mid.fillStyle = css(shadeOf(s, 0xc8a070, 0.58), 0.7);
    mid.beginPath();
    mid.ellipse(px, py + 0.5 * u, rx + 7 * u, ry + 3 * u, 0, 0, TAU);
    mid.fill();
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU;
      const k = range(r, 1, 1.12);
      const x = px + Math.cos(a) * (rx + 2 * u) * k;
      const y = py + Math.sin(a) * (ry + 1.2 * u) * k;
      circle(mid, x, y, range(r, 1.6, 3.4) * u * (Math.sin(a) < 0 ? 0.8 : 1), css(shadeOf(s, pick(r, [0x5a8a3a, 0x6a9a44, 0x4a7a34]), 0.6)));
    }
    mid.fillStyle = css(shadeOf(s, 0x8a7a58, 0.6));
    mid.beginPath();
    mid.ellipse(px, py + 0.4 * u, rx + 1.6 * u, ry + 1.2 * u, 0, 0, TAU);
    mid.fill();
    const pool = mid.createLinearGradient(0, py - ry, 0, py + ry);
    pool.addColorStop(0, css(mix(L.horizon, rgb(0x3a9ab0), 0.35)));
    pool.addColorStop(1, css(mix(mix(L.top, L.mid, 0.5), rgb(0x2a7a98), 0.4)));
    mid.fillStyle = pool;
    mid.beginPath();
    mid.ellipse(px, py, rx, ry, 0, 0, TAU);
    mid.fill();
    mid.strokeStyle = css(lighten(L.horizon, 0.3), 0.5);
    mid.lineWidth = 0.6;
    mid.beginPath();
    mid.ellipse(px, py - 0.3 * u, rx * 0.96, ry * 0.85, 0, Math.PI * 1.1, Math.PI * 1.9);
    mid.stroke();
    for (let i = 0; i < 12; i++) s.glints.push({ x: px + range(r, -0.8, 0.8) * rx, y: py + range(r, -0.6, 0.6) * ry, w: range(r, 2, 4) * u, phase: r() * TAU, layer: "mid" });
    s.water = { left: px - rx * 0.85, right: px + rx * 0.85, top: py - ry * 0.6, bottom: py + ry * 0.7, layer: "mid" };
    s.spots.push({ kind: "water", x: px, y: py, w: rx * 1.8, h: ry * 1.8, layer: "mid" });
    // Reeds at the water's edge.
    mid.strokeStyle = css(shadeOf(s, 0x4a7a34, 0.6));
    mid.lineWidth = 0.6;
    mid.beginPath();
    for (let i = 0; i < 70; i++) {
      const a = r() * TAU;
      const x = px + Math.cos(a) * (rx + range(r, 0, 6) * u);
      const y = py + Math.sin(a) * (ry + range(r, 0, 2.5) * u);
      mid.moveTo(x, y);
      mid.lineTo(x + range(r, -1, 1) * u, y - range(r, 2, 5) * u);
    }
    mid.stroke();
    // Palms around the pool, the far ones smaller.
    const palms = [
      [px - rx * range(r, 0.7, 1), py - ry * 0.4, range(r, 30, 38) * u, -4, 0.7],
      [px - rx * range(r, 0.2, 0.45), py - ry * 0.9, range(r, 24, 30) * u, 3, 0.6],
      [px + rx * range(r, 0.3, 0.6), py - ry * 0.8, range(r, 26, 34) * u, -2, 0.62],
      [px + rx * range(r, 0.8, 1.05), py - ry * 0.2, range(r, 32, 40) * u, 5, 0.72],
    ] as const;
    palms.forEach(([x, base, h, lean, size], i) => {
      const crown = palm(mid, s, r, x, base, h, lean * u, 0.6, size);
      s.perches.push({ x: crown.x, y: crown.y - 1 * u, layer: "mid" });
      if (i === 3) s.spots.push({ kind: "tree", x: crown.x, y: crown.y, w: 22 * u, h: 16 * u, color: shadeOf(s, 0x5a9a44, 0.6), layer: "mid" });
    });

    // The sand the walkers cross, combed into ripples by the wind.
    ground(near, s, 0xf2cc92, 0xdcaa6c);
    const ripple = shadeOf(s, 0xc89058, 1);
    const crest = shadeOf(s, 0xfff0d0, 1);
    for (let i = 0; i < 26; i++) {
      const y = range(r, groundTop + 3 * u, H - 2 * u);
      const x0 = range(r, -40, W) * 1;
      const len = range(r, 30, 90) * u;
      const amp = range(r, 0.6, 1.4) * u;
      for (const [col, dy, a] of [
        [ripple, 0.6, 0.35],
        [crest, -0.2, 0.5],
      ] as const) {
        near.strokeStyle = css(col, a);
        near.lineWidth = 0.6;
        near.beginPath();
        for (let x = x0; x <= x0 + len; x += 3) {
          const yy = y + Math.sin((x - x0) * 0.09) * amp + dy * u;
          x === x0 ? near.moveTo(x, yy) : near.lineTo(x, yy);
        }
        near.stroke();
      }
    }
    scatter(near, s, r, [0xb08a60, 0xe8c898, 0x9a7a58], 30, 0.8);
    // Dry tufts here and there.
    near.strokeStyle = css(shadeOf(s, 0x9a9050, 0.95));
    near.lineWidth = 0.6;
    near.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = r() * W;
      const y = chance(r, 0.5) ? range(r, groundTop + 1 * u, s.bandTop) : range(r, s.bandBottom + 2 * u, H);
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI / 2 + range(r, -1.1, 1.1);
        near.moveTo(x, y);
        near.lineTo(x + Math.cos(a) * range(r, 2, 4) * u, y + Math.sin(a) * range(r, 2, 4) * u);
      }
    }
    near.stroke();

    // The striped tent, its flap tied open, a rug and a lantern before it.
    const tx = left ? W * range(r, 0.09, 0.17) : W * range(r, 0.83, 0.91);
    const tb = groundTop + 2.5 * u;
    const hw = 17 * u;
    const th = 21 * u;
    const eave = tb - th * 0.48;
    const cream = shadeOf(s, 0xf4e6c8, 0.9);
    const stripe = shadeOf(s, pick(r, [0xc04a32, 0x3a5aa0, 0xb0602a]), 0.9);
    const roof = new Path2D();
    roof.moveTo(tx - hw - 2 * u, eave);
    roof.quadraticCurveTo(tx - hw * 0.45, eave - th * 0.2, tx, tb - th);
    roof.quadraticCurveTo(tx + hw * 0.45, eave - th * 0.2, tx + hw + 2 * u, eave);
    roof.closePath();
    near.fillStyle = css(darken(cream, 0.12));
    near.fillRect(tx - hw, eave, hw * 2, tb - eave);
    near.save();
    near.beginPath();
    near.rect(tx - hw, eave, hw * 2, tb - eave);
    near.clip();
    near.fillStyle = css(darken(stripe, 0.1));
    for (let x = tx - hw; x < tx + hw; x += 6 * u) near.fillRect(x, eave, 3 * u, tb - eave);
    near.restore();
    near.fillStyle = css(cream);
    near.fill(roof);
    near.save();
    near.clip(roof);
    near.fillStyle = css(stripe);
    for (let i = -6; i <= 6; i += 2) {
      near.beginPath();
      near.moveTo(tx, tb - th);
      near.lineTo(tx + (i - 0.5) * 3.2 * u, eave + 1);
      near.lineTo(tx + (i + 0.5) * 3.2 * u, eave + 1);
      near.closePath();
      near.fill();
    }
    near.restore();
    // Scalloped valance along the eave.
    near.fillStyle = css(stripe);
    near.fillRect(tx - hw - 2 * u, eave - 0.6 * u, hw * 2 + 4 * u, 1.2 * u);
    for (let x = tx - hw - 2 * u; x < tx + hw + 1 * u; x += 2.6 * u) circle(near, x + 1.3 * u, eave + 0.5 * u, 1.1 * u, css(stripe));
    // The doorway: dark by day, glowing after dark.
    const door = new Path2D();
    door.moveTo(tx - 5.5 * u, tb);
    door.quadraticCurveTo(tx - 4 * u, tb - th * 0.45, tx, tb - th * 0.62);
    door.quadraticCurveTo(tx + 4 * u, tb - th * 0.45, tx + 5.5 * u, tb);
    door.closePath();
    near.fillStyle = L.windows ? vgrad(near, tb - th * 0.6, tb, rgb(0xffc870), rgb(0xd07a3a)) : css(shadeOf(s, 0x4a2e24, 0.9));
    near.fill(door);
    if (L.windows) lamp(s, tx, tb - 4 * u, r, 0xffb860, 2.6);
    near.fillStyle = css(cream);
    for (const sgn of [-1, 1]) {
      near.beginPath();
      near.moveTo(tx + sgn * 0.5 * u, tb - th * 0.62);
      near.lineTo(tx + sgn * 6 * u, tb - th * 0.2);
      near.lineTo(tx + sgn * 8 * u, tb);
      near.lineTo(tx + sgn * 5.5 * u, tb);
      near.quadraticCurveTo(tx + sgn * 4 * u, tb - th * 0.45, tx + sgn * 0.5 * u, tb - th * 0.62);
      near.closePath();
      near.fill();
    }
    // The pole above the peak and its little pennant, which flutters.
    const pole = shadeOf(s, 0x5a3a28, 0.9);
    near.fillStyle = css(pole);
    near.fillRect(tx - 0.5 * u, tb - th - 5 * u, 1 * u, 5.5 * u);
    s.perches.push({ x: tx, y: tb - th - 5 * u, layer: "near" });
    const flag = stripe;
    s.anims.push({
      layer: "near",
      draw(c, t) {
        const dir = s.wind < 0 ? -1 : 1;
        const flap = Math.sin(t * 6) * 0.8 * u;
        c.fillStyle = css(flag);
        c.beginPath();
        c.moveTo(tx, tb - th - 5 * u);
        c.quadraticCurveTo(tx + dir * 3 * u, tb - th - 5 * u + flap, tx + dir * 6 * u, tb - th - 3.6 * u + flap * 0.6);
        c.lineTo(tx, tb - th - 2.6 * u);
        c.closePath();
        c.fill();
      },
    });
    // A rug before the door.
    const rugY = tb + 0.5 * u;
    near.fillStyle = css(shadeOf(s, 0xa83a3a, 0.95));
    near.beginPath();
    near.moveTo(tx - 9 * u, rugY);
    near.lineTo(tx + 9 * u, rugY);
    near.lineTo(tx + 11 * u, rugY + 3 * u);
    near.lineTo(tx - 11 * u, rugY + 3 * u);
    near.closePath();
    near.fill();
    near.fillStyle = css(shadeOf(s, 0xe8b850, 0.95));
    near.fillRect(tx - 7 * u, rugY + 1.3 * u, 14 * u, 0.5 * u);
    near.fillStyle = css(shadeOf(s, 0x2a3a6a, 0.95));
    near.fillRect(tx - 2 * u, rugY + 0.8 * u, 4 * u, 1.5 * u);
    s.spots.push({ kind: "house", x: tx, y: tb - th / 2, w: hw * 2 + 2 * u, h: th + 2 * u });
    // Clay jars beside it.
    const jar = shadeOf(s, 0xc07848, 0.92);
    const jx = tx + (left ? 1 : -1) * (hw + 4 * u);
    for (const [dx, k] of [
      [0, 1],
      [3.4, 0.75],
    ] as const) {
      const x = jx + (left ? dx : -dx) * u;
      near.fillStyle = css(jar);
      near.beginPath();
      near.ellipse(x, tb - 2.6 * u * k, 2 * u * k, 2.6 * u * k, 0, 0, TAU);
      near.fill();
      near.fillRect(x - 0.9 * u * k, tb - 6 * u * k, 1.8 * u * k, 1.4 * u * k);
      near.fillStyle = css(lighten(jar, 0.2), 0.6);
      near.fillRect(x - 1.2 * u * k, tb - 3.6 * u * k, 0.6 * u * k, 2 * u * k);
    }
    // A brass lantern on a crook post at the tent's other side.
    const lx = tx + (left ? -1 : 1) * (hw + 4 * u);
    const lb = tb + 1 * u;
    near.strokeStyle = css(pole);
    near.lineWidth = 1 * u;
    near.beginPath();
    near.moveTo(lx, lb);
    near.lineTo(lx, lb - 16 * u);
    near.quadraticCurveTo(lx, lb - 18 * u, lx + (left ? 1 : -1) * 3 * u, lb - 18 * u);
    near.stroke();
    const hx = lx + (left ? 1 : -1) * 3 * u;
    near.fillStyle = css(shadeOf(s, 0xb88a3a, 0.92));
    near.fillRect(hx - 1.6 * u, lb - 15.4 * u, 3.2 * u, 0.8 * u);
    near.fillRect(hx - 1.2 * u, lb - 11.4 * u, 2.4 * u, 0.8 * u);
    near.beginPath();
    near.moveTo(hx - 1.6 * u, lb - 15.4 * u);
    near.lineTo(hx, lb - 17.4 * u);
    near.lineTo(hx + 1.6 * u, lb - 15.4 * u);
    near.fill();
    near.fillStyle = L.lamps ? css(rgb(0xffd890)) : css(shadeOf(s, 0x6a5a48, 0.92));
    near.fillRect(hx - 1.2 * u, lb - 14.6 * u, 2.4 * u, 3.2 * u);
    if (L.lamps) lamp(s, hx, lb - 13 * u, r, 0xffc060, 3.4);
    s.spots.push({ kind: "lamp", x: hx, y: lb - 12 * u, w: 10 * u, h: 16 * u });

    // A tall palm on the near side, opposite the tent.
    const npx = left ? W * range(r, 0.82, 0.92) : W * range(r, 0.08, 0.18);
    const crown = palm(near, s, r, npx, groundTop + 2 * u, groundTop - Math.max(s.y(0.3), 24 * u), (left ? -1 : 1) * range(r, 6, 12) * u, 0.9, 1.15);
    s.spots.push({ kind: "tree", x: crown.x, y: crown.y, w: 30 * u, h: 22 * u, color: shadeOf(s, 0x5a9a44, 0.9) });
    s.perches.push({ x: crown.x + (left ? -1 : 1) * 8 * u, y: crown.y + 1 * u, layer: "near" });

    // In front: a frond reaching in from a top corner, a spiky agave at a bottom corner.
    const fl = !left;
    const fx = fl ? -4 * u : W + 4 * u;
    const fy = -2 * u;
    const frondGreen = shadeOf(s, 0x3a7a30, 1);
    const frondLit = shadeOf(s, 0x58983e, 1);
    s.anims.push({
      layer: "front",
      draw(c, t) {
        const sw = Math.sin(t * 0.9) * 0.05 + (s.wind / u) * 0.004;
        for (const [k, col] of [
          [0, frondGreen],
          [1, frondLit],
        ] as const) {
          c.fillStyle = css(col);
          c.beginPath();
          const a = fl ? 0.35 + k * 0.4 + sw : Math.PI - 0.35 - k * 0.4 - sw;
          palmFrond(c, fx, fy + k * 6 * u, a, (46 - k * 10) * u, (10 + k * 4) * u, u);
          c.fill();
        }
      },
    });
    const ax = fl ? W - range(r, 6, 14) * u : range(r, 6, 14) * u;
    front.fillStyle = css(shadeOf(s, 0x6a9a88, 1));
    front.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i / 10 - 0.5) * 2.4;
      blade(front, ax, H + 2 * u, a, range(r, 12, 20) * u, 1.6 * u);
    }
    front.fill();

    attachDiscovery(s, "desert", { x: W * 0.26, y: groundTop - 6 * u, altX: W * 0.74, altY: groundTop - 6 * u });
    s.drift = "sand";
    s.birds = !L.lamps;
    s.life = ["tumbleweed", "dragonflies", "fish", "bats", "satellite"];
  },
};

// --- rainforest falls -----------------------------------------------------------------

/** A broad heart-shaped leaf on a stem, from its base at x, y toward angle ang. */
function broadLeaf(c: Ctx, x: number, y: number, ang: number, len: number, wid: number, fill: RGB, vein: RGB, stem: number) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.strokeStyle = css(darken(fill, 0.2));
  c.lineWidth = Math.max(0.6, wid * 0.12);
  c.beginPath();
  c.moveTo(-stem, 0);
  c.lineTo(0, 0);
  c.stroke();
  c.fillStyle = css(fill);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-len * 0.08, -wid * 1.1, len * 0.7, -wid * 1.05, len, 0);
  c.bezierCurveTo(len * 0.7, wid * 1.05, -len * 0.08, wid * 1.1, 0, 0);
  c.fill();
  c.fillStyle = css(darken(fill, 0.18), 0.5);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(len * 0.1, wid * 0.4, len * 0.7, wid * 1.0, len, 0);
  c.bezierCurveTo(len * 0.7, wid * 1.05, -len * 0.08, wid * 1.1, 0, 0);
  c.fill();
  c.strokeStyle = css(vein, 0.7);
  c.lineWidth = Math.max(0.4, wid * 0.07);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(len * 0.96, 0);
  for (let i = 1; i <= 5; i++) {
    const t = i / 6.5;
    c.moveTo(len * t, 0);
    c.quadraticCurveTo(len * (t + 0.06), -wid * 0.45, len * (t + 0.14), -wid * 0.78 * (1 - t * 0.6));
    c.moveTo(len * t, 0);
    c.quadraticCurveTo(len * (t + 0.06), wid * 0.45, len * (t + 0.14), wid * 0.78 * (1 - t * 0.6));
  }
  c.stroke();
  c.restore();
}

/** A fern: arching fronds of small leaflets from one root. */
function fern(ctx: Ctx, r: Rng, x: number, y: number, size: number, fill: RGB) {
  ctx.fillStyle = css(fill);
  ctx.beginPath();
  for (let i = 0, n = int(r, 5, 7); i < n; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / n - 0.5) * 2.6;
    const len = size * range(r, 0.7, 1);
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const px = x + Math.cos(a) * len * t;
      const py = y + Math.sin(a) * len * t + t * t * len * 0.45;
      const l = size * 0.22 * (1 - t * 0.7);
      blade(ctx, px, py, a - 1.2, l, l * 0.3);
      blade(ctx, px, py, a + 1.2, l, l * 0.3);
    }
  }
  ctx.fill();
}

const jungle: PlaceDef = {
  kind: "jungle",
  name: "Rainforest falls",
  climate: "wet",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;

    // Far: steep green peaks in the haze, then a rolling sea of canopy.
    fillRidge(far, ridge(r, W, horizon - 4 * u, 34 * u, true), H, vgrad(far, horizon - 38 * u, horizon, shadeOf(s, 0x6a9a8a, 0.1), shadeOf(s, 0x5a8a78, 0.16)));
    const canopyLine = ridge(r, W, horizon + 3 * u, 7 * u, false);
    const farLeaf = shadeOf(s, 0x3a7a4a, 0.28);
    const farLit = shadeOf(s, 0x5a9a5a, 0.28);
    fillRidge(far, canopyLine, H, css(farLeaf));
    for (let x = -8; x < W + 8; x += range(r, 3, 6) * u) {
      const y = ridgeAt(canopyLine, x, horizon) + range(r, 0, 2) * u;
      const rad = range(r, 3, 6) * u;
      circle(far, x, y, rad, css(farLeaf));
      circle(far, x - rad * 0.25, y - rad * 0.3, rad * 0.55, css(farLit, 0.7));
    }
    hazeBand(far, s, horizon + 4 * u, 10 * u, s.haze, 0.45);

    // Mid: a mossy cliff with the falls pouring over its lip into a pool.
    const fx = W * range(r, 0.4, 0.6);
    const ft = Math.max(s.y(0.2), 14 * u);
    const py = s.y(0.718);
    const ftw = 16 * u;
    const fbw = 26 * u;
    const cliff = new Path2D();
    cliff.moveTo(-8, H);
    cliff.lineTo(-8, horizon + 2 * u);
    cliff.bezierCurveTo(W * 0.1, horizon - 4 * u, fx - 48 * u, ft + 18 * u, fx - 30 * u, ft + 2 * u);
    cliff.quadraticCurveTo(fx - 20 * u, ft - 2 * u, fx, ft);
    cliff.quadraticCurveTo(fx + 20 * u, ft - 2 * u, fx + 30 * u, ft + 3 * u);
    cliff.bezierCurveTo(fx + 48 * u, ft + 20 * u, W * 0.9, horizon - 2 * u, W + 8, horizon + 4 * u);
    cliff.lineTo(W + 8, H);
    cliff.closePath();
    mid.fillStyle = vgrad(mid, ft, py, shadeOf(s, 0x5a6a5a, 0.5), shadeOf(s, 0x3e4c42, 0.58));
    mid.fill(cliff);
    mid.save();
    mid.clip(cliff);
    // Ledges, cracks and moss on the rock.
    mid.strokeStyle = css(shadeOf(s, 0x2e3a32, 0.55), 0.55);
    mid.lineWidth = 0.7;
    mid.beginPath();
    for (let i = 0; i < 26; i++) {
      const x = range(r, -6, W + 6);
      const y = range(r, ft + 4 * u, py);
      const len = range(r, 8, 24) * u;
      mid.moveTo(x, y);
      mid.quadraticCurveTo(x + len / 2, y + range(r, -2, 2) * u, x + len, y + range(r, -1, 1) * u);
    }
    mid.stroke();
    const moss = [0x4a8a3a, 0x5a9a44, 0x3a7a34];
    for (let i = 0; i < 60; i++) {
      const x = range(r, -6, W + 6);
      const y = range(r, ft, py);
      circle(mid, x, y, range(r, 1.5, 4) * u, css(shadeOf(s, pick(r, moss), 0.52), 0.8));
    }
    // Away from the gorge the slopes are buried in forest, darker toward the foot.
    const gorge = (y: number) => 20 * u + (y - ft) * 0.38;
    for (let i = 0, n = Math.round((W / u) * 2.2); i < n; i++) {
      const y = range(r, ft, py + 6 * u);
      const x = range(r, -8, W + 8);
      const d = Math.abs(x - fx) - gorge(y);
      if (d < -2 * u) continue;
      const depth = 0.42 + ((y - ft) / (py - ft)) * 0.14;
      const rad = range(r, 3, 6.5) * u;
      const shade = Math.min(1, (y - ft) / (py - ft));
      circle(mid, x + rad * 0.15, y + rad * 0.25, rad, css(shadeOf(s, darken(rgb(0x2a5a32), shade * 0.3), depth)));
      circle(mid, x, y, rad * 0.9, css(shadeOf(s, pick(r, [0x2e6a3a, 0x3a7a3e, 0x2a6a44]), depth)));
      circle(mid, x - rad * 0.3, y - rad * 0.3, rad * 0.45, css(shadeOf(s, 0x5aa04e, depth), 0.7));
    }
    mid.restore();
    // Canopy along the clifftop.
    const topAt = (x: number) => {
      const d = Math.abs(x - fx);
      if (d < 30 * u) return ft + (d / (30 * u)) ** 2 * 3 * u;
      const t = Math.min(1, (d - 30 * u) / Math.max(1, (x < fx ? fx : W - fx) - 30 * u));
      return ft + 3 * u + (horizon - ft) * (1 - (1 - t) ** 2) * 0.95;
    };
    const midLeaf = shadeOf(s, 0x2e6a3a, 0.5);
    const midLit = shadeOf(s, 0x4e9a4a, 0.5);
    for (let x = -8; x < W + 8; x += range(r, 3, 6) * u) {
      if (Math.abs(x - fx) < ftw * 0.8) continue;
      const y = topAt(x) - range(r, 0, 3) * u;
      const rad = range(r, 3.5, 7) * u;
      circle(mid, x, y, rad, css(midLeaf));
      circle(mid, x - rad * 0.3, y - rad * 0.3, rad * 0.5, css(midLit, 0.75));
    }
    // A few tall trees standing over the canopy, with umbrella crowns.
    for (let i = 0; i < 3; i++) {
      const x = i === 1 ? fx + (chance(r, 0.5) ? 1 : -1) * range(r, 40, 60) * u : range(r, 0.05, 0.3) * W + (i === 2 ? W * 0.65 : 0);
      const base = topAt(x) + 2 * u;
      const top = base - range(r, 14, 22) * u;
      trunk(mid, x, base, top, 2 * u, shadeOf(s, 0x6a6050, 0.5), range(r, -3, 3) * u);
      canopy(mid, r, x, top - 3 * u, 26 * u, 8 * u, shadeOf(s, 0x3a7a3a, 0.5), 9);
      s.perches.push({ x: x + range(r, -6, 6) * u, y: top - 6 * u, layer: "mid" });
    }
    // Vines hanging down the rock face.
    mid.strokeStyle = css(shadeOf(s, 0x3a6a2e, 0.52));
    mid.lineWidth = 0.6;
    for (let i = 0; i < 10; i++) {
      const x = range(r, -6, W + 6);
      if (Math.abs(x - fx) < fbw * 0.7) continue;
      const y0 = topAt(x);
      const len = range(r, 10, 30) * u;
      mid.beginPath();
      mid.moveTo(x, y0);
      mid.quadraticCurveTo(x + range(r, -3, 3) * u, y0 + len * 0.5, x + range(r, -2, 2) * u, y0 + len);
      mid.stroke();
      mid.fillStyle = css(midLit, 0.9);
      for (let k = 0; k < len / (3 * u); k++) circle(mid, x + range(r, -1.2, 1.2) * u, y0 + k * 3 * u, 0.9 * u, css(midLit, 0.9));
    }

    // The pool below the falls.
    const prx = W * 0.25;
    const pry = 7 * u;
    mid.fillStyle = css(shadeOf(s, 0x4a5048, 0.6));
    mid.beginPath();
    mid.ellipse(fx, py + 0.6 * u, prx + 3 * u, pry + 1.6 * u, 0, 0, TAU);
    mid.fill();
    const water = mid.createLinearGradient(0, py - pry, 0, py + pry);
    water.addColorStop(0, css(shadeOf(s, 0x4aa0a0, 0.55)));
    water.addColorStop(1, css(shadeOf(s, 0x206a70, 0.62)));
    mid.fillStyle = water;
    mid.beginPath();
    mid.ellipse(fx, py, prx, pry, 0, 0, TAU);
    mid.fill();
    for (let i = 0; i < 10; i++) s.glints.push({ x: fx + range(r, -0.8, 0.8) * prx, y: py + range(r, -0.3, 0.7) * pry, w: range(r, 2, 4) * u, phase: r() * TAU, layer: "mid" });
    s.water = { left: fx - prx * 0.85, right: fx + prx * 0.85, top: py - pry * 0.3, bottom: py + pry * 0.75, layer: "mid" };
    s.spots.push({ kind: "water", x: fx, y: py + pry * 0.2, w: prx * 1.7, h: pry * 1.6, layer: "mid" });
    // Rounded rocks around its rim.
    for (let i = 0; i < 14; i++) {
      const a = range(r, 0, Math.PI) + (chance(r, 0.4) ? Math.PI : 0);
      const x = fx + Math.cos(a) * prx * range(r, 0.9, 1.05);
      const y = py + Math.sin(a) * pry * range(r, 0.9, 1.1);
      if (Math.abs(x - fx) < fbw * 0.6 && y < py) continue;
      const rw = range(r, 2.5, 5) * u;
      mid.fillStyle = css(shadeOf(s, 0x6a7268, 0.6));
      mid.beginPath();
      mid.ellipse(x, y, rw, rw * 0.6, 0, Math.PI, TAU);
      mid.fill();
      circle(mid, x - rw * 0.3, y - rw * 0.4, rw * 0.35, css(shadeOf(s, 0x5a9a44, 0.6), 0.8));
    }

    // The falls: a sheet of water with streaks racing down it, foam and mist at its foot.
    const fall = new Path2D();
    fall.moveTo(fx - ftw / 2, ft);
    fall.lineTo(fx + ftw / 2, ft);
    fall.lineTo(fx + fbw / 2, py - 1 * u);
    fall.lineTo(fx - fbw / 2, py - 1 * u);
    fall.closePath();
    const sheet = mid.createLinearGradient(0, ft, 0, py);
    sheet.addColorStop(0, css(shadeOf(s, 0xe8f6ff, 0.6)));
    sheet.addColorStop(0.5, css(shadeOf(s, 0xb8e0f0, 0.58)));
    sheet.addColorStop(1, css(shadeOf(s, 0xe0f4ff, 0.6)));
    mid.fillStyle = sheet;
    mid.fill(fall);
    mid.save();
    mid.clip(fall);
    mid.strokeStyle = css(shadeOf(s, 0x8ac0d8, 0.58), 0.6);
    mid.lineWidth = 0.8 * u;
    mid.beginPath();
    for (let i = 0; i < 9; i++) {
      const t = range(r, 0.05, 0.95);
      mid.moveTo(fx + (t - 0.5) * ftw, ft);
      mid.lineTo(fx + (t - 0.5) * fbw, py);
    }
    mid.stroke();
    mid.restore();
    mid.strokeStyle = css(shadeOf(s, 0xffffff, 0.62), 0.9);
    mid.lineWidth = 1.2 * u;
    mid.beginPath();
    mid.moveTo(fx - ftw / 2 - 1 * u, ft + 0.4 * u);
    mid.quadraticCurveTo(fx, ft - 1.2 * u, fx + ftw / 2 + 1 * u, ft + 0.4 * u);
    mid.stroke();
    const streaks = Array.from({ length: 16 }, () => ({ t: r(), speed: range(r, 0.5, 0.9), phase: r(), len: range(r, 5, 10) * u }));
    const foam = shadeOf(s, 0xffffff, 0.62);
    const mistBlob = softBlob(shadeOf(s, 0xeef6ff, 0.6));
    s.sprites.push(mistBlob);
    const puffs = Array.from({ length: 10 }, () => ({ x: range(r, -1, 1), phase: r(), size: range(r, 16, 26) * u }));
    const fallH = py - ft;
    s.anims.push({
      layer: "mid",
      draw(c, t) {
        c.fillStyle = css(foam, 0.55);
        for (const st of streaks) {
          const p = (t * st.speed * 0.6 + st.phase) % 1;
          const y = ft + p * fallH;
          const w = ftw + (fbw - ftw) * p;
          c.fillRect(fx + (st.t - 0.5) * w * 0.9, y, 0.7 * u, Math.min(st.len, py - y));
        }
        for (let k = 0; k < 5; k++) {
          const p = (t * 0.7 + k / 5) % 1;
          c.fillStyle = css(foam, 0.6 * (1 - p));
          c.beginPath();
          c.ellipse(fx + (k - 2) * fbw * 0.2, py - 0.5 * u, (2 + p * 4) * u, (1 + p * 1.6) * u, 0, 0, TAU);
          c.fill();
        }
        for (const m of puffs) {
          const p = (t * 0.08 + m.phase) % 1;
          const size = m.size * (0.6 + p * 0.8);
          c.globalAlpha = 0.4 * Math.sin(p * Math.PI);
          c.drawImage(mistBlob, fx + m.x * fbw * 0.7 + (s.wind / u) * p * 2 * u - size, py - p * 16 * u - size * 0.35, size * 2, size * 0.7);
        }
        c.globalAlpha = 1;
      },
    });

    // The forest floor and the trail the walkers take along it.
    ground(near, s, 0x4e7a38, 0x2e5226);
    const pTop = s.y(0.815);
    const pBot = s.y(0.962);
    near.fillStyle = vgrad(near, pTop, pBot, shadeOf(s, 0x9a8458, 0.95), shadeOf(s, 0x7a6440, 1));
    near.beginPath();
    near.moveTo(-6, pTop);
    for (let x = -6; x <= W + 6; x += 8) near.lineTo(x, pTop + Math.sin(x * 0.06 + s.seed) * 1 * u);
    for (let x = W + 6; x >= -6; x -= 8) near.lineTo(x, pBot + Math.sin(x * 0.05 + s.seed) * 1.2 * u);
    near.closePath();
    near.fill();
    // Roots across the trail and leaf litter on it.
    near.strokeStyle = css(shadeOf(s, 0x5a4430, 0.95), 0.7);
    near.lineWidth = 1.1 * u;
    near.beginPath();
    for (let i = 0; i < 3; i++) {
      const x = r() * W;
      near.moveTo(x, pTop - 1 * u);
      near.bezierCurveTo(x + range(r, -6, 6) * u, pTop + 3 * u, x + range(r, -8, 8) * u, pTop + 5 * u, x + range(r, -14, 14) * u, pTop + range(r, 5, 9) * u);
    }
    near.stroke();
    // Moss creeping in from both edges, and litter of fallen leaves.
    for (let i = 0; i < 40; i++) {
      const top = chance(r, 0.5);
      const x = r() * W;
      const y = top ? pTop + range(r, -0.5, 2) * u : pBot + range(r, -2, 0.5) * u;
      near.fillStyle = css(shadeOf(s, pick(r, [0x4e7a38, 0x5a8a40]), 0.96));
      near.beginPath();
      near.ellipse(x, y, range(r, 3, 8) * u, range(r, 0.8, 1.6) * u, 0, 0, TAU);
      near.fill();
    }
    near.beginPath();
    for (let i = 0; i < 50; i++) {
      near.fillStyle = css(shadeOf(s, pick(r, [0x8a6a3a, 0xa8823a, 0x6a8a3a, 0x7a4a2a]), 0.96), 0.85);
      near.beginPath();
      blade(near, r() * W, range(r, pTop + 2 * u, pBot - 1 * u), r() * TAU, range(r, 2, 3.4) * u, 0.7 * u);
      near.fill();
    }
    scatter(near, s, r, [0x8a6a3a, 0x6a4a2a], 30, 0.8);
    blades(near, s, r, 0x3a6a2a, 50, groundTop + 1, pTop + 1, 1.3);
    blades(near, s, r, 0x2e5a26, 70, pBot - 1, H, 1.6);

    // Undergrowth behind the trail: ferns, broad leaves and bright bracts of flowers.
    const left = chance(r, 0.5);
    const underLeaf = shadeOf(s, 0x3a7a34, 0.88);
    const underLit = shadeOf(s, 0x58a048, 0.88);
    for (let x = -4; x < W + 6; x += range(r, 6, 11) * u) {
      if (chance(r, 0.5)) fern(near, r, x, groundTop + 2 * u, range(r, 9, 13) * u, chance(r, 0.5) ? underLeaf : underLit);
      else broadLeaf(near, x, groundTop + 2.5 * u, -Math.PI / 2 + range(r, -0.7, 0.7), range(r, 8, 12) * u, range(r, 3.5, 5) * u, chance(r, 0.5) ? underLeaf : underLit, lighten(underLit, 0.3), 2 * u);
    }
    const fwx = left ? W * range(r, 0.55, 0.7) : W * range(r, 0.3, 0.45);
    for (let k = 0; k < 3; k++) {
      const x = fwx + (k - 1) * 4 * u;
      const top = groundTop - range(r, 9, 14) * u;
      near.strokeStyle = css(shadeOf(s, 0x3a6a2a, 0.9));
      near.lineWidth = 0.8 * u;
      near.beginPath();
      near.moveTo(x, groundTop + 2 * u);
      near.lineTo(x, top);
      near.stroke();
      for (let j = 0; j < 5; j++) {
        const y = top + j * 2.2 * u;
        const side = j % 2 ? 1 : -1;
        near.fillStyle = css(shadeOf(s, j % 2 ? 0xf06a2a : 0xe8402a, 0.92));
        near.beginPath();
        near.moveTo(x, y);
        near.lineTo(x + side * 3.4 * u, y - 1.2 * u);
        near.lineTo(x + side * 0.4 * u, y + 1.6 * u);
        near.closePath();
        near.fill();
        circle(near, x + side * 3.2 * u, y - 1.2 * u, 0.5 * u, css(shadeOf(s, 0xf8e040, 0.92)));
      }
    }
    s.spots.push({ kind: "flowers", x: fwx, y: groundTop - 5 * u, w: 16 * u, h: 16 * u });

    // A fallen log with glowing fungi, and a mossy boulder.
    const logX = left ? W * range(r, 0.72, 0.82) : W * range(r, 0.18, 0.28);
    const logY = groundTop + 1 * u;
    near.fillStyle = css(shadeOf(s, 0x5a4432, 0.92));
    near.beginPath();
    near.roundRect(logX - 14 * u, logY - 5 * u, 28 * u, 5 * u, 2.5 * u);
    near.fill();
    near.fillStyle = css(shadeOf(s, 0x8a6a4a, 0.92));
    near.beginPath();
    near.ellipse(logX + 14 * u, logY - 2.5 * u, 1.4 * u, 2.5 * u, 0, 0, TAU);
    near.fill();
    for (let i = 0; i < 6; i++) circle(near, logX + range(r, -13, 11) * u, logY - 4.6 * u, range(r, 1, 2) * u, css(shadeOf(s, 0x5a9a3a, 0.92)));
    s.perches.push({ x: logX - 6 * u, y: logY - 5 * u, layer: "near" });
    for (let i = 0; i < 4; i++) {
      const x = logX + range(r, -12, 10) * u;
      const y = logY - range(r, 0.5, 3) * u;
      const glow = L.dark ? rgb(0x8af0d8) : shadeOf(s, 0xe8d8b8, 0.92);
      near.fillStyle = css(shadeOf(s, 0xd8d0c0, 0.92));
      near.fillRect(x - 0.3 * u, y, 0.6 * u, 1.4 * u);
      near.fillStyle = css(glow);
      near.beginPath();
      near.ellipse(x, y, 1.4 * u, 0.8 * u, 0, Math.PI, TAU);
      near.fill();
      if (L.dark) lamp(s, x, y, r, 0x8af0d8, 1.2);
    }
    const rx = logX + (left ? -1 : 1) * 22 * u;
    near.fillStyle = css(shadeOf(s, 0x6a7066, 0.92));
    near.beginPath();
    near.ellipse(rx, groundTop + 2 * u, 7 * u, 5 * u, 0, Math.PI, TAU);
    near.fill();
    near.fillStyle = css(shadeOf(s, 0x5a9a44, 0.92), 0.9);
    near.beginPath();
    near.ellipse(rx - 1 * u, groundTop - 2 * u, 5 * u, 2 * u, 0, Math.PI, TAU);
    near.fill();
    s.spots.push({ kind: "rock", x: rx, y: groundTop - 1 * u, w: 14 * u, h: 8 * u });
    s.perches.push({ x: rx, y: groundTop - 3 * u, layer: "near" });

    // A great buttressed tree at one side, hung with vines.
    const gx = left ? W * range(r, 0.05, 0.12) : W * range(r, 0.88, 0.95);
    const bark = shadeOf(s, 0x6a5a48, 0.9);
    const branchY = Math.max(s.y(0.3), 18 * u);
    const crownY = Math.min(branchY - 22 * u, s.y(0.12));
    const trunkTop = crownY - 4 * u;
    near.fillStyle = css(bark);
    near.beginPath();
    near.moveTo(gx - 16 * u, groundTop + 3 * u);
    near.quadraticCurveTo(gx - 6 * u, groundTop - 2 * u, gx - 5 * u, groundTop - 20 * u);
    near.lineTo(gx - 4 * u, trunkTop);
    near.lineTo(gx + 4 * u, trunkTop);
    near.lineTo(gx + 5 * u, groundTop - 20 * u);
    near.quadraticCurveTo(gx + 6 * u, groundTop - 2 * u, gx + 16 * u, groundTop + 3 * u);
    near.closePath();
    near.fill();
    near.fillStyle = css(darken(bark, 0.25), 0.7);
    for (const dx of [-2, 1.5]) near.fillRect(gx + dx * u, trunkTop, 1 * u, groundTop - trunkTop);
    near.fillStyle = css(lighten(bark, 0.15), 0.6);
    near.fillRect(gx + (s.celestial.x > gx ? 2.4 : -3.4) * u, trunkTop, 1 * u, groundTop - trunkTop);
    const bdir = left ? 1 : -1;
    near.strokeStyle = css(bark);
    near.lineWidth = 2.4 * u;
    near.lineCap = "round";
    near.beginPath();
    near.moveTo(gx, branchY + 6 * u);
    near.quadraticCurveTo(gx + bdir * 14 * u, branchY, gx + bdir * 26 * u, branchY - 4 * u);
    near.stroke();
    canopy(near, r, gx + bdir * 24 * u, branchY - 8 * u, 24 * u, 10 * u, shadeOf(s, 0x2e6a32, 0.88), 9);
    canopy(near, r, gx, crownY, 46 * u, 22 * u, shadeOf(s, 0x2a6230, 0.88), 14);
    s.perches.push({ x: gx + bdir * 16 * u, y: branchY - 1.5 * u, layer: "near" });
    s.spots.push({ kind: "tree", x: gx, y: groundTop - 18 * u, w: 16 * u, h: 36 * u, color: shadeOf(s, 0x3a7a3a, 0.88) });
    near.strokeStyle = css(shadeOf(s, 0x3a6a2e, 0.9));
    near.lineWidth = 0.7 * u;
    for (let i = 0; i < 4; i++) {
      const x = gx + bdir * range(r, 4, 24) * u;
      const len = range(r, 18, 40) * u;
      near.beginPath();
      near.moveTo(x, branchY);
      near.quadraticCurveTo(x + range(r, -4, 4) * u, branchY + len * 0.5, x + range(r, -2, 2) * u, branchY + len);
      near.stroke();
      for (let k = 0; k < len / (4 * u); k++) circle(near, x + range(r, -1.4, 1.4) * u, branchY + k * 4 * u, 1.1 * u, css(underLit));
    }

    // Huge leaves at the front corners, stirring in the damp air.
    const leaves = [
      ...Array.from({ length: 3 }, (_, i) => ({ x: -2 * u, y: H + 3 * u, a: -0.3 - i * 0.36 + range(r, -0.08, 0.08), len: range(r, 30, 38) * u, wid: range(r, 10, 13) * u, phase: r() * TAU })),
      ...Array.from({ length: 3 }, (_, i) => ({ x: W + 2 * u, y: H + 3 * u, a: Math.PI + 0.3 + i * 0.36 + range(r, -0.08, 0.08), len: range(r, 30, 38) * u, wid: range(r, 10, 13) * u, phase: r() * TAU })),
      ...Array.from({ length: 3 }, (_, i) => ({ x: left ? W + 2 * u : -2 * u, y: -4 * u + i * 9 * u, a: left ? Math.PI - 0.7 - i * 0.35 : 0.7 + i * 0.35, len: range(r, 30, 38) * u, wid: range(r, 9, 12) * u, phase: r() * TAU })),
    ];
    const bigLeaf = shadeOf(s, 0x2e7a34, 1);
    const bigLit = shadeOf(s, 0x46964a, 1);
    const veins = shadeOf(s, 0x9ad08a, 1);
    s.anims.push({
      layer: "front",
      draw(c, t) {
        leaves.forEach((lf, i) => {
          const sw = Math.sin(t * 0.8 + lf.phase) * 0.045 + (s.wind / u) * 0.003;
          broadLeaf(c, lf.x, lf.y, lf.a + sw, lf.len, lf.wid, i % 2 ? bigLit : bigLeaf, veins, 8 * u);
        });
      },
    });

    attachDiscovery(s, "jungle", { x: gx + bdir * 24 * u, y: groundTop - 9 * u, altX: W * 0.5, altY: groundTop - 9 * u });
    s.drift = L.dark ? "spores" : "motes";
    s.birds = !L.lamps;
    s.life = ["frogs", "butterflies", "dragonflies", "bats", "snail"];
  },
};

export const PLACES_A: readonly PlaceDef[] = [bamboo, lavender, desert, jungle];
