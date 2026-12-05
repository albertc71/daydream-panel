// Ten more Daydream characters: river, snow, stone, tea, lantern, meadow and
// sky folk, and two more people. Shared brushes live in figure-kit.ts; the
// few drawn only here sit at the top of this file.

import { type RGB, TAU, css, darken, lighten, rgb } from "./color";
import { pick } from "./rng";
import { type Look, type Pose, type Species, HAIR, IRIS, LINE, SKIN, armOf, arms, blush, ell, eyes, face, legsOf, lift, outline, path, smile, swing } from "./figure-kit";

// --- brushes only these ten use ---------------------------------------------------

type Pt = [number, number];

/** Skin for the people here: the shared tones and a few deeper ones. */
const TONES = [...SKIN, 0xc8936c, 0xa0704e, 0x7a5038];

const has = (c: RGB) => c[0] + c[1] + c[2] > 0;

/** How far the hour has dimmed things, 0 by day to 1 deep at night, read off a white reference color. */
const dimOf = (c: Look) => (c.ref ? Math.min(1, Math.max(0, (1 - (c.ref[0] + c.ref[1] + c.ref[2]) / 765) / 0.24)) : 0);

/** A round-ended limb with a soft outline. */
function limb(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, fill: RGB, w: number) {
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.strokeStyle = css(outline(fill));
  ctx.lineWidth = w + LINE;
  ctx.stroke();
  ctx.strokeStyle = css(fill);
  ctx.lineWidth = w;
  ctx.stroke();
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A surprised little "o" while held, an open smile when happy, a soft smile otherwise. */
function mouth(ctx: CanvasRenderingContext2D, x: number, y: number, c: RGB, p: Pose) {
  if (p.held && !p.happy) {
    ell(ctx, x, y + 0.2, 0.62, 0.8);
    path(ctx, rgb(0x8a2a3a));
    return;
  }
  smile(ctx, x, y, c, p.happy);
}

/** Nods the head forward while asleep; call inside a save/restore. */
function nod(ctx: CanvasRenderingContext2D, p: Pose, x: number, y: number, a: number) {
  if (!p.sleep) return;
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.translate(-x, -y);
}

/** A soft scalloped oval, for fur and fluff. */
function fluff(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, n: number, puff: number) {
  ctx.beginPath();
  ctx.moveTo(cx + rx, cy);
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * TAU;
    const m = ((i - 0.5) / n) * TAU;
    ctx.quadraticCurveTo(cx + Math.cos(m) * rx * puff, cy + Math.sin(m) * ry * puff, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  ctx.closePath();
}

/** Legs stretched out in front, for a person sitting on the ground. */
function seatedLegs(ctx: CanvasRenderingContext2D, leg: RGB, shoe: RGB, hipY: number, groundY: number) {
  for (const dx of [-1, 1.2]) {
    limb(ctx, [dx - 0.4, hipY], [dx + 5, groundY - 1.2], leg, 1.7);
    ell(ctx, dx + 5.7, groundY - 1.9, 1, 1.5, 0.25);
    path(ctx, shoe, outline(shoe));
  }
}

// --- otter -------------------------------------------------------------------------

function pebble(ctx: CanvasRenderingContext2D, x: number, y: number, c: Look) {
  ell(ctx, x, y, 2, 1.55, -0.2);
  path(ctx, c.pebble, outline(c.pebble));
  ell(ctx, x - 0.6, y - 0.5, 0.7, 0.4, -0.3);
  path(ctx, [255, 255, 255], undefined, 0.65);
}

function paw(ctx: CanvasRenderingContext2D, x: number, y: number, fur: RGB, r = 1.1) {
  ell(ctx, x, y, r, r);
  path(ctx, fur, outline(fur));
}

/** Sitting, the otter floats on its back with its pebble on its tummy. */
function otterAfloat(ctx: CanvasRenderingContext2D, c: Look, p: Pose) {
  const ring = (p.t * 0.6) % 1;
  ell(ctx, 0, -0.5, 12.5, 1.9);
  path(ctx, c.water, undefined, 0.4);
  ell(ctx, 0, -0.5, 9 + ring * 6, 1.2 + ring * 0.9);
  ctx.strokeStyle = css(lighten(c.water, 0.6), 0.7 * (1 - ring));
  ctx.lineWidth = 0.5;
  ctx.stroke();
  ctx.save();
  ctx.translate(0, Math.sin(p.t * 1.6) * 0.35);
  const wag = Math.sin(p.t * 2) * 0.5;
  ctx.beginPath();
  ctx.moveTo(-6, -3.6);
  ctx.quadraticCurveTo(-11, -4.2, -13.6, -1.8 + wag);
  ctx.quadraticCurveTo(-10, -1.2, -5.6, -1.4);
  ctx.closePath();
  path(ctx, c.fur, outline(c.fur));
  for (const [x, rot] of [[-7.2, -0.5], [-5.2, -0.2]] as const) {
    ell(ctx, x, -6.8, 1.1, 1.9, rot);
    path(ctx, darken(c.fur, 0.15), outline(c.fur));
  }
  ell(ctx, -0.6, -3.4, 7.8, 3.4);
  path(ctx, c.fur, outline(c.fur));
  ell(ctx, -0.6, -4.5, 6, 2.3);
  path(ctx, c.belly);
  // The head, face turned up to the sky.
  const hx = 7.2;
  const hy = -5.6;
  paw(ctx, hx - 3.8, hy - 2.6, c.fur, 1);
  paw(ctx, hx + 3.8, hy - 2.6, c.fur, 1);
  ell(ctx, hx, hy, 4.8, 4);
  path(ctx, c.fur, outline(c.fur));
  ell(ctx, hx, hy + 1.8, 3.6, 2.1);
  path(ctx, c.belly);
  ell(ctx, hx, hy + 1.5, 2.5, 1.7);
  path(ctx, c.belly, outline(c.belly));
  ell(ctx, hx, hy + 0.6, 0.85, 0.6);
  path(ctx, c.nose);
  eyes(ctx, [[hx - 2.1, hy - 0.9], [hx + 2.1, hy - 0.9]], 0.85, 1.2, c.iris, p);
  blush(ctx, [[hx - 3, hy + 1.3], [hx + 3, hy + 1.3]], 0.6);
  mouth(ctx, hx, hy + 2.2, darken(c.belly, 0.6), p);
  pebble(ctx, 0.4, -7.6, c);
  paw(ctx, -1.6, -7.1, c.fur);
  paw(ctx, 2.4, -7.3, c.fur);
  ctx.restore();
}

const otter: Species = {
  id: "otter",
  human: false,
  names: ["Ollie", "Kawa", "Pebble", "Splash"],
  height: 21,
  speed: [8, 12],
  gait: "waddle",
  home: ["wet", "temperate"],
  rainproof: true,
  look: (r) => pick(r, [
    { fur: 0x9a6a4a, belly: 0xf2dcc0, pebble: 0x9aa8b8, nose: 0x3a2420, iris: 0x2a1a10, water: 0x8ad0f0 },
    { fur: 0x7a5440, belly: 0xead2ba, pebble: 0xb8c0c8, nose: 0x2a1a18, iris: 0x1a1008, water: 0x8ad0f0 },
    { fur: 0xb8865a, belly: 0xfff0dc, pebble: 0x8ab8a8, nose: 0x4a2a20, iris: 0x3a2010, water: 0x8ad0f0 },
    { fur: 0x8a7a70, belly: 0xf4ece4, pebble: 0xc8a8a0, nose: 0x2a2028, iris: 0x1a1a2a, water: 0x8ad0f0 },
  ]),
  shiny: () => ({ fur: 0xf2ecfa, belly: 0xffffff, pebble: 0xffa8d4, nose: 0x8a5a8a, iris: 0x5a2a6a, water: 0xb8e8ff }),
  draw(ctx, c, p) {
    if (p.sit) {
      otterAfloat(ctx, c, p);
      return;
    }
    const feet = darken(c.fur, 0.2);
    for (const [x, k] of [[-2.4, 0], [2.6, Math.PI]] as const) {
      if (p.held) ell(ctx, x + swing(p, k, 0.7), -0.6, 1.1, 1.8);
      else ell(ctx, x, -0.9 - lift(p, k, 1.4), 2, 1.1);
      path(ctx, feet, outline(c.fur));
    }
    ctx.save();
    ctx.rotate(p.moving ? Math.sin(p.phase) * 0.13 : 0);
    const wag = Math.sin(p.t * 2.6) * 0.8 + (p.held ? Math.sin(p.t * 14) * 1.4 : 0);
    ctx.beginPath();
    ctx.moveTo(-3.6, -7.6);
    ctx.quadraticCurveTo(-8.8, -5.6, -11.4, -1.2 + wag);
    ctx.quadraticCurveTo(-7.4, -1.6, -2.6, -3);
    ctx.closePath();
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 0, -7.6, 5.2, 7.2);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 1.6, -7, 3.3, 5.4);
    path(ctx, c.belly);
    const up = p.dance || (p.happy && !p.held);
    const flail = swing(p, 0, 0.8);
    if (p.held) {
      limb(ctx, [-2.4, -11.2], [-6.4, -15 + flail], c.fur, 2);
      limb(ctx, [2.6, -11.4], [8, -16.6 - flail], c.fur, 2);
    } else if (up) {
      limb(ctx, [-1.6, -11.6], [0.8, -22.2], c.fur, 2);
      limb(ctx, [3, -11.6], [4.6, -22.4], c.fur, 2);
    }
    // A sleek head with small ears set low and a pale whiskery face.
    const hy = -15.2;
    paw(ctx, -2.6, hy - 3, c.fur, 1.1);
    paw(ctx, 4.8, hy - 3.6, c.fur, 1);
    ell(ctx, 1.6, hy, 5.6, 4.4);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 3.8, hy + 2, 3.9, 2.2);
    path(ctx, c.belly);
    ell(ctx, 4.8, hy + 1.6, 2.7, 2);
    path(ctx, c.belly, outline(c.belly));
    ell(ctx, 6.6, hy + 0.8, 0.95, 0.7);
    path(ctx, c.nose);
    ctx.strokeStyle = css(darken(c.belly, 0.45));
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(7, hy + 1.8);
    ctx.lineTo(9, hy + 1.3);
    ctx.moveTo(7, hy + 2.3);
    ctx.lineTo(8.8, hy + 2.8);
    ctx.stroke();
    eyes(ctx, [[2.2, hy - 0.8], [5.2, hy - 1]], 0.95, 1.35, c.iris, p);
    blush(ctx, [[1.2, hy + 1.5]], 0.7);
    mouth(ctx, 5.2, hy + 2.6, darken(c.belly, 0.6), p);
    if (up) {
      pebble(ctx, 2.7, -23.6, c);
      paw(ctx, 0.8, -22.6, c.fur);
      paw(ctx, 4.6, -22.8, c.fur);
    } else if (!p.held) {
      // Paws together at the chest, holding the favorite pebble.
      const a = swing(p, 0, 0.4);
      pebble(ctx, 4.6, -9.4 + a, c);
      paw(ctx, 3, -8.2 + a, c.fur);
      paw(ctx, 6.2, -8.3 + a, c.fur);
    } else {
      pebble(ctx, 8.8, -17.6 - flail, c);
      paw(ctx, 8, -16.6 - flail, c.fur);
    }
    ctx.restore();
  },
};

