// The first eight places, painted in depth layers: far, mid, near and front.

import { TAU, css, darken, lighten, mix, rgb } from "./color";
import { attachDiscovery } from "./discoveries";
import {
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
  ridge,
  ridgeAt,
  scatter,
  shadeOf,
  towerCloud,
  trunk,
  vgrad,
  windowsOf,
} from "./paint-kit";
import { type Rng, chance, int, pick, range } from "./rng";
import type { PlaceDef, Scene } from "./world";

const sakura: PlaceDef = {
  kind: "sakura",
  name: "Sakura hill",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u } = s;
    // A lone cone of a mountain, capped with snow.
    const fx = W * range(r, 0.3, 0.7);
    const peak = horizon - s.H0 * 0.3;
    const half = W * 0.46;
    const mountain = new Path2D();
    mountain.moveTo(fx - half, horizon + 6);
    mountain.quadraticCurveTo(fx - half * 0.32, horizon - (horizon - peak) * 0.5, fx - 6 * u, peak);
    mountain.lineTo(fx + 6 * u, peak);
    mountain.quadraticCurveTo(fx + half * 0.32, horizon - (horizon - peak) * 0.5, fx + half, horizon + 6);
    mountain.closePath();
    far.fillStyle = vgrad(far, peak, horizon, shadeOf(s, 0x6a82b8, 0.25), shadeOf(s, 0x8ea6cc, 0.05));
    far.fill(mountain);
    far.save();
    far.clip(mountain);
    far.fillStyle = css(shadeOf(s, 0xf6f8ff, 0.3));
    far.beginPath();
    far.moveTo(fx - 40 * u, peak - 4);
    const capY = peak + 13 * u;
    for (let i = 0; i <= 8; i++) far.lineTo(fx - 40 * u + i * 10 * u, capY + (i % 2 ? -3 : 2) * u + range(r, -1.5, 1.5));
    far.lineTo(fx + 40 * u, peak - 4);
    far.closePath();
    far.fill();
    far.restore();
    fillRidge(far, ridge(r, W, horizon + 4, 9 * u, false), H, css(shadeOf(s, 0x5f8f8a, 0.3)));
    const hill = ridge(r, W, groundTop + 2, 14 * u, false);
    fillRidge(mid, hill, H, vgrad(mid, groundTop - 14 * u, groundTop, shadeOf(s, 0x78b46a, 0.62), shadeOf(s, 0x5e9a58, 0.7)));
    ground(near, s, 0x8ccb72, 0x5f9e52);
    // A cherry tree in full bloom at one side.
    const left = chance(r, 0.5);
    const tx = left ? W * range(r, 0.08, 0.16) : W * range(r, 0.84, 0.92);
    const lean = (left ? 6 : -6) * u;
    trunk(near, tx, groundTop + 6 * u, horizon - 16 * u, 7 * u, shadeOf(s, 0x5a3a3e, 0.9), lean);
    const bloom = shadeOf(s, 0xf4b4cc, 0.9);
    canopy(near, r, tx + lean, horizon - 26 * u, 56 * u, 30 * u, bloom, 22);
    s.spots.push({ kind: "tree", x: tx + lean, y: horizon - 26 * u, w: 56 * u, h: 32 * u, color: bloom });
    s.perches.push({ x: tx + lean * 2 + (left ? 14 : -14) * u, y: horizon - 18 * u, layer: "near" });
    scatter(near, s, r, [0xf8c4d6, 0xffdbe6, 0xf0a8c2], 34, 1.2);
    cornerBranch(front, s, r, !left, 0x5a3a3e, s.tint(rgb(0xf6bcd2), 0.6), 14);
    attachDiscovery(s, "sakura", { x: left ? W * 0.66 : W * 0.34, y: groundTop + 2 * u, altX: W * 0.5, altY: groundTop + 2 * u });
    s.drift = "petals";
    s.birds = !s.light.dark;
    s.life = ["butterflies", "bees", "bats", "owl", "moths", "snail", "plane", "satellite"];
  },
};

