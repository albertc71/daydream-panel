// Six new Daydream places: Cloud laundry, Tide post, Glasshouse, Bookshop, Pear orchard, Moon ferry.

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
  lamp,
  ridge,
  scatter,
  shadeOf,
  towerCloud,
  trunk,
  vgrad,
} from "./paint-kit";
import { type Rng, chance, pick, range } from "./rng";
import type { PlaceDef, Scene } from "./world";

const laundry: PlaceDef = {
  kind: "laundry",
  name: "Cloud laundry",
  climate: "sky",
  paint({ far, mid, near }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    const apricot = mix(L.cloudLit, rgb(0xffd0a8), L.dark ? 0.12 : 0.38);
    const shade = mix(L.cloudShade, rgb(0xc89ab8), L.dark ? 0.1 : 0.3);
    // Sea of apricot clouds along the horizon.
    for (let x = -10; x < W + 12; x += 9 * u) {
      circle(far, x, horizon + range(r, 1, 7) * u, range(r, 9, 15) * u, css(apricot));
    }
    far.fillStyle = vgrad(far, horizon + 4 * u, groundTop + 4 * u, apricot, shade);
    far.fillRect(0, horizon + 4 * u, W, groundTop - horizon + 4 * u);
    // Soft mid cloud puffs.
    const midCloud = mix(apricot, rgb(0xfff4ea), 0.35);
    for (let x = -8; x < W + 12; x += 12 * u) {
      circle(mid, x, groundTop - range(r, 2, 9) * u, range(r, 10, 16) * u, css(midCloud, 0.92));
    }
    // Clothesline strung across the sky with bright sheets and striped socks.
    const left = chance(r, 0.5);
    const py0 = groundTop - 36 * u;
    const postL = 8 * u;
    const postR = W - 8 * u;
    mid.fillStyle = css(shadeOf(s, 0x7a5448, 0.85));
    mid.fillRect(postL - 1.4 * u, py0 - 4 * u, 2.8 * u, 42 * u);
    mid.fillRect(postR - 1.4 * u, py0 - 4 * u, 2.8 * u, 42 * u);
    mid.strokeStyle = css(shadeOf(s, 0x5c3e3c, 0.88));
    mid.lineWidth = 0.85 * u;
    mid.beginPath();
    mid.moveTo(postL, py0);
    mid.quadraticCurveTo(W * 0.5, py0 + 12 * u, postR, py0);
    mid.stroke();
    const sheetColors = [0xfff6e2, 0x76c8c0, 0xffb8a0, 0xfff2cc, 0x8ad0c8];
    const items = Math.max(4, Math.min(8, Math.floor(W / (34 * u))));
    for (let i = 0; i < items; i++) {
      const t = (i + 0.7) / (items + 0.4);
      const sx = postL + (postR - postL) * t;
      const sy = py0 + Math.sin(t * Math.PI) * 6 * u;
      const col = shadeOf(s, sheetColors[i % sheetColors.length], 0.9);
      const sw = (i % 3 === 1 ? 6 : 11) * u;
      const sh = (i % 3 === 1 ? 8 : 13) * u;
      mid.fillStyle = css(col);
      mid.beginPath();
      mid.roundRect(sx - sw / 2, sy, sw, sh, 1.2 * u);
      mid.fill();
      mid.fillStyle = css(shadeOf(s, 0xd89652, 0.9));
      mid.fillRect(sx - 0.7 * u, sy - 1.5 * u, 1.4 * u, 2.4 * u);
    }
    s.perches.push({ x: postL, y: py0 - 4 * u, layer: "mid" }, { x: postR, y: py0 - 4 * u, layer: "mid" });
    // Cloud deck ground.
    const deckTop = mix(L.cloudLit, rgb(0xfff4ec), L.dark ? 0.15 : 0.45);
    const deckBot = mix(L.cloudShade, rgb(0xe0c8dc), L.dark ? 0.15 : 0.35);
    ground(near, s, deckTop, deckBot);
    for (let x = 0; x <= W; x += 14 * u) {
      circle(near, x, groundTop + 1 * u, range(r, 5, 8) * u, css(shadeOf(s, deckTop, 0.95)));
    }
    // Laundry basket on the opposite side of the dryer.
    const bx = left ? W * 0.78 : W * 0.22;
    near.fillStyle = css(shadeOf(s, 0xa86e44, 0.92));
    near.beginPath();
    near.moveTo(bx - 8 * u, groundTop - 2 * u);
    near.lineTo(bx - 6.2 * u, groundTop + 5.5 * u);
    near.lineTo(bx + 6.2 * u, groundTop + 5.5 * u);
    near.lineTo(bx + 8 * u, groundTop - 2 * u);
    near.closePath();
    near.fill();
    circle(near, bx, groundTop - 3 * u, 5.2 * u, css(shadeOf(s, 0xfff8f0, 0.9)));
    s.spots.push({ kind: "bench", x: bx, y: groundTop + 1 * u, w: 16 * u, h: 10 * u });
    // Discovery: apricot dryer + peg.
    const dx = left ? W * 0.24 : W * 0.76;
    attachDiscovery(s, "laundry", { x: dx, y: groundTop - 6 * u, altX: W * 0.5, altY: groundTop - 6 * u });
    s.drift = "motes";
    s.birds = !L.lamps;
    s.life = ["balloons", "butterflies", "jellies", "satellite"];
  },
};

