// The first ten Daydream characters. Their brushes live in figure-kit.ts.

import { TAU, css, darken, lighten, rgb } from "./color";
import { pick } from "./rng";
import { type Species, HAIR, IRIS, LINE, SKIN, armOf, arms, blush, ell, eyes, face, legsOf, lift, outline, path, smile, swing } from "./figure-kit";

// --- the creatures ---------------------------------------------------------------

const mochi: Species = {
  id: "mochi",
  human: false,
  names: ["Mochi", "Dango", "Tofu", "Puddin"],
  height: 19,
  speed: [7, 11],
  gait: "bounce",
  look: (r) => pick(r, [
    { body: 0xfbf6f0, leaf: 0x7cc46a, iris: 0x3a2a2a },
    { body: 0xffd6e2, leaf: 0x7cc46a, iris: 0x4a2a3a },
    { body: 0xcff2e0, leaf: 0xf28aa8, iris: 0x2a3a3a },
    { body: 0xe6dcff, leaf: 0xffc85a, iris: 0x3a2a5a },
    { body: 0xffe4c4, leaf: 0x7cc46a, iris: 0x4a3020 },
  ]),
  shiny: () => ({ body: 0xffe27a, leaf: 0xff9ad0, iris: 0x6a3a10 }),
  draw(ctx, c, p) {
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) : 0;
    const squash = p.moving ? (1 - hop) * 0.14 : 0.03 * Math.sin(p.t * 2.4);
    const rx = 10 * (1 + squash);
    const ry = 8.4 * (1 - squash);
    const cy = -ry - hop * 3.2 + (p.sit ? 0.8 : 0);
    ell(ctx, -4, -0.9, 2.4, 1.3);
    path(ctx, darken(c.body, 0.12), outline(c.body));
    ell(ctx, 4, -0.9, 2.4, 1.3);
    path(ctx, darken(c.body, 0.12), outline(c.body));
    ell(ctx, 0, cy, rx, ry);
    path(ctx, c.body, outline(c.body));
    ell(ctx, -3.6, cy - ry * 0.45, rx * 0.32, ry * 0.2, -0.4);
    path(ctx, [255, 255, 255], undefined, 0.6);
    // A little sprout on top that sways.
    const sway = Math.sin(p.t * 3) * 0.8;
    ctx.strokeStyle = css(darken(c.leaf, 0.3));
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, cy - ry + 0.4);
    ctx.quadraticCurveTo(0.5 + sway, cy - ry - 2.5, 2 + sway, cy - ry - 3.6);
    ctx.stroke();
    ell(ctx, 3 + sway, cy - ry - 3.8, 2, 1.1, -0.5);
    path(ctx, c.leaf, outline(c.leaf));
    eyes(ctx, [[1.6, cy - 0.6], [6, cy - 0.7]], 1.3, 1.8, c.iris, p);
    blush(ctx, [[-0.6, cy + 2.2], [8, cy + 2]]);
    smile(ctx, 3.8, cy + 2, darken(c.body, 0.6), p.happy || p.held);
  },
};

