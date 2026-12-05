// Ten more Daydream characters: a shapeshifting tanuki, a moth sprite, a snail
// whose shell is a cottage, a frog in a leaf raincoat, an owl scholar, a little
// robot, a jellyfish, a cat, a mushroom kid and a star. They share the brushes in
// figure-kit.ts; the few only they need are at the top of this file.

import { type RGB, TAU, css, darken, lighten, rgb } from "./color";
import { pick } from "./rng";
import { type Look, type Pose, type Species, LINE, blush, ell, eyes, lift, outline, path, smile, sparkleShape, swing } from "./figure-kit";

// --- private brushes ---------------------------------------------------------------

const WHITE: RGB = [255, 255, 255];

function stroke(ctx: CanvasRenderingContext2D, c: RGB, width: number, alpha = 1) {
  ctx.strokeStyle = css(c, alpha);
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

/** A soft round halo of light; an added one brightens what is under it, so it shows best after dark. */
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, alpha: number, add = false) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, alpha));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  if (add) ctx.globalCompositeOperation = "lighter";
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = "source-over";
}

/** Fills the current path as added light: a glowing core that stays bright under the night's tint. */
function shine(ctx: CanvasRenderingContext2D, c: RGB, alpha: number) {
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = css(c, alpha);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
}

/** A floppy nightcap whose tip flops back, its brim centered at (x, y), w wide each side. */
function nightcap(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, c: RGB, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(w, 0);
  ctx.quadraticCurveTo(w * 0.9, -w * 1.7, -w * 0.3, -w * 1.6);
  ctx.quadraticCurveTo(-w * 1.3, -w * 1.5, -w * 1.7, -w * 0.4);
  ctx.quadraticCurveTo(-w * 1.1, -w * 0.9, -w, 0);
  ctx.closePath();
  path(ctx, c, outline(c));
  ell(ctx, 0, -w * 0.08, w * 1.1, w * 0.34);
  path(ctx, WHITE, darken(WHITE, 0.3));
  ell(ctx, -w * 1.7, -w * 0.4, w * 0.36, w * 0.36);
  path(ctx, WHITE, darken(WHITE, 0.3));
  ctx.restore();
}

/** Closed or smiling eyes traced again in a light color, for a face too dark to show the usual lines. */
function lightLids(ctx: CanvasRenderingContext2D, at: [number, number][], rx: number, ry: number, p: Pose, c: RGB) {
  if (!(p.happy || p.blink || p.sleep)) return;
  ctx.beginPath();
  for (const [x, y] of at) {
    if (p.happy && !p.sleep) {
      ctx.moveTo(x - rx, y + ry * 0.25);
      ctx.quadraticCurveTo(x, y - ry * 0.9, x + rx, y + ry * 0.25);
    } else {
      ctx.moveTo(x - rx, y);
      ctx.quadraticCurveTo(x, y + ry * 0.5, x + rx, y);
    }
  }
  stroke(ctx, c, 0.7);
}

/** A bushy tail with dark rings, rooted at the origin and reaching left along -x. */
function ringedTail(ctx: CanvasRenderingContext2D, c: Look, len: number, thick: number) {
  ell(ctx, -len / 2, 0, len / 2, thick);
  path(ctx, c.fur, outline(c.fur));
  ctx.save();
  ell(ctx, -len / 2, 0, len / 2, thick);
  ctx.clip();
  ctx.fillStyle = css(c.mask);
  ctx.fillRect(-len * 0.42, -thick, len * 0.13, thick * 2);
  ctx.fillRect(-len * 0.7, -thick, len * 0.13, thick * 2);
  ctx.fillRect(-len, -thick, len * 0.1, thick * 2);
  ctx.restore();
  ell(ctx, -len / 2, 0, len / 2, thick);
  stroke(ctx, outline(c.fur), LINE);
}

// --- the characters ----------------------------------------------------------------

const tanu: Species = {
  id: "tanu",
  human: false,
  names: ["Pon", "Maru", "Kobu", "Tsumi"],
  height: 23,
  speed: [7, 10],
  gait: "waddle",
  home: ["temperate"],
  look: (r) => pick(r, [
    { fur: 0xc8946a, belly: 0xfff0dc, mask: 0x6a4c3c, leaf: 0x6ab84a, iris: 0x1a1008 },
    { fur: 0xb0a49a, belly: 0xfaf6f0, mask: 0x5a4c50, leaf: 0x7cc46a, iris: 0x14141e },
    { fur: 0xe2b07a, belly: 0xfff6e6, mask: 0x7a5034, leaf: 0xe8903a, iris: 0x1e1208 },
    { fur: 0x9a7a66, belly: 0xf4e8dc, mask: 0x4a3a36, leaf: 0x9ad870, iris: 0x100a0a },
  ]),
  shiny: () => ({ fur: 0xf2eeff, belly: 0xffffff, mask: 0x8a7ad8, leaf: 0xffc83a, iris: 0x1a1040 }),
  draw(ctx, c, p) {
    const sway = p.moving && !p.dance ? Math.sin(p.phase) * 0.12 : 0;
    const down = p.sit ? 2.4 : 0;
    // Feet: dark paws, out front when seated, dangling when picked up.
    if (p.sit) {
      ell(ctx, 3.6, -1.2, 2.3, 1.4);
      path(ctx, c.mask, outline(c.mask));
      ell(ctx, 6.6, -1.3, 2.1, 1.3);
      path(ctx, c.mask, outline(c.mask));
    } else {
      for (const [x, k] of [[-2.6, 0], [2.8, Math.PI]] as const) {
        const y = p.held ? 1 + swing(p, k, 0.8) : -1 - lift(p, k, 1.3);
        ell(ctx, x, y, p.held ? 1.6 : 2.3, p.held ? 2 : 1.3);
        path(ctx, c.mask, outline(c.mask));
      }
    }
    ctx.save();
    ctx.rotate(sway);
    ctx.translate(0, down);
    // The bushy ringed tail behind, laid down along the ground when asleep.
    const wag = p.sleep ? 0 : Math.sin(p.t * 2.2) * 0.12 + (p.dance ? Math.sin(p.t * 9) * 0.3 : 0) + (p.held ? -0.4 : 0);
    ctx.save();
    ctx.translate(-4.4, p.sleep ? -3.2 : -4.6);
    ctx.rotate(p.sleep ? 0.06 : 0.6 + wag);
    ringedTail(ctx, c, 11, p.sleep ? 3 : 3.3);
    ctx.restore();
    const up = p.held || p.dance;
    const wave = p.dance ? Math.sin(p.t * 9) * 0.35 : 0;
    const a = swing(p, 0, 0.35);
    ell(ctx, up ? -6 : -4.8, up ? -11.6 : -8.4, 1.5, 2.5, up ? -0.5 - wave : 0.3 + a);
    path(ctx, c.mask, outline(c.mask));
    ell(ctx, 0, -7, 6.4, 6.2);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 1.3, -6.2, 4.2, 4.4);
    path(ctx, c.belly);
    ell(ctx, up ? 6.4 : 4.8, up ? -11.4 : -7.8, 1.5, 2.5, up ? 0.5 + wave : -0.4 - a);
    path(ctx, c.mask, outline(c.mask));
    // The head, nodding forward in sleep.
    const hy = -15.4;
    ctx.save();
    if (p.sleep) {
      ctx.translate(1.4, hy + 5);
      ctx.rotate(0.2);
      ctx.translate(-1.4, -(hy + 4));
    }
    for (const [x, y] of [[-2.6, hy - 4.4], [4.6, hy - 5]]) {
      ell(ctx, x, y, 2.1, 2.2);
      path(ctx, c.fur, outline(c.fur));
      ell(ctx, x + 0.2, y + 0.3, 1.1, 1.2);
      path(ctx, c.mask);
    }
    ell(ctx, 1.4, hy + 2, 7.4, 3.8);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 1.4, hy, 6.6, 5.6);
    path(ctx, c.fur);
    ell(ctx, 6, hy + 2.3, 3.2, 2.2);
    path(ctx, c.belly);
    ell(ctx, 2.7, hy + 0.3, 2.4, 1.9, 0.25);
    path(ctx, c.mask);
    ell(ctx, 6.5, hy + 0.1, 2.2, 1.8, -0.2);
    path(ctx, c.mask);
    eyes(ctx, [[2.9, hy + 0.1], [6.5, hy - 0.1]], 1.05, 1.45, c.iris, p);
    ell(ctx, 8.8, hy + 1.6, 0.95, 0.7);
    path(ctx, c.mask);
    blush(ctx, [[0.8, hy + 3], [7.4, hy + 3.4]], 0.7);
    smile(ctx, 6.8, hy + 3.1, darken(c.belly, 0.6), p.happy || p.held);
    // The leaf on its head: it flips up in surprise and droops when it naps.
    const leafRot = p.sleep ? 1.1 : p.held ? -0.9 : -0.35 + Math.sin(p.t * 2) * 0.12 + (p.dance ? Math.sin(p.t * 8) * 0.3 : 0);
    ctx.save();
    ctx.translate(1.4, hy - 5.2);
    ctx.rotate(leafRot);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-2.8, -3.4, 0.2, -6.6);
    ctx.quadraticCurveTo(3, -3.2, 0, 0);
    path(ctx, c.leaf, outline(c.leaf));
    ctx.beginPath();
    ctx.moveTo(0, 0.6);
    ctx.lineTo(0.1, -5.4);
    stroke(ctx, darken(c.leaf, 0.35), 0.5);
    ctx.restore();
    ctx.restore();
    ctx.restore();
  },
};