const post: PlaceDef = {
  kind: "post",
  name: "Tide post",
  climate: "warm",
  paint({ far, mid, near }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    // Turquoise shallows.
    far.fillStyle = vgrad(far, horizon, groundTop, mix(L.horizon, shadeOf(s, 0x42b4c8, 0.55), 0.55), shadeOf(s, 0x1e84a4, 0.85));
    far.fillRect(0, horizon, W, groundTop - horizon + 2);
    far.fillStyle = css(lighten(L.horizon, 0.28), 0.55);
    far.fillRect(0, horizon, W, 0.9);
    // Distant headland.
    const left = chance(r, 0.5);
    const hx = left ? W * 0.82 : W * 0.18;
    far.fillStyle = css(shadeOf(s, 0x52928a, 0.3));
    far.beginPath();
    far.ellipse(hx, horizon + 1 * u, 42 * u, 11 * u, 0, Math.PI, TAU);
    far.fill();
    // Foam streaks and glints.
    for (let i = 0; i < 20; i++) {
      s.glints.push({ x: r() * W, y: range(r, horizon + 3, groundTop - 3), w: range(r, 2.5, 6) * u, phase: r() * TAU });
    }
    far.fillStyle = css(shadeOf(s, 0xf2fbff, 0.85), 0.7);
    for (let x = 0; x < W; x += 14 * u) {
      far.beginPath();
      far.ellipse(x + 6 * u, groundTop - 2 * u + Math.sin(x * 0.12) * 1.2 * u, 8 * u, 1.5 * u, 0, 0, TAU);
      far.fill();
    }
    s.water = { left: 0, right: W, top: horizon + 2, bottom: groundTop - 4 * u, layer: "far" };
    // Coral-roofed seaside post office.
    const ox = left ? W * 0.24 : W * 0.76;
    const ow = 36 * u;
    const oh = 24 * u;
    const ob = groundTop + 2 * u;
    mid.fillStyle = css(shadeOf(s, 0xfff3de, 0.85));
    mid.fillRect(ox - ow / 2, ob - oh, ow, oh);
    mid.fillStyle = css(shadeOf(s, 0xe05a46, 0.85));
    mid.beginPath();
    mid.moveTo(ox - ow * 0.62, ob - oh + 1 * u);
    mid.lineTo(ox, ob - oh - 12 * u);
    mid.lineTo(ox + ow * 0.62, ob - oh + 1 * u);
    mid.closePath();
    mid.fill();
    // Heart-envelope gable emblem.
    mid.fillStyle = css(shadeOf(s, 0xfff8ea, 0.9));
    mid.fillRect(ox - 4.5 * u, ob - oh - 6.5 * u, 9 * u, 5.5 * u);
    mid.fillStyle = css(shadeOf(s, 0xe05246, 0.85));
    mid.beginPath();
    mid.arc(ox, ob - oh - 3.6 * u, 1.4 * u, 0, TAU);
    mid.fill();
    // Door and glowing window.
    mid.fillStyle = css(shadeOf(s, 0x3b8a8e, 0.88));
    mid.beginPath();
    mid.roundRect(ox + 3 * u, ob - 13 * u, 8.5 * u, 13 * u, [4 * u, 4 * u, 0, 0]);
    mid.fill();
    const wx = ox - 11.5 * u;
    const wy = ob - 14.5 * u;
    mid.fillStyle = css(L.windows ? rgb(0xffe098) : shadeOf(s, 0x4b789a, 0.85));
    mid.fillRect(wx, wy, 9 * u, 9 * u);
    if (L.windows) lamp(s, wx + 4.5 * u, wy + 4.5 * u, r, 0xffd680, 3.2, "mid");
    s.spots.push({ kind: "house", x: ox, y: ob - oh * 0.5, w: ow + 4 * u, h: oh + 12 * u, layer: "mid" });
    s.perches.push({ x: ox, y: ob - oh - 12 * u, layer: "mid" });
    // Warm sandy shore.
    ground(near, s, 0xf6dca0, 0xd8b472);
    scatter(near, s, r, [0xfff2cc, 0xf2a48a, 0xc8a46e], 24, 1.1);
    // Discovery: coral postbox + sorting tray on the opposite side.
    const px = left ? W * 0.78 : W * 0.22;
    attachDiscovery(s, "post", { x: px, y: groundTop - 4 * u, altX: W * 0.5, altY: groundTop - 4 * u });
    s.drift = "none";
    s.birds = !L.dark;
    s.life = ["gulls", "sails", "crabs", "fish", "plane", "satellite"];
  },
};