const kit: Species = {
  id: "kit",
  human: false,
  names: ["Kit", "Ember", "Kitsu", "Rusty"],
  height: 23,
  speed: [11, 16],
  gait: "walk",
  look: (r) => pick(r, [
    { body: 0xf39a4a, belly: 0xfff4e6, sock: 0x5a3a2a, iris: 0x3a2010 },
    { body: 0xf2f4ff, belly: 0xffffff, sock: 0x8aa0d0, iris: 0x2a4a8a },
    { body: 0x9a7ad8, belly: 0xf4ecff, sock: 0x4a3a7a, iris: 0x3a1a5a },
    { body: 0xe8c070, belly: 0xfff8e6, sock: 0x7a5a30, iris: 0x4a2a10 },
  ]),
  shiny: () => ({ body: 0x7ad8f0, belly: 0xffffff, sock: 0x2a6a9a, iris: 0x103a5a }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.8 : 0;
    const legs = p.sit ? [] : [-4.6, -2.6, 2.6, 4.6];
    legs.forEach((x, i) => {
      const dx = swing(p, i % 2 ? Math.PI : 0, 1.3);
      ctx.beginPath();
      ctx.roundRect(x + dx - 0.8, -4.8, 1.7, 4.8, 0.8);
      path(ctx, c.sock, outline(c.sock));
    });
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 2.2 : 0));
    const tail = -0.75 + Math.sin(p.t * 3.2) * 0.18;
    ell(ctx, -9.6, -11, 6.4, 3.5, tail);
    path(ctx, c.body, outline(c.body));
    ell(ctx, -13.6, -14.6, 2.6, 2, tail);
    path(ctx, c.belly, outline(c.belly));
    ell(ctx, 0, -7.6, 7.4, 4.6);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 1.6, -5.8, 4.4, 2.1);
    path(ctx, c.belly);
    for (const ear of [[2, -17.4, 3, -23, 6, -18.4], [6.4, -18.8, 9.6, -22.8, 10.2, -16.6]]) {
      ctx.beginPath();
      ctx.moveTo(ear[0], ear[1]);
      ctx.lineTo(ear[2], ear[3]);
      ctx.lineTo(ear[4], ear[5]);
      ctx.closePath();
      path(ctx, c.body, outline(c.body));
    }
    ctx.beginPath();
    ctx.moveTo(3.2, -18.2);
    ctx.lineTo(3.6, -21.2);
    ctx.lineTo(5.2, -18.6);
    ctx.closePath();
    path(ctx, c.sock);
    ell(ctx, 5.6, -13.6, 6, 5.6);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 9.6, -11.6, 2.8, 2);
    path(ctx, c.belly, outline(c.belly));
    ell(ctx, 12, -12.2, 0.8, 0.7);
    path(ctx, c.sock);
    eyes(ctx, [[5.2, -14.2], [8.8, -14.4]], 1.1, 1.6, c.iris, p);
    blush(ctx, [[4, -11.6]], 0.8);
    ctx.restore();
  },
};

const sprout: Species = {
  id: "sprout",
  human: false,
  names: ["Sprout", "Mossy", "Bud", "Clover"],
  height: 23,
  speed: [8, 12],
  gait: "walk",
  look: (r) => pick(r, [
    { body: 0x7cd0a0, belly: 0xe8fff0, leaf: 0x4caa4a, iris: 0x1a3a2a, flower: 0 },
    { body: 0x9ad870, belly: 0xf4ffe0, leaf: 0x3a9a5a, iris: 0x2a3a1a, flower: 0 },
    { body: 0x8ac8e8, belly: 0xeef8ff, leaf: 0x4caa6a, iris: 0x1a2a4a, flower: 0xff9ac0 },
    { body: 0xc8e090, belly: 0xffffe8, leaf: 0x5aa04a, iris: 0x3a3a1a, flower: 0xffe066 },
  ]),
  shiny: () => ({ body: 0xf0a8d8, belly: 0xfff0fa, leaf: 0xf2c84a, iris: 0x4a1a3a, flower: 0xffffff }),
  draw(ctx, c, p) {
    if (!p.sit) {
      for (const [x, k] of [[-3, 0], [3, Math.PI]] as const) {
        ell(ctx, x, -1.3 - lift(p, k, 1.6), 2.2, 1.6);
        path(ctx, darken(c.body, 0.15), outline(c.body));
      }
    }
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.9 : 0;
    const cy = -9 - bob + (p.sit ? 1.4 : 0);
    ell(ctx, 0, cy, 8, 7.8);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 1.2, cy + 2.6, 5, 3.6);
    path(ctx, c.belly);
    const sway = Math.sin(p.t * 2.6) * 0.15;
    ctx.strokeStyle = css(darken(c.leaf, 0.25));
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, cy - 7.6);
    ctx.lineTo(0.4, cy - 11);
    ctx.stroke();
    if (c.flower[0] + c.flower[1] + c.flower[2] > 0) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + p.t * 0.4;
        ell(ctx, 0.4 + Math.cos(a) * 2, cy - 12 + Math.sin(a) * 2, 1.5, 1.5);
        path(ctx, c.flower, outline(c.flower));
      }
      ell(ctx, 0.4, cy - 12, 1.1, 1.1);
      path(ctx, rgb(0xffd23a));
    } else {
      ell(ctx, -2.6, cy - 12, 3.4, 1.6, 0.5 + sway);
      path(ctx, c.leaf, outline(c.leaf));
      ell(ctx, 3.4, cy - 12.4, 3.4, 1.6, -0.5 - sway);
      path(ctx, c.leaf, outline(c.leaf));
    }
    eyes(ctx, [[2, cy - 1], [6, cy - 1]], 1.2, 1.7, c.iris, p);
    blush(ctx, [[0.4, cy + 1.6], [7.4, cy + 1.4]]);
    smile(ctx, 4, cy + 1.6, darken(c.body, 0.6), p.happy);
  },
};