const seaside: PlaceDef = {
  kind: "seaside",
  name: "Seaside town",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    far.fillStyle = vgrad(far, horizon, groundTop, mix(L.horizon, shadeOf(s, 0x3f80bc, 0.5), 0.45), shadeOf(s, 0x1c4c86, 0.85));
    far.fillRect(0, horizon, W, groundTop - horizon + 2);
    far.fillStyle = css(lighten(L.horizon, 0.3), 0.6);
    far.fillRect(0, horizon, W, 0.8);
    // A far island.
    const ix = W * range(r, 0.2, 0.8);
    far.fillStyle = css(shadeOf(s, 0x6a88a8, 0.2));
    far.beginPath();
    far.ellipse(ix, horizon + 0.5, 26 * u, 6 * u, 0, Math.PI, TAU);
    far.fill();
    const c = s.celestial;
    if (s.wx.veil < 0.3) {
      const rows = 16;
      for (let i = 0; i < rows; i++) {
        const y = horizon + 2 + i * ((groundTop - horizon) / rows);
        const w = range(r, 3, 10) * (1 + i / 8) * u;
        far.fillStyle = css(L.glow, 0.5 * (1 - i / (rows + 6)));
        far.fillRect(c.x - w / 2 + range(r, -2, 2), y, w, 0.9);
      }
    }
    for (let i = 0; i < 26; i++) {
      s.glints.push({ x: r() * W, y: range(r, horizon + 3, groundTop - 2), w: range(r, 2, 5) * u, phase: r() * TAU });
    }
    s.water = { left: 0, right: W, top: horizon + 2, bottom: groundTop - 10 * u, layer: "far" };
    // A cliff with a lighthouse on one side, a little town on the other.
    const left = chance(r, 0.5);
    const cw = W * 0.3;
    const cx0 = left ? 0 : W - cw;
    const cliff = new Path2D();
    cliff.moveTo(left ? -2 : W + 2, groundTop);
    cliff.lineTo(left ? -2 : W + 2, horizon - 20 * u);
    cliff.quadraticCurveTo(cx0 + cw * 0.5, horizon - 26 * u, left ? cw * 0.8 : W - cw * 0.8, horizon - 12 * u);
    cliff.lineTo(left ? cw : W - cw, groundTop);
    cliff.closePath();
    mid.fillStyle = vgrad(mid, horizon - 24 * u, groundTop, shadeOf(s, 0x6aa25e, 0.7), shadeOf(s, 0x5a5a52, 0.75));
    mid.fill(cliff);
    const lx = left ? cw * 0.38 : W - cw * 0.38;
    const lb = horizon - 22 * u;
    const lh = 26 * u;
    mid.fillStyle = css(shadeOf(s, 0xf2f0ea, 0.75));
    mid.beginPath();
    mid.moveTo(lx - 4 * u, lb);
    mid.lineTo(lx - 2.6 * u, lb - lh);
    mid.lineTo(lx + 2.6 * u, lb - lh);
    mid.lineTo(lx + 4 * u, lb);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0xd04a3a, 0.75));
    for (let i = 0; i < 2; i++) mid.fillRect(lx - 3.6 * u + i * 0.6 * u, lb - lh * (0.3 + i * 0.32), (7.2 - i * 1.2) * u, 4 * u);
    mid.fillStyle = css(L.lamps ? rgb(0xfff0a0) : shadeOf(s, 0x30384a, 0.75));
    mid.fillRect(lx - 2.4 * u, lb - lh - 4 * u, 4.8 * u, 4 * u);
    mid.fillStyle = css(shadeOf(s, 0xd04a3a, 0.75));
    mid.beginPath();
    mid.moveTo(lx - 3.4 * u, lb - lh - 4 * u);
    mid.lineTo(lx, lb - lh - 8 * u);
    mid.lineTo(lx + 3.4 * u, lb - lh - 4 * u);
    mid.closePath();
    mid.fill();
    if (L.lamps) s.beacon = { x: lx, y: lb - lh - 2 * u };
    // Town on a hill.
    const tx0 = left ? W * 0.58 : W * 0.06;
    const hillPath = new Path2D();
    hillPath.moveTo(tx0 - 10 * u, groundTop);
    hillPath.quadraticCurveTo(tx0 + W * 0.18, horizon - 22 * u, tx0 + W * 0.4, groundTop);
    mid.fillStyle = css(shadeOf(s, 0x6c9a62, 0.6));
    mid.fill(hillPath);
    const walls = [0xf4efe4, 0xe8f0f8, 0xf6d8c8, 0xd8e8f0, 0xfff4d8];
    const roofs = [0xd25a46, 0x3f78b8, 0x2f8a8a, 0xe08a3a];
    for (let i = 0; i < 6; i++) {
      const hx = tx0 + i * W * 0.055 + range(r, -2, 2);
      const t = (hx - tx0) / (W * 0.4);
      const hb = groundTop - Math.sin(t * Math.PI) * (groundTop - horizon + 10 * u) * 0.75 + 4 * u;
      house(mid, s, r, hx, hb, range(r, 7, 10) * u, range(r, 6, 9) * u, rgb(pick(r, walls)), rgb(pick(r, roofs)), 0.6, false);
    }
    // A boardwalk with a rail behind the walkers.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0xc69c6e, 0.95), shadeOf(s, 0x96704c, 1));
    near.fillRect(0, groundTop, W, H - groundTop);
    near.fillStyle = css(darken(shadeOf(s, 0x96704c, 1), 0.3), 0.35);
    for (let y = groundTop + 5; y < H; y += 6 * u) near.fillRect(0, y, W, 0.6);
    const rail = shadeOf(s, 0xece6da, 0.9);
    near.fillStyle = css(rail);
    for (let x = 4; x < W; x += 18 * u) near.fillRect(x, groundTop - 9 * u, 1.6 * u, 9 * u);
    near.fillRect(0, groundTop - 9 * u, W, 1.4 * u);
    near.fillRect(0, groundTop - 4.5 * u, W, 0.9 * u);
    for (let x = 4 + 18 * u; x < W - 8; x += 36 * u) s.perches.push({ x: x + 0.8 * u, y: groundTop - 9.5 * u, layer: "near" });
    // A lamp post at the front edge.
    const px = left ? W - 6 * u : 6 * u;
    front.fillStyle = css(shadeOf(s, 0x2a3040, 1));
    front.fillRect(px - 1 * u, H - 46 * u, 2 * u, 46 * u);
    front.beginPath();
    front.roundRect(px - 3 * u, H - 52 * u, 6 * u, 6 * u, 1.5 * u);
    front.fill();
    front.fillStyle = css(L.lamps ? rgb(0xffe6a0) : shadeOf(s, 0xd8e0e8, 1));
    front.fillRect(px - 2 * u, H - 51 * u, 4 * u, 4 * u);
    if (L.lamps) lamp(s, px, H - 49 * u, r, 0xffe6a0, 4, "front");
    attachDiscovery(s, "seaside", { x: left ? W * 0.34 : W * 0.66, y: groundTop - 5 * u, altX: W * 0.5, altY: groundTop - 5 * u });
    s.drift = "none";
    s.birds = !L.dark;
    s.life = ["gulls", "sails", "fish", "crabs", "cat", "plane", "satellite", "moths"];
  },
};