const lumi: Species = {
  id: "lumi",
  human: false,
  names: ["Lumi", "Fuzz", "Nox", "Dusk"],
  height: 23,
  speed: [6, 9],
  gait: "float",
  hours: "night",
  look: (r) => pick(r, [
    { fluff: 0xfff6e8, wing: 0xd8c8f4, spot: 0x8a6ad8, glow: 0xfff0a0, iris: 0x2a1a4a },
    { fluff: 0xfff0f4, wing: 0xf8c8b0, spot: 0xd8705a, glow: 0xffe0a0, iris: 0x3a1a1a },
    { fluff: 0xf4f8ff, wing: 0xb8d8f0, spot: 0x4a7ab8, glow: 0xd8f0ff, iris: 0x1a2a4a },
    { fluff: 0xfffbe6, wing: 0xe8dcb8, spot: 0x9a7a4a, glow: 0xfff6c0, iris: 0x2a2a1a },
  ]),
  shiny: () => ({ fluff: 0xf0fff6, wing: 0xa8f0c8, spot: 0xff8ac8, glow: 0xe0fff0, iris: 0x1a3a2a }),
  draw(ctx, c, p) {
    const rest = p.sit || p.sleep;
    const float = rest ? 1.6 : p.held ? -1 : -4 - Math.sin(p.t * 2) * 1.3;
    ctx.save();
    ctx.translate(0, float);
    const by = -9;
    glow(ctx, 0, by - 3, 13, c.glow, p.sleep ? 0.14 : 0.26);
    // Wings behind: the far one peeks up past the head, the near one sweeps back.
    const beat = p.held ? 26 : p.dance ? 14 : p.moving ? 9 : 2.2;
    const flap = Math.sin(p.t * beat) * (p.held || p.dance || p.moving ? 0.32 : 0.1);
    const fold = p.sleep ? -1.15 : p.sit ? -0.45 : 0;
    const wing = (side: 1 | -1, shade: number) => {
      ctx.save();
      ctx.translate(side > 0 ? -1 : 1.4, by - 2);
      ctx.scale(side > 0 ? 1 : -0.72, 1);
      ctx.rotate(fold + flap);
      const w = darken(c.wing, shade);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-5, 4, -9, 7, -6, 8.4);
      ctx.bezierCurveTo(-3, 9, -1, 4, 0, 0);
      path(ctx, lighten(w, 0.15), outline(w));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-3, -9, -11.4, -11.6, -11.6, -6.4);
      ctx.bezierCurveTo(-11.6, -2.4, -6, 0.6, 0, 0);
      path(ctx, w, outline(w));
      ell(ctx, -7.6, -6, 1.9, 1.7);
      path(ctx, lighten(c.glow, 0.3), c.spot);
      ell(ctx, -7.6, -6, 0.8, 0.8);
      path(ctx, c.spot);
      ctx.beginPath();
      ctx.moveTo(-1.4, -1.6);
      ctx.quadraticCurveTo(-6, -2.6, -10.6, -4.4);
      stroke(ctx, c.spot, 0.45, 0.5);
      ctx.restore();
    };
    if (!p.sleep) wing(-1, 0.12);
    wing(1, 0);
    // Thin little limbs from under the fluff: arms up to dance or in surprise, legs dangling when held.
    if (p.held || p.dance) {
      const wave = p.dance ? Math.sin(p.t * 10) * 1.2 : 0;
      const limbs: [number, number, number, number][] = [[-4, by + 0.6, -7.6, by - 3.6 + wave], [4.6, by + 0.2, 8.4, by - 4 - wave]];
      if (p.held) limbs.push([-1.2, by + 5, -1.6 + swing(p, 0, 0.6), by + 9.4], [2.4, by + 5, 2.6 + swing(p, Math.PI, 0.6), by + 9.6]);
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of limbs) {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      }
      stroke(ctx, outline(c.fluff), 1.5);
      stroke(ctx, darken(c.fluff, 0.08), 0.7);
      for (const [, , x1, y1] of limbs) {
        ell(ctx, x1, y1, 0.85, 0.85);
        path(ctx, c.fluff, outline(c.fluff));
      }
    }
    // A fluffy round body: one soft outline pass under the tufts, then the fill.
    const tufts: [number, number, number][] = [[0.4, by, 5.8], [-3.2, by + 3.6, 2.8], [0.8, by + 4.8, 2.8], [4.2, by + 3.2, 2.6], [-4.4, by - 2.6, 2.4], [4.6, by - 3.2, 2.2], [0.6, by - 5.4, 2.6]];
    for (const [x, y, rr] of tufts) {
      ell(ctx, x, y, rr + LINE / 2, rr + LINE / 2);
      path(ctx, outline(c.fluff));
    }
    for (const [x, y, rr] of tufts) {
      ell(ctx, x, y, rr, rr);
      path(ctx, c.fluff);
    }
    ell(ctx, -1.6, by - 3.4, 2.2, 1.1, -0.4);
    path(ctx, WHITE, undefined, 0.7);
    eyes(ctx, [[1.8, by - 0.6], [5, by - 0.8]], 1.3, 1.8, c.iris, p);
    blush(ctx, [[0.3, by + 1.9], [6.4, by + 1.6]], 0.8);
    smile(ctx, 3.5, by + 1.9, darken(c.fluff, 0.6), p.happy || p.held);
    // Feathery antennae with glowing tips.
    const perk = p.held ? -0.3 : p.sleep ? 0.6 : 0;
    const wig = Math.sin(p.t * (p.dance ? 9 : 2.4)) * (p.dance ? 0.3 : 0.1);
    for (const [x, rot] of [[1, -0.35 - perk + wig], [4.4, 0.4 + perk - wig]] as const) {
      ctx.save();
      ctx.translate(x, by - 5.6);
      ctx.rotate(rot);
      ell(ctx, 0, -3.6, 1.5, 3.6);
      path(ctx, lighten(c.wing, 0.35), outline(c.wing), 0.95);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -6.6);
      for (const y of [-2, -3.6, -5.2]) {
        ctx.moveTo(-1.1, y + 0.8);
        ctx.lineTo(0, y);
        ctx.lineTo(1.1, y + 0.8);
      }
      stroke(ctx, outline(c.wing), 0.4);
      const bright = p.sleep ? 0.25 : 0.5 + 0.25 * Math.sin(p.t * 3 + x);
      glow(ctx, 0, -7.4, 3, c.glow, bright, true);
      ell(ctx, 0, -7.4, 0.9, 0.9);
      path(ctx, lighten(c.glow, 0.4));
      ctx.restore();
    }
    ctx.restore();
  },
};

