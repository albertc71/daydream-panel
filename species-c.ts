// Six new Daydream residents, each tied to one of the six new places and
// carrying a distinct silhouette and signature reaction.

import { TAU, css, darken, lighten, rgb } from "./color";
import { pick } from "./rng";
import { type Species, blush, ell, eyes, lift, outline, path, smile, sparkleShape, swing } from "./figure-kit";

const peg: Species = {
  id: "peg",
  human: false,
  names: ["Peg", "Bramble", "Thistle", "Pip"],
  height: 18,
  speed: [7.5, 11.5],
  gait: "waddle",
  home: ["sky"],
  homePlace: "laundry",
  look: (r) => pick(r, [
    { spine: 0x7c4a36, face: 0xffe9ca, peg: 0xf4c45c, scarf: 0x4ca89c, iris: 0x2a1c28 },
    { spine: 0x6a4438, face: 0xfff0d8, peg: 0xe8a852, scarf: 0xe87066, iris: 0x261a26 },
    { spine: 0x8b563c, face: 0xffebd0, peg: 0x8ad0b0, scarf: 0x6a8ad8, iris: 0x301e2a },
  ]),
  shiny: () => ({ spine: 0xd8a25a, face: 0xfff8ea, peg: 0xff8ab4, scarf: 0x7ac8ff, iris: 0x3a2414 }),
  draw(ctx, c, p) {
    const tuck = p.react || p.sleep || (p.happy && !p.moving);
    const waddle = p.moving ? Math.sin(p.phase) * 0.08 : 0;
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 1.1 : 0;
    const cy = tuck ? -6.8 : -7.6 - bob + (p.sit ? 1 : 0);
    ctx.save();
    ctx.rotate(waddle);
    if (!tuck && !p.sit) {
      for (const [x, k] of [[-3.2, 0], [3.2, Math.PI]] as const) {
        const dx = swing(p, k, 1.3);
        const up = lift(p, k, 0.7);
        ell(ctx, x + dx, -1 - up, 1.8, 1);
        path(ctx, darken(c.spine, 0.2), outline(c.spine));
      }
    }
    // Spiky hedgehog mantle.
    const spikes = tuck ? 11 : 9;
    const rx = tuck ? 9.2 : 9.4;
    const ry = tuck ? 7.2 : 7.6;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = Math.PI * 0.92 + (i / (spikes * 2 - 1)) * Math.PI * 1.16;
      const rad = i % 2 === 0 ? 1.18 : 0.92;
      const px = Math.cos(a) * rx * rad;
      const py = cy + Math.sin(a) * ry * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.quadraticCurveTo(0, cy + ry * 0.92, Math.cos(Math.PI * 0.92) * rx * 1.18, cy + Math.sin(Math.PI * 0.92) * ry * 1.18);
    ctx.closePath();
    path(ctx, c.spine, outline(c.spine));

    // Tiny wooden clothespin clipped to Peg's spines.
    ctx.save();
    ctx.translate(1.8, cy - ry * 0.92);
    ctx.rotate(tuck ? 0.55 : 0.35 + Math.sin(p.t * 2.5) * 0.06);
    ctx.beginPath();
    ctx.roundRect(-1.1, -3.2, 2.2, 4.4, 0.6);
    path(ctx, c.peg, outline(c.peg));
    ctx.strokeStyle = css(darken(c.peg, 0.45));
    ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(0, 0.2);
    ctx.stroke();
    ctx.restore();

    // Cozy scarf trim at base.
    ell(ctx, 1, cy + ry * 0.55, 5.4, 1.8);
    path(ctx, c.scarf, outline(c.scarf));

    // Cream face tucked in when reacting or sleeping.
    ell(ctx, tuck ? 1.4 : 2.2, cy + (tuck ? 1.2 : 0.6), tuck ? 5.6 : 6.4, tuck ? 4.4 : 5.2);
    path(ctx, c.face, outline(c.face));
    // Round little ears.
    ell(ctx, -2.8, cy - 3.6, 1.5, 1.5);
    path(ctx, c.spine, outline(c.spine));
    ell(ctx, 6.2, cy - 3.6, 1.5, 1.5);
    path(ctx, c.spine, outline(c.spine));
    eyes(ctx, [[0.6, cy + (tuck ? 0.6 : 0)], [4.8, cy + (tuck ? 0.6 : 0)]], 1.15, 1.45, c.iris, p);
    blush(ctx, [[-1.4, cy + 2.2], [6.6, cy + 2.2]], 0.85);
    // Tiny nose & smile.
    ell(ctx, 2.8, cy + 1.1, 0.8, 0.6);
    path(ctx, darken(c.spine, 0.4));
    smile(ctx, 2.8, cy + 2.3, darken(c.spine, 0.45), p.happy && !tuck);
    ctx.restore();
  },
};