const rooftops: PlaceDef = {
  kind: "rooftops",
  name: "City rooftops",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    for (let x = -4; x < W; ) {
      const w = range(r, 7, 16) * u;
      const h = (chance(r, 0.15) ? range(r, 40, 58) : range(r, 12, 36)) * u;
      far.fillStyle = css(shadeOf(s, 0x7c8cb0, 0.12));
      far.fillRect(x, horizon + 4 - h, w - 1, h + 30);
      if (h > 38 * u) {
        far.fillRect(x + w / 2 - 0.5, horizon + 4 - h - 7 * u, 1, 7 * u);
        if (L.lamps) s.lamps.push({ x: x + w / 2, y: horizon + 4 - h - 7 * u, phase: r() * TAU, color: rgb(0xff4a3a), size: 1.3, blink: true, on: true, layer: "far" });
      }
      x += w;
    }
    for (let x = -6; x < W; ) {
      const w = range(r, 12, 26) * u;
      const h = range(r, 18, 52) * u;
      const top = groundTop - h;
      mid.fillStyle = css(shadeOf(s, 0x3c4668, 0.5));
      mid.fillRect(x, top, w - 1.5, h + 4);
      windowsOf(mid, s, r, x, top, w - 1.5, h, 3.6 * u);
      if (chance(r, 0.12)) {
        mid.fillStyle = css(shadeOf(s, 0x5a4a44, 0.55));
        mid.fillRect(x + w * 0.3, top - 7 * u, 6 * u, 5 * u);
        mid.fillRect(x + w * 0.3 + 0.5, top - 2 * u, 0.8, 2 * u);
        mid.fillRect(x + w * 0.3 + 5 * u, top - 2 * u, 0.8, 2 * u);
      } else if (chance(r, 0.25)) s.perches.push({ x: x + w * 0.5, y: top, layer: "mid" });
      x += w;
    }
    // Rooftop floor and its fence.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0x9aa0ac, 0.95), shadeOf(s, 0x70768a, 1));
    near.fillRect(0, groundTop, W, H - groundTop);
    near.fillStyle = css(darken(shadeOf(s, 0x70768a, 1), 0.3), 0.3);
    for (let x = 10; x < W; x += 24 * u) near.fillRect(x, groundTop, 0.6, H - groundTop);
    const fence = shadeOf(s, 0x4a5064, 0.92);
    near.strokeStyle = css(fence, 0.35);
    near.lineWidth = 0.5;
    near.beginPath();
    for (let x = -12; x < W + 12; x += 3.4 * u) {
      near.moveTo(x, groundTop);
      near.lineTo(x + 12 * u, groundTop - 12 * u);
      near.moveTo(x + 12 * u, groundTop);
      near.lineTo(x, groundTop - 12 * u);
    }
    near.stroke();
    near.fillStyle = css(fence);
    for (let x = 3; x < W; x += 22 * u) near.fillRect(x, groundTop - 13 * u, 1.4 * u, 13 * u);
    near.fillRect(0, groundTop - 13 * u, W, 1.2 * u);
    // A water tank and a few potted plants on the roof.
    const tankX = W * range(r, 0.3, 0.7);
    near.fillStyle = css(shadeOf(s, 0x8a96a8, 0.9));
    near.fillRect(tankX - 7 * u, groundTop - 24 * u, 14 * u, 12 * u);
    near.fillStyle = css(shadeOf(s, 0x5a6478, 0.9));
    near.fillRect(tankX - 6 * u, groundTop - 12 * u, 1.2 * u, 12 * u);
    near.fillRect(tankX + 4.8 * u, groundTop - 12 * u, 1.2 * u, 12 * u);
    s.perches.push({ x: tankX, y: groundTop - 24 * u, layer: "near" });
    // Telephone poles and their wires, in front.
    const pole = css(shadeOf(s, 0x262634, 0.95));
    const poles = [W * range(r, 0.06, 0.2), W * range(r, 0.62, 0.84)];
    const top = Math.max(s.H * 0.05, s.y(0.17));
    front.fillStyle = pole;
    for (const px of poles) {
      front.fillRect(px - 1.3 * u, top, 2.6 * u, groundTop - top);
      front.fillRect(px - 8 * u, top + 3 * u, 16 * u, 1.4 * u);
      front.fillRect(px - 6 * u, top + 9 * u, 12 * u, 1.2 * u);
    }
    front.strokeStyle = pole;
    front.lineWidth = 0.6;
    for (let j = 0; j < 4; j++) {
      const y = top + 3.5 * u + (j % 2) * 6 * u;
      const off = (j < 2 ? -6 : 6) * u * (j % 2 ? 0.75 : 1);
      front.beginPath();
      front.moveTo(-6, y + 10 * u);
      front.quadraticCurveTo((poles[0] - 6) / 2, y + 12 * u, poles[0] + off, y);
      front.quadraticCurveTo((poles[0] + poles[1]) / 2, y + 14 * u, poles[1] + off, y);
      front.quadraticCurveTo((poles[1] + W) / 2, y + 12 * u, W + 6, y + 9 * u);
      front.stroke();
    }
    // Crows sit along the sagging top wire between the poles.
    for (let k = 1; k < 6; k++) {
      const t = k / 6;
      const x = poles[0] + (poles[1] - poles[0]) * t;
      const sag = Math.sin(t * Math.PI) * 7 * u;
      s.perches.push({ x, y: top + 3.5 * u + sag - 0.4, layer: "mid" });
    }
    s.drift = L.lamps ? "motes" : "none";
    attachDiscovery(s, "rooftops", { x: tankX < W * 0.5 ? Math.min(W - 22 * u, tankX + 26 * u) : Math.max(22 * u, tankX - 26 * u), y: groundTop - 16 * u, altX: W * 0.5, altY: groundTop - 16 * u });
    s.birds = !L.lamps;
    s.life = ["crows", "cat", "plane", "satellite", "moths", "bats", "balloons"];
  },
};