const glass: PlaceDef = {
  kind: "glass",
  name: "Glasshouse",
  climate: "wet",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    fillRidge(far, ridge(r, W, horizon + 4, 13 * u, false), H, css(shadeOf(s, 0x3a645a, 0.25)));
    fillRidge(mid, ridge(r, W, groundTop - 4 * u, 10 * u, false), H, css(shadeOf(s, 0x265246, 0.58)));
    // Glasshouse conservatory.
    const left = chance(r, 0.5);
    const gx = left ? W * 0.34 : W * 0.66;
    const gw = Math.min(W * 0.56, 86 * u);
    const gh = 34 * u;
    const gb = groundTop + 1 * u;
    const pane = L.windows || L.lamps ? mix(shadeOf(s, 0x72c8a8, 0.72), rgb(0xffe098), 0.38) : shadeOf(s, 0x84d2be, 0.76);
    mid.fillStyle = css(pane, 0.82);
    mid.beginPath();
    mid.moveTo(gx - gw / 2, gb);
    mid.lineTo(gx - gw / 2, gb - gh * 0.68);
    mid.lineTo(gx - gw * 0.34, gb - gh);
    mid.lineTo(gx + gw * 0.34, gb - gh);
    mid.lineTo(gx + gw / 2, gb - gh * 0.68);
    mid.lineTo(gx + gw / 2, gb);
    mid.closePath();
    mid.fill();
    // Warm arched doorway glow.
    const doorColor = L.windows || L.lamps ? rgb(0xffe6a4) : shadeOf(s, 0xc8f0dc, 0.8);
    mid.fillStyle = css(doorColor, 0.92);
    mid.beginPath();
    mid.roundRect(gx - 8 * u, gb - 20 * u, 16 * u, 20 * u, [8 * u, 8 * u, 0, 0]);
    mid.fill();
    if (L.windows || L.lamps) lamp(s, gx, gb - 11 * u, r, 0xffd888, 5.5, "mid");
    // Iron mullions.
    mid.strokeStyle = css(shadeOf(s, 0x245044, 0.85));
    mid.lineWidth = 1.1 * u;
    mid.beginPath();
    mid.moveTo(gx - gw / 2, gb);
    mid.lineTo(gx - gw / 2, gb - gh * 0.68);
    mid.lineTo(gx - gw * 0.34, gb - gh);
    mid.lineTo(gx + gw * 0.34, gb - gh);
    mid.lineTo(gx + gw / 2, gb - gh * 0.68);
    mid.lineTo(gx + gw / 2, gb);
    mid.moveTo(gx - gw / 2, gb - gh * 0.68);
    mid.lineTo(gx + gw / 2, gb - gh * 0.68);
    for (let i = -2; i <= 2; i++) {
      const mx = gx + i * (gw * 0.16);
      mid.moveTo(mx, gb);
      mid.lineTo(mx, gb - gh * 0.68);
    }
    mid.stroke();
    // Row of potted plants along the glasshouse base.
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const px = gx + i * (gw * 0.18);
      mid.fillStyle = css(shadeOf(s, 0xd4764a, 0.88));
      mid.fillRect(px - 3.5 * u, gb - 5 * u, 7 * u, 5 * u);
      circle(mid, px, gb - 7.5 * u, 3.8 * u, css(shadeOf(s, 0x4ca864, 0.88)));
    }
    s.spots.push({ kind: "house", x: gx, y: gb - gh * 0.45, w: gw * 0.72, h: gh, layer: "mid" });
    s.perches.push({ x: gx, y: gb - gh, layer: "mid" });
    // Deep green mossy ground.
    ground(near, s, 0x3b7858, 0x224c3c);
    blades(near, s, r, 0x24523c, 48);
    scatter(near, s, r, [0x9ae2b0, 0xffe488, 0xf2b8d0], 22, 1.1);
    // Discovery: sleepy seedling pot on the open side.
    const sx = left ? W * 0.8 : W * 0.2;
    attachDiscovery(s, "glass", { x: sx, y: groundTop - 2 * u, altX: W * 0.5, altY: groundTop - 2 * u });
    cornerBranch(front, s, r, !left, 0x2a4a36, s.tint(rgb(0x4ca068), 0.6), 12);
    s.drift = L.dark ? "fireflies" : "motes";
    s.birds = !L.dark;
    s.life = ["butterflies", "bees", "moths", "snail", "frogs", "owl"];
  },
};