// --- kuma ---------------------------------------------------------------------------

const kuma: Species = {
  id: "kuma",
  human: false,
  names: ["Kuma", "Bramble", "Hazel", "Burr"],
  height: 22,
  speed: [7, 10],
  gait: "waddle",
  home: ["cold", "temperate"],
  look: (r) => pick(r, [
    { fur: 0x9a6a48, muzzle: 0xf0d8b8, scarf: 0xe8484a, stripe: 0xfff4e0, iris: 0x1a1008 },
    { fur: 0xc89060, muzzle: 0xfff0d8, scarf: 0x4a8ad8, stripe: 0xffd23a, iris: 0x2a1808 },
    { fur: 0x6a4a3a, muzzle: 0xe0c4a4, scarf: 0x5ab87a, stripe: 0xfff4e0, iris: 0x100808 },
    { fur: 0xe8dccc, muzzle: 0xfff8f0, scarf: 0xf28ab0, stripe: 0xffffff, iris: 0x2a2020 },
  ]),
  shiny: () => ({ fur: 0xffc4d8, muzzle: 0xfff2f6, scarf: 0x6ad8c8, stripe: 0xffffff, iris: 0x5a1a3a }),
  draw(ctx, c, p) {
    const paws = darken(c.fur, 0.12);
    if (!p.sit) {
      for (const [x, k] of [[-2.6, 0], [2.6, Math.PI]] as const) {
        const dx = p.held ? swing(p, k, 0.8) : 0;
        box(ctx, x - 1.7 + dx, -4.8 - lift(p, k, 1.3) + (p.held ? 1 : 0), 3.4, 4.8, 1.6);
        path(ctx, paws, outline(c.fur));
      }
    }
    ctx.save();
    ctx.translate(0, p.sit ? 1.8 : 0);
    ctx.rotate(p.moving ? Math.sin(p.phase) * 0.11 : 0);
    const a = swing(p, 0, 1.2);
    const [back, front]: [Pt, Pt] = p.held
      ? [[-7.4, -13.4 + a], [7.6, -13.8 - a]]
      : p.dance || p.happy
        ? [[-4.4, -18], [6.8, -18.4]]
        : p.sit
          ? [[-4.8, -5.6], [6, -6.2]]
          : [[-4.6 - a, -5.4], [4.8 + a, -5.2]];
    limb(ctx, [-3, -10], back, c.fur, 2.8);
    paw(ctx, back[0], back[1], paws, 1.5);
    ell(ctx, 0, -7.4, 6, 5.6);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 1.4, -6.4, 3.6, 3.6);
    path(ctx, c.muzzle);
    // The scarf's knitted end hangs down the chest.
    const flap = Math.sin(p.t * 5) * (p.moving ? 0.5 : 0.2);
    ctx.beginPath();
    ctx.moveTo(2, -10.2);
    ctx.lineTo(4.6, -10.4);
    ctx.lineTo(5 + flap, -5.4);
    ctx.lineTo(2.6 + flap, -5.2);
    ctx.closePath();
    path(ctx, c.scarf, outline(c.scarf));
    ctx.strokeStyle = css(c.stripe);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const y of [-8.6, -6.9]) {
      ctx.moveTo(2.3 + flap * 0.5, y);
      ctx.lineTo(4.8 + flap * 0.6, y - 0.1);
    }
    for (const x of [2.9, 3.9, 4.9]) {
      ctx.moveTo(x + flap - 0.1, -5.3);
      ctx.lineTo(x + flap - 0.2, -4.3);
    }
    ctx.stroke();
    limb(ctx, [3, -10], front, c.fur, 2.8);
    paw(ctx, front[0], front[1], paws, 1.5);
    ctx.save();
    const hy = -15.6;
    nod(ctx, p, 1.4, -10.4, 0.2);
    for (const [x, y] of [[-2.8, hy - 4.4], [5, hy - 5]] as const) {
      paw(ctx, x, y, c.fur, 2.1);
      ell(ctx, x + 0.1, y + 0.1, 1.1, 1.1);
      path(ctx, c.muzzle);
    }
    ell(ctx, 1.2, hy, 6.3, 5.5);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 4.6, hy + 1.9, 2.7, 2);
    path(ctx, c.muzzle, outline(c.muzzle));
    ell(ctx, 6.5, hy + 1.1, 0.95, 0.7);
    path(ctx, darken(c.fur, 0.6));
    eyes(ctx, [[1.4, hy - 0.4], [4.9, hy - 0.8]], 1, 1.45, c.iris, p);
    blush(ctx, [[-0.2, hy + 2]], 0.8);
    mouth(ctx, 5, hy + 3.1, darken(c.muzzle, 0.6), p);
    ctx.restore();
    ell(ctx, 1, -10.4, 5.9, 1.6);
    path(ctx, c.scarf, outline(c.scarf));
    ctx.strokeStyle = css(c.stripe);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const x of [-2.6, 0.6, 3.8]) {
      ctx.moveTo(x, -11.6);
      ctx.lineTo(x + 0.2, -9.2);
    }
    ctx.stroke();
    ctx.restore();
    if (p.sit) {
      // Sitting like a teddy: both feet out in front, paw pads showing.
      for (const x of [3.6, 6.8]) {
        ell(ctx, x, -2, 2, 1.9);
        path(ctx, paws, outline(c.fur));
        ell(ctx, x + 0.5, -2, 1, 1.2);
        path(ctx, c.muzzle);
      }
    }
  },
};