const shrine: PlaceDef = {
  kind: "shrine",
  name: "Shrine path",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    fillRidge(far, ridge(r, W, horizon + 2, 14 * u, false), H, css(shadeOf(s, 0x5a7a8c, 0.2)));
    const farTrees = css(shadeOf(s, 0x30604a, 0.45));
    for (let x = -10; x < W + 10; x += 6 * u) circle(far, x, horizon - range(r, 0, 12) * u, range(r, 7, 12) * u, farTrees);
    far.fillStyle = farTrees;
    far.fillRect(0, horizon - 2, W, groundTop - horizon + 4);
    // Tall cedars.
    for (let i = 0; i < 5; i++) {
      const x = r() * W;
      const h = range(r, 34, 54) * u;
      mid.fillStyle = css(shadeOf(s, 0x24503a, 0.6));
      mid.beginPath();
      mid.moveTo(x - 7 * u, groundTop - 6 * u);
      mid.quadraticCurveTo(x - 6 * u, groundTop - h * 0.7, x, groundTop - h);
      mid.quadraticCurveTo(x + 6 * u, groundTop - h * 0.7, x + 7 * u, groundTop - 6 * u);
      mid.closePath();
      mid.fill();
    }
    const hedge = css(shadeOf(s, 0x284a30, 0.72));
    for (let x = -10; x < W + 10; x += 7 * u) circle(mid, x, groundTop - range(r, 8, 20) * u, range(r, 8, 13) * u, hedge);
    mid.fillStyle = hedge;
    mid.fillRect(0, groundTop - 10 * u, W, 12 * u);
    // The stone path.
    ground(near, s, 0xa29a8c, 0x7c7468);
    near.strokeStyle = css(darken(shadeOf(s, 0x7c7468, 1), 0.35), 0.35);
    near.lineWidth = 0.6;
    for (let row = 0, y = groundTop + 4; y < H; y += 7 * u, row++) {
      for (let x = (row % 2) * 9 * u - 4; x < W; x += 18 * u) near.strokeRect(x, y, 16 * u, 5.5 * u);
    }
    // A vermilion gate.
    const tx = chance(r, 0.5) ? W * range(r, 0.56, 0.76) : W * range(r, 0.24, 0.44);
    const base = groundTop + 1;
    const h = 56 * u;
    const span = 42 * u;
    const red = css(shadeOf(s, 0xd8452e, 0.82));
    near.fillStyle = red;
    near.fillRect(tx - span / 2, base - h, 3.4 * u, h);
    near.fillRect(tx + span / 2 - 3.4 * u, base - h, 3.4 * u, h);
    near.fillRect(tx - span / 2 - 4 * u, base - h + 11 * u, span + 8 * u, 3 * u);
    near.fillRect(tx - 1.5 * u, base - h + 2 * u, 3 * u, 9 * u);
    const beam = (dy: number, thick: number, color: string) => {
      near.fillStyle = color;
      near.beginPath();
      near.moveTo(tx - span / 2 - 10 * u, base - h - 2 * u + dy);
      near.quadraticCurveTo(tx, base - h + 3 * u + dy, tx + span / 2 + 10 * u, base - h - 2 * u + dy);
      near.lineTo(tx + span / 2 + 9 * u, base - h - 2 * u + dy + thick);
      near.quadraticCurveTo(tx, base - h + 3 * u + dy + thick, tx - span / 2 - 9 * u, base - h - 2 * u + dy + thick);
      near.closePath();
      near.fill();
    };
    beam(0, 4 * u, red);
    beam(-2 * u, 2.2 * u, css(shadeOf(s, 0x2a2226, 0.85)));
    s.perches.push({ x: tx - span / 2 - 6 * u, y: base - h - 3 * u, layer: "near" }, { x: tx + span / 2 + 6 * u, y: base - h - 3 * u, layer: "near" });
    // A bell under the gate's beam, on a rope.
    const bx = tx;
    near.strokeStyle = css(shadeOf(s, 0xe8d8a8, 0.9));
    near.lineWidth = 0.7;
    near.beginPath();
    near.moveTo(bx, base - h + 14 * u);
    near.lineTo(bx, base - h + 19 * u);
    near.stroke();
    near.fillStyle = css(shadeOf(s, 0xd8a83a, 0.9));
    near.beginPath();
    near.arc(bx, base - h + 21.5 * u, 2.6 * u, 0, TAU);
    near.fill();
    s.spots.push({ kind: "bell", x: bx, y: base - h + 21 * u, w: 9 * u, h: 9 * u });
    // Stone lanterns.
    for (const lx of [tx - span / 2 - 16 * u, tx + span / 2 + 16 * u]) {
      if (lx < 4 || lx > W - 4) continue;
      const stone = css(shadeOf(s, 0x9a948a, 0.85));
      near.fillStyle = stone;
      near.fillRect(lx - 3 * u, base - 2 * u, 6 * u, 2 * u);
      near.fillRect(lx - 1 * u, base - 9 * u, 2 * u, 7 * u);
      near.fillRect(lx - 3 * u, base - 13 * u, 6 * u, 4 * u);
      near.beginPath();
      near.moveTo(lx - 5 * u, base - 13 * u);
      near.lineTo(lx, base - 17 * u);
      near.lineTo(lx + 5 * u, base - 13 * u);
      near.closePath();
      near.fill();
      if (L.lamps) {
        near.fillStyle = css(rgb(0xffcf70));
        near.fillRect(lx - 1.4 * u, base - 12.2 * u, 2.8 * u, 2.4 * u);
        s.lamps.push({ x: lx, y: base - 11 * u, phase: r() * TAU, color: rgb(0xffcf70), size: 3 * u, blink: false, on: true });
      }
      s.spots.push({ kind: "lamp", x: lx, y: base - 10 * u, w: 10 * u, h: 16 * u });
    }
    cornerTufts(front, s, r, 0x2f6a3a, [0xf2d27a, 0xffffff], chance(r, 0.5) ? "left" : "right");
    attachDiscovery(s, "shrine", { x: tx < W * 0.5 ? Math.min(W - 14 * u, tx + span * 0.5 + 8 * u) : Math.max(14 * u, tx - span * 0.5 - 8 * u), y: base - 12 * u, altX: tx < W * 0.5 ? W * 0.8 : W * 0.2, altY: base - 12 * u });
    s.drift = L.dark ? "fireflies" : "leaves";
    s.life = ["dragonflies", "owl", "bats", "moths", "snail", "squirrel", "crows"];
  },
};