const books: PlaceDef = {
  kind: "books",
  name: "Bookshop",
  climate: "cold",
  paint({ far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    fillRidge(far, ridge(r, W, horizon + 2, 26 * u, true), H, vgrad(far, horizon - 26 * u, horizon, shadeOf(s, 0xe8f0ff, 0.24), shadeOf(s, 0x8ea4cc, 0.14)));
    // Snow-dusted spruce trees.
    const left = chance(r, 0.5);
    for (let i = 0; i < 12; i++) {
      const tx = r() * W;
      const tb = groundTop - range(r, 0, 6) * u;
      const th = range(r, 14, 26) * u;
      const green = css(shadeOf(s, 0x265248, 0.65));
      const snowCap = css(shadeOf(s, 0xf2f7ff, 0.7));
      for (let t = 0; t < 3; t++) {
        const ty = tb - t * th * 0.28;
        const tw = th * (0.38 - t * 0.08);
        mid.fillStyle = green;
        mid.beginPath();
        mid.moveTo(tx - tw, ty);
        mid.lineTo(tx, ty - th * 0.42);
        mid.lineTo(tx + tw, ty);
        mid.closePath();
        mid.fill();
        mid.fillStyle = snowCap;
        mid.beginPath();
        mid.moveTo(tx - tw * 0.5, ty - th * 0.2);
        mid.lineTo(tx, ty - th * 0.42);
        mid.lineTo(tx + tw * 0.5, ty - th * 0.2);
        mid.closePath();
        mid.fill();
      }
    }
    // Cozy winter bookshop cottage.
    const bx = left ? W * 0.28 : W * 0.72;
    const bw = 48 * u;
    const bh = 30 * u;
    const bb = groundTop + 2 * u;
    mid.fillStyle = css(shadeOf(s, 0x6b3a3e, 0.88));
    mid.fillRect(bx - bw / 2, bb - bh, bw, bh);
    // Snow-laden pitched roof.
    mid.fillStyle = css(shadeOf(s, 0x4c282e, 0.88));
    mid.beginPath();
    mid.moveTo(bx - bw * 0.58, bb - bh + 1 * u);
    mid.lineTo(bx, bb - bh - 14 * u);
    mid.lineTo(bx + bw * 0.58, bb - bh + 1 * u);
    mid.closePath();
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0xf4f8ff, 0.85));
    mid.beginPath();
    mid.moveTo(bx - bw * 0.6, bb - bh + 1 * u);
    mid.lineTo(bx, bb - bh - 15 * u);
    mid.lineTo(bx + bw * 0.6, bb - bh + 1 * u);
    mid.lineTo(bx + bw * 0.55, bb - bh + 3 * u);
    mid.lineTo(bx, bb - bh - 11.5 * u);
    mid.lineTo(bx - bw * 0.55, bb - bh + 3 * u);
    mid.closePath();
    mid.fill();
    // Warm bookshop display window filled with colorful book spines.
    const wx = bx - bw * 0.4;
    const wy = bb - bh * 0.68;
    const ww = bw * 0.54;
    const wh = bh * 0.48;
    mid.fillStyle = css(L.windows || L.lamps ? rgb(0xffe096) : shadeOf(s, 0xf8e2b0, 0.8));
    mid.fillRect(wx, wy, ww, wh);
    const spines = [0xd84e48, 0x4c88b8, 0xe8a83e, 0x4ca272, 0x8e5ea8];
    for (let i = 0; i < 9; i++) {
      const sx = wx + 1.2 * u + i * ((ww - 2.4 * u) / 9);
      const sh = wh * (0.55 + ((i * 7) % 4) * 0.09);
      mid.fillStyle = css(shadeOf(s, spines[i % spines.length], 0.9));
      mid.fillRect(sx, wy + wh - sh, (ww - 4 * u) / 10, sh);
    }
    // Warm door.
    mid.fillStyle = css(shadeOf(s, 0x442a32, 0.9));
    mid.fillRect(bx + bw * 0.2, bb - 16 * u, 9 * u, 16 * u);
    mid.fillStyle = css(L.windows || L.lamps ? rgb(0xffd880) : shadeOf(s, 0xc8d8e8, 0.8));
    mid.fillRect(bx + bw * 0.2 + 2 * u, bb - 13.5 * u, 5 * u, 5 * u);
    if (L.windows || L.lamps) lamp(s, wx + ww * 0.5, wy + wh * 0.5, r, 0xffd888, 5, "mid");
    s.spots.push({ kind: "house", x: bx, y: bb - bh * 0.5, w: bw + 4 * u, h: bh + 14 * u, layer: "mid" });
    s.perches.push({ x: bx, y: bb - bh - 14 * u, layer: "mid" });
    // Snow path with cool shadows.
    ground(near, s, 0xf2f7ff, 0xc8daf0);
    // Discovery: winter book stack + open book on the opposite side.
    const dx = left ? W * 0.78 : W * 0.22;
    attachDiscovery(s, "books", { x: dx, y: groundTop - 2 * u, altX: W * 0.5, altY: groundTop - 2 * u });
    cornerBranch(front, s, r, !left, 0x3a2a24, s.tint(rgb(0xf2f7ff), 0.45), 10);
    s.drift = "snow";
    s.life = ["owl", "smoke", "deer", "squirrel", "crows", "satellite"];
  },
};