const snug: Species = {
  id: "snug",
  human: false,
  names: ["Snug", "Shelly", "Hearth", "Thimble"],
  height: 21,
  speed: [4, 6],
  gait: "waddle",
  home: ["wet"],
  rainproof: true,
  look: (r) => pick(r, [
    { body: 0xf2c8a8, wall: 0xfff4e0, roof: 0xd8604a, glow: 0xffd870, iris: 0x3a2010 },
    { body: 0xc8dca0, wall: 0xeef2ff, roof: 0x4a8ac8, glow: 0xffe08a, iris: 0x2a3a1a },
    { body: 0xe4cce8, wall: 0xfff0f4, roof: 0x8a6ab8, glow: 0xffc870, iris: 0x3a1a3a },
    { body: 0xf0dca0, wall: 0xf4e8d8, roof: 0x5aa06a, glow: 0xfff0a0, iris: 0x3a2a10 },
  ]),
  shiny: () => ({ body: 0xb8e8ff, wall: 0xfff8d8, roof: 0xf28ab0, glow: 0xb8ffe8, iris: 0x1a2a4a }),
  draw(ctx, c, p) {
    const creep = p.moving && !p.dance ? Math.sin(p.phase) : 0;
    const stretch = creep * 0.8;
    // The soft foot along the ground; it sags when the snail is lifted.
    if (p.held) {
      ctx.beginPath();
      ctx.moveTo(-8, -3.4);
      ctx.quadraticCurveTo(-3, 2.6 + swing(p, 0, 0.6), 3.6, -1.2);
      ctx.lineTo(3, -4);
      ctx.closePath();
      path(ctx, c.body, outline(c.body));
    } else {
      ctx.beginPath();
      ctx.roundRect(-10.4 + Math.max(0, -stretch), -3.2, 15 + Math.abs(stretch), 3.2, 1.6);
      path(ctx, c.body, outline(c.body));
    }
    // The head on its neck: tucked low to sit, resting on the ground asleep.
    const hx = 6.6 + stretch + (p.sit && !p.sleep ? -0.8 : 0);
    const hy = p.sleep ? -4.6 : p.sit ? -7.6 : p.dance ? -11.4 : p.held ? -6.6 : -9.6;
    ctx.beginPath();
    ctx.moveTo(2.4, -1.2);
    ctx.quadraticCurveTo(hx - 2.2, -2, hx - 2.6, hy + 1);
    ctx.lineTo(hx + 1.6, hy + 1.4);
    ctx.quadraticCurveTo(hx + 1.6, -2.6, hx + 2.6, -0.4);
    ctx.closePath();
    path(ctx, c.body, outline(c.body));
    // The shell: a round little cottage with a peaked roof and a lit window.
    const rock = p.dance ? Math.sin(p.t * 7) * 0.1 : p.held ? Math.sin(p.t * 9) * 0.05 : creep * 0.02;
    ctx.save();
    ctx.translate(-2.6, -2.6 - Math.abs(creep) * 0.3);
    ctx.rotate(rock);
    ctx.beginPath();
    ctx.rect(3.4, -14.2, 1.9, 3.6);
    path(ctx, darken(c.wall, 0.15), outline(c.wall));
    ell(ctx, 0, -6, 6.2, 6.2);
    path(ctx, c.wall, outline(c.wall));
    ctx.beginPath();
    ctx.arc(-0.4, -5.4, 4.4, Math.PI * 0.9, Math.PI * 2.4);
    stroke(ctx, darken(c.wall, 0.18), 0.7);
    const lit = p.sleep ? 0.35 : 0.8 + 0.15 * Math.sin(p.t * 5);
    ctx.beginPath();
    ctx.roundRect(-1.9, -7.8, 3.8, 3.6, 0.9);
    path(ctx, mixGlow(c.glow, lit), darken(c.roof, 0.3));
    ctx.beginPath();
    ctx.moveTo(0, -7.6);
    ctx.lineTo(0, -4.4);
    ctx.moveTo(-1.8, -6);
    ctx.lineTo(1.8, -6);
    stroke(ctx, darken(c.roof, 0.2), 0.4);
    // Warm lamplight spilling out of the window, strongest after dark.
    glow(ctx, 0, -6, 6.4, c.glow, 0.5 * lit, true);
    ctx.beginPath();
    ctx.moveTo(-7.4, -8.6);
    ctx.lineTo(0, -15.4);
    ctx.lineTo(7.4, -8.6);
    ctx.quadraticCurveTo(0, -10.6, -7.4, -8.6);
    ctx.closePath();
    path(ctx, c.roof, outline(c.roof));
    ctx.beginPath();
    ctx.moveTo(-4.4, -11);
    ctx.lineTo(0, -15);
    stroke(ctx, lighten(c.roof, 0.35), 0.6, 0.7);
    // Chimney smoke, unless the fire is banked for the night.
    if (!p.sleep) {
      for (let k = 0; k < 3; k++) {
        const age = (p.t * 0.5 + k / 3) % 1;
        ell(ctx, 4.4 - age * 3 + Math.sin(p.t * 2 + k) * 0.5, -15.6 - age * 6, 0.9 + age * 1.3, 0.8 + age * 1.1);
        path(ctx, [236, 238, 246], undefined, 0.55 * (1 - age));
      }
    }
    ctx.restore();
    // The face, with two little stalks on top.
    const perk = p.held ? -0.4 : p.sleep ? 0.9 : 0;
    const wig = p.dance ? Math.sin(p.t * 9) * 0.35 : Math.sin(p.t * 2.2) * 0.08;
    for (const [x, rot] of [[hx - 1, -0.3 + perk + wig], [hx + 1.6, 0.25 + perk * 0.6 - wig]] as const) {
      ctx.save();
      ctx.translate(x, hy - 2.4);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -3.6);
      stroke(ctx, outline(c.body), 1.4);
      stroke(ctx, c.body, 0.7);
      ell(ctx, 0, -3.8, 1, 1);
      path(ctx, c.body, outline(c.body));
      ctx.restore();
    }
    ell(ctx, hx, hy, 4, 3.7);
    path(ctx, c.body, outline(c.body));
    eyes(ctx, [[hx - 0.6, hy - 0.2], [hx + 2.2, hy - 0.4]], 0.95, 1.35, c.iris, p);
    blush(ctx, [[hx - 1.8, hy + 1.8], [hx + 3, hy + 1.6]], 0.65);
    smile(ctx, hx + 0.9, hy + 1.8, darken(c.body, 0.6), p.happy || p.held);
  },
};

/** A window's light, from banked to bright. */
function mixGlow(c: RGB, lit: number): RGB {
  return lighten(darken(c, 0.35 * (1 - lit)), 0.25 * lit);
}