// --- yeti ---------------------------------------------------------------------------

const yeti: Species = {
  id: "yeti",
  human: false,
  names: ["Flurry", "Sleet", "Mitten", "Igloo"],
  height: 22,
  speed: [6, 9],
  gait: "waddle",
  home: ["cold"],
  rainproof: true,
  look: (r) => pick(r, [
    { fur: 0xf8fbff, face: 0xb8d8f4, horn: 0x9ac4ec, iris: 0x1a2a4a },
    { fur: 0xf6f6fc, face: 0xc8ccf6, horn: 0xe8d4a8, iris: 0x2a2a5a },
    { fur: 0xf0f8f8, face: 0xa8e0e8, horn: 0x8ad0d8, iris: 0x1a3a4a },
  ]),
  shiny: () => ({ fur: 0xe6d8ff, face: 0xffc4e2, horn: 0xffd86a, iris: 0x4a1a5a }),
  draw(ctx, c, p) {
    const curl = p.sleep ? 0.74 : p.sit ? 0.84 : 1;
    if (!p.sit) {
      for (const [x, k] of [[-3.2, 0], [3.4, Math.PI]] as const) {
        ell(ctx, x + (p.held ? swing(p, k, 0.8) : 0), -0.8 - lift(p, k, 1.2) + (p.held ? 0.6 : 0), 2.8, 1.25);
        path(ctx, c.face, outline(c.face));
      }
    }
    ctx.save();
    ctx.rotate(p.moving ? Math.sin(p.phase) * 0.12 : 0);
    ctx.scale(1 + (1 - curl) * 0.5, curl);
    const a = swing(p, 0, 1.4);
    const [back, front]: [Pt, Pt] = p.held
      ? [[-9.4, -15.6 + a], [9.6, -16 - a]]
      : p.dance || p.happy
        ? [[-6.6, -22.6], [8.8, -22.8]]
        : p.sleep
          ? [[-3, -5], [3.2, -5.6]]
          : [[-7.6 - a, -4.6], [7.4 + a, -4.8]];
    if (!p.sleep) {
      limb(ctx, [-4.4, -12], back, c.fur, 3.4);
      paw(ctx, back[0], back[1], c.fur, 1.9);
    }
    fluff(ctx, 0, -10.4, 7.6, 10, 16, 1.12);
    path(ctx, c.fur, outline(c.fur));
    // Two tiny horns that curl outward.
    for (const [x, s] of [[-2.4, -1], [3.2, 1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x - 1.1, -19.6);
      ctx.quadraticCurveTo(x + s * 0.2, -21.8, x + s * 1.9, -22.4);
      ctx.quadraticCurveTo(x + s * 0.9, -21, x + 1.1, -19.6);
      ctx.closePath();
      path(ctx, c.horn, outline(c.horn));
    }
    ell(ctx, -2, -16.6, 2.2, 1);
    path(ctx, [255, 255, 255], undefined, 0.8);
    // The front arm hangs from below the face, so the face stays clear.
    limb(ctx, [5.4, -10.2], front, c.fur, 3.4);
    paw(ctx, front[0], front[1], c.fur, 1.9);
    const fy = -13.2;
    ell(ctx, 2.6, fy, 4.6, 3.9);
    path(ctx, c.face, outline(c.face));
    eyes(ctx, [[1.1, fy - 0.4], [4.5, fy - 0.6]], 1, 1.45, c.iris, p);
    blush(ctx, [[0, fy + 1.8], [5.6, fy + 1.6]], 0.7);
    mouth(ctx, 2.9, fy + 2, darken(c.face, 0.55), p);
    ctx.restore();
    if (p.sit) {
      for (const x of [3.6, 6.6]) {
        ell(ctx, x, -1.3, 1.5, 2.2, 0.3);
        path(ctx, c.face, outline(c.face));
      }
    }
  },
};

// --- golem --------------------------------------------------------------------------

const REF = 0xffffff;

const golem: Species = {
  id: "golem",
  human: false,
  names: ["Boulder", "Cairn", "Flint", "Lichen"],
  height: 28,
  speed: [5, 7.5],
  gait: "walk",
  home: ["dry", "temperate"],
  rainproof: true,
  look: (r) => pick(r, [
    { stone: 0xaaa69c, moss: 0x7cb85a, flower: 0xff9ac0, glow: 0x7af0ff, ref: REF },
    { stone: 0x9aa0aa, moss: 0x5aa86a, flower: 0xffe066, glow: 0x9affc8, ref: REF },
    { stone: 0xc4ac8c, moss: 0x8ac860, flower: 0xffffff, glow: 0xffd27a, ref: REF },
    { stone: 0x8e8c9a, moss: 0x6ab87a, flower: 0xc8a0ff, glow: 0x7ad8ff, ref: REF },
  ]),
  shiny: () => ({ stone: 0xb4a4e4, moss: 0xffc8e4, flower: 0xfff4a0, glow: 0xff8ad0, ref: REF }),
  draw(ctx, c, p) {
    const dim = dimOf(c);
    const dark = darken(c.stone, 0.12);
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.6 : 0;
    if (!p.sit) {
      for (const [x, k] of [[-3.6, 0], [1.6, Math.PI]] as const) {
        box(ctx, x - 1.6 + (p.held ? swing(p, k, 0.8) : 0), -5.2 - lift(p, k, 1.2) + (p.held ? 0.8 : 0), 3.8, 5.2, 1.3);
        path(ctx, dark, outline(c.stone));
      }
      if (p.held) {
        // A few loose pebbles shaken off its feet.
        for (let k = 0; k < 2; k++) {
          const s = (p.t * 1.6 + k * 0.5) % 1;
          ell(ctx, -2 + k * 3.4, 1 + s * 9, 0.7, 0.6);
          path(ctx, dark, undefined, 1 - s);
        }
      }
    }
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 4.4 : 0));
    ctx.rotate(p.moving ? Math.sin(p.phase) * 0.05 : 0);
    const a = swing(p, 0, 1.1);
    const [back, front]: [Pt, Pt] = p.held
      ? [[-9.2, -15 + a], [9.6, -15.4 - a]]
      : p.dance || p.happy
        ? [[-6.4, -23], [8.6, -23.4]]
        : p.sit
          ? [[-6.6, -6.2], [7.6, -6.2]]
          : [[-7.4 - a, -7], [7.6 + a, -7]];
    limb(ctx, [-5, -13.6], back, dark, 2.8);
    ell(ctx, back[0], back[1], 2.3, 2.1);
    path(ctx, dark, outline(c.stone));
    box(ctx, -6.4, -16.2, 12.8, 11.8, 3);
    path(ctx, c.stone, outline(c.stone));
    ctx.strokeStyle = css(darken(c.stone, 0.35));
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(-3.4, -12.6);
    ctx.lineTo(-2, -10.8);
    ctx.lineTo(-2.8, -9);
    ctx.moveTo(3.4, -7.4);
    ctx.lineTo(4.6, -6.2);
    ctx.stroke();
    ell(ctx, -3.6, -15.6, 3.4, 1.5, 0.1);
    path(ctx, c.moss, outline(c.moss));
    ctx.save();
    const hy = -20.4;
    nod(ctx, p, 1, -16, 0.16);
    box(ctx, -3.8, hy - 4.2, 10.6, 8.6, 3);
    path(ctx, c.stone, outline(c.stone));
    // Moss along the top of the head, with a soft drippy edge.
    ctx.beginPath();
    ctx.moveTo(-3.7, hy - 0.8);
    ctx.quadraticCurveTo(-4.2, hy - 4.6, 0.4, hy - 4.6);
    ctx.lineTo(4.4, hy - 4.6);
    ctx.quadraticCurveTo(7.2, hy - 4.6, 6.7, hy - 1.6);
    ctx.quadraticCurveTo(5.8, hy - 2.8, 4.6, hy - 2);
    ctx.quadraticCurveTo(3.4, hy - 3.4, 1.8, hy - 2.4);
    ctx.quadraticCurveTo(0, hy - 3.4, -1.6, hy - 2.2);
    ctx.quadraticCurveTo(-2.8, hy - 2.8, -3.7, hy - 0.8);
    ctx.closePath();
    path(ctx, c.moss, outline(c.moss));
    // Its flower, nodding with its steps and drooping as it sleeps.
    const sway = p.sleep ? 0.9 : Math.sin(p.t * 2.2) * 0.5 + (p.dance ? Math.sin(p.phase) * 1.2 : 0);
    const fx = 1.6 + sway * 1.6;
    const fy = hy - 8.2 + Math.abs(sway) * 0.6;
    ctx.strokeStyle = css(darken(c.moss, 0.25));
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(1, hy - 4.4);
    ctx.quadraticCurveTo(1, hy - 6.4, fx, fy);
    ctx.stroke();
    ell(ctx, -0.4, hy - 5.6, 1.3, 0.6, -0.5);
    path(ctx, c.moss);
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * TAU + (p.dance ? p.t * 2 : 0);
      ell(ctx, fx + Math.cos(ang) * 1.3, fy + Math.sin(ang) * 1.3, 1.1, 1.1);
      path(ctx, c.flower, outline(c.flower));
    }
    ell(ctx, fx, fy, 0.8, 0.8);
    path(ctx, rgb(0xffc83a));
    // Eyes that glow from inside the stone.
    const at: Pt[] = [[1.4, hy + 0.2], [4.6, hy]];
    if (p.blink || p.sleep || p.happy) eyes(ctx, at, 0.9, 1.2, c.glow, p);
    else {
      const wide = p.held ? 1.3 : 1;
      for (const [x, y] of at) {
        ell(ctx, x, y, 2.6 * wide, 2.6 * wide);
        path(ctx, lighten(c.glow, 0.3 * dim), undefined, 0.16 + 0.3 * dim);
        ell(ctx, x, y, 0.85 * wide, 1.2 * wide);
        path(ctx, lighten(c.glow, 0.25 + 0.4 * dim), darken(c.glow, 0.45));
        ell(ctx, x - 0.25, y - 0.4, 0.3, 0.3);
        path(ctx, [255, 255, 255], undefined, 0.9);
      }
    }
    blush(ctx, [[0.2, hy + 2.2], [5.8, hy + 2]], 0.6);
    mouth(ctx, 3, hy + 2.6, darken(c.stone, 0.55), p);
    ctx.restore();
    limb(ctx, [5, -13.6], front, dark, 2.8);
    ell(ctx, front[0], front[1], 2.3, 2.1);
    path(ctx, dark, outline(c.stone));
    ctx.restore();
    if (p.sit) {
      box(ctx, 2.2, -3.6, 5.2, 3.4, 1.3);
      path(ctx, dark, outline(c.stone));
    }
  },
};