const clack: Species = {
  id: "clack",
  human: false,
  names: ["Clack", "Snap", "Coral", "Tide"],
  height: 19,
  speed: [8.5, 13],
  gait: "waddle",
  home: ["warm"],
  homePlace: "post",
  rainproof: true,
  look: (r) => pick(r, [
    { shell: 0xf06b42, belly: 0xffc69e, cap: 0x28436e, badge: 0xf7cf64, iris: 0x241824 },
    { shell: 0xe65848, belly: 0xffd0ac, cap: 0x2a4e7c, badge: 0xffe07a, iris: 0x221622 },
    { shell: 0xf4844e, belly: 0xffe0bc, cap: 0x344a6e, badge: 0xf7d26a, iris: 0x281a24 },
  ]),
  shiny: () => ({ shell: 0x6ac8e8, belly: 0xe6f8ff, cap: 0xd85868, badge: 0xffe67a, iris: 0x162a3e }),
  draw(ctx, c, p) {
    const salute = p.react || (p.happy && !p.moving);
    const scurry = p.moving ? Math.sin(p.phase * 1.4) * 1.1 : 0;
    const cy = -6.6 + (p.sit ? 1.2 : 0) - (p.moving ? Math.abs(Math.sin(p.phase)) * 0.7 : 0);

    // Six crab legs along the sides.
    ctx.strokeStyle = css(outline(c.shell));
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const k = i * 1.1 + (side > 0 ? Math.PI : 0);
        const dx = swing(p, k, 1);
        const lx = side * (6.2 + i * 1.1);
        ctx.beginPath();
        ctx.moveTo(side * 5.2, cy + 2 + i * 0.5);
        ctx.lineTo(lx + dx, -0.6 - lift(p, k, 0.6));
        ctx.stroke();
      }
    }

    // Back claw (salutes up to cap brim on react/happy).
    ctx.save();
    ctx.translate(-7.2, cy - 1.2);
    ctx.rotate(salute ? -0.85 : -0.35 + Math.sin(p.t * 2.8) * 0.1);
    ctx.beginPath();
    ctx.arc(0, -3.2, 2.8, 0.35, TAU - 0.55);
    ctx.lineTo(0, -3.2);
    ctx.closePath();
    path(ctx, c.shell, outline(c.shell));
    ctx.restore();

    // Front claw holding a tiny heart-sealed letter (or saluting).
    ctx.save();
    ctx.translate(7.4, cy - 1.2);
    ctx.rotate(salute ? -0.7 : 0.25 + scurry * 0.08);
    ctx.beginPath();
    ctx.arc(0, -3.2, 2.8, 0.55, TAU - 0.35);
    ctx.lineTo(0, -3.2);
    ctx.closePath();
    path(ctx, c.shell, outline(c.shell));
    if (!salute) {
      ctx.save();
      ctx.translate(1.2, -1.2);
      ctx.rotate(-0.2);
      ctx.beginPath();
      ctx.roundRect(-2.6, -1.7, 5.2, 3.4, 0.5);
      path(ctx, rgb(0xfff4d6), rgb(0x885242));
      ctx.beginPath();
      ctx.moveTo(-2.4, -1.5);
      ctx.lineTo(0, 0.3);
      ctx.lineTo(2.4, -1.5);
      ctx.strokeStyle = css(rgb(0xb2664e));
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ell(ctx, 0, 0.3, 0.7, 0.7);
      path(ctx, rgb(0xdf4c48));
      ctx.restore();
    }
    ctx.restore();

    // Round orange-red shell body.
    ell(ctx, 0, cy, 8, 5.6);
    path(ctx, c.shell, outline(c.shell));
    ell(ctx, 0, cy + 1.6, 5.2, 3);
    path(ctx, c.belly, undefined, 0.85);

    // Navy postman cap with gold badge.
    ctx.save();
    ctx.translate(0.5, cy - 5.2);
    ctx.rotate(salute ? -0.06 : 0);
    ell(ctx, 0, 0, 5.2, 2.6);
    path(ctx, c.cap, outline(c.cap));
    ctx.beginPath();
    ctx.moveTo(-4.8, 0.8);
    ctx.quadraticCurveTo(1.5, 2.8, 6.4, 1);
    ctx.quadraticCurveTo(1.2, 0.2, -4.8, 0.8);
    ctx.closePath();
    path(ctx, darken(c.cap, 0.2), outline(c.cap));
    ell(ctx, 1.4, -0.5, 1.1, 0.9);
    path(ctx, c.badge);
    ctx.restore();

    eyes(ctx, [[-1.6, cy - 0.6], [3.6, cy - 0.6]], 1.15, 1.5, c.iris, p);
    blush(ctx, [[-4.2, cy + 1.4], [5.8, cy + 1.4]], 0.85);
    smile(ctx, 1, cy + 1.6, darken(c.shell, 0.55), p.happy || p.held);
  },
};