const pear: PlaceDef = {
  kind: "pear",
  name: "Pear orchard",
  climate: "temperate",
  paint({ sky, far, mid, near, front }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    if (!L.dark) towerCloud(sky, s, r);
    fillRidge(far, ridge(r, W, horizon + 4, 10 * u, false), H, css(shadeOf(s, 0x7aa478, 0.22)));
    fillRidge(mid, ridge(r, W, groundTop - 4 * u, 14 * u, false), H, vgrad(mid, horizon, groundTop, shadeOf(s, 0x8ec468, 0.56), shadeOf(s, 0x6ea64e, 0.66)));
    // Lush pear trees framing both edges.
    const left = chance(r, 0.5);
    const leafCol = shadeOf(s, 0x5c9e4e, 0.85);
    for (const [tx, tw, th] of [[W * 0.12, 42 * u, 28 * u], [W * 0.88, 44 * u, 30 * u]] as const) {
      trunk(near, tx, groundTop + 4 * u, horizon - 10 * u, 5.5 * u, shadeOf(s, 0x6b4632, 0.9), tx < W / 2 ? 3 * u : -3 * u);
      canopy(near, r, tx, horizon - 18 * u, tw, th, leafCol, 16);
      // Hanging golden-green pears in the canopy.
      for (let i = 0; i < 4; i++) {
        const px = tx + range(r, -tw * 0.34, tw * 0.34);
        const py = horizon - 18 * u + range(r, -th * 0.25, th * 0.25);
        circle(near, px, py, 2.2 * u, css(shadeOf(s, 0xd4df5c, 0.92)));
      }
      s.spots.push({ kind: "tree", x: tx, y: horizon - 18 * u, w: tw, h: th, color: leafCol });
      s.perches.push({ x: tx, y: horizon - 28 * u, layer: "near" });
    }
    // Meadow ground with a winding golden path.
    ground(near, s, 0x98cc64, 0x689e48);
    near.fillStyle = css(shadeOf(s, 0xf2dca0, 0.92));
    near.beginPath();
    near.moveTo(W * 0.45, groundTop);
    near.quadraticCurveTo(W * 0.56, (groundTop + H) * 0.5, W * 0.32, H);
    near.lineTo(W * 0.54, H);
    near.quadraticCurveTo(W * 0.64, (groundTop + H) * 0.5, W * 0.51, groundTop);
    near.closePath();
    near.fill();
    scatter(near, s, r, [0xfff4b0, 0xffffff, 0xd8e066], 32, 1.0);
    blades(near, s, r, 0x568c42, 42);
    // Discovery: woven pear basket beside the path.
    const bx = left ? W * 0.66 : W * 0.34;
    attachDiscovery(s, "pear", { x: bx, y: groundTop + 3 * u, altX: W * 0.5, altY: groundTop + 3 * u });
    cornerBranch(front, s, r, left, 0x5c3c28, s.tint(rgb(0x68aa54), 0.55), 12);
    s.drift = L.dark ? "fireflies" : "leaves";
    s.birds = !L.dark;
    s.life = ["butterflies", "bees", "dragonflies", "ladybugs", "squirrel", "owl"];
  },
};