const puff: Species = {
  id: "puff",
  human: false,
  names: ["Puff", "Wooly", "Cumulo", "Fluff"],
  height: 21,
  speed: [7, 10],
  gait: "walk",
  look: (r) => pick(r, [
    { wool: 0xfbfbf6, face: 0xffe6d0, leg: 0x4a3a3a, iris: 0x2a1a1a },
    { wool: 0xffd8e8, face: 0xfff0e6, leg: 0x6a4a5a, iris: 0x3a1a2a },
    { wool: 0x5a5a6a, face: 0xffe6d0, leg: 0x2a2a3a, iris: 0x1a1a2a },
    { wool: 0xe0ecff, face: 0xfff4ea, leg: 0x4a5a7a, iris: 0x1a2a4a },
  ]),
  shiny: () => ({ wool: 0xffe9a0, face: 0xfff6e6, leg: 0x8a6a2a, iris: 0x4a3010 }),
  draw(ctx, c, p) {
    if (!p.sit) {
      [-5, -2, 2.4, 5.2].forEach((x, i) => {
        const dx = swing(p, i % 2 ? Math.PI : 0, 1.1);
        ctx.beginPath();
        ctx.roundRect(x + dx - 0.7, -5.2, 1.4, 5.2, 0.7);
        path(ctx, c.leg);
      });
    }
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.8 : 0;
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 2.6 : 0));
    const puffs: [number, number, number][] = [[-6, -9, 4.2], [-2, -11.6, 4.6], [2.6, -11, 4.5], [5.4, -8.6, 3.8], [-3, -7, 4.5], [2, -7, 4.5], [-6.8, -6.2, 3.4]];
    for (const [x, y, rr] of puffs) {
      ell(ctx, x, y, rr + LINE / 2, rr + LINE / 2);
      path(ctx, outline(c.wool));
    }
    for (const [x, y, rr] of puffs) {
      ell(ctx, x, y, rr, rr);
      path(ctx, c.wool);
    }
    ell(ctx, -2.6, -13, 2, 1.2);
    path(ctx, lighten(c.wool, 0.5), undefined, 0.7);
    ell(ctx, 5.6, -12.6, 2.4, 1.1, -0.5);
    path(ctx, c.face, outline(c.face));
    ell(ctx, 7.6, -10, 3.6, 4.3);
    path(ctx, c.face, outline(c.face));
    ell(ctx, 7, -14.2, 2.4, 2.1);
    path(ctx, c.wool, outline(c.wool));
    eyes(ctx, [[7.4, -10.6], [9.6, -10.7]], 0.9, 1.3, c.iris, p);
    blush(ctx, [[8.6, -8.3]], 0.75);
    ctx.restore();
  },
};

const bun: Species = {
  id: "bun",
  human: false,
  names: ["Bun", "Hop", "Usagi", "Mugi"],
  height: 24,
  speed: [10, 14],
  gait: "hop",
  look: (r) => pick(r, [
    { body: 0xffffff, inner: 0xffb8c8, iris: 0xc83a4a },
    { body: 0xc8a07a, inner: 0xffc8b8, iris: 0x3a2010 },
    { body: 0x4a4a58, inner: 0xff9ab0, iris: 0xffc84a },
    { body: 0xcfe6ff, inner: 0xffc8e0, iris: 0x2a3a8a },
  ]),
  shiny: () => ({ body: 0xffd0f0, inner: 0xfff2a0, iris: 0x8a2a8a }),
  draw(ctx, c, p) {
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) * 3.6 : 0;
    const flop = p.moving ? Math.sin(p.phase * 2) * 0.12 : Math.sin(p.t * 1.6) * 0.05;
    ell(ctx, -2, -1.2, 3, 1.5);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 3.6, -1.2, 2.4, 1.3);
    path(ctx, c.body, outline(c.body));
    ctx.save();
    ctx.translate(0, -hop + (p.sit ? 1 : 0));
    ell(ctx, -6.6, -7.2, 2.2, 2.2);
    path(ctx, lighten(c.body, 0.6), outline(c.body));
    ell(ctx, -0.5, -6.6, 6.5, 5.6);
    path(ctx, c.body, outline(c.body));
    for (const [x, rot] of [[2.6, -0.16 + flop], [5.8, 0.2 + flop]] as const) {
      ell(ctx, x, -19.6, 1.7, 5, rot);
      path(ctx, c.body, outline(c.body));
      ell(ctx, x, -19.4, 0.8, 3.6, rot);
      path(ctx, c.inner);
    }
    ell(ctx, 4, -12.2, 5.3, 5);
    path(ctx, c.body, outline(c.body));
    eyes(ctx, [[3.8, -12.6], [7.2, -12.7]], 1, 1.5, c.iris, p);
    ell(ctx, 9.1, -11.2, 0.7, 0.55);
    path(ctx, c.inner);
    blush(ctx, [[3, -10.3], [7.8, -10.4]], 0.8);
    ctx.restore();
  },
};