const kero: Species = {
  id: "kero",
  human: false,
  names: ["Kero", "Lily", "Puddle", "Bog"],
  height: 21,
  speed: [9, 13],
  gait: "hop",
  home: ["wet"],
  rainproof: true,
  look: (r) => pick(r, [
    { skin: 0x8ad870, belly: 0xf4ffd8, coat: 0x3a9a4a, iris: 0x1a2a10 },
    { skin: 0x7ad0c8, belly: 0xeafff8, coat: 0x5ab04a, iris: 0x10282a },
    { skin: 0xb0d860, belly: 0xfcffe0, coat: 0xe0883a, iris: 0x2a2a10 },
    { skin: 0x9ad8a0, belly: 0xf4fff4, coat: 0xd8a83a, iris: 0x1a2a1a },
  ]),
  shiny: () => ({ skin: 0xffaac8, belly: 0xfff4f8, coat: 0x6ac8f0, iris: 0x4a1a2a }),
  draw(ctx, c, p) {
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) : 0;
    const rise = hop * 3.6 + (p.sit ? -1 : 0);
    // Webbed feet: pushed back in the air, out front to squat, dangling when lifted.
    const feet: [number, number, number][] = p.held
      ? [[-1.6, 2.6 + swing(p, 0, 0.8), 1.2], [3, 2.8 + swing(p, Math.PI, 0.8), 1.2]]
      : p.sit
        ? [[-1.8, -0.9, 0], [4.6, -0.9, 0]]
        : [[-2.6 - hop * 1.6, -0.9 - hop * 2.6, -hop * 0.5], [3.2 - hop * 1.4, -0.9 - hop * 2.4, -hop * 0.5]];
    for (const [x, y, rot] of feet) {
      if (p.held) {
        ctx.beginPath();
        ctx.moveTo(x, -5);
        ctx.lineTo(x, y - 1);
        stroke(ctx, outline(c.skin), 2.4);
        stroke(ctx, c.skin, 1.6);
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot + (p.held ? 1.2 : 0));
      ctx.beginPath();
      ctx.moveTo(-2.6, 0.5);
      ctx.quadraticCurveTo(-2.4, -1.4, 0, -1.2);
      ctx.quadraticCurveTo(2.6, -1.2, 2.8, 0.2);
      ctx.quadraticCurveTo(2, 1.2, 1.2, 0.5);
      ctx.quadraticCurveTo(0.3, 1.2, -0.6, 0.6);
      ctx.quadraticCurveTo(-1.6, 1.2, -2.6, 0.5);
      ctx.closePath();
      path(ctx, darken(c.skin, 0.12), outline(c.skin));
      ctx.restore();
    }
    ctx.save();
    ctx.translate(0, -rise);
    ell(ctx, 0.6, -5.6, 5, 4.4);
    path(ctx, c.skin, outline(c.skin));
    ell(ctx, 2.4, -5, 3, 3.2);
    path(ctx, c.belly);
    // The leaf raincoat: a cape over the back with a center vein.
    ctx.beginPath();
    ctx.moveTo(-2.4, -10);
    ctx.quadraticCurveTo(-7.4, -7.4, -6.6, -1.8);
    ctx.quadraticCurveTo(-2.6, -0.6, 0.8, -2.2);
    ctx.quadraticCurveTo(-0.6, -6.4, 2.6, -9.6);
    ctx.closePath();
    path(ctx, c.coat, outline(c.coat));
    ctx.beginPath();
    ctx.moveTo(-1, -9.4);
    ctx.quadraticCurveTo(-3.6, -6, -3, -1.6);
    stroke(ctx, lighten(c.coat, 0.35), 0.5, 0.8);
    // Arms: little hands, flung up when picked up or dancing.
    const up = p.held || p.dance;
    const wave = p.dance ? Math.sin(p.t * 10) * 1.2 : 0;
    const a = swing(p, 0, 0.8);
    const hand: [number, number] = up ? [10.4, -10.6 + wave] : p.sit ? [5.4, -3.4] : [6.2 + a, -4.6];
    ctx.beginPath();
    ctx.moveTo(3.6, -7.2);
    ctx.lineTo(hand[0], hand[1]);
    stroke(ctx, outline(c.skin), 2.2);
    stroke(ctx, c.skin, 1.4);
    ell(ctx, hand[0], hand[1], 1.1, 1.1);
    path(ctx, c.skin, outline(c.skin));
    if (up) {
      ctx.beginPath();
      ctx.moveTo(-3, -7.6);
      ctx.lineTo(-6.2, -11.6 - wave);
      stroke(ctx, outline(c.coat), 2.2);
      stroke(ctx, c.coat, 1.4);
      ell(ctx, -6.2, -11.6 - wave, 1.1, 1.1);
      path(ctx, c.skin, outline(c.skin));
    }
    // The wide frog head under a leaf hood, its two eye bumps poking up through it.
    const hy = -12;
    ell(ctx, 0.4, hy - 0.8, 6.6, 5, -0.05);
    path(ctx, c.coat, outline(c.coat));
    ell(ctx, 2.8, hy + 0.6, 6.4, 4.2);
    path(ctx, c.skin, outline(c.skin));
    const flutter = Math.sin(p.t * (p.dance ? 9 : 2.6)) * (p.dance ? 0.8 : 0.3);
    // The leaf's pointed tip trails back from the hood.
    ctx.beginPath();
    ctx.moveTo(-4.6, hy + 0.2);
    ctx.quadraticCurveTo(-8.4, hy - 1.6, -11, hy - 6 + flutter);
    ctx.quadraticCurveTo(-6.6, hy - 6.4, -3.4, hy - 4.4);
    ctx.closePath();
    path(ctx, c.coat, outline(c.coat));
    ctx.beginPath();
    ctx.moveTo(-3.6, hy + 2);
    ctx.quadraticCurveTo(-4.6, hy - 5.6, 2.4, hy - 5.8);
    ctx.quadraticCurveTo(8.4, hy - 5.6, 9.4, hy - 1.4);
    ctx.quadraticCurveTo(4.6, hy - 2.4, 0.4, hy - 1.4);
    ctx.quadraticCurveTo(-1.6, hy - 0.4, -3.6, hy + 2);
    ctx.closePath();
    path(ctx, c.coat, outline(c.coat));
    ctx.beginPath();
    ctx.moveTo(8.8, hy - 1.8);
    ctx.quadraticCurveTo(3, hy - 5.4, -3.4, hy - 3.2);
    ctx.quadraticCurveTo(-7, hy - 2.8, -10, hy - 5.4 + flutter);
    ctx.moveTo(-0.6, hy - 4.2);
    ctx.lineTo(-1.6, hy - 1.6);
    ctx.moveTo(-4.6, hy - 3);
    ctx.lineTo(-5.8, hy - 0.8);
    stroke(ctx, lighten(c.coat, 0.4), 0.5, 0.85);
    // A little stem curl at the front of the hood.
    ctx.beginPath();
    ctx.moveTo(9.2, hy - 1.6);
    ctx.quadraticCurveTo(11.2, hy - 2.4, 10.8, hy - 4.2);
    stroke(ctx, darken(c.coat, 0.3), 0.7);
    for (const [x, y, rr] of [[2.4, hy - 3.4, 2.5], [6.4, hy - 3.1, 2.3]] as const) {
      ell(ctx, x, y, rr, rr);
      path(ctx, c.skin, outline(c.skin));
    }
    eyes(ctx, [[2.5, hy - 3.2], [6.5, hy - 2.9]], 1.25, 1.55, c.iris, p);
    blush(ctx, [[1.2, hy + 1.2], [8.4, hy + 0.9]], 0.75);
    if (p.happy || p.held) {
      smile(ctx, 5.6, hy + 1.6, darken(c.skin, 0.6), true);
    } else {
      ctx.beginPath();
      ctx.moveTo(2.8, hy + 1.2);
      ctx.quadraticCurveTo(5.6, hy + 3.2, 8.6, hy + 0.9);
      stroke(ctx, darken(c.skin, 0.6), 0.6);
    }
    ctx.restore();
  },
};

const sage: Species = {
  id: "sage",
  human: false,
  names: ["Sage", "Tawny", "Quill", "Bo"],
  height: 23,
  speed: [6, 9],
  gait: "waddle",
  hours: "night",
  look: (r) => pick(r, [
    { feather: 0x9a7a5a, face: 0xf6e8cc, belly: 0xe8d4b0, beak: 0xf2b84a, rim: 0x3a2a2a, book: 0xc84a4a, cap: 0x6a7ad8, iris: 0xf2a83a },
    { feather: 0x8a8a9a, face: 0xf2f2f6, belly: 0xdedee8, beak: 0xf2c84a, rim: 0xc8902a, book: 0x3a6ac8, cap: 0xe87a9a, iris: 0xf2c83a },
    { feather: 0xc89a6a, face: 0xfff0dc, belly: 0xf4dcb8, beak: 0xe8a03a, rim: 0x5a3a2a, book: 0x3a9a6a, cap: 0x8a6ad8, iris: 0x5a3a1a },
    { feather: 0xeeeef4, face: 0xffffff, belly: 0xfafafe, beak: 0x5a5a6a, rim: 0x2a2a3a, book: 0x8a5ac8, cap: 0x4ab8c8, iris: 0xf2c83a },
  ]),
  shiny: () => ({ feather: 0xd8a8e8, face: 0xfff4ff, belly: 0xf8e4ff, beak: 0xffd23a, rim: 0xd8a02a, book: 0xffd23a, cap: 0x7ad8f0, iris: 0x3ac0e8 }),
  draw(ctx, c, p) {
    const sway = p.moving && !p.dance ? Math.sin(p.phase) * 0.13 : 0;
    const down = p.sit ? 1.6 : 0;
    if (!p.sit) {
      for (const [x, k] of [[-2.2, 0], [2.6, Math.PI]] as const) {
        const y = p.held ? 0.8 + swing(p, k, 0.7) : -0.6 - lift(p, k, 1);
        ell(ctx, x, y, 1.9, 0.9);
        path(ctx, c.beak, outline(c.beak));
      }
    }
    ctx.save();
    ctx.rotate(sway);
    ctx.translate(0, down);
    const up = p.held || p.dance;
    const flap = p.held ? Math.sin(p.t * 20) * 0.4 : p.dance ? Math.sin(p.t * 9) * 0.3 : swing(p, 0, 0.15);
    // The far wing, out to the side.
    ell(ctx, up ? -7.6 : -5.6, up ? -10.4 : -8.6, 2.2, 5, up ? 1.25 + flap : 0.25 + flap);
    path(ctx, darken(c.feather, 0.12), outline(c.feather));
    // Ear tufts and the round body.
    // Two short feather tufts, pricked up in surprise.
    const perk = p.held ? -0.8 : 0;
    ctx.beginPath();
    ctx.moveTo(-5.6, -15);
    ctx.quadraticCurveTo(-6.6, -17.4, -6, -19.6 + perk);
    ctx.quadraticCurveTo(-3.8, -18.6, -1.6, -17.6);
    ctx.closePath();
    path(ctx, c.feather, outline(c.feather));
    ctx.beginPath();
    ctx.moveTo(2, -17.6);
    ctx.quadraticCurveTo(4.6, -18.8, 6.4, -19.8 + perk);
    ctx.quadraticCurveTo(7, -17.4, 6, -15);
    ctx.closePath();
    path(ctx, c.feather, outline(c.feather));
    ell(ctx, 0, -9.6, 6.8, 8.8);
    path(ctx, c.feather, outline(c.feather));
    ell(ctx, 1.4, -6.2, 4.6, 5);
    path(ctx, c.belly);
    ctx.beginPath();
    for (const [x, y] of [[0, -6.6], [2.8, -6.4], [1.4, -3.8], [4, -3.8]]) {
      ctx.moveTo(x - 0.7, y - 0.6);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 0.7, y - 0.6);
    }
    stroke(ctx, darken(c.belly, 0.3), 0.45);
    // The facial disc, the eyes behind round glasses, and the beak.
    const hy = -12.4;
    ell(ctx, 1.4, hy, 3.1, 3);
    path(ctx, c.face);
    ell(ctx, 5.1, hy - 0.1, 2.8, 2.8);
    path(ctx, c.face);
    eyes(ctx, [[1.5, hy], [5.1, hy - 0.1]], 1.2, 1.55, c.iris, p);
    const slip = p.sleep ? 1.4 : 0;
    ctx.beginPath();
    ctx.arc(1.5, hy + slip, 2.2, 0, TAU);
    ctx.moveTo(7.2, hy - 0.1 + slip);
    ctx.arc(5.1, hy - 0.1 + slip, 2.1, 0, TAU);
    ctx.moveTo(3.7, hy - 0.4 + slip);
    ctx.lineTo(3.1, hy - 0.4 + slip);
    stroke(ctx, c.rim, 0.55);
    ell(ctx, 0.8, hy - 0.8 + slip, 0.8, 0.5, -0.5);
    path(ctx, WHITE, undefined, 0.5);
    ctx.beginPath();
    ctx.moveTo(2.6, hy + 1.6);
    ctx.lineTo(4.4, hy + 1.6);
    ctx.lineTo(3.5, hy + 3.4);
    ctx.closePath();
    path(ctx, c.beak, outline(c.beak));
    if (p.happy || p.held) smile(ctx, 3.5, hy + 4, darken(c.feather, 0.5), true);
    blush(ctx, [[0.2, hy + 2.6], [6.6, hy + 2.4]], 0.6);
    // The book: hugged shut while walking, open on its lap to read, held high to dance.
    if (p.sit && !p.sleep) {
      ctx.beginPath();
      ctx.moveTo(3, -4.6);
      ctx.quadraticCurveTo(0.6, -5.8, -1.6, -4.6);
      ctx.lineTo(-1.2, -1.4);
      ctx.quadraticCurveTo(0.8, -2.4, 3, -1.4);
      ctx.quadraticCurveTo(5.2, -2.4, 7.2, -1.4);
      ctx.lineTo(7.6, -4.6);
      ctx.quadraticCurveTo(5.4, -5.8, 3, -4.6);
      ctx.closePath();
      path(ctx, [255, 248, 232], c.book);
      ctx.beginPath();
      ctx.moveTo(3, -4.6);
      ctx.lineTo(3, -1.4);
      ctx.moveTo(-0.4, -3.8);
      ctx.lineTo(2, -3.6);
      ctx.moveTo(4, -3.6);
      ctx.lineTo(6.4, -3.8);
      stroke(ctx, darken(c.book, 0.2), 0.35);
    } else {
      ctx.save();
      if (p.dance) {
        ctx.translate(5.6, -18.4 + Math.sin(p.t * 9) * 0.8);
        ctx.rotate(-0.2);
      } else ctx.translate(p.sleep ? 2 : 3, p.sleep ? -4.6 : -7.2);
      ctx.beginPath();
      ctx.roundRect(-0.4, -0.2, 5.4, 4.2, 0.7);
      path(ctx, [255, 248, 232], darken(c.book, 0.3));
      ctx.beginPath();
      ctx.roundRect(-1, -0.8, 5.4, 4.4, 0.7);
      path(ctx, c.book, outline(c.book));
      ell(ctx, 2.2, 1.4, 1, 1);
      path(ctx, lighten(c.book, 0.5));
      ctx.restore();
    }
    // The near wing, clutching the book or flung up.
    ell(ctx, up ? 7.8 : 5.4, up ? -10.4 : -5.8, 1.9, up ? 4.6 : 3.4, up ? -1.25 - flap : -0.5 - flap);
    path(ctx, darken(c.feather, 0.06), outline(c.feather));
    if (p.sleep) nightcap(ctx, 0.2, -16.6, 4.6, c.cap, -0.12);
    ctx.restore();
  },
};