const basil: Species = {
  id: "basil",
  human: false,
  names: ["Basil", "Fern", "Moss", "Clover"],
  height: 20,
  speed: [6.5, 10],
  gait: "walk",
  home: ["wet"],
  homePlace: "glass",
  rainproof: true,
  look: (r) => pick(r, [
    { fur: 0xb67d4c, snout: 0xe6b888, ear: 0x7c4f2c, leaf: 0x4ca85a, iris: 0x261a16 },
    { fur: 0xc28a58, snout: 0xefc698, ear: 0x865632, leaf: 0x5cb866, iris: 0x2a1c18 },
    { fur: 0xa47044, snout: 0xdca97a, ear: 0x6e4426, leaf: 0x66be60, iris: 0x241814 },
  ]),
  shiny: () => ({ fur: 0xe8c47a, snout: 0xfff0c8, ear: 0xb8863c, leaf: 0xff8ab0, iris: 0x3a2410 }),
  draw(ctx, c, p) {
    const balance = p.react || (p.happy && !p.moving);
    const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.8 : 0;
    const cy = -7.6 - bob + (p.sit ? 1.4 : 0);

    // Sturdy little capybara feet.
    if (!p.sit) {
      for (const [x, k] of [[-4.4, 0], [-1.6, Math.PI], [2.4, 0], [5, Math.PI]] as const) {
        const dx = swing(p, k, 1.1);
        ctx.beginPath();
        ctx.roundRect(x + dx - 1, -3.4, 2.1, 3.4, 0.9);
        path(ctx, c.ear, outline(c.ear));
      }
    }

    // Plump rounded capybara body.
    ctx.beginPath();
    ctx.roundRect(-8.2, cy - 5.8, 16.8, 11.4, 5.2);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 2.2, cy + 1.2, 5.8, 3.6);
    path(ctx, c.snout, undefined, 0.72);

    // Small rounded ears.
    ell(ctx, -4.6, cy - 5.4, 2, 1.8, -0.2);
    path(ctx, c.ear, outline(c.ear));
    ell(ctx, 4.4, cy - 5.6, 2, 1.8, 0.2);
    path(ctx, c.ear, outline(c.ear));

    // Balancing green sprout on top of Basil's head.
    const sway = balance ? Math.sin(p.t * 9) * 1.4 : Math.sin(p.t * 2.4) * 0.5;
    ctx.strokeStyle = css(darken(c.leaf, 0.35));
    ctx.lineWidth = 0.85;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0.4, cy - 5.8);
    ctx.quadraticCurveTo(0.4 + sway * 0.6, cy - 8.4, 0.4 + sway, cy - 10.2);
    ctx.stroke();
    ell(ctx, -1.6 + sway, cy - 10.4, 2.6, 1.3, -0.45);
    path(ctx, c.leaf, outline(c.leaf));
    ell(ctx, 2.5 + sway, cy - 10.6, 2.6, 1.3, 0.4);
    path(ctx, lighten(c.leaf, 0.12), outline(c.leaf));
    if (balance) {
      sparkleShape(ctx, 0.6 + sway, cy - 13, 1.7);
      path(ctx, rgb(0xfff0a0));
    }

    eyes(ctx, [[0.8, cy - 1.2], [5.4, cy - 1.2]], 1.15, 1.4, c.iris, p);
    blush(ctx, [[-1.6, cy + 1], [7.2, cy + 1]], 0.85);
    ell(ctx, 3.2, cy + 0.1, 1, 0.65);
    path(ctx, darken(c.ear, 0.3));
    smile(ctx, 3.2, cy + 1.5, darken(c.ear, 0.45), p.happy && !balance);
  },
};