const boo: Species = {
  id: "boo",
  human: false,
  names: ["Boo", "Wisp", "Fuwa", "Hikari"],
  height: 22,
  speed: [6, 9],
  gait: "float",
  look: (r) => pick(r, [
    { body: 0xf6f8ff, cheek: 0xff9ab0, iris: 0x2a2a4a },
    { body: 0xe4d8ff, cheek: 0xff9ab0, iris: 0x3a2a6a },
    { body: 0xd8fff0, cheek: 0xff9ab0, iris: 0x1a4a3a },
  ]),
  shiny: () => ({ body: 0xfff0b0, cheek: 0xff8ac0, iris: 0x6a3a1a }),
  draw(ctx, c, p) {
    const float = -3.5 - Math.sin(p.t * 2.2) * 1.4;
    ctx.save();
    ctx.translate(0, float);
    const glow = ctx.createRadialGradient(0, -10, 0, 0, -10, 16);
    glow.addColorStop(0, css(c.body, 0.35));
    glow.addColorStop(1, css(c.body, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-16, -26, 32, 32);
    ctx.beginPath();
    ctx.moveTo(-7, -3.5);
    ctx.lineTo(-7, -11);
    ctx.arc(0, -11, 7, Math.PI, 0);
    ctx.lineTo(7, -3.5);
    const wave = p.t * 5;
    for (let k = 0; k < 4; k++) {
      const x0 = 7 - k * 3.5;
      ctx.quadraticCurveTo(x0 - 1.75, -3.5 + (k % 2 ? -1.8 : 1.8) + Math.sin(wave + k) * 0.8, x0 - 3.5, -3.5);
    }
    ctx.closePath();
    path(ctx, c.body, darken(c.body, 0.35), 0.94);
    ell(ctx, -7.4, -8 + Math.sin(p.t * 3) * 0.6, 1.8, 1.2, 0.4);
    path(ctx, c.body, darken(c.body, 0.35), 0.94);
    ell(ctx, 7.6, -8.6 - Math.sin(p.t * 3) * 0.6, 1.8, 1.2, -0.4);
    path(ctx, c.body, darken(c.body, 0.35), 0.94);
    eyes(ctx, [[1.4, -11], [5, -11.1]], 1.1, 1.6, c.iris, p);
    blush(ctx, [[0, -8.6], [6.4, -8.7]], 0.8);
    ell(ctx, 3.2, -8.1, 0.7, p.happy ? 0.9 : 0.6);
    path(ctx, darken(c.iris, 0.3));
    ctx.restore();
  },
};

const pengu: Species = {
  id: "pengu",
  human: false,
  names: ["Pengu", "Pip", "Nori", "Frost"],
  height: 22,
  speed: [6, 9],
  gait: "waddle",
  look: (r) => pick(r, [
    { body: 0x2a3a5a, belly: 0xffffff, beak: 0xffa83a, scarf: 0xe8484a, iris: 0x101820 },
    { body: 0x3a4a7a, belly: 0xffffff, beak: 0xffb84a, scarf: 0x4ac0d8, iris: 0x101820 },
    { body: 0x5a5a6a, belly: 0xfff6ec, beak: 0xffa83a, scarf: 0xf2c84a, iris: 0x101820 },
  ]),
  shiny: () => ({ body: 0x6a5ad8, belly: 0xfff6ff, beak: 0xff8ac0, scarf: 0xffe066, iris: 0x1a1040 }),
  draw(ctx, c, p) {
    const sway = p.moving ? Math.sin(p.phase) * 0.14 : 0;
    ell(ctx, -2.6, -0.8, 2.6, 1.2);
    path(ctx, c.beak, outline(c.beak));
    ell(ctx, 3, -0.8, 2.6, 1.2);
    path(ctx, c.beak, outline(c.beak));
    ctx.save();
    ctx.rotate(sway);
    const flap = p.happy || p.held ? Math.sin(p.t * 18) * 0.5 : swing(p, 0, 0.2);
    ell(ctx, -6, -9, 1.8, 4.5, 0.35 + flap);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 0, -9, 6.8, 8.8);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 1.9, -8.2, 4.7, 7);
    path(ctx, c.belly);
    // A scarf whose end hangs down the back and sways.
    const flutter = Math.sin(p.t * 7) * (p.moving ? 1.2 : 0.5);
    ctx.beginPath();
    ctx.moveTo(-4.4, -10.2);
    ctx.quadraticCurveTo(-8.4, -9.6 + flutter * 0.4, -8.6 + flutter, -5.6);
    ctx.lineTo(-6.6 + flutter, -5.2);
    ctx.quadraticCurveTo(-6.2, -7.8, -4, -8.4);
    ctx.closePath();
    path(ctx, c.scarf, outline(c.scarf));
    ell(ctx, 0.4, -9.4, 6.4, 1.2);
    path(ctx, c.scarf, outline(c.scarf));
    eyes(ctx, [[2.6, -13.6], [5.8, -13.7]], 1, 1.5, c.iris, p);
    ctx.beginPath();
    ctx.moveTo(6, -12.8);
    ctx.lineTo(9.2, -12.1);
    ctx.lineTo(6, -11.4);
    ctx.closePath();
    path(ctx, c.beak, outline(c.beak));
    blush(ctx, [[1.7, -11.7], [5.1, -11.1]], 0.7);
    ctx.restore();
  },
};