// --- teapot -------------------------------------------------------------------------

const teapot: Species = {
  id: "teapot",
  human: false,
  names: ["Chai", "Sencha", "Hojicha", "Brew"],
  height: 19,
  speed: [8, 12],
  gait: "bounce",
  look: (r) => pick(r, [
    { pot: 0x9ad8b8, band: 0x3a8a6a, iris: 0x1a3a2a, steam: 0xffffff },
    { pot: 0xf6f8ff, band: 0x4a6ad8, iris: 0x1a2a5a, steam: 0xffffff },
    { pot: 0xd8805a, band: 0xfff0d8, iris: 0x3a1a10, steam: 0xffffff },
    { pot: 0x4a5260, band: 0xd8b04a, iris: 0xffd86a, steam: 0xffffff },
    { pot: 0xffc8d8, band: 0xffffff, iris: 0x5a2a3a, steam: 0xffffff },
  ]),
  shiny: () => ({ pot: 0xffe48a, band: 0xff6aa0, iris: 0x6a3a10, steam: 0xffd4f0 }),
  draw(ctx, c, p) {
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) : 0;
    const squash = p.moving ? (1 - hop) * 0.1 : 0.025 * Math.sin(p.t * 2.4);
    const foot = darken(c.pot, 0.18);
    ctx.save();
    ctx.translate(0, -hop * 3 + (p.sit ? 1.8 : 0));
    if (!p.sit) {
      // Little feet that tuck up under the pot as it hops.
      for (const [x, k] of [[-2.8, 0], [3, Math.PI]] as const) {
        if (p.held) ell(ctx, x + swing(p, k, 0.7), -0.4, 1.2, 1.7);
        else ell(ctx, x, -1 + hop * 0.5, 1.9, 1.1);
        path(ctx, foot, outline(c.pot));
      }
    }
    const cy = -7.6;
    const rx = 7.4 * (1 + squash);
    const ry = 6 * (1 - squash);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-rx + 0.4, cy - 0.4, 2.9, Math.PI * 0.5, Math.PI * 1.5);
    ctx.strokeStyle = css(outline(c.pot));
    ctx.lineWidth = 2 + LINE;
    ctx.stroke();
    ctx.strokeStyle = css(c.pot);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - 3, cy + 3.4);
    ctx.quadraticCurveTo(rx + 2, cy + 3, rx + 4.2, cy - 4.2);
    ctx.lineTo(rx + 3, cy - 5.2);
    ctx.quadraticCurveTo(rx + 0.8, cy - 0.4, rx - 2.2, cy - 1.2);
    ctx.closePath();
    path(ctx, c.pot, outline(c.pot));
    ell(ctx, 0, cy, rx, ry);
    path(ctx, c.pot, outline(c.pot));
    ctx.beginPath();
    ctx.ellipse(0, cy + 1.6, rx - 0.3, 1.9, 0, 0.05, Math.PI - 0.05);
    ctx.strokeStyle = css(c.band);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (const x of [-4, 0.2, 4.2]) {
      ell(ctx, x, cy + 4.4 - Math.abs(x) * 0.12, 0.5, 0.5);
      path(ctx, c.band);
    }
    ell(ctx, -3.4, cy - 3, 2, 1, -0.4);
    path(ctx, [255, 255, 255], undefined, 0.55);
    eyes(ctx, [[1.4, cy - 1.6], [4.8, cy - 1.8]], 1.05, 1.5, c.iris, p);
    blush(ctx, [[0.2, cy + 0.6], [6, cy + 0.4]], 0.75);
    mouth(ctx, 3.2, cy + 0.6, darken(c.pot, 0.6), p);
    // The lid, worn like a little hat: it pops up when held and hops in a dance.
    const pop = p.held ? 2.4 + Math.abs(Math.sin(p.t * 10)) * 1.2 : p.dance ? Math.abs(Math.sin(p.phase)) * 2.4 : 0;
    const tilt = p.sleep ? 0.32 : p.dance ? Math.sin(p.phase) * 0.3 : -0.08;
    ctx.save();
    ctx.translate(0.2, cy - ry + 0.4 - pop);
    ctx.rotate(tilt);
    ell(ctx, 0, 0, 4.8, 1.3);
    path(ctx, darken(c.pot, 0.08), outline(c.pot));
    ctx.beginPath();
    ctx.moveTo(-3.6, -0.3);
    ctx.quadraticCurveTo(-3.4, -3.6, 0, -3.8);
    ctx.quadraticCurveTo(3.4, -3.6, 3.6, -0.3);
    ctx.closePath();
    path(ctx, c.pot, outline(c.pot));
    ell(ctx, 0, -4.4, 1.2, 1);
    path(ctx, c.band, outline(c.band));
    ctx.restore();
    // Steam from the spout, slow while it naps, puffing hard when it is startled.
    const rate = p.sleep ? 0.25 : p.held || p.dance ? 1.4 : 0.6;
    for (let k = 0; k < 3; k++) {
      const s = (p.t * rate + k / 3) % 1;
      ell(ctx, rx + 3.8 + Math.sin(p.t * 2 + k * 2) * 0.7 + s * 1.2, cy - 6 - s * 7, 0.8 + s * 1.6, 0.8 + s * 1.6);
      path(ctx, c.steam, undefined, (p.sleep ? 0.35 : 0.6) * (1 - s));
    }
    ctx.restore();
  },
};