const bolt: Species = {
  id: "bolt",
  human: false,
  names: ["Bolt", "Pixel", "Tink", "Gizmo"],
  height: 22,
  speed: [9, 12],
  gait: "walk",
  look: (r) => pick(r, [
    { shell: 0xf4f6fa, screen: 0x1e2a44, pixel: 0x6af0ff, light: 0xff5a6a, limb: 0x8a96b0 },
    { shell: 0xa8e8d0, screen: 0x1a2a30, pixel: 0x9aff8a, light: 0xffd23a, limb: 0x5a8a86 },
    { shell: 0xffc8a8, screen: 0x2a1e30, pixel: 0xffd870, light: 0x6ac8ff, limb: 0x9a7a7a },
    { shell: 0xc8d8ff, screen: 0x1a1a3a, pixel: 0xff9ad8, light: 0x7aff9a, limb: 0x6a7ab0 },
  ]),
  shiny: () => ({ shell: 0xffd870, screen: 0x2a1a3a, pixel: 0xff7ad8, light: 0x7af0ff, limb: 0xb8862a }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.9 : 0;
    // Stubby legs, folded away to sit with its feet out front.
    if (p.sit) {
      for (const x of [3, 6.2]) {
        ctx.beginPath();
        ctx.roundRect(x - 1.6, -1.8, 3.2, 1.8, 0.8);
        path(ctx, c.limb, outline(c.limb));
      }
    } else {
      for (const [x, k] of [[-2.6, 0], [2.6, Math.PI]] as const) {
        const up = lift(p, k, 1.4);
        const y = p.held ? 2 + swing(p, k, 0.8) : -up;
        ctx.beginPath();
        ctx.moveTo(x, -5);
        ctx.lineTo(x, y - 1.2);
        stroke(ctx, outline(c.limb), 2.4);
        stroke(ctx, c.limb, 1.5);
        ctx.beginPath();
        ctx.roundRect(x - 1.5, y - 1.8, 3.4, 1.8, 0.8);
        path(ctx, c.limb, outline(c.limb));
      }
    }
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 3.6 : 0));
    if (p.sleep) {
      ctx.translate(0, -4);
      ctx.rotate(0.12);
      ctx.translate(0, 4);
    }
    const up = p.held || p.happy;
    const wave = p.dance ? Math.sin(p.t * 10) * 1.4 : 0;
    const a = swing(p, 0, 1.4);
    const arm = (from: [number, number], to: [number, number]) => {
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(to[0], to[1]);
      stroke(ctx, outline(c.limb), 1.6);
      stroke(ctx, c.limb, 0.9);
      ell(ctx, to[0], to[1], 1.1, 1.1);
      path(ctx, c.limb, outline(c.limb));
    };
    arm([-5.6, -10], up ? [-8.6, -15 - wave] : [-7.6 - a, -6]);
    // The round shell with its screen face.
    ctx.beginPath();
    ctx.roundRect(-6.4, -17.6, 13, 12.8, 4.2);
    path(ctx, c.shell, outline(c.shell));
    ell(ctx, -6.4, -11.6, 1.3, 1.9);
    path(ctx, c.limb, outline(c.limb));
    ell(ctx, -3.4, -16.4, 2, 0.7, -0.2);
    path(ctx, WHITE, undefined, 0.6);
    ctx.beginPath();
    ctx.roundRect(-3.4, -15.8, 9.4, 7.8, 2.4);
    path(ctx, p.sleep ? darken(c.screen, 0.3) : c.screen, outline(c.shell));
    glow(ctx, 1.3, -11.9, 5.4, c.pixel, p.sleep ? 0.08 : 0.2);
    pixelFace(ctx, c, p);
    ctx.beginPath();
    ctx.moveTo(-2.2, -14.2);
    ctx.lineTo(-1, -15.2);
    stroke(ctx, WHITE, 0.5, 0.35);
    for (const x of [-0.6, 1.6, 3.8]) {
      ell(ctx, x, -6.4, 0.55, 0.55);
      path(ctx, x === 1.6 ? c.light : darken(c.limb, 0.1));
    }
    arm([6.2, -10], up ? [9.4, -15 + wave] : [7.8 + a, -6]);
    // The antenna light blinks on and off, and is dark while it sleeps.
    const tip: [number, number] = [0.8 + (p.dance ? Math.sin(p.t * 9) * 0.8 : 0), p.held ? -22.4 : -21.6];
    ctx.beginPath();
    ctx.moveTo(0.4, -17.4);
    ctx.lineTo(tip[0], tip[1]);
    stroke(ctx, outline(c.limb), 1.2);
    stroke(ctx, c.limb, 0.6);
    const on = !p.sleep && (p.t * 1.3) % 1 < 0.55;
    if (on) glow(ctx, tip[0], tip[1], 3.4, c.light, 0.5, true);
    ell(ctx, tip[0], tip[1], 1.15, 1.15);
    path(ctx, on ? lighten(c.light, 0.2) : darken(c.light, 0.4), outline(c.light));
    ctx.restore();
  },
};