const drake: Species = {
  id: "drake",
  human: false,
  names: ["Drako", "Ryu", "Tatsu", "Cinder"],
  height: 23,
  speed: [9, 13],
  gait: "walk",
  look: (r) => pick(r, [
    { body: 0x5ac0a8, belly: 0xfff0c0, wing: 0xf2a84a, horn: 0xfff4dc, iris: 0x1a3a2a },
    { body: 0xe85a4a, belly: 0xffe8b0, wing: 0xf2c84a, horn: 0xfff4dc, iris: 0x3a1010 },
    { body: 0x6a8ae8, belly: 0xe8f0ff, wing: 0xc0a0ff, horn: 0xfff4dc, iris: 0x101a4a },
  ]),
  shiny: () => ({ body: 0x2a2a3a, belly: 0xffd84a, wing: 0xff5a8a, horn: 0xffe066, iris: 0xffd84a }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.8 : 0;
    ctx.beginPath();
    ctx.moveTo(-4, -4.6 - bob);
    ctx.quadraticCurveTo(-9, -3.6, -11.6, -4.6 + Math.sin(p.t * 3) * 1.2);
    ctx.lineTo(-13.6, -6.6 + Math.sin(p.t * 3) * 1.2);
    ctx.lineTo(-13.4, -2.8 + Math.sin(p.t * 3) * 1.2);
    ctx.lineTo(-11, -3 + Math.sin(p.t * 3) * 0.8);
    ctx.quadraticCurveTo(-8, -1.8, -3.6, -2.2 - bob);
    ctx.closePath();
    path(ctx, c.body, outline(c.body));
    if (!p.sit) {
      ell(ctx, -2.6 + swing(p, 0, 1.2), -1.6, 1.9, 2);
      path(ctx, darken(c.body, 0.1), outline(c.body));
      ell(ctx, 3 + swing(p, Math.PI, 1.2), -1.6, 1.9, 2);
      path(ctx, darken(c.body, 0.1), outline(c.body));
    }
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 1.6 : 0));
    const flap = p.moving || p.happy || p.held ? Math.sin(p.t * (p.held ? 22 : 9)) : Math.sin(p.t * 1.5) * 0.3;
    ctx.beginPath();
    ctx.moveTo(-1, -10);
    ctx.lineTo(-8, -16.5 - flap * 2.6);
    ctx.quadraticCurveTo(-6.4, -12.4, -7.6, -10.4 - flap);
    ctx.quadraticCurveTo(-5, -10.6, -3.4, -8.2);
    ctx.closePath();
    path(ctx, c.wing, outline(c.wing));
    ell(ctx, 0, -7, 5.8, 5.4);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 1.8, -6, 3.4, 3.8);
    path(ctx, c.belly);
    for (const [hx, hy] of [[2.4, -18], [5.6, -18.6]]) {
      ctx.beginPath();
      ctx.moveTo(hx - 1.2, hy + 0.4);
      ctx.lineTo(hx - 0.8, hy - 3.4);
      ctx.lineTo(hx + 1.2, hy + 0.2);
      ctx.closePath();
      path(ctx, c.horn, outline(c.horn));
    }
    ell(ctx, 4.5, -13.6, 5.4, 5.1);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 8.6, -12.2, 2.7, 2.1);
    path(ctx, c.body, outline(c.body));
    ell(ctx, 10.2, -12.8, 0.45, 0.45);
    path(ctx, outline(c.body));
    eyes(ctx, [[4.6, -14.4], [7.6, -14.6]], 1.05, 1.55, c.iris, p);
    blush(ctx, [[3.6, -11.8]], 0.75);
    ctx.restore();
  },
};