const ferry: PlaceDef = {
  kind: "ferry",
  name: "Moon ferry",
  climate: "temperate",
  paint({ far, mid, near }: Paint, s: Scene, r: Rng) {
    const { W, H, horizon, groundTop, u, light: L } = s;
    fillRidge(far, ridge(r, W, horizon + 2, 22 * u, true), H, css(shadeOf(s, 0x424a78, 0.25)));
    // Calm mirror lake with warm reflections.
    far.fillStyle = vgrad(far, horizon, groundTop, mix(L.horizon, shadeOf(s, 0x3a4a82, 0.5), 0.5), shadeOf(s, 0x202a58, 0.85));
    far.fillRect(0, horizon, W, groundTop - horizon + 2);
    for (let i = 0; i < 24; i++) {
      s.glints.push({ x: r() * W, y: range(r, horizon + 3, groundTop - 2), w: range(r, 3, 7) * u, phase: r() * TAU });
    }
    s.water = { left: 0, right: W, top: horizon + 2, bottom: groundTop - 3 * u, layer: "far" };
    // Lakeside ferry house with crescent motif visible even in daylight.
    const left = chance(r, 0.5);
    const fx = left ? W * 0.22 : W * 0.78;
    const fw = 34 * u;
    const fh = 20 * u;
    const fb = groundTop - 4 * u;
    mid.fillStyle = css(shadeOf(s, 0x4a526e, 0.82));
    mid.fillRect(fx - fw / 2, fb - fh, fw, fh);
    mid.fillStyle = css(shadeOf(s, 0x2e6468, 0.85));
    mid.beginPath();
    mid.moveTo(fx - fw * 0.62, fb - fh + 1 * u);
    mid.quadraticCurveTo(fx, fb - fh - 11 * u, fx + fw * 0.62, fb - fh + 1 * u);
    mid.closePath();
    mid.fill();
    // Crescent emblem on the ferry house roof.
    mid.fillStyle = css(shadeOf(s, 0xffea96, 0.45));
    mid.beginPath();
    mid.arc(fx, fb - fh - 5 * u, 3.2 * u, 0, TAU);
    mid.fill();
    mid.fillStyle = css(shadeOf(s, 0x2e6468, 0.85));
    mid.beginPath();
    mid.arc(fx + 1.2 * u, fb - fh - 5.6 * u, 2.7 * u, 0, TAU);
    mid.fill();
    // Warm lit windows + water reflections.
    const winCol = L.windows || L.lamps ? rgb(0xffe096) : shadeOf(s, 0xd8e8f4, 0.8);
    mid.fillStyle = css(winCol);
    mid.fillRect(fx - 10 * u, fb - 13 * u, 8 * u, 7 * u);
    mid.fillRect(fx + 2 * u, fb - 13 * u, 8 * u, 7 * u);
    if (L.windows || L.lamps) {
      lamp(s, fx - 6 * u, fb - 9.5 * u, r, 0xffd680, 3.2, "mid");
      lamp(s, fx + 6 * u, fb - 9.5 * u, r, 0xffd680, 3.2, "mid");
      for (let i = 0; i < 5; i++) {
        mid.fillStyle = css(rgb(0xffe096), 0.25 - i * 0.04);
        mid.fillRect(fx - 11 * u, fb + 1 * u + i * 2.2 * u, 22 * u, 1.1 * u);
      }
    }
    s.spots.push({ kind: "house", x: fx, y: fb - fh * 0.5, w: fw + 4 * u, h: fh + 10 * u, layer: "mid" });
    s.perches.push({ x: fx, y: fb - fh - 8 * u, layer: "mid" });
    // Timber plank pier.
    near.fillStyle = vgrad(near, groundTop, H, shadeOf(s, 0x62485c, 0.94), shadeOf(s, 0x3e2d40, 1));
    near.fillRect(0, groundTop, W, H - groundTop);
    near.fillStyle = css(darken(shadeOf(s, 0x3e2d40, 1), 0.35), 0.4);
    for (let y = groundTop + 5 * u; y < H; y += 6 * u) near.fillRect(0, y, W, 0.8);
    // Discovery: pier bell on the timber post, clear of the water behind the pier.
    const bx = left ? W * 0.72 : W * 0.28;
    attachDiscovery(s, "ferry", { x: bx, y: groundTop + 3 * u, altX: W * 0.5, altY: groundTop + 3 * u });
    s.drift = L.dark ? "fireflies" : "motes";
    s.birds = !L.dark;
    s.life = ["ducks", "fish", "moths", "owl", "bats", "satellite"];
  },
};

export const PLACES_E: readonly PlaceDef[] = [laundry, post, glass, books, pear, ferry];