/** The robot's screen face, drawn in square pixels: eyes that blink to dashes and smile as carets. */
function pixelFace(ctx: CanvasRenderingContext2D, c: Look, p: Pose) {
  const px = 0.9;
  const lit = p.sleep ? darken(c.pixel, 0.25) : c.pixel;
  ctx.fillStyle = css(lit);
  for (const x of [-0.2, 3.6]) {
    const y = -12.8;
    if (p.sleep || p.blink) {
      ctx.fillRect(x - px, y + px * 0.6, px * 2.2, px * 0.8);
    } else if (p.happy && !p.held) {
      ctx.beginPath();
      ctx.moveTo(x - 1, y + 1);
      ctx.lineTo(x + 0.3, y - 0.3);
      ctx.lineTo(x + 1.6, y + 1);
      ctx.strokeStyle = css(lit);
      ctx.lineWidth = px * 0.9;
      ctx.lineCap = "square";
      ctx.lineJoin = "miter";
      ctx.stroke();
    } else {
      const big = p.held ? 1.3 : 1;
      ctx.fillRect(x - px * 0.5 * big, y - px * big, px * 1.4 * big, px * 2.4 * big);
    }
  }
  if (!p.sleep && !p.blink && !(p.happy && !p.held)) {
    ctx.fillStyle = css(WHITE, 0.9);
    for (const x of [-0.2, 3.6]) ctx.fillRect(x - px * 0.4, -13.4, px * 0.5, px * 0.5);
  }
  ctx.fillStyle = css(lit);
  if (p.happy || p.held) ctx.fillRect(1, -10, px * 1.8, px * (p.held ? 1.4 : 0.9));
  else ctx.fillRect(1.2, -9.8, px * 1.4, px * 0.5);
  ctx.fillStyle = css(rgb(0xff7a9a), 0.6);
  ctx.fillRect(-2.2, -10.4, px * 1.2, px * 0.7);
  ctx.fillRect(4.6, -10.4, px * 1.2, px * 0.7);
}

const jelly: Species = {
  id: "jelly",
  human: false,
  names: ["Medu", "Ripple", "Opal", "Bloop"],
  height: 22,
  speed: [5, 8],
  gait: "float",
  home: ["sky", "wet"],
  rainproof: true,
  look: (r) => pick(r, [
    { bell: 0xffc8e0, frill: 0xff94bc, glow: 0xffe4f2, iris: 0x4a1a3a },
    { bell: 0xb8ecff, frill: 0x6ac0ec, glow: 0xe0f8ff, iris: 0x1a2a4a },
    { bell: 0xe0d2ff, frill: 0xae92f0, glow: 0xf0e8ff, iris: 0x2a1a4a },
    { bell: 0xffe0c4, frill: 0xffa886, glow: 0xfff0e2, iris: 0x4a2a1a },
  ]),
  shiny: () => ({ bell: 0xfff4b0, frill: 0x6ae8c8, glow: 0xffffe0, iris: 0x2a3a1a }),
  draw(ctx, c, p) {
    const rest = p.sit || p.sleep;
    const float = rest ? 6.2 : p.held ? 0 : -4.4 - Math.sin(p.t * 1.8) * 1.4;
    const pulse = rest ? 0 : Math.sin(p.t * (p.moving ? 5 : 2.2)) * (p.moving || p.dance ? 0.08 : 0.04);
    const rx = 8 * (1 + pulse) * (p.sleep ? 1.08 : 1) * (p.held ? 0.9 : 1);
    const ry = 6.4 * (1 - pulse) * (p.sleep ? 0.84 : 1) * (p.held ? 1.12 : 1);
    ctx.save();
    ctx.translate(0, float);
    const by = -13;
    const rim = by + 1.6;
    glow(ctx, 0, by, 14, c.glow, p.sleep ? 0.14 : 0.3);
    // Tendrils: trailing behind as it drifts, hanging straight when held, coiled at rest.
    const drift = p.moving && !p.dance ? -2.2 : 0;
    const spread = p.dance ? 1.8 : 1;
    ctx.beginPath();
    [-5.2, -2.2, 1, 4.2].forEach((x, k) => {
      const w = Math.sin(p.t * 3 + k * 1.3);
      ctx.moveTo(x, rim);
      if (rest) {
        const out = x < 0 ? -1 : 1;
        ctx.quadraticCurveTo(x + out * 1.5, rim + 4, x + out * 3.6, rim + 4.6 + w * 0.3);
        ctx.quadraticCurveTo(x + out * 5.6, rim + 4.4, x + out * 4.6, rim + 3.4);
      } else if (p.held) {
        ctx.quadraticCurveTo(x * 0.9 + w * 0.6, rim + 6, x * 0.8 + w * 0.3, rim + 12);
      } else {
        ctx.quadraticCurveTo(x * spread + w * 2 + drift * 0.5, rim + 5, x * spread + Math.sin(p.t * 3 + k * 1.3 + 1.2) * 1.4 + drift, rim + 10.4);
      }
    });
    stroke(ctx, c.frill, 0.8, 0.85);
    // Two frilly oral arms in the middle.
    ctx.beginPath();
    for (const [x, k] of [[-1.4, 0], [1.8, 2]] as const) {
      const len = rest ? 3 : p.held ? 9 : 7;
      ctx.moveTo(x, rim);
      for (let s = 1; s <= 3; s++) {
        const y = rim + (len * s) / 3;
        ctx.quadraticCurveTo(x + (s % 2 ? 1.2 : -1.2) + Math.sin(p.t * 4 + k + s) * 0.5 + (drift * s) / 6, y - len / 6, x + (drift * s) / 4, y);
      }
    }
    stroke(ctx, lighten(c.frill, 0.25), 1.6, 0.75);
    // The bell: a dome with a scalloped rim, see-through and glowing within.
    ctx.beginPath();
    ctx.ellipse(0, rim, rx, ry, 0, Math.PI, 0);
    for (let k = 0; k < 5; k++) {
      const x0 = rx - (k * 2 * rx) / 5;
      ctx.quadraticCurveTo(x0 - rx / 5, rim + 2, x0 - (2 * rx) / 5, rim);
    }
    ctx.closePath();
    path(ctx, c.bell, darken(c.bell, 0.35), 0.82);
    ell(ctx, 0, by - 0.4, rx * 0.62, ry * 0.42);
    shine(ctx, c.glow, p.sleep ? 0.2 : 0.38 + 0.12 * Math.sin(p.t * 3));
    ell(ctx, -rx * 0.42, rim - ry * 0.62, rx * 0.22, ry * 0.14, -0.5);
    path(ctx, WHITE, undefined, 0.75);
    ell(ctx, -rx * 0.62, rim - ry * 0.3, rx * 0.07, ry * 0.07);
    path(ctx, WHITE, undefined, 0.6);
    eyes(ctx, [[1.2, by - 0.4], [4.6, by - 0.6]], 1.05, 1.5, c.iris, p);
    blush(ctx, [[-0.4, by + 1.6], [6.2, by + 1.4]], 0.75);
    smile(ctx, 2.9, by + 1.3, darken(c.bell, 0.6), p.happy || p.held);
    ctx.restore();
  },
};