const nib: Species = {
  id: "nib",
  human: false,
  names: ["Nib", "Folio", "Quill", "Ermine"],
  height: 22,
  speed: [10, 14.5],
  gait: "hop",
  home: ["cold"],
  homePlace: "books",
  look: (r) => pick(r, [
    { fur: 0xf8f5ee, tip: 0x3b3446, scarf: 0xc84b4b, rim: 0x563840, iris: 0x261d2e },
    { fur: 0xf2ece0, tip: 0x463a4c, scarf: 0x3e788a, rim: 0x4c343c, iris: 0x282032 },
    { fur: 0xfff8f0, tip: 0x363040, scarf: 0xd87c3a, rim: 0x583c38, iris: 0x241c2c },
  ]),
  shiny: () => ({ fur: 0xfff0d4, tip: 0x8a5ad8, scarf: 0x56b898, rim: 0xd89a2a, iris: 0x2a1a4a }),
  draw(ctx, c, p) {
    const adjust = p.react || (p.happy && !p.moving);
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) * 2.2 : 0;
    const cy = -8 - hop + (p.sit ? 1.5 : 0);

    // Long fluffy stoat tail with dark tip.
    const wag = Math.sin(p.t * 3.4) * 0.18;
    ctx.save();
    ctx.translate(-5.4, cy + 4);
    ctx.rotate(-0.4 + wag);
    ell(ctx, -3.8, 0, 5.2, 2.1);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, -7.8, 0, 2.2, 1.8);
    path(ctx, c.tip, outline(c.tip));
    ctx.restore();

    // Feet.
    if (!p.sit) {
      for (const [x, k] of [[-2.4, 0], [2.8, Math.PI]] as const) {
        ell(ctx, x + swing(p, k, 1.3), -1.1 - lift(p, k, 0.8), 1.9, 1.1);
        path(ctx, darken(c.fur, 0.1), outline(c.fur));
      }
    }

    // Slender cozy body & red scarf.
    ell(ctx, 0.4, cy + 2.2, 5.6, 5.4);
    path(ctx, c.fur, outline(c.fur));
    ctx.beginPath();
    ctx.roundRect(-4.4, cy - 2.6, 9.6, 2.4, 1.1);
    path(ctx, c.scarf, outline(c.scarf));
    ctx.beginPath();
    ctx.roundRect(-4.2, cy - 1.2, 2.2, 3.8, 0.9);
    path(ctx, c.scarf, outline(c.scarf));

    // Round stoat head & ears.
    ell(ctx, -3.4, cy - 9.4, 2.1, 2.4, -0.2);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 4.4, cy - 9.4, 2.1, 2.4, 0.2);
    path(ctx, c.fur, outline(c.fur));
    ell(ctx, 0.6, cy - 5.8, 6.2, 5.2);
    path(ctx, c.fur, outline(c.fur));

    eyes(ctx, [[-1.1, cy - 5.8], [3.5, cy - 5.8]], 1.05, 1.35, c.iris, p);

    // Round spectacles + signature paw nudge & lens gleam on react/happy.
    const gShift = adjust ? -0.6 : 0;
    ctx.strokeStyle = css(c.rim);
    ctx.lineWidth = 0.75;
    for (const gx of [-1.1, 3.5]) {
      ctx.beginPath();
      ctx.arc(gx, cy - 5.8 + gShift, 2.1, 0, TAU);
      ctx.stroke();
      if (adjust) {
        ctx.fillStyle = css([255, 255, 255], 0.65);
        ctx.beginPath();
        ctx.arc(gx - 0.7, cy - 6.5 + gShift, 0.65, 0, TAU);
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.moveTo(1, cy - 5.8 + gShift);
    ctx.lineTo(1.4, cy - 5.8 + gShift);
    ctx.stroke();

    // Paw lifting to adjust glasses or holding a tiny book.
    if (adjust) {
      ell(ctx, 5.4, cy - 4.4, 1.5, 1.2, -0.4);
      path(ctx, c.fur, outline(c.fur));
    } else {
      ctx.beginPath();
      ctx.roundRect(2.2, cy + 0.6, 4.4, 3.2, 0.6);
      path(ctx, rgb(0xfff0c8), rgb(0x7c483c));
      ctx.strokeStyle = css(rgb(0xba8b69));
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.moveTo(4.4, cy + 0.8);
      ctx.lineTo(4.4, cy + 3.6);
      ctx.stroke();
    }

    blush(ctx, [[-3.4, cy - 3.9], [5.4, cy - 3.9]], 0.75);
    smile(ctx, 1.3, cy - 3.7, darken(c.tip, 0.2), p.happy && !adjust);
  },
};