// --- the people ------------------------------------------------------------------

const girl: Species = {
  id: "girl",
  human: true,
  names: ["Hana", "Yuki", "Aoi", "Mei", "Rin", "Saki"],
  height: 29,
  speed: [10, 14],
  gait: "walk",
  look: (r) => {
    const sailor = r() < 0.55;
    return {
      hair: pick(r, HAIR),
      iris: pick(r, IRIS),
      skin: pick(r, SKIN),
      top: sailor ? 0xffffff : pick(r, [0xf2a0b8, 0x9ad0f0, 0xf2d27a, 0xb8e0a0, 0xc8b0f0]),
      collar: sailor ? 0x2a3a6a : 0,
      bottom: pick(r, [0x2a3a6a, 0x5a3a4a, 0x3a3a4a, 0x7a5a9a]),
      ribbon: pick(r, [0xe8484a, 0xff8ab0, 0x4ac0d8, 0xffd23a]),
      shoe: 0x3a2a2a,
    };
  },
  shiny: () => ({ hair: 0xfff0a0, iris: 0xff5ab0, skin: 0xffeadc, top: 0xffffff, collar: 0xd8a02a, bottom: 0xd8a02a, ribbon: 0xff5ab0, shoe: 0x6a4a2a }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.7 : 0;
    const hy = -20.5 - bob;
    ell(ctx, -1.6, -15 - bob, 6.6, 9.6);
    path(ctx, c.hair, outline(c.hair));
    if (!p.sit) legsOf(ctx, p, c.skin, c.shoe, -7);
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 3 : 0));
    ctx.beginPath();
    ctx.moveTo(-4.4, -6.2);
    ctx.lineTo(4.4, -6.2);
    ctx.lineTo(3.2, -10);
    ctx.lineTo(-3.2, -10);
    ctx.closePath();
    path(ctx, c.bottom, outline(c.bottom));
    const [b0, b1, f0, f1] = arms(p, -14);
    armOf(ctx, b0, b1, c.top, c.skin);
    ctx.beginPath();
    ctx.roundRect(-3.1, -15.4, 6.2, 6, 1.6);
    path(ctx, c.top, outline(c.top));
    if (c.collar[0] + c.collar[1] + c.collar[2] > 0) {
      ctx.beginPath();
      ctx.moveTo(-3.1, -15.2);
      ctx.lineTo(3.1, -15.2);
      ctx.lineTo(1.2, -12.6);
      ctx.lineTo(-1.6, -12.8);
      ctx.closePath();
      path(ctx, c.collar);
      ctx.beginPath();
      ctx.moveTo(0.6, -13);
      ctx.lineTo(-1, -11.4);
      ctx.lineTo(2.2, -11.4);
      ctx.closePath();
      path(ctx, c.ribbon);
    }
    armOf(ctx, f0, f1, c.top, c.skin);
    ctx.restore();
    face(ctx, c, p, hy);
    // Bangs with a zigzag fringe.
    ctx.beginPath();
    ctx.moveTo(-6.4, hy + 2);
    ctx.quadraticCurveTo(-7.4, hy - 6.4, 0.8, hy - 7.8);
    ctx.quadraticCurveTo(8.4, hy - 6.6, 7.8, hy);
    const fringe: [number, number][] = [[6.5, hy - 2.2], [5.2, hy - 0.4], [4, hy - 2.6], [2.6, hy - 0.6], [1.4, hy - 2.8], [-0.4, hy - 0.8], [-1.8, hy - 3], [-3.6, hy - 1], [-4.4, hy + 3.4]];
    for (const [x, y] of fringe) ctx.lineTo(x, y);
    ctx.closePath();
    path(ctx, c.hair, outline(c.hair));
    ell(ctx, -1.2, hy - 5.2, 2.4, 0.9, -0.2);
    path(ctx, lighten(c.hair, 0.45), undefined, 0.7);
    for (const rot of [-0.6, 0.6]) {
      ell(ctx, -4.4 + rot * 2.2, hy - 6.4, 2.2, 1.3, rot);
      path(ctx, c.ribbon, outline(c.ribbon));
    }
  },
};