const neko: Species = {
  id: "neko",
  human: false,
  names: ["Miso", "Tama", "Kuro", "Sumi"],
  height: 20,
  speed: [10, 14],
  gait: "walk",
  look: (r) => pick(r, [
    { fur: 0xfff8f0, patch: 0xe8963a, belly: 0xffffff, collar: 0xe8484a, inner: 0xffb0c0, iris: 0x3a9a4a },
    { fur: 0x3c3c4a, patch: 0x3c3c4a, belly: 0x5a5a6a, collar: 0xe8484a, inner: 0xff9ab0, iris: 0xf2c83a },
    { fur: 0xb8b8c8, patch: 0x8a8a9e, belly: 0xf4f4f8, collar: 0x4ac0d8, inner: 0xffb8c8, iris: 0x3a7ae8 },
    { fur: 0xf2c890, patch: 0xd88a4a, belly: 0xfff4e6, collar: 0x8a5ac8, inner: 0xffb0b0, iris: 0x8a5a2a },
  ]),
  shiny: () => ({ fur: 0xcce6ff, patch: 0xffc4ec, belly: 0xffffff, collar: 0xffd23a, inner: 0xffc0e0, iris: 0xff5ab0 }),
  draw(ctx, c, p) {
    const bob = p.moving && !p.dance ? Math.abs(Math.sin(p.phase)) * 0.7 : 0;
    const loaf = p.sit;
    const tailColor = c.fur;
    // The tail: an expressive curl that sways, wrapped round the front in a loaf.
    const tail = (pts: number[]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
      stroke(ctx, outline(tailColor), 2.6);
      stroke(ctx, tailColor, 1.7);
    };
    const s = Math.sin(p.t * 2.4);
    if (p.held) {
      tail([0.4, -2, 0.6 + s, 1.4, -0.6 - s, 3.4, 0.2 + s * 1.4, 5.6]);
    } else if (loaf) {
      tail([-7.8, -2.6, -10, -0.6, -4, 0.4, 2.2 + s * 0.4, -0.9]);
    } else {
      const flick = p.dance ? Math.sin(p.t * 8) * 2 : s * 1.4;
      tail([-7.6, -7 - bob, -11, -8, -8.6 + flick * 0.4, -13, -11.4 + flick, -15.4]);
    }
    if (p.held) {
      // Picked up under the arms: a long cat, hind legs dangling.
      for (const [x, k] of [[-1.6, 0], [2.4, Math.PI]] as const) {
        ctx.beginPath();
        ctx.roundRect(x - 0.9 + swing(p, k, 0.5), -3, 1.8, 5.4, 0.9);
        path(ctx, c.fur, outline(c.fur));
      }
      ell(ctx, 0.6, -6.4, 3.8, 5.8);
      path(ctx, c.fur, outline(c.fur));
      ell(ctx, 1.4, -5.6, 2.2, 4);
      path(ctx, c.belly);
    } else if (loaf) {
      ctx.beginPath();
      ctx.roundRect(-8.6, -7.6, 12.6, 7.6, [4.2, 4.2, 2.4, 2.4]);
      path(ctx, c.fur, outline(c.fur));
      ell(ctx, -3.6, -6.2, 2.6, 1.4, 0.1);
      path(ctx, c.patch);
      ell(ctx, 2.6, -0.8, 1.6, 0.9);
      path(ctx, c.belly, outline(c.fur));
    } else {
      ctx.save();
      if (p.dance) {
        ctx.translate(-5, -1);
        ctx.rotate(-0.3);
        ctx.translate(5, 1);
      }
      [-6.2, -4.2, 1, 3].forEach((x, i) => {
        const front = i >= 2;
        const dx = swing(p, i % 2 ? Math.PI : 0, 1.2);
        ctx.save();
        ctx.translate(x + (p.dance ? 0 : dx), -4.4 - (p.dance ? 0 : bob));
        if (p.dance && front) ctx.rotate(-0.9 - (i === 3 ? Math.sin(p.t * 10) * 0.4 : 0));
        ctx.beginPath();
        ctx.roundRect(-0.85, 0, 1.7, 4.4 + (p.dance ? 0 : bob), 0.85);
        path(ctx, i % 2 ? c.fur : darken(c.fur, 0.08), outline(c.fur));
        ctx.restore();
      });
      ell(ctx, -1.6, -6.6 - bob, 6.4, 3.6);
      path(ctx, c.fur, outline(c.fur));
      ell(ctx, -4, -8 - bob, 2.4, 1.5, 0.1);
      path(ctx, c.patch);
      ell(ctx, -0.6, -5.2 - bob, 3.8, 1.4);
      path(ctx, c.belly);
      ctx.restore();
    }
    // The big round head.
    const head: [number, number] = p.held ? [1, -13.6] : loaf ? [3, p.sleep ? -8.6 : -10.4] : [4.2, -11.4 - bob];
    if (p.dance) head[1] -= 1.6;
    const [hx, hy] = head;
    ctx.save();
    if (p.sleep) {
      ctx.translate(hx, hy);
      ctx.rotate(0.22);
      ctx.translate(-hx, -hy);
    }
    if (p.held) {
      // Front paws held up beside the head.
      for (const x of [-4.6, 6.6]) {
        ell(ctx, x, hy + 2.6, 1.1, 2.2, x < 0 ? -0.5 : 0.5);
        path(ctx, c.fur, outline(c.fur));
      }
    }
    const perk = p.held ? -0.6 : 0;
    for (const ear of [[hx - 4.6, hy - 2.6, hx - 4 + perk, hy - 8, hx - 0.6, hy - 4.4], [hx + 1, hy - 4.6, hx + 4.4 - perk, hy - 8.2, hx + 5.4, hy - 2.6]]) {
      ctx.beginPath();
      ctx.moveTo(ear[0], ear[1]);
      ctx.lineTo(ear[2], ear[3]);
      ctx.lineTo(ear[4], ear[5]);
      ctx.closePath();
      path(ctx, c.fur, outline(c.fur));
      ctx.beginPath();
      ctx.moveTo(ear[0] * 0.75 + ear[4] * 0.25, ear[1] * 0.75 + ear[5] * 0.25);
      ctx.lineTo(ear[2] * 0.8 + (ear[0] + ear[4]) * 0.1, ear[3] * 0.8 + (ear[1] + ear[5]) * 0.1);
      ctx.lineTo(ear[4] * 0.75 + ear[0] * 0.25, ear[5] * 0.75 + ear[1] * 0.25);
      ctx.closePath();
      path(ctx, c.inner);
    }
    ell(ctx, hx, hy, 5.8, 5);
    path(ctx, c.fur, outline(c.fur));
    ctx.save();
    ell(ctx, hx, hy, 5.8, 5);
    ctx.clip();
    ell(ctx, hx - 3.4, hy - 3.4, 3, 2.6);
    path(ctx, c.patch);
    ctx.restore();
    // Bell collar.
    ctx.beginPath();
    ctx.ellipse(hx, hy + 3.4, 4.2, 1.6, 0, 0.15 * Math.PI, 0.85 * Math.PI);
    stroke(ctx, c.collar, 1.1);
    const ring = p.moving || p.held ? Math.sin(p.t * 14) * 0.5 : 0;
    ell(ctx, hx + 0.8 + ring, hy + 5.4, 1.15, 1.15);
    path(ctx, rgb(0xf2c84a), rgb(0xa8781a));
    ctx.beginPath();
    ctx.moveTo(hx + 0.8 + ring, hy + 5.6);
    ctx.lineTo(hx + 0.8 + ring, hy + 6.4);
    stroke(ctx, rgb(0x8a5a10), 0.35);
    // A dark cat gets light whiskers and mouth.
    const ink = c.fur[0] + c.fur[1] + c.fur[2] < 300 ? lighten(c.fur, 0.55) : darken(c.fur, 0.6);
    const lids: [number, number][] = [[hx - 1.6, hy - 0.4], [hx + 2, hy - 0.6]];
    eyes(ctx, lids, 1.15, 1.6, c.iris, p);
    if (ink[0] > c.fur[0]) lightLids(ctx, lids, 1.15, 1.6, p, ink);
    blush(ctx, [[hx - 3, hy + 1.8], [hx + 1.2, hy + 2]], 0.6);
    ell(ctx, hx + 4, hy + 1, 0.6, 0.45);
    path(ctx, c.inner, darken(c.inner, 0.3));
    if (p.happy || p.held) {
      smile(ctx, hx + 3.8, hy + 2.3, darken(c.fur, 0.6), true);
    } else {
      ctx.beginPath();
      ctx.moveTo(hx + 3, hy + 1.8);
      ctx.quadraticCurveTo(hx + 3.5, hy + 2.5, hx + 4, hy + 1.6);
      ctx.quadraticCurveTo(hx + 4.5, hy + 2.5, hx + 5, hy + 1.8);
      stroke(ctx, ink, 0.45);
    }
    ctx.beginPath();
    ctx.moveTo(hx + 5.4, hy + 0.4);
    ctx.lineTo(hx + 7.6, hy - 0.1);
    ctx.moveTo(hx + 5.4, hy + 1.3);
    ctx.lineTo(hx + 7.6, hy + 1.6);
    stroke(ctx, ink, 0.3, 0.7);
    ctx.restore();
  },
};