const meadow: PlaceDef = {
  kind: "meadow",
  name: "Summer meadow",
  climate: "temperate",
  paint({ sky, far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    if (!L.dark) towerCloud(sky, s, r);
    fillRidge(far, ridge(r, W, horizon + 3, 9 * u, false), H, css(shadeOf(s, 0x6c9cb0, 0.15)));
    const hills = ridge(r, W, horizon + (groundTop - horizon) * 0.55, 12 * u, false);
    fillRidge(mid, hills, H, vgrad(mid, horizon, groundTop, shadeOf(s, 0x84c06c, 0.5), shadeOf(s, 0x6aa85a, 0.6)));
    // A lone tree on the far hill.
    const tx = W * range(r, 0.15, 0.85);
    const ty = ridgeAt(hills, tx, horizon);
    trunk(mid, tx, ty + 2, ty - 10 * u, 3 * u, shadeOf(s, 0x4a3a30, 0.6), 0);
    const leaves = shadeOf(s, 0x4f8c46, 0.6);
    canopy(mid, r, tx, ty - 16 * u, 22 * u, 14 * u, leaves, 9);
    s.spots.push({ kind: "tree", x: tx, y: ty - 16 * u, w: 24 * u, h: 16 * u, color: leaves, layer: "mid" });
    ground(near, s, 0x92cc68, 0x5e9e48);
    // A wooden fence at the back of the grass.
    const wood = css(shadeOf(s, 0x8a6a4a, 0.9));
    near.fillStyle = wood;
    for (let x = 6; x < W; x += 16 * u) {
      near.fillRect(x, groundTop - 8 * u, 1.6 * u, 10 * u);
      if (chance(r, 0.3)) s.perches.push({ x: x + 0.8 * u, y: groundTop - 8 * u, layer: "near" });
    }
    near.fillRect(0, groundTop - 7 * u, W, 1.1 * u);
    near.fillRect(0, groundTop - 3.5 * u, W, 1.1 * u);
    scatter(near, s, r, [0xffffff, 0xffe066, 0xffa8c8, 0xc8a8ff], 46, 1);
    blades(near, s, r, 0x4e8a3e, 60);
    s.spots.push({ kind: "flowers", x: W * range(r, 0.2, 0.8), y: s.bandBottom, w: W * 0.3, h: 6 * u });
    cornerTufts(front, s, r, 0x4e8a3e, [0xffffff, 0xffe066, 0xffa8c8], "both");
    attachDiscovery(s, "meadow", { x: W * 0.5, y: groundTop - 8 * u, altX: W * 0.3, altY: groundTop - 8 * u });
    s.drift = L.dark ? "fireflies" : "seeds";
    s.birds = !L.lamps;
    s.life = ["butterflies", "bees", "dragonflies", "ladybugs", "deer", "balloons", "bats", "owl", "satellite", "snail"];
  },
};

const snow: PlaceDef = {
  kind: "snow",
  name: "Snowy village",
  climate: "cold",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u } = s;
    const peaks = ridge(r, W, horizon + 2, 30 * u, true);
    fillRidge(far, peaks, H, vgrad(far, horizon - 30 * u, horizon, shadeOf(s, 0xf0f4ff, 0.2), shadeOf(s, 0xa8b8dc, 0.1)));
    fillRidge(far, ridge(r, W, horizon + 10 * u, 16 * u, true), H, vgrad(far, horizon - 8 * u, horizon + 10 * u, shadeOf(s, 0xe6eefc, 0.35), shadeOf(s, 0x9fb2d6, 0.35)));
    // Pines.
    for (let i = 0; i < 16; i++) {
      const x = r() * W;
      const base = groundTop - range(r, 0, 8) * u;
      const h = range(r, 14, 28) * u;
      const depth = 0.5 + (base - (groundTop - 8 * u)) / (16 * u);
      const green = css(shadeOf(s, 0x2e5a4a, depth));
      const cap = css(shadeOf(s, 0xf4f8ff, depth));
      for (let t = 0; t < 3; t++) {
        const ty = base - t * h * 0.28;
        const tw = h * (0.42 - t * 0.1);
        mid.fillStyle = green;
        mid.beginPath();
        mid.moveTo(x - tw, ty);
        mid.lineTo(x, ty - h * 0.42);
        mid.lineTo(x + tw, ty);
        mid.closePath();
        mid.fill();
        mid.fillStyle = cap;
        mid.beginPath();
        mid.moveTo(x - tw * 0.55, ty - h * 0.18);
        mid.lineTo(x, ty - h * 0.42);
        mid.lineTo(x + tw * 0.55, ty - h * 0.18);
        mid.lineTo(x, ty - h * 0.26);
        mid.closePath();
        mid.fill();
      }
    }
    // Cottages.
    for (let i = 0; i < 3; i++) {
      const hx = W * (0.12 + i * 0.3) + range(r, -10, 10) * u;
      house(mid, s, r, hx, groundTop + 2, range(r, 12, 16) * u, range(r, 9, 12) * u, rgb(0x8a5a40), rgb(0x6a3a36), 0.85, true);
    }
    ground(near, s, 0xf4f8ff, 0xd2deef);
    for (let i = 0; i < 10; i++) {
      near.fillStyle = css(s.tint(rgb(0xffffff), 0.6), 0.5);
      near.beginPath();
      near.ellipse(r() * W, range(r, groundTop + 4, H), range(r, 8, 18) * u, 1.6 * u, 0, 0, TAU);
      near.fill();
    }
    // A snowman someone already built, at one side.
    const sx = chance(r, 0.5) ? W * range(r, 0.06, 0.14) : W * range(r, 0.86, 0.94);
    const sy = s.bandTop - 2 * u;
    const white = css(shadeOf(s, 0xfafcff, 1));
    circle(near, sx, sy - 4 * u, 5 * u, white);
    circle(near, sx, sy - 11.5 * u, 3.6 * u, white);
    circle(near, sx + 1.6 * u, sy - 11.8 * u, 0.9 * u, css(shadeOf(s, 0xf08a3a, 1)));
    near.fillStyle = css(shadeOf(s, 0x2a2a3a, 1));
    near.fillRect(sx - 2.6 * u, sy - 16.4 * u, 5.2 * u, 1 * u);
    near.fillRect(sx - 1.8 * u, sy - 19.6 * u, 3.6 * u, 3.4 * u);
    s.spots.push({ kind: "rock", x: sx, y: sy - 9 * u, w: 11 * u, h: 20 * u });
    // Snowy fir boughs in front.
    const left = chance(r, 0.5);
    cornerBranch(front, s, r, left, 0x3a2a20, s.tint(rgb(0x2e5a4a), 0.5), 8);
    cornerBranch(front, s, r, left, 0x3a2a20, s.tint(rgb(0xf4f8ff), 0.4), 6);
    attachDiscovery(s, "snow", { x: sx + (sx < W * 0.5 ? 11 : -11) * u, y: sy - 2 * u, altX: W * 0.5, altY: sy - 2 * u });
    s.drift = "snow";
    s.life = ["owl", "smoke", "deer", "squirrel", "satellite", "plane", "crows"];
  },
};