const pippin: Species = {
  id: "pippin",
  human: false,
  names: ["Pippin", "Bosc", "Comice", "Orchard"],
  height: 20,
  speed: [9, 13.5],
  gait: "hop",
  home: ["temperate"],
  homePlace: "pear",
  look: (r) => pick(r, [
    { body: 0xc2d452, belly: 0xf4f4b8, leaf: 0x449654, beak: 0xee8a38, iris: 0x261e22 },
    { body: 0xd4cc56, belly: 0xfff8c8, leaf: 0x4da258, beak: 0xf07a34, iris: 0x2a201c },
    { body: 0xaed05c, belly: 0xedf6c2, leaf: 0x3b8a50, beak: 0xea823c, iris: 0x222022 },
  ]),
  shiny: () => ({ body: 0xffd264, belly: 0xfff8dc, leaf: 0x62c48c, beak: 0xff6e5a, iris: 0x3a2014 }),
  draw(ctx, c, p) {
    const fan = p.react || (p.happy && !p.moving);
    const hop = p.moving ? Math.abs(Math.sin(p.phase)) * 2.5 : 0;
    const cy = -6.8 - hop + (p.sit ? 1.2 : 0);

    // Little twig feet.
    if (!p.sit) {
      ctx.strokeStyle = css(darken(c.beak, 0.35));
      ctx.lineWidth = 1;
      ctx.lineCap = "round";
      for (const [x, k] of [[-2.2, 0], [2.2, Math.PI]] as const) {
        const dx = swing(p, k, 1.2);
        ctx.beginPath();
        ctx.moveTo(x, cy + 4.8);
        ctx.lineTo(x + dx, -0.6 - lift(p, k, 0.7));
        ctx.lineTo(x + dx + 1.4, -0.4 - lift(p, k, 0.7));
        ctx.stroke();
      }
    }

    // Pear-shaped bird silhouette.
    ctx.beginPath();
    ctx.moveTo(0, cy - 8.2);
    ctx.bezierCurveTo(-4.8, cy - 8.2, -5.2, cy - 2.6, -7.2, cy + 1);
    ctx.bezierCurveTo(-8.4, cy + 6.4, 8.4, cy + 6.4, 7.2, cy + 1);
    ctx.bezierCurveTo(5.2, cy - 2.6, 4.8, cy - 8.2, 0, cy - 8.2);
    ctx.closePath();
    path(ctx, c.body, outline(c.body));
    ell(ctx, 1.4, cy + 1.8, 4.8, 3.4);
    path(ctx, c.belly, undefined, 0.85);

    // Leaf crest on top (fans gently on react/happy).
    const flap = fan ? Math.sin(p.t * 11) * 0.42 : Math.sin(p.t * 2.8) * 0.08;
    ctx.save();
    ctx.translate(0, cy - 8.2);
    ctx.rotate(-0.35 - flap);
    ell(ctx, -2.2, -1.6, 2.8, 1.2, -0.4);
    path(ctx, c.leaf, outline(c.leaf));
    ctx.restore();
    ctx.save();
    ctx.translate(0, cy - 8.2);
    ctx.rotate(0.35 + flap);
    ell(ctx, 2.2, -1.6, 2.8, 1.2, 0.4);
    path(ctx, lighten(c.leaf, 0.1), outline(c.leaf));
    ctx.restore();

    // Wing (also fans out when reacting).
    ctx.save();
    ctx.translate(-3.4, cy + 0.2);
    ctx.rotate(fan ? -0.55 - Math.abs(Math.sin(p.t * 10)) * 0.35 : -0.15);
    ell(ctx, -2, 1.4, 3.2, 1.7, -0.35);
    path(ctx, c.leaf, outline(c.leaf));
    ctx.restore();

    eyes(ctx, [[-1.1, cy - 2.4], [3.5, cy - 2.4]], 1.1, 1.45, c.iris, p);
    blush(ctx, [[-3.4, cy - 0.5], [5.4, cy - 0.5]], 0.8);
    // Orange diamond beak.
    ctx.beginPath();
    ctx.moveTo(1.2, cy - 1.6);
    ctx.lineTo(2.9, cy - 0.4);
    ctx.lineTo(1.2, cy + 0.8);
    ctx.lineTo(-0.4, cy - 0.4);
    ctx.closePath();
    path(ctx, c.beak, outline(c.beak));
  },
};