const boy: Species = {
  id: "boy",
  human: true,
  names: ["Ren", "Sora", "Kai", "Haru", "Riku", "Tomo"],
  height: 29,
  speed: [11, 15],
  gait: "walk",
  look: (r) => ({
    hair: pick(r, HAIR),
    iris: pick(r, IRIS),
    skin: pick(r, SKIN),
    top: pick(r, [0x3a7ae8, 0xe8604a, 0x3ab87a, 0xf2c84a, 0x5a5a6a, 0xa070e0]),
    bottom: pick(r, [0x2a2a3a, 0x3a4a6a, 0x5a4a3a]),
    phones: pick(r, [0xff5a8a, 0x4ad8e8, 0xffd23a, 0xffffff]),
    shoe: pick(r, [0xffffff, 0xe8484a, 0x2a2a2a]),
  }),
  shiny: () => ({ hair: 0x7affd8, iris: 0xffd23a, skin: 0xffeadc, top: 0xffd23a, bottom: 0x2a2a3a, phones: 0xff5ad8, shoe: 0xffffff }),
  draw(ctx, c, p) {
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.7 : 0;
    const hy = -20.5 - bob;
    if (!p.sit) legsOf(ctx, p, c.bottom, c.shoe, -7.4);
    ctx.save();
    ctx.translate(0, -bob + (p.sit ? 3 : 0));
    const [b0, b1, f0, f1] = arms(p, -14);
    armOf(ctx, b0, b1, c.top, c.skin);
    ctx.beginPath();
    ctx.roundRect(-3.3, -15.4, 6.6, 8.6, 1.8);
    path(ctx, c.top, outline(c.top));
    ctx.strokeStyle = css(darken(c.top, 0.3));
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(1.2, -15);
    ctx.lineTo(1.2, -7.2);
    ctx.stroke();
    armOf(ctx, f0, f1, c.top, c.skin);
    ctx.restore();
    face(ctx, c, p, hy);
    ctx.beginPath();
    const spikes: [number, number][] = [
      [-6.6, hy + 2.4], [-8.2, hy - 1.6], [-5.8, hy - 2.6], [-7.4, hy - 6.6], [-3, hy - 5.8], [-1.8, hy - 9.4], [1.6, hy - 6.8],
      [4.6, hy - 8.8], [5.4, hy - 5.2], [8.6, hy - 4.2], [7.8, hy], [6.4, hy - 2.2], [5.2, hy - 0.4], [3.6, hy - 2.4],
      [2, hy - 0.4], [0.6, hy - 2.4], [-1.6, hy - 0.8], [-3, hy - 2.4], [-4.6, hy + 2.6],
    ];
    spikes.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    path(ctx, c.hair, outline(c.hair));
    ell(ctx, -0.6, hy - 5.4, 2.2, 0.8, -0.3);
    path(ctx, lighten(c.hair, 0.45), undefined, 0.7);
    ctx.strokeStyle = css(c.phones);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0.6, hy + 0.4, 7.6, Math.PI * 1.05, Math.PI * 1.75);
    ctx.stroke();
    ell(ctx, -6.4, hy + 0.8, 1.9, 2.7);
    path(ctx, c.phones, outline(c.phones));
  },
};

export const BASE_SPECIES: readonly Species[] = [mochi, kit, sprout, puff, bun, boo, pengu, drake, girl, boy];