const isles: PlaceDef = {
  kind: "isles",
  name: "Floating isles",
  climate: "sky",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    // A sea of clouds at the horizon.
    const lit = css(mix(L.cloudLit, L.horizon, 0.25));
    for (let x = -10; x < W + 10; x += 7 * u) circle(far, x, horizon + range(r, 2, 8) * u, range(r, 8, 13) * u, lit);
    far.fillStyle = vgrad(far, horizon + 6 * u, groundTop, mix(L.cloudLit, L.horizon, 0.3), mix(L.cloudShade, L.horizon, 0.4));
    far.fillRect(0, horizon + 6 * u, W, groundTop - horizon);
    // Floating islands: the small ones far, the big ones nearer.
    const isleCount = int(r, 3, 4);
    for (let i = 0; i < isleCount; i++) {
      const size = range(r, 9, 24) * u;
      const ctx = size > 15 * u ? mid : far;
      const x = W * ((i + 0.5) / isleCount) + range(r, -16, 16) * u;
      const y = range(r, Math.max(s.H * 0.12, s.y(0.2)), horizon - 6 * u);
      const depth = 0.2 + (size / (24 * u)) * 0.5;
      ctx.fillStyle = vgrad(ctx, y, y + size * 1.4, shadeOf(s, 0x8a7a6a, depth), shadeOf(s, 0x4a4058, depth));
      ctx.beginPath();
      ctx.moveTo(x - size, y);
      ctx.quadraticCurveTo(x - size * 0.6, y + size * 0.9, x + range(r, -3, 3), y + size * 1.4);
      ctx.quadraticCurveTo(x + size * 0.6, y + size * 0.9, x + size, y);
      ctx.closePath();
      ctx.fill();
      if (chance(r, 0.7)) {
        const fx = x + size * range(r, -0.5, 0.5);
        const fall = ctx.createLinearGradient(0, y, 0, y + size * 2.6);
        fall.addColorStop(0, css(shadeOf(s, 0xdff2ff, depth), 0.9));
        fall.addColorStop(1, css(shadeOf(s, 0xdff2ff, depth), 0));
        ctx.fillStyle = fall;
        ctx.fillRect(fx, y, 1.2 * u, size * 2.6);
        const phase = r() * TAU;
        s.anims.push({
          layer: ctx === mid ? "mid" : "far",
          draw(c, t) {
            // Sparkles sliding down the waterfall.
            for (let k = 0; k < 3; k++) {
              const p = (t * 0.35 + k / 3 + phase) % 1;
              c.fillStyle = css([255, 255, 255], 0.7 * (1 - p));
              c.fillRect(fx, y + p * size * 2.4, 1.2 * u, 1.2 * u);
            }
          },
        });
      }
      ctx.fillStyle = css(shadeOf(s, 0x7cc06a, depth));
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * 0.24, 0, 0, TAU);
      ctx.fill();
      if (size > 13 * u) {
        const tx = x + range(r, -0.4, 0.4) * size;
        trunk(ctx, tx, y, y - size * 0.5, 2 * u, shadeOf(s, 0x4a3a30, depth), 0);
        canopy(ctx, r, tx, y - size * 0.7, size * 0.7, size * 0.45, shadeOf(s, 0x4f9a4a, depth), 6);
      }
    }
    // The near island the walkers stand on.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0x8a7a6a, 0.95), shadeOf(s, 0x5a4a5a, 1));
    near.fillRect(0, groundTop + 4 * u, W, H);
    ground(near, s, 0x86c868, 0x6aa852);
    near.fillStyle = vgrad(near, groundTop + 8 * u, H, shadeOf(s, 0x8a7a6a, 0.95), shadeOf(s, 0x5a4a5a, 1));
    near.beginPath();
    near.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) near.lineTo(x, H - 4 * u - Math.abs(Math.sin(x * 0.11 + s.seed)) * 4 * u);
    near.lineTo(W, H);
    near.closePath();
    near.fill();
    scatter(near, s, r, [0xffffff, 0xffe066, 0x9fd8ff], 24, 1);
    // A ruined arch at one side of the near island.
    const ax = chance(r, 0.5) ? W * range(r, 0.06, 0.18) : W * range(r, 0.82, 0.94);
    const stone = css(shadeOf(s, 0xc8c0b0, 0.9));
    near.fillStyle = stone;
    near.fillRect(ax - 9 * u, groundTop - 26 * u, 3.4 * u, 28 * u);
    near.fillRect(ax + 6 * u, groundTop - 18 * u, 3.4 * u, 20 * u);
    near.beginPath();
    near.arc(ax, groundTop - 24 * u, 9 * u, Math.PI, Math.PI * 1.55);
    near.lineWidth = 3 * u;
    near.strokeStyle = stone;
    near.stroke();
    s.perches.push({ x: ax - 7.3 * u, y: groundTop - 26 * u, layer: "near" });
    attachDiscovery(s, "isles", { x: ax < W * 0.5 ? W * 0.76 : W * 0.24, y: groundTop - 2 * u, altX: W * 0.5, altY: groundTop - 2 * u });
    s.drift = "motes";
    s.birds = !L.lamps;
    s.life = ["jellies", "balloons", "butterflies", "satellite", "bats"];
  },
};