const skim: Species = {
  id: "skim",
  human: false,
  names: ["Skim", "Vela", "Manta", "Loom"],
  height: 18,
  speed: [10, 15],
  gait: "float",
  home: ["temperate"],
  homePlace: "ferry",
  rainproof: true,
  look: (r) => pick(r, [
    { body: 0x6ec2f2, belly: 0xdff6ff, star: 0xffe87a, iris: 0x1a2844 },
    { body: 0x7cb0f4, belly: 0xe6f0ff, star: 0xfff092, iris: 0x1c2448 },
    { body: 0x5cc8dc, belly: 0xe0fcff, star: 0xffe478, iris: 0x162c3c },
  ]),
  shiny: () => ({ body: 0xb692f8, belly: 0xf4ecff, star: 0xfff5a8, iris: 0x2a1a4e }),
  draw(ctx, c, p) {
    const curl = p.react || (p.happy && !p.moving);
    const hover = Math.sin(p.t * 2.8) * 1.8;
    const wing = Math.sin(p.t * 4.2 + (p.moving ? p.phase * 0.5 : 0)) * 1.6;
    const cy = -9.6 + hover + (p.sit ? 2.2 : 0);

    // Long trailing tail (curls into a spiral with star sparkle on react/happy).
    ctx.strokeStyle = css(c.body);
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (curl) {
      ctx.moveTo(-5.5, cy + 1.4);
      ctx.bezierCurveTo(-11, cy + 2.8, -13.5, cy - 2.6, -9.8, cy - 3.6);
      ctx.bezierCurveTo(-7.2, cy - 4.2, -7.2, cy - 0.8, -9.4, cy - 1.2);
    } else {
      ctx.moveTo(-5.5, cy + 1.4);
      ctx.quadraticCurveTo(-10.5, cy + 3.2 - wing * 0.4, -14.2, cy + 0.8 + wing * 0.5);
    }
    ctx.stroke();
    sparkleShape(ctx, curl ? -9.4 : -14.4, curl ? cy - 1.4 : cy + 0.8 + wing * 0.5, curl ? 2.3 : 1.7);
    path(ctx, c.star);

    // Gliding sky-ray wings & body.
    ctx.beginPath();
    ctx.moveTo(8.8, cy - 0.6);
    ctx.quadraticCurveTo(3.4, cy - 6.8, -2.4, cy - 4.4);
    ctx.quadraticCurveTo(-9.2, cy - 4.8 + wing, -10.8, cy - 0.8 + wing);
    ctx.quadraticCurveTo(-5.4, cy + 4.4, 2.2, cy + 4.6);
    ctx.quadraticCurveTo(7.4, cy + 3.8, 8.8, cy - 0.6);
    ctx.closePath();
    path(ctx, c.body, outline(c.body));
    ell(ctx, 1.4, cy + 1, 5.2, 2.8);
    path(ctx, c.belly, undefined, 0.88);

    // Two tiny star flecks on Skim's back.
    sparkleShape(ctx, -2.8, cy - 2.6, 1.5);
    path(ctx, c.star);
    sparkleShape(ctx, 2.6, cy - 3.4, 1.2);
    path(ctx, c.star);

    eyes(ctx, [[-0.2, cy - 0.4], [4.2, cy - 0.4]], 1.1, 1.4, c.iris, p);
    blush(ctx, [[-2.2, cy + 1.4], [6.1, cy + 1.4]], 0.8);
    smile(ctx, 2, cy + 1.5, darken(c.body, 0.6), p.happy || p.held);
  },
};

export const SPECIES_C: readonly Species[] = [peg, clack, basil, nib, pippin, skim];