const shroom: Species = {
  id: "shroom",
  human: false,
  names: ["Morel", "Spore", "Cap", "Button"],
  height: 21,
  speed: [7, 11],
  gait: "bounce",
  home: ["wet"],
  rainproof: true,
  look: (r) => pick(r, [
    { cap: 0xe8484a, spot: 0xffffff, stem: 0xfff4e6, gill: 0xf2dcc8, iris: 0x3a1a1a },
    { cap: 0xc8844a, spot: 0xfff0d8, stem: 0xfff8ec, gill: 0xf0dcc0, iris: 0x3a2010 },
    { cap: 0x9a6ad8, spot: 0xf4e8ff, stem: 0xfff4fa, gill: 0xe8d8f0, iris: 0x2a1a4a },
    { cap: 0x4ab8a8, spot: 0xf0fff8, stem: 0xfffcf0, gill: 0xe0f0e8, iris: 0x1a3a3a },
    { cap: 0xf2a83a, spot: 0xfff8e0, stem: 0xfffaf0, gill: 0xf4e0c0, iris: 0x3a2a10 },
  ]),
  shiny: () => ({ cap: 0x3a4a9a, spot: 0xffe87a, stem: 0xf0f8ff, gill: 0xc8d8ff, iris: 0x1a1a4a }),
  draw(ctx, c, p) {
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) : 0;
    const squash = p.sit ? 0.18 : p.moving ? (1 - hop) * 0.12 : 0.025 * Math.sin(p.t * 2.2);
    const rise = hop * 3;
    const shoe = darken(c.gill, 0.25);
    // Little feet: tucked under in a hop, out front to sit, dangling when picked up.
    const feet: [number, number][] = p.sit ? [[3, -1], [5.8, -1.1]] : p.held ? [[-1.8, 1.4 + swing(p, 0, 0.7)], [2.2, 1.6 + swing(p, Math.PI, 0.7)]] : [[-2.4, -1 - rise], [2.6, -1 - rise]];
    for (const [x, y] of feet) {
      if (p.held) {
        ctx.beginPath();
        ctx.moveTo(x, -2);
        ctx.lineTo(x, y - 0.6);
        stroke(ctx, outline(c.stem), 2.2);
        stroke(ctx, c.stem, 1.4);
      }
      ell(ctx, x, y, 2, 1.3);
      path(ctx, shoe, outline(shoe));
    }
    ctx.save();
    ctx.translate(0, -rise);
    const h = 11.4 * (1 - squash);
    const w = 9 * (1 + squash);
    const top = -1.2 - h;
    const up = p.held || p.dance || p.happy;
    const wave = p.dance ? Math.sin(p.t * 10) * 1.2 : 0;
    const a = swing(p, 0, 0.8);
    ell(ctx, up ? -5.6 : -4.8, up ? top + 2.4 - wave : top + 7.8 + a, 1.2, 1.9, up ? -0.6 : 0.4);
    path(ctx, c.stem, outline(c.stem));
    ctx.beginPath();
    ctx.roundRect(-w / 2, top, w, h, [3, 3, 4, 4]);
    path(ctx, c.stem, outline(c.stem));
    const fy = top + 5.6;
    eyes(ctx, [[0.8, fy], [3.8, fy - 0.2]], 1.05, 1.5, c.iris, p);
    blush(ctx, [[-0.6, fy + 2.2], [5, fy + 2]], 0.7);
    smile(ctx, 2.4, fy + 2.3, darken(c.stem, 0.6), p.happy || p.held);
    ell(ctx, up ? 6 : 5.4, up ? top + 2.2 + wave : top + 7.8 - a, 1.2, 1.9, up ? 0.6 : -0.4);
    path(ctx, c.stem, outline(c.stem));
    // The spotted cap: its own umbrella, pulled down over its eyes to nap.
    const tilt = p.sleep ? 0.14 : p.held ? -0.2 : p.dance ? Math.sin(p.t * 7) * 0.18 : p.moving ? (hop - 0.5) * 0.06 : 0;
    ctx.save();
    ctx.translate(0.4, top + 1 + (p.sleep ? 0.4 : 0));
    ctx.rotate(tilt);
    ell(ctx, 0, 0.4, 8.8, 1.8);
    path(ctx, c.gill, outline(c.gill));
    ctx.beginPath();
    ctx.moveTo(-10.2, 0);
    ctx.quadraticCurveTo(-10.6, -9.6, 0, -9.8);
    ctx.quadraticCurveTo(10.6, -9.6, 10.2, 0);
    ctx.quadraticCurveTo(0, 2.2, -10.2, 0);
    ctx.closePath();
    path(ctx, c.cap, outline(c.cap));
    for (const [x, y, sx, sy] of [[-5.6, -4.8, 1.9, 1.6], [-0.4, -7.6, 2.3, 1.4], [5, -5.4, 1.8, 1.5], [8.2, -1.8, 1.1, 1], [-8.4, -1.6, 1.1, 0.95], [1.4, -2.6, 1.2, 1]]) {
      ell(ctx, x, y, sx, sy);
      path(ctx, c.spot);
    }
    ell(ctx, -3.4, -7.4, 2.6, 0.9, -0.35);
    path(ctx, WHITE, undefined, 0.45);
    ctx.restore();
    // A few spores drift up when it is pleased.
    if (p.happy || p.dance) {
      for (let k = 0; k < 3; k++) {
        const age = (p.t * 0.7 + k / 3) % 1;
        ell(ctx, -6 + k * 6 + Math.sin(p.t * 2 + k) * 1.2, top - 9 - age * 7, 0.55, 0.55);
        path(ctx, lighten(c.spot, 0.3), undefined, 0.8 * (1 - age));
      }
    }
    ctx.restore();
  },
};

const twinkle: Species = {
  id: "twinkle",
  human: false,
  names: ["Stella", "Nova", "Comet", "Lumen"],
  height: 24,
  speed: [6, 9],
  gait: "float",
  hours: "night",
  look: (r) => pick(r, [
    { body: 0xffd84a, glow: 0xfff0a0, spark: 0xffffff, cap: 0x6a7ad8, iris: 0x5a3a10 },
    { body: 0xffbe6a, glow: 0xffe4b0, spark: 0xffe27a, cap: 0xe87a9a, iris: 0x4a2a1a },
    { body: 0x9ed4ff, glow: 0xd8eeff, spark: 0xffffff, cap: 0x8a6ad8, iris: 0x1a3a6a },
    { body: 0xffb0d4, glow: 0xffdcec, spark: 0xfff2a0, cap: 0x5ab8c8, iris: 0x5a1a3a },
  ]),
  shiny: () => ({ body: 0xb8a4ff, glow: 0xe4dcff, spark: 0xffd23a, cap: 0xffb84a, iris: 0x2a1a5a }),
  draw(ctx, c, p) {
    const rest = p.sit || p.sleep;
    const float = rest ? 0 : p.held ? 0 : -4 - Math.sin(p.t * 2) * 1.2;
    const cy = rest ? -5.6 : -11;
    const deg = Math.PI / 180;
    // Points: top, then arm, leg, leg, arm around the clock.
    const armUp = p.held || p.dance || p.happy ? 13 * deg + (p.dance ? Math.sin(p.t * 10) * 7 * deg : 0) : swing(p, 0, 6 * deg);
    // Legs spread out flat to sit, dangle together when picked up, step while it drifts.
    const legL = rest ? 24 * deg : p.held ? -14 * deg + swing(p, 0, 5 * deg) : swing(p, Math.PI, 7 * deg);
    const legR = rest ? 24 * deg : p.held ? -14 * deg + swing(p, Math.PI, 5 * deg) : swing(p, 0, 7 * deg);
    const angles = [-90 * deg, -18 * deg - armUp, 54 * deg - legR, 126 * deg + legL, 198 * deg + armUp];
    const reach = [10.2, 9.8, p.held ? 10.6 : 10, p.held ? 10.6 : 10, 9.8];
    const tiltRot = p.sleep ? 0.18 : p.dance ? Math.sin(p.t * 5) * 0.25 : p.moving ? Math.sin(p.phase) * 0.12 : Math.sin(p.t * 1.5) * 0.05;
    ctx.save();
    ctx.translate(0, float + cy);
    glow(ctx, 0, 0, 14, c.glow, p.sleep ? 0.14 : 0.28 + 0.06 * Math.sin(p.t * 3));
    ctx.rotate(tiltRot);
    starPath(ctx, angles, reach, 4.5);
    path(ctx, c.body, darken(c.body, 0.42));
    if (!p.sleep) shine(ctx, c.glow, 0.07);
    starPath(ctx, angles, reach.map((r) => r * 0.6), 2.7);
    shine(ctx, c.glow, p.sleep ? 0.16 : 0.28 + 0.08 * Math.sin(p.t * 3));
    ell(ctx, -2.6, -3.6, 1.4, 0.7, -0.6);
    path(ctx, WHITE, undefined, 0.8);
    eyes(ctx, [[-0.6, -0.5], [3, -0.7]], 1.15, 1.6, c.iris, p);
    blush(ctx, [[-1.8, 1.6], [4.2, 1.4]], 0.7);
    smile(ctx, 1.2, 1.5, darken(c.body, 0.6), p.happy || p.held);
    if (p.sleep) nightcap(ctx, 0.2, -6, 3.4, c.cap, 0.15);
    ctx.restore();
    // Little sparkles circling it, twinkling in and out.
    const count = p.sleep ? 1 : 3;
    for (let k = 0; k < count; k++) {
      const a = p.t * (p.dance ? 2.6 : 1.1) + (k * TAU) / 3;
      const size = Math.max(0, 0.7 + 0.7 * Math.sin(p.t * 4 + k * 2));
      if (size < 0.05) continue;
      sparkleShape(ctx, Math.cos(a) * 12.4, float + cy - 1 + Math.sin(a) * 4, size * 1.3);
      path(ctx, c.spark, undefined, 0.9);
    }
  },
};

/** A five-pointed star with softly rounded points, centered on the origin. */
function starPath(ctx: CanvasRenderingContext2D, angles: number[], reach: number[], inner: number) {
  const pts: [number, number][] = [];
  for (let k = 0; k < 5; k++) {
    const a = angles[k];
    pts.push([Math.cos(a) * reach[k], Math.sin(a) * reach[k]]);
    const b = (a + angles[(k + 1) % 5] + (k === 4 ? TAU : 0)) / 2;
    pts.push([Math.cos(b) * inner, Math.sin(b) * inner]);
  }
  const mid = (i: number): [number, number] => {
    const [x0, y0] = pts[i % 10];
    const [x1, y1] = pts[(i + 1) % 10];
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  };
  ctx.beginPath();
  const start = mid(9);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < 10; i++) {
    const [x, y] = pts[i];
    const [mx, my] = mid(i);
    ctx.arcTo(x, y, mx, my, i % 2 ? 1.1 : 1.2);
  }
  ctx.closePath();
}

export const SPECIES_A: readonly Species[] = [tanu, lumi, snug, kero, sage, bolt, jelly, neko, shroom, twinkle];