// --- akari, the lantern -------------------------------------------------------------

const akari: Species = {
  id: "akari",
  human: false,
  names: ["Akari", "Chochin", "Tomoshi", "Glow"],
  height: 25,
  speed: [6, 9],
  gait: "float",
  hours: "night",
  look: (r) => ({
    ...pick(r, [
      { paper: 0xf2604a, rib: 0xa83a2a, cap: 0x2a2430, glow: 0xffc86a, tassel: 0xffc83a },
      { paper: 0xfff2d8, rib: 0xc8a070, cap: 0x3a2a2a, glow: 0xffd88a, tassel: 0xe8484a },
      { paper: 0xffb8c8, rib: 0xd07890, cap: 0x3a2a3a, glow: 0xffd0a0, tassel: 0xe8484a },
      { paper: 0xffd86a, rib: 0xc89a2a, cap: 0x2a2a3a, glow: 0xfff0a0, tassel: 0xe8484a },
    ]),
    iris: 0x2a1a1a,
    one: r() < 0.5 ? 1 : 0,
    ref: REF,
  }),
  shiny: (r) => ({ paper: 0x9ad4ff, rib: 0x4a86c8, cap: 0xd8a02a, glow: 0xd8f4ff, tassel: 0xff8ad0, iris: 0x1a2a5a, one: r() < 0.5 ? 1 : 0, ref: REF }),
  draw(ctx, c, p) {
    const dim = dimOf(c);
    const rest = p.sit;
    const float = rest ? 0 : -4 - Math.sin(p.t * 2) * 1.2;
    // Paper folds like an accordion: squashed down to rest, stretching as it dances.
    const stretch = p.dance ? 1 + Math.sin(p.phase) * 0.14 : rest ? (p.sleep ? 0.7 : 0.8) : 1 + Math.sin(p.t * 2) * 0.025;
    const h = 14.6 * stretch;
    const bottom = -1.8;
    const top = bottom - h;
    const cy = (top + bottom) / 2;
    const flicker = (p.sleep ? 0.45 : 1) * (0.92 + 0.08 * Math.sin(p.t * 9) * Math.sin(p.t * 4.3)) * (p.dance ? 1.15 : 1);
    const light = lighten(c.glow, 0.25 + 0.45 * dim);
    ctx.save();
    ctx.translate(0, float);
    const halo = ctx.createRadialGradient(0, cy, 2, 0, cy, 14 + 4 * dim);
    halo.addColorStop(0, css(light, (0.22 + 0.3 * dim) * flicker));
    halo.addColorStop(1, css(c.glow, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(-18, cy - 18, 36, 36);
    if (!rest) {
      // A tassel on a short cord, swinging under it.
      const sw = Math.sin(p.t * 2.4) * 1.2 + (p.held ? Math.sin(p.t * 12) * 1.6 : 0);
      const kx = sw * 0.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, bottom + 1.4);
      ctx.lineTo(kx, bottom + 3);
      for (const d of [-1, 0, 1]) {
        ctx.moveTo(kx + d * 0.4, bottom + 3.4);
        ctx.lineTo(sw + d * 0.9, bottom + 6.6);
      }
      ctx.strokeStyle = css(outline(c.tassel));
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = css(c.tassel);
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ell(ctx, kx, bottom + 3.2, 0.85, 0.75);
      path(ctx, c.tassel, outline(c.tassel));
    }
    const bulge = 7;
    ell(ctx, 0, cy, bulge, h / 2 + 0.6);
    const inner = ctx.createRadialGradient(0.6, cy + 0.4, 0.5, 0, cy, bulge + 1);
    inner.addColorStop(0, css(lighten(light, 0.3 * flicker)));
    inner.addColorStop(0.55, css(lighten(c.paper, 0.15 * flicker + 0.2 * dim)));
    inner.addColorStop(1, css(c.paper));
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.strokeStyle = css(outline(c.rib));
    ctx.lineWidth = LINE;
    ctx.stroke();
    ctx.strokeStyle = css(c.rib, 0.7);
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    for (let i = 1; i < 5; i++) {
      const y = top + (i / 5) * h;
      const k = (y - cy) / (h / 2 + 0.6);
      const w = bulge * Math.sqrt(Math.max(0, 1 - k * k)) - 0.3;
      ctx.moveTo(-w, y);
      ctx.quadraticCurveTo(0, y + 0.9, w, y);
    }
    ctx.stroke();
    box(ctx, -4.2, top - 1.4, 8.4, 2.2, 0.9);
    path(ctx, c.cap, outline(c.cap));
    box(ctx, -4.2, bottom - 0.8, 8.4, 2.2, 0.9);
    path(ctx, c.cap, outline(c.cap));
    ctx.strokeStyle = css(c.cap);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, top - 2.4, 1.1, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();
    const fy = cy - 0.6;
    if (has(c.one)) eyes(ctx, [[1.4, fy - 0.4]], 1.9, 2.5, c.iris, p);
    else eyes(ctx, [[-0.2, fy], [3.2, fy - 0.1]], 1.05, 1.5, c.iris, p);
    blush(ctx, [[-1.6, fy + 2.2], [4.6, fy + 2]], 0.7);
    if (p.sleep) smile(ctx, 1.6, fy + 3, darken(c.paper, 0.6), false);
    else {
      // A cheeky little tongue.
      const wag = p.dance || p.held ? Math.sin(p.t * 10) * 0.5 : 0;
      ell(ctx, 1.6, fy + 3.2, 1.3, p.held ? 1.1 : 0.8);
      path(ctx, rgb(0x8a2a3a));
      ell(ctx, 1.9 + wag, fy + 4.2, 0.85, 1.15);
      path(ctx, rgb(0xff7a9a), rgb(0xc84a6a));
    }
    ctx.restore();
  },
};

// --- bumble -------------------------------------------------------------------------

const bumble: Species = {
  id: "bumble",
  human: false,
  names: ["Bumble", "Buzz", "Nectar", "Honey"],
  height: 23,
  speed: [8, 12],
  gait: "float",
  hours: "day",
  home: ["warm", "temperate"],
  look: (r) => pick(r, [
    { fuzz: 0xffd23a, stripe: 0x3a2a2a, wing: 0xe8f4ff, iris: 0x1a1010 },
    { fuzz: 0xffb43a, stripe: 0x3a2a2a, wing: 0xe8f4ff, iris: 0x1a1010 },
    { fuzz: 0xffe27a, stripe: 0x4a3a2a, wing: 0xf0f0ff, iris: 0x2a1a10 },
  ]),
  shiny: () => ({ fuzz: 0xffc0e0, stripe: 0x7a5ad8, wing: 0xfff0ff, iris: 0x3a1a5a }),
  draw(ctx, c, p) {
    const landed = p.sit;
    const hover = landed ? 0 : -5 - Math.sin(p.t * 3.2) * 1.2 - (p.moving ? Math.abs(Math.sin(p.phase)) * 0.8 : 0);
    ctx.save();
    ctx.translate(0, hover);
    if (p.sleep) ctx.rotate(-0.1);
    const cy = -7.2;
    // Tiny legs: dangling while it flies, kicking when held.
    if (!landed) {
      ctx.strokeStyle = css(c.stripe);
      ctx.lineWidth = 0.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      [-2.4, 0.4].forEach((x, i) => {
        const kick = p.held ? Math.sin(p.t * 16 + i * 2) * 1 : Math.sin(p.t * 3 + i) * 0.4;
        ctx.moveTo(x, cy + 5.4);
        ctx.lineTo(x + kick - 0.3, cy + 7.8);
      });
      ctx.stroke();
    }
    // Wings a blur while flying, folded still when it lands.
    const buzz = p.held || p.dance ? 0.5 : 0.35;
    for (const wx of [-2.6, 0.2]) {
      for (const d of landed ? [0] : [-1, 1]) {
        ell(ctx, wx - 0.6, cy - 6.6, 2, 3.1, -0.45 + d * buzz + (landed ? -0.5 : 0));
        path(ctx, c.wing, darken(c.wing, 0.3), landed ? 0.85 : 0.45);
      }
    }
    ctx.beginPath();
    ctx.moveTo(-6.4, cy - 1);
    ctx.lineTo(-9, cy + 0.4);
    ctx.lineTo(-6.4, cy + 1.6);
    ctx.closePath();
    path(ctx, c.stripe, outline(c.stripe));
    ell(ctx, 0, cy, 7, 6.4);
    path(ctx, c.fuzz);
    ctx.save();
    ell(ctx, 0, cy, 7, 6.4);
    ctx.clip();
    ctx.fillStyle = css(c.stripe);
    ctx.beginPath();
    for (const x of [-5.8, -2.4]) {
      ctx.moveTo(x, cy - 7);
      ctx.quadraticCurveTo(x - 0.8, cy, x, cy + 7);
      ctx.lineTo(x + 1.9, cy + 7);
      ctx.quadraticCurveTo(x + 1.1, cy, x + 1.9, cy - 7);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
    ell(ctx, 0, cy, 7, 6.4);
    ctx.strokeStyle = css(outline(c.fuzz));
    ctx.lineWidth = LINE;
    ctx.stroke();
    ell(ctx, -0.6, cy - 4, 2.2, 0.9, -0.2);
    path(ctx, [255, 255, 255], undefined, 0.55);
    const bob = Math.sin(p.t * 4) * 0.5;
    ctx.strokeStyle = css(c.stripe);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(2.2, cy - 5.6);
    ctx.quadraticCurveTo(2.2, cy - 8, 3.2 + bob, cy - 9.4);
    ctx.moveTo(4.4, cy - 5);
    ctx.quadraticCurveTo(5.4, cy - 7.4, 6.8 - bob, cy - 8.4);
    ctx.stroke();
    ell(ctx, 3.2 + bob, cy - 9.6, 0.85, 0.85);
    path(ctx, c.stripe);
    ell(ctx, 6.9 - bob, cy - 8.6, 0.85, 0.85);
    path(ctx, c.stripe);
    eyes(ctx, [[2, cy - 0.8], [5.2, cy - 1]], 1.05, 1.5, c.iris, p);
    blush(ctx, [[0.8, cy + 1.6], [6.2, cy + 1.4]], 0.75);
    mouth(ctx, 3.7, cy + 1.6, darken(c.fuzz, 0.6), p);
    if (p.dance || (p.happy && !landed) || p.held) {
      // Little front legs thrown up.
      const wave = Math.sin(p.t * 10) * 0.7;
      ctx.strokeStyle = css(c.stripe);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(6, cy + 2.6);
      ctx.lineTo(8.8, cy - 0.6 + wave);
      ctx.moveTo(-5.8, cy + 2.8);
      ctx.lineTo(-8.4, cy - 0.2 - wave);
      ctx.stroke();
    }
    ctx.restore();
  },
};

// --- calf, the baby sky whale --------------------------------------------------------

function whaleBody(ctx: CanvasRenderingContext2D, flick: number) {
  ctx.beginPath();
  ctx.moveTo(10.8, -6.6);
  ctx.bezierCurveTo(11, -14, 3.6, -15.2, -1.6, -12.6);
  ctx.quadraticCurveTo(-6, -10.4, -8.4, -10.6);
  // The tail curls up into a two-lobed fluke.
  ctx.quadraticCurveTo(-9.8, -11.2, -10.2, -13 + flick);
  ctx.quadraticCurveTo(-8.4, -13.8 + flick, -7, -15.8 + flick);
  ctx.quadraticCurveTo(-10, -16.4 + flick, -11.4, -14.6 + flick);
  ctx.quadraticCurveTo(-12.8, -16.6 + flick, -15.6, -16 + flick);
  ctx.quadraticCurveTo(-14.4, -13.6 + flick, -12.4, -12.6 + flick);
  ctx.quadraticCurveTo(-11.8, -8.6, -9, -6.2);
  ctx.quadraticCurveTo(-3.6, -1.4, 3, -1.6);
  ctx.quadraticCurveTo(10.6, -1.8, 10.8, -6.6);
  ctx.closePath();
}

const calf: Species = {
  id: "calf",
  human: false,
  names: ["Tide", "Mira", "Kujira", "Nami"],
  height: 22,
  speed: [6, 9],
  gait: "float",
  home: ["sky"],
  rainproof: true,
  look: (r) => pick(r, [
    { body: 0x7aa8e8, belly: 0xeaf4ff, spot: 0xaac8f4, spout: 0xd8f0ff, iris: 0x1a2a4a },
    { body: 0x8a98c8, belly: 0xf0f0ff, spot: 0xb4bee2, spout: 0xd8f0ff, iris: 0x1a1a3a },
    { body: 0xd8a0c8, belly: 0xfff0f8, spot: 0xecc4e0, spout: 0xf0f8ff, iris: 0x3a1a3a },
    { body: 0x6ac8d0, belly: 0xeafff8, spot: 0xa0e0e4, spout: 0xe0faff, iris: 0x1a3a3a },
  ]),
  shiny: () => ({ body: 0x4a4aa8, belly: 0xd8d0ff, spot: 0xffe27a, spout: 0xfff4c0, iris: 0x1a1040 }),
  draw(ctx, c, p) {
    const rest = p.sit;
    const hover = rest ? 1.4 : -5 - Math.sin(p.t * 1.6) * 1.3;
    const flick = rest ? (p.sleep ? 1.6 : Math.sin(p.t * 1.4) * 0.8) : Math.sin(p.t * (p.held ? 9 : p.dance ? 6 : 2.2)) * (p.held ? 2.2 : 1.2);
    ctx.save();
    ctx.translate(0, hover);
    ctx.rotate(rest ? 0 : Math.sin(p.t * 1.6 + 1) * 0.05);
    // The spout: a little fountain now and then, a big one when it is excited.
    const cycle = (p.t * 0.45) % 1;
    const spray = p.sleep ? 0 : p.held || p.dance ? 0.9 + Math.sin(p.t * 8) * 0.1 : cycle < 0.4 ? Math.sin((cycle / 0.4) * Math.PI) : 0;
    if (spray > 0.05) {
      const top = -14.4 - 4.4 * spray;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(2.4, -14.2);
      ctx.lineTo(2.4, top);
      for (const d of [-1, 1]) {
        ctx.moveTo(2.4, top);
        ctx.quadraticCurveTo(2.4 + d * 2.4 * spray, top - 1.4, 2.4 + d * 3.6 * spray, top + 2);
      }
      ctx.strokeStyle = css(darken(c.spout, 0.3));
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.strokeStyle = css(c.spout);
      ctx.lineWidth = 0.9;
      ctx.stroke();
      for (const d of [-1, 1]) {
        ell(ctx, 2.4 + d * 4.2 * spray, top + 3.4, 0.55, 0.7);
        path(ctx, c.spout, darken(c.spout, 0.3));
      }
    }
    whaleBody(ctx, flick);
    path(ctx, c.body, outline(c.body));
    ctx.save();
    whaleBody(ctx, flick);
    ctx.clip();
    ell(ctx, 3.4, -2.6, 8.6, 3.4, -0.04);
    path(ctx, c.belly);
    ctx.strokeStyle = css(darken(c.belly, 0.18));
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (const y of [-3.4, -2.4]) {
      ctx.moveTo(0, y + 0.2);
      ctx.quadraticCurveTo(4, y + 0.8, 8.4, y - 0.6);
    }
    ctx.stroke();
    ctx.restore();
    for (const [x, y, rr] of [[-3, -10.6, 0.9], [-0.6, -12.2, 0.7], [-5.4, -9, 0.6], [1.4, -13.2, 0.5]] as const) {
      ell(ctx, x, y, rr, rr * 0.8);
      path(ctx, c.spot);
    }
    ell(ctx, 1.4, -12.4, 2.6, 0.9, -0.2);
    path(ctx, [255, 255, 255], undefined, 0.45);
    eyes(ctx, [[5.2, -8.8], [8.4, -9]], 1, 1.45, c.iris, p);
    blush(ctx, [[4.2, -6.4], [9.6, -6.6]], 0.75);
    mouth(ctx, 7.6, -6.2, darken(c.body, 0.55), p);
    const fin = p.dance || p.held ? -1 + Math.sin(p.t * (p.held ? 14 : 8)) * 0.4 : rest ? 0.6 : 0.3 + Math.sin(p.t * 3) * 0.25;
    // A little flipper, fixed at its root and swung from there.
    ctx.save();
    ctx.translate(2.6, -4.6);
    ctx.rotate(-0.2 - fin * 0.7);
    ctx.beginPath();
    ctx.moveTo(0.6, -0.8);
    ctx.quadraticCurveTo(-2.6, -1.2, -4, 0.6);
    ctx.quadraticCurveTo(-1.6, 1.2, 0.6, 0.8);
    ctx.closePath();
    path(ctx, darken(c.body, 0.1), outline(c.body));
    ctx.restore();
    ctx.restore();
  },
};

// --- the people -----------------------------------------------------------------------

const painter: Species = {
  id: "painter",
  human: true,
  names: ["Emi", "Lou", "Noor", "Tess"],
  height: 30,
  speed: [9, 13],
  gait: "walk",
  look: (r) => ({
    hair: pick(r, HAIR),
    iris: pick(r, IRIS),
    skin: pick(r, TONES),
    beret: pick(r, [0xe8484a, 0x2a2a3a, 0x4a6ad8, 0x8a4ad8, 0x3ab87a]),
    smock: pick(r, [0xf6f2e8, 0xdceaf6, 0xf6dfcc, 0xe4ecd4]),
    pants: pick(r, [0x3a4a6a, 0x5a4a3a, 0x2a2a3a, 0x6a5a8a]),
    dab1: pick(r, [0xe8484a, 0x4a8ae8]),
    dab2: pick(r, [0xffd23a, 0x3ab87a]),
    dab3: pick(r, [0xc85ad8, 0xff8a3a]),
    wood: 0xd8a868,
    shoe: 0x5a3a2a,
  }),
  shiny: () => ({ hair: 0xffb0e0, iris: 0x3a8ae8, skin: 0xffeadc, beret: 0xffd23a, smock: 0xffffff, pants: 0x5a4aa8, dab1: 0xff5ab0, dab2: 0x5ad8ff, dab3: 0x9ae84a, wood: 0xf2d27a, shoe: 0x8a5a2a }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.7 : 0;
    if (!p.sit) legsOf(ctx, p, c.pants, c.shoe, -7.4);
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 4.2 : 0));
    if (p.sit) seatedLegs(ctx, c.pants, c.shoe, -6.6, -4.2);
    const hy = -20.5;
    ctx.save();
    nod(ctx, p, 0.8, -14, 0.2);
    ell(ctx, -1.2, hy + 1.2, 7.4, 7.2);
    path(ctx, c.hair, outline(c.hair));
    ctx.restore();
    const [b0, b1, f0, f1] = arms(p, -14);
    if (p.sit && !p.happy && !p.held) {
      b1[0] = -3.6;
      b1[1] = -8.6;
      f1[0] = 4.6;
      f1[1] = -9.4;
    }
    // The palette in the back hand, the brush in the front one.
    ell(ctx, b1[0] - 1.4, b1[1] + 0.2, 3, 1.9, -0.3);
    path(ctx, c.wood, outline(c.wood));
    ([[c.dab1, -2.8, -0.4], [c.dab2, -1.2, -0.9], [c.dab3, 0.2, -0.2]] as const).forEach(([dab, dx, dy]) => {
      ell(ctx, b1[0] + dx, b1[1] + dy, 0.6, 0.55);
      path(ctx, dab);
    });
    ctx.strokeStyle = css(outline(c.wood));
    ctx.lineWidth = 0.35;
    ell(ctx, b1[0] - 1.4, b1[1] + 1, 0.5, 0.4);
    ctx.stroke();
    armOf(ctx, b0, b1, c.smock, c.skin);
    ctx.beginPath();
    ctx.moveTo(-3.4, -15.6);
    ctx.lineTo(3.4, -15.6);
    ctx.lineTo(4.9, -6.2);
    ctx.quadraticCurveTo(0, -5.4, -4.9, -6.2);
    ctx.closePath();
    path(ctx, c.smock, outline(c.smock));
    ([[c.dab1, 2.2, -8.6, 0.7], [c.dab2, -2, -10.8, 0.6], [c.dab3, 0.6, -12.6, 0.5], [c.dab1, -2.8, -7.2, 0.45]] as const).forEach(([dab, x, y, r0]) => {
      ell(ctx, x, y, r0 * 1.2, r0);
      path(ctx, dab, undefined, 0.85);
    });
    ctx.lineCap = "round";
    ctx.strokeStyle = css(rgb(0x8a5a3a));
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(f1[0] - 1.2, f1[1] + 1.8);
    ctx.lineTo(f1[0] + 2.2, f1[1] - 3.6);
    ctx.stroke();
    ell(ctx, f1[0] + 2.5, f1[1] - 4.2, 0.5, 0.9, 0.55);
    path(ctx, c.dab1);
    armOf(ctx, f0, f1, c.smock, c.skin);
    ctx.save();
    nod(ctx, p, 0.8, -14, 0.2);
    face(ctx, c, p, hy);
    ctx.beginPath();
    ctx.moveTo(-6.6, hy + 3);
    ctx.quadraticCurveTo(-7.6, hy - 6.6, 0.8, hy - 7.6);
    ctx.quadraticCurveTo(8, hy - 6.8, 7.8, hy - 0.4);
    ctx.quadraticCurveTo(5.4, hy - 4.8, 1.4, hy - 3.2);
    ctx.quadraticCurveTo(-1.6, hy - 1.6, -3.6, hy - 3.4);
    ctx.lineTo(-4.6, hy + 3.4);
    ctx.closePath();
    path(ctx, c.hair, outline(c.hair));
    ell(ctx, 2.6, hy - 5, 2, 0.7, -0.15);
    path(ctx, lighten(c.hair, 0.45), undefined, 0.7);
    // A soft beret, slouched toward the back.
    ell(ctx, -1.6, hy - 7.2, 6.4, 2.7, -0.2);
    path(ctx, c.beret, outline(c.beret));
    ell(ctx, -2.6, hy - 8.2, 2.6, 0.8, -0.25);
    path(ctx, lighten(c.beret, 0.35), undefined, 0.6);
    ctx.strokeStyle = css(outline(c.beret));
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-1.2, hy - 9.6);
    ctx.lineTo(-0.8, hy - 11);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  },
};