const autumn: PlaceDef = {
  kind: "autumn",
  name: "Maple valley",
  climate: "temperate",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const hills = ridge(r, W, horizon + 2, 16 * u, false);
    fillRidge(far, hills, H, css(shadeOf(s, 0x8a7aa0, 0.15)));
    // A pagoda on the far hill.
    const px = W * range(r, 0.2, 0.8);
    const py = ridgeAt(hills, px, horizon);
    far.fillStyle = css(shadeOf(s, 0x5a4a6a, 0.3));
    for (let i = 0; i < 4; i++) {
      const y = py - i * 6 * u;
      const w = (12 - i * 2) * u;
      far.fillRect(px - w * 0.35, y - 5 * u, w * 0.7, 5 * u);
      far.beginPath();
      far.moveTo(px - w * 0.75, y - 4.5 * u);
      far.quadraticCurveTo(px, y - 7.5 * u, px + w * 0.75, y - 4.5 * u);
      far.lineTo(px, y - 8 * u);
      far.closePath();
      far.fill();
    }
    far.fillRect(px - 0.4, py - 30 * u, 0.8, 6 * u);
    if (L.lamps) lamp(s, px, py - 8 * u, r, 0xffc870, 1.4, "far");
    const slope = ridge(r, W, horizon + (groundTop - horizon) * 0.6, 12 * u, false);
    fillRidge(mid, slope, H, vgrad(mid, horizon, groundTop, shadeOf(s, 0xc8803a, 0.45), shadeOf(s, 0xa86a34, 0.55)));
    const leaves = [0xd8442a, 0xf08a2a, 0xf2c03a, 0xc8342a];
    for (let x = 0; x < W; x += 5 * u) circle(mid, x, ridgeAt(slope, x, horizon) + 2, range(r, 3, 5) * u, css(shadeOf(s, pick(r, leaves), 0.5)));
    ground(near, s, 0xbc9464, 0x8a6a44);
    for (let i = 0; i < 3; i++) {
      const tx = W * (0.15 + i * 0.35) + range(r, -12, 12) * u;
      trunk(near, tx, groundTop + 3 * u, horizon - 6 * u, 4 * u, shadeOf(s, 0x4a3030, 0.85), range(r, -3, 3) * u);
      const leaf = shadeOf(s, pick(r, leaves), 0.85);
      canopy(near, r, tx, horizon - 14 * u, 34 * u, 22 * u, leaf, 14);
      s.spots.push({ kind: "tree", x: tx, y: horizon - 14 * u, w: 34 * u, h: 24 * u, color: leaf });
      s.perches.push({ x: tx + range(r, -8, 8) * u, y: horizon - 4 * u, layer: "near" });
    }
    scatter(near, s, r, leaves, 50, 1.4);
    cornerBranch(front, s, r, chance(r, 0.5), 0x4a3030, s.tint(rgb(pick(r, leaves)), 0.5), 12);
    attachDiscovery(s, "autumn", { x: W * 0.5, y: groundTop + 3 * u, altX: W * 0.32, altY: groundTop + 3 * u });
    s.drift = "maple";
    s.birds = !L.lamps;
    s.life = ["squirrel", "deer", "owl", "bats", "dragonflies", "crows", "smoke"];
  },
};

export const BASE_PLACES: readonly PlaceDef[] = [sakura, seaside, rooftops, shrine, meadow, snow, isles, autumn];