const granny: Species = {
  id: "granny",
  human: true,
  names: ["Granny Fumi", "Nana Rose", "Gran Ume", "Oba Kiku"],
  height: 27,
  speed: [5, 8],
  gait: "walk",
  look: (r) => ({
    hair: pick(r, [0xdcdce4, 0xc4c4cc, 0xf0ecf4, 0xb4b4c0, 0xd8d0e8]),
    iris: pick(r, IRIS),
    skin: pick(r, TONES),
    shawl: pick(r, [0xc8607a, 0x7a9ad8, 0x8ab878, 0xd89a4a, 0xa87ac8]),
    dress: pick(r, [0x4a4a6a, 0x6a4a5a, 0x3a5a5a, 0x5a4a3a]),
    cane: pick(r, [0x8a5a3a, 0x5a3a2a, 0xa8784a]),
    shoe: 0x3a2a2a,
    glasses: pick(r, [0, 0, 0xa08a6a, 0x8a8aa0]),
  }),
  shiny: () => ({ hair: 0xe2d6ff, iris: 0xe8a03a, skin: 0xffeadc, shawl: 0xffd86a, dress: 0x7a5ad8, cane: 0xd8a02a, shoe: 0x5a3a6a, glasses: 0xd8a02a }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.5 : 0;
    if (!p.sit) legsOf(ctx, p, c.skin, c.shoe, -4.6);
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 3.8 : 0));
    if (p.sit) seatedLegs(ctx, c.dress, c.shoe, -5.8, -3.8);
    const hy = -19.6;
    const up = p.held || p.dance || p.happy;
    const [b0, b1, f0, f1] = arms(p, -13.4);
    if (!up) {
      b1[0] = -2.4 - swing(p, 0, 0.8);
      b1[1] = -8.6;
      f1[0] = 4.8;
      f1[1] = -9.6 - bob * 0.4;
    }
    // The back of her hair and its bun, behind the head; they nod with it.
    ctx.save();
    nod(ctx, p, 0.8, -13.6, 0.22);
    ell(ctx, -1.4, hy + 0.2, 6.6, 6.4);
    path(ctx, c.hair, outline(c.hair));
    ell(ctx, -4.8, hy - 4.4, 2.7, 2.5);
    path(ctx, c.hair, outline(c.hair));
    ctx.strokeStyle = css(rgb(0xc84a5a));
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-7.6, hy - 6.4);
    ctx.lineTo(-3, hy - 3);
    ctx.stroke();
    ctx.restore();
    armOf(ctx, b0, b1, c.shawl, c.skin);
    // A long skirt that swishes as she walks.
    const swish = p.moving ? Math.sin(p.phase) * 0.6 : 0;
    ctx.beginPath();
    ctx.moveTo(-3.4, -12.4);
    ctx.lineTo(3.4, -12.4);
    ctx.lineTo(5 + swish, p.sit ? -4.4 : -3.2);
    ctx.quadraticCurveTo(0, p.sit ? -3.2 : -2.2, -5 + swish, p.sit ? -4.4 : -3.2);
    ctx.closePath();
    path(ctx, c.dress, outline(c.dress));
    ctx.beginPath();
    ctx.moveTo(-4.4, -15.8);
    ctx.quadraticCurveTo(0, -17.2, 4.6, -15.6);
    ctx.lineTo(5.2, -11.8);
    ctx.quadraticCurveTo(0.4, -9.4, -4.8, -11.6);
    ctx.closePath();
    path(ctx, c.shawl, outline(c.shawl));
    ctx.strokeStyle = css(darken(c.shawl, 0.25));
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    for (const x of [-3.6, -1.8, 0, 1.8, 3.6]) {
      const y = -10.3 - Math.abs(x - 0.2) * 0.32;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.1, y + 1);
    }
    ctx.stroke();
    ell(ctx, 3.8, -12.6, 1, 0.9);
    path(ctx, darken(c.shawl, 0.1), outline(c.shawl));
    // The cane: planted ahead as she walks, dangling when lifted, waved in a dance.
    const tip: Pt = p.held
      ? [f1[0] + 1.8 + swing(p, 1, 0.6), f1[1] + 9.6]
      : up
        ? [f1[0] + 6.4, f1[1] - 4.4]
        : [f1[0] + 1.6 + swing(p, Math.PI, 1.2), (p.sit ? -3.8 : 0) - 0.4 - lift(p, Math.PI, 1)];
    const grip: Pt = p.held ? [f1[0] + 1.2, f1[1]] : up ? [f1[0] - 0.4, f1[1] + 1.4] : [f1[0] + 0.3, f1[1] - 0.6];
    ctx.lineCap = "round";
    ctx.strokeStyle = css(outline(c.cane));
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(grip[0], grip[1]);
    ctx.lineTo(tip[0], tip[1]);
    ctx.stroke();
    ctx.strokeStyle = css(c.cane);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.strokeStyle = css(c.cane);
    ctx.lineWidth = 1;
    ctx.beginPath();
    const ang = Math.atan2(grip[1] - tip[1], grip[0] - tip[0]);
    ctx.arc(grip[0] + Math.cos(ang + Math.PI / 2) * 1.1, grip[1] + Math.sin(ang + Math.PI / 2) * 1.1, 1.1, ang - Math.PI / 2, ang + Math.PI / 2, true);
    ctx.stroke();
    armOf(ctx, f0, f1, c.shawl, c.skin);
    ctx.save();
    nod(ctx, p, 0.8, -13.6, 0.22);
    ell(ctx, 0.8, hy, 6.7, 6.4);
    path(ctx, c.skin, outline(c.skin));
    const eye: Pt[] = [[2.5, hy + 0.9], [5.8, hy + 0.7]];
    eyes(ctx, eye, 1.05, 1.5, c.iris, p);
    if (has(c.glasses)) {
      ctx.strokeStyle = css(c.glasses);
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (const [x, y] of eye) {
        ctx.moveTo(x + 1.7, y);
        ctx.arc(x, y, 1.7, 0, TAU);
      }
      ctx.moveTo(eye[0][0] + 1.7, eye[0][1]);
      ctx.lineTo(eye[1][0] - 1.7, eye[1][1]);
      ctx.stroke();
    }
    blush(ctx, [[1.3, hy + 3.1], [6.6, hy + 2.9]], 0.85);
    mouth(ctx, 4.3, hy + 3.6, darken(c.skin, 0.55), p);
    // Grey hair, combed back.
    ctx.beginPath();
    ctx.moveTo(-6.2, hy + 2.6);
    ctx.quadraticCurveTo(-7.4, hy - 6.4, 0.8, hy - 7.1);
    ctx.quadraticCurveTo(7.8, hy - 6.4, 7.4, hy - 1);
    ctx.quadraticCurveTo(5.4, hy - 4.2, 2, hy - 4);
    ctx.quadraticCurveTo(-2, hy - 3.6, -3.8, hy - 0.8);
    ctx.lineTo(-4.4, hy + 2.6);
    ctx.closePath();
    path(ctx, c.hair, outline(c.hair));
    ctx.strokeStyle = css(darken(c.hair, 0.2));
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(4.6, hy - 5.6);
    ctx.quadraticCurveTo(0.4, hy - 6, -3.4, hy - 3);
    ctx.moveTo(5.8, hy - 3.6);
    ctx.quadraticCurveTo(1.8, hy - 4.8, -1.6, hy - 2.6);
    ctx.stroke();
    ell(ctx, 0.4, hy - 5.6, 2, 0.7, -0.2);
    path(ctx, [255, 255, 255], undefined, 0.5);
    ctx.restore();
    ctx.restore();
  },
};

export const SPECIES_B: readonly Species[] = [otter, kuma, yeti, golem, teapot, akari, bumble, calf, painter, granny];
