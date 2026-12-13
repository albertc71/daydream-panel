// Nine new interactive surprises: six home-place stories with tap-for-second-ending,
// and three Fig & Crumb weather visits (wet umbrella, dry petal hat, snow chick).

import { type RGB, TAU, css, lighten, rgb } from "./color";
import { blush, ell, path, sparkleShape } from "./figure-kit";
import { type Stage, type Surprise, ease } from "./stage";
import type { Scene } from "./world";

const VISIT_DUR = 8.0;
const STORY_DUR = 8.0;

// --- Shared small drawing helpers for the new stories and visits -------------------------

function drawLetter(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.roundRect(-6.5, -4, 13, 8, 1);
  path(ctx, rgb(0xffefc5), rgb(0x703d40));
  ctx.beginPath();
  ctx.moveTo(-6.2, -3.7);
  ctx.lineTo(0, 0.9);
  ctx.lineTo(6.2, -3.7);
  ctx.strokeStyle = css(rgb(0xa35c4a));
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 2.5);
  ctx.bezierCurveTo(-3.6, -0.4, -1.6, -2.2, 0, -0.5);
  ctx.bezierCurveTo(1.6, -2.2, 3.6, -0.4, 0, 2.5);
  path(ctx, rgb(0xdf5449));
  ctx.restore();
}

function drawSock(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.moveTo(-2.5, -5);
  ctx.lineTo(2.2, -5);
  ctx.lineTo(2.2, 0.2);
  ctx.quadraticCurveTo(6.2, 0.2, 5.2, 3.4);
  ctx.quadraticCurveTo(3.6, 5.2, -1.8, 3.8);
  ctx.quadraticCurveTo(-2.8, 3.2, -2.5, 0.5);
  ctx.closePath();
  path(ctx, rgb(0xf36e67), rgb(0x80496a));
  ctx.strokeStyle = css(rgb(0xffe9af));
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-2, -3.5);
  ctx.lineTo(1.7, -3.5);
  ctx.moveTo(-2, -1.7);
  ctx.lineTo(1.7, -1.7);
  ctx.stroke();
  ctx.restore();
}

function drawSunFlower(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, open: number) {
  if (open <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * open, k * open);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
  glow.addColorStop(0, css(rgb(0xfff9b5), 0.72));
  glow.addColorStop(1, css(rgb(0xffd76e), 0));
  ctx.fillStyle = glow;
  ctx.fillRect(-12, -12, 24, 24);
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * TAU);
    ell(ctx, 0, -5.2, 2.5, 4);
    path(ctx, rgb(0xffc579), rgb(0xbe5254));
    ctx.restore();
  }
  ell(ctx, 0, 0, 3.8, 3.8);
  path(ctx, rgb(0xfff3a4), rgb(0xbe5254));
  ctx.fillStyle = css(rgb(0x4a2c30));
  ctx.beginPath();
  ctx.arc(-1.3, -0.5, 0.65, 0, TAU);
  ctx.arc(1.3, -0.5, 0.65, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(rgb(0x5b383b));
  ctx.lineWidth = 0.65;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-1, 1);
  ctx.quadraticCurveTo(0, 2.1, 1, 1);
  ctx.stroke();
  ctx.restore();
}

function drawPearProp(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, rot = 0, withFace = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.bezierCurveTo(-3.6, -6.5, -4, -2.2, -5.6, 0.8);
  ctx.bezierCurveTo(-6.6, 5.2, 6.6, 5.2, 5.6, 0.8);
  ctx.bezierCurveTo(4, -2.2, 3.6, -6.5, 0, -6.5);
  ctx.closePath();
  path(ctx, rgb(0xc9d351), rgb(0x566434));
  ctx.strokeStyle = css(rgb(0x77452d));
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -6.3);
  ctx.quadraticCurveTo(0.4, -8.5, 1.8, -9.2);
  ctx.stroke();
  ell(ctx, -2.2, -7.8, 2.4, 1.1, -0.4);
  path(ctx, rgb(0x378356));
  ell(ctx, -2.8, 1.4, 1, 2, -0.2);
  path(ctx, rgb(0xfff5ad), undefined, 0.65);
  if (withFace) {
    ctx.fillStyle = css(rgb(0x241c34));
    ctx.beginPath();
    ctx.arc(-1.6, 0.4, 0.85, 0, TAU);
    ctx.arc(1.8, 0.4, 0.85, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css([255, 255, 255]);
    ctx.beginPath();
    ctx.arc(-1.9, 0.1, 0.3, 0, TAU);
    ctx.arc(1.5, 0.1, 0.3, 0, TAU);
    ctx.fill();
    blush(ctx, [[-3.1, 1.8], [3.3, 1.8]], 0.55);
    ctx.strokeStyle = css(rgb(0x532738));
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-0.8, 2.2);
    ctx.quadraticCurveTo(0.1, 3.2, 1, 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSleepyStar(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const r = i % 2 === 0 ? 7.6 : 3.6;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  path(ctx, rgb(0xffe578), rgb(0xe0923e));
  ctx.fillStyle = css(rgb(0x241c34));
  ctx.beginPath();
  ctx.arc(-1.8, -0.4, 0.85, 0, TAU);
  ctx.arc(1.8, -0.4, 0.85, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css([255, 255, 255]);
  ctx.beginPath();
  ctx.arc(-2.1, -0.7, 0.3, 0, TAU);
  ctx.arc(1.5, -0.7, 0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(rgb(0x532738));
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-0.8, 1.3);
  ctx.quadraticCurveTo(0, 2.3, 0.8, 1.3);
  ctx.stroke();
  ctx.restore();
}

// --- Six place-local interactive stories -------------------------------------------------

const cloudSheep: Surprise = {
  id: "cloud-sheep",
  line: "Three cloud sheep drift by in freshly washed socks",
  fits: (s) => s.kind === "laundry",
  start(st) {
    let age = 0;
    let ending = false;
    let endAge = 0;
    const offsets: [number, number, number][] = [[-36, 4, 0.82], [0, -8, 1.05], [38, 0, 0.84]];

    const metrics = () => {
      const s = st.scene;
      const u = s.u;
      const p = st.prefersReducedMotion ? 0.5 : Math.min(1, age / STORY_DUR);
      const flockX = s.W + 35 * u - p * (s.W + 90 * u);
      const baseY = Math.max(26 * u, s.horizon * 0.62);
      return { s, u, flockX, baseY };
    };

    const drawSheep = (ctx: CanvasRenderingContext2D, x: number, y: number, k: number, kick: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      drawSock(ctx, -6, 6.5, 0.65, -0.2);
      drawSock(ctx, 4.5, 6.5 - kick * 4, 0.65, 0.25 + kick * 0.8);
      ell(ctx, 0, 1.2, 11.5, 6.2);
      path(ctx, rgb(0xefe1fd), rgb(0xb8a0c8));
      for (const [cx, cy, r] of [[-7, -0.8, 5], [-2.5, -4, 4.8], [3.2, -3.2, 5.2], [7, 0.2, 5.4]] as const) {
        ell(ctx, cx, cy, r, r);
        path(ctx, rgb(0xfff4e6));
      }
      ell(ctx, 9.5, 1.2, 4.6, 5);
      path(ctx, rgb(0x74566b), rgb(0x4b3446));
      ctx.strokeStyle = css(rgb(0xffeedc));
      ctx.lineWidth = 0.7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(7.4, 0.8);
      ctx.quadraticCurveTo(8.5, 2.2, 9.6, 0.8);
      ctx.moveTo(10.8, 0.8);
      ctx.quadraticCurveTo(11.9, 2.2, 13, 0.8);
      ctx.stroke();
      ctx.restore();
    };

    return {
      update(dt) {
        if (!cloudSheep.fits(st.scene)) return false;
        age += dt;
        if (ending) endAge += dt;
        return age < STORY_DUR;
      },
      draw(ctx, layer) {
        if (layer !== "sky") return;
        const { u, flockX, baseY } = metrics();
        const bob = st.prefersReducedMotion ? 0 : Math.sin(age * 2.4) * 3.5 * u;
        for (let i = 0; i < offsets.length; i++) {
          const [ox, oy, k] = offsets[i];
          const kick = ending && i === 1 ? Math.min(1, st.prefersReducedMotion ? 1 : endAge / 0.55) : 0;
          drawSheep(ctx, flockX + ox * u, baseY + oy * u + bob * (i === 1 ? 1 : -0.7), u * k, kick);
        }
        if (ending) {
          const a = st.prefersReducedMotion ? 1 : ease(Math.min(1, endAge / 0.8));
          const sx = flockX + 8 * u + a * 18 * u;
          const sy = baseY - 12 * u - Math.sin(a * Math.PI) * 26 * u - a * 10 * u;
          drawSock(ctx, sx, sy, u * 1.15, a * 4.5);
        }
      },
      tap(x, y) {
        const { u, flockX, baseY } = metrics();
        if (Math.abs(x - flockX) > 64 * u + 22 || Math.abs(y - baseY) > 28 * u + 22) return false;
        if (!ending) {
          ending = true;
          endAge = 0;
          st.storyLine("One sheep kicks a sock into the air.");
          st.burst(flockX, baseY - 10 * u, 6, { kind: "sparkle", layer: "front", speed: 14 * u, hue: 0.12 });
          st.sfx("sheep-sock", flockX);
        }
        return true;
      },
    };
  },
};

const tideBoat: Surprise = {
  id: "tide-boat",
  line: "The tide delivers a tiny love letter by paper boat",
  fits: (s) => s.kind === "post",
  start(st) {
    let age = 0;
    let ending = false;
    let endAge = 0;

    const metrics = () => {
      const s = st.scene;
      const u = s.u;
      const p = st.prefersReducedMotion ? 0.5 : Math.min(1, age / STORY_DUR);
      const boatX = s.W + 24 * u - p * (s.W + 52 * u);
      const waterY = s.horizon + (s.groundTop - s.horizon) * 0.55;
      return { s, u, boatX, waterY };
    };

    return {
      update(dt) {
        if (!tideBoat.fits(st.scene)) return false;
        age += dt;
        if (ending) endAge += dt;
        return age < STORY_DUR;
      },
      draw(ctx, layer) {
        if (layer !== "far") return;
        const { u, boatX, waterY } = metrics();
        const bob = st.prefersReducedMotion ? 0 : Math.sin(age * 3.6) * 2 * u;
        const y = waterY + bob;
        ctx.save();
        ctx.translate(boatX, y);
        ctx.scale(u, u);
        ctx.beginPath();
        ctx.moveTo(-13, 0);
        ctx.lineTo(13, 0);
        ctx.lineTo(8.5, 6.5);
        ctx.lineTo(-8.5, 6.5);
        ctx.closePath();
        path(ctx, rgb(0xfff3c6), rgb(0xb65c44));
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(0, -10);
        ctx.lineTo(6.5, 0);
        ctx.closePath();
        path(ctx, rgb(0xff9579), rgb(0xb65c44));
        ctx.restore();
        drawLetter(ctx, boatX, y - 5 * u, u * 0.72, 0.08);
        if (ending) {
          const a = st.prefersReducedMotion ? 0.65 : ease(Math.min(1, endAge / 1.4));
          const rx = boatX + a * 58 * u;
          const ry = y - 10 * u - Math.sin(a * Math.PI) * 14 * u;
          drawLetter(ctx, rx, ry, u * 0.85, -0.18 + a * 0.25);
        }
      },
      tap(x, y) {
        const { u, boatX, waterY } = metrics();
        const [lx, ly] = st.toLayer("far", x, y);
        if (Math.hypot(lx - boatX, ly - waterY) > 28 * u + 22) return false;
        if (!ending) {
          ending = true;
          endAge = 0;
          st.storyLine("The reply sails back.");
          const [bx, by] = st.fromLayer("far", boatX, waterY - 8 * u);
          st.burst(bx, by, 6, { kind: "sparkle", layer: "front", speed: 14 * u, hue: 0.96 });
          st.sfx("bottle-reply", bx);
        }
        return true;
      },
    };
  },
};

const glassBlooms: Surprise = {
  id: "glass-blooms",
  line: "Five flowers wake up to say goodnight",
  fits: (s) => s.kind === "glass",
  start(st) {
    let age = 0;
    let ending = false;
    let endAge = 0;
    const fracs = [0.18, 0.31, 0.44, 0.57, 0.7];

    const metrics = () => {
      const s = st.scene;
      const u = s.u;
      const y = s.groundTop + (s.bandTop - s.groundTop) * 0.45;
      const xs = fracs.map((f) => s.W * f);
      return { s, u, y, xs };
    };

    return {
      update(dt) {
        if (!glassBlooms.fits(st.scene)) return false;
        age += dt;
        if (ending) endAge += dt;
        return age < STORY_DUR;
      },
      draw(ctx, layer) {
        if (layer !== "ground") return;
        const { s, u, y, xs } = metrics();
        const fadeOut = age > STORY_DUR - 1.2 ? Math.max(0, (STORY_DUR - age) / 1.2) : 1;
        for (let i = 0; i < xs.length; i++) {
          const open = st.prefersReducedMotion ? 1 : ease((age - i * 0.55) / 0.7) * fadeOut;
          drawSunFlower(ctx, xs[i], y + (i % 2 ? 3 : -2) * u, u * 0.95, open);
        }
        if (ending) {
          const basil = st.walkers.find((w) => !w.guest && !w.leaving && w.sp.id === "basil");
          const bx = basil ? Math.max(18 * u, Math.min(s.W - 18 * u, basil.x + 14 * u * basil.dir)) : s.W * 0.83;
          const by = basil ? basil.y - 6 * u : y;
          const open = (st.prefersReducedMotion ? 1 : ease(Math.min(1, endAge / 0.6))) * fadeOut;
          drawSunFlower(ctx, bx, by, u * 1.15, open);
        }
      },
      tap(x, yTap) {
        const { s, u, y, xs } = metrics();
        if (x < xs[0] - 26 || x > xs[xs.length - 1] + 26 || Math.abs(yTap - y) > 24 * u + 22) return false;
        if (!ending) {
          ending = true;
          endAge = 0;
          const basil = st.walkers.find((w) => !w.guest && !w.leaving && w.sp.id === "basil");
          st.storyLine(basil ? "One last flower blooms by Basil." : "One last flower blooms beside the pots.");
          st.burst(basil ? basil.x : s.W * 0.83, y - 6 * u, 7, { kind: "sparkle", layer: "ground", speed: 12 * u, hue: 0.14 });
          st.sfx("glass-bloom", x);
        }
        return true;
      },
    };
  },
};

const bookFlock: Surprise = {
  id: "book-flock",
  line: "Three books take flight like migrating geese",
  fits: (s) => s.kind === "books",
  start(st) {
    let age = 0;
    let ending = false;
    let endAge = 0;
    const books: [number, number, number][] = [[-28, 6, 0.78], [0, -6, 0.96], [24, 10, 0.66]];

    const metrics = () => {
      const s = st.scene;
      const u = s.u;
      const p = st.prefersReducedMotion ? 0.5 : Math.min(1, age / STORY_DUR);
      const flockX = -30 * u + p * (s.W + 70 * u);
      const baseY = Math.max(24 * u, s.horizon * 0.52);
      return { s, u, flockX, baseY };
    };

    const drawOpenBook = (ctx: CanvasRenderingContext2D, x: number, y: number, k: number, flap: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(-5, -4 - flap * 4, -10.5, -2.5 - flap * 5);
      ctx.lineTo(-9.5, 3 - flap * 2);
      ctx.quadraticCurveTo(-4.5, 1.5, 0, 4.2);
      ctx.quadraticCurveTo(4.5, 1.5, 9.5, 3 - flap * 2);
      ctx.lineTo(10.5, -2.5 - flap * 5);
      ctx.quadraticCurveTo(5, -4 - flap * 4, 0, 1);
      ctx.closePath();
      path(ctx, rgb(0xfff4cf), rgb(0x7e4841));
      ctx.strokeStyle = css(rgb(0xba8b69));
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, 4.2);
      ctx.stroke();
      ctx.restore();
    };

    return {
      update(dt) {
        if (!bookFlock.fits(st.scene)) return false;
        age += dt;
        if (ending) endAge += dt;
        return age < STORY_DUR;
      },
      draw(ctx, layer) {
        const { s, u, flockX, baseY } = metrics();
        if (layer === "sky") {
          for (let i = 0; i < books.length; i++) {
            const [ox, oy, k] = books[i];
            const flap = st.prefersReducedMotion ? 0.25 : Math.sin(age * 6.5 + i * 1.1) * 0.5 + 0.3;
            drawOpenBook(ctx, flockX + ox * u, baseY + oy * u - flap * 3 * u, u * k, flap);
          }
          return;
        }
        // Draw the dropped love note on front so it stays visible in front of the mountains and bookshop.
        if (layer === "front" && ending) {
          const a = st.prefersReducedMotion ? 0.6 : Math.min(1, endAge / 2.2);
          const nx = flockX + Math.sin(a * 6) * 8 * u;
          const ny = baseY + 6 * u + a * Math.max(16 * u, s.bandTop - baseY);
          drawLetter(ctx, nx, ny, u * 0.82, Math.sin(a * 6) * 0.25);
        }
      },
      tap(x, y) {
        const { u, flockX, baseY } = metrics();
        if (Math.abs(x - flockX) > 48 * u + 22 || Math.abs(y - baseY) > 24 * u + 22) return false;
        if (!ending) {
          ending = true;
          endAge = 0;
          st.storyLine("One book drops a little love note.");
          st.burst(flockX, baseY, 6, { kind: "sparkle", layer: "front", speed: 12 * u, hue: 0.1 });
          st.sfx("book-note", flockX);
        }
        return true;
      },
    };
  },
};

const pearParade: Surprise = {
  id: "pear-parade",
  line: "Two pears roll home, and a third follows on foot",
  fits: (s) => s.kind === "pear",
  start(st) {
    let age = 0;
    let ending = false;
    let endAge = 0;

    const metrics = () => {
      const s = st.scene;
      const u = s.u;
      const p = st.prefersReducedMotion ? 0.5 : Math.min(1, age / STORY_DUR);
      const leadX = -20 * u + p * (s.W + 76 * u);
      const y = s.bandTop + (s.bandBottom - s.bandTop) * 0.65;
      return { s, u, leadX, y };
    };

    return {
      update(dt) {
        if (!pearParade.fits(st.scene)) return false;
        age += dt;
        if (ending) endAge += dt;
        return age < STORY_DUR;
      },
      draw(ctx, layer) {
        if (layer !== "ground") return;
        const { u, leadX, y } = metrics();
        const roll = st.prefersReducedMotion ? 0 : age * 4.2;
        drawPearProp(ctx, leadX, y - 4 * u, u * 0.9, roll, false);
        drawPearProp(ctx, leadX - 22 * u, y - 4 * u, u * 1.0, roll + 1.2, false);
        const step = st.prefersReducedMotion ? 0 : Math.sin(age * 9) * 2 * u;
        const wx = leadX - 44 * u;
        ctx.strokeStyle = css(rgb(0x613421));
        ctx.lineWidth = 1.1 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(wx - 2 * u, y - 2 * u);
        ctx.lineTo(wx - 2 * u + step, y + 1 * u);
        ctx.moveTo(wx + 2 * u, y - 2 * u);
        ctx.lineTo(wx + 2 * u - step, y + 1 * u);
        ctx.stroke();
        drawPearProp(ctx, wx, y - 5.5 * u - Math.abs(step) * 0.4, u * 0.92, step * 0.04, true);

        if (ending) {
          const hop = st.prefersReducedMotion ? 0 : Math.abs(Math.sin(endAge * 7)) * 6 * u;
          const fade = st.prefersReducedMotion ? 1 : Math.min(1, endAge / 0.35);
          ctx.save();
          ctx.globalAlpha = fade;
          drawPearProp(ctx, leadX - 66 * u, y - 5 * u - hop, u * 0.85, -0.15, true);
          ctx.restore();
        }
      },
      tap(x, yTap) {
        const { u, leadX, y } = metrics();
        if (x < leadX - 64 * u - 22 || x > leadX + 20 * u + 22 || Math.abs(yTap - y) > 22 * u + 22) return false;
        if (!ending) {
          ending = true;
          endAge = 0;
          st.storyLine("One more pear joins the procession.");
          st.burst(leadX - 44 * u, y - 8 * u, 6, { kind: "sparkle", layer: "ground", speed: 12 * u, hue: 0.22 });
          st.sfx("pear-join", leadX - 22 * u);
        }
        return true;
      },
    };
  },
};

const moonFerry: Surprise = {
  id: "moon-ferry",
  line: "The last ferry brings three sleepy stars home",
  fits: (s) => s.kind === "ferry",
  start(st) {
    let age = 0;
    let ending = false;
    let endAge = 0;

    const metrics = () => {
      const s = st.scene;
      const u = s.u;
      const p = st.prefersReducedMotion ? 0.5 : Math.min(1, age / STORY_DUR);
      const boatX = s.W + 30 * u - p * (s.W + 68 * u);
      const waterY = s.horizon + (s.groundTop - s.horizon) * 0.6;
      return { s, u, boatX, waterY };
    };

    return {
      update(dt) {
        if (!moonFerry.fits(st.scene)) return false;
        age += dt;
        if (ending) endAge += dt;
        return age < STORY_DUR;
      },
      draw(ctx, layer) {
        const { s, u, boatX, waterY } = metrics();
        const bob = st.prefersReducedMotion ? 0 : Math.sin(age * 2.6) * 2.2 * u;
        const y = waterY + bob;
        if (layer === "far") {
          ctx.save();
          ctx.translate(boatX, y);
          ctx.scale(u, u);
          ctx.beginPath();
          ctx.moveTo(-24, -6);
          ctx.quadraticCurveTo(-5, 5, 24, -7);
          ctx.quadraticCurveTo(18, 6, 0, 6.5);
          ctx.quadraticCurveTo(-18, 6, -24, -6);
          ctx.closePath();
          path(ctx, rgb(0xffdc79), rgb(0xc88665));
          ctx.restore();
          drawSleepyStar(ctx, boatX - 10 * u, y - 8 * u, u * 0.82, -0.2);
          drawSleepyStar(ctx, boatX, y - 11 * u, u * 1.0, 0);
          if (!ending) {
            drawSleepyStar(ctx, boatX + 10 * u, y - 7 * u, u * 0.68, 0.2);
          }
          return;
        }
        // Draw the ashore-hopping star on front so it clears the opaque near pier.
        if (layer === "front" && ending) {
          const [startX, startY] = st.fromLayer("far", boatX + 10 * u, y - 7 * u);
          const a = st.prefersReducedMotion ? 1 : ease(Math.min(1, endAge / 0.85));
          const sx = startX + a * 18 * u;
          const sy = startY + a * (s.bandTop - startY) - Math.sin(a * Math.PI) * 16 * u;
          drawSleepyStar(ctx, sx, sy, u * 0.74, a * 0.4);
        }
      },
      tap(x, yTap) {
        const { u, boatX, waterY } = metrics();
        const [lx, ly] = st.toLayer("far", x, yTap);
        if (Math.hypot(lx - boatX, ly - waterY) > 32 * u + 22) return false;
        if (!ending) {
          ending = true;
          endAge = 0;
          st.storyLine("The smallest star hops ashore.");
          const [bx, by] = st.fromLayer("far", boatX + 10 * u, waterY - 8 * u);
          st.burst(bx, by, 7, { kind: "sparkle", layer: "front", speed: 14 * u, hue: 0.14 });
          st.sfx("star-hop", bx);
        }
        return true;
      },
    };
  },
};

// --- Fig the dormouse & Crumb the chick (three weather visits) ---------------------------

function drawFig(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, happy: boolean, duck: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k * (1 - duck * 0.05));
  ctx.rotate(duck * 0.08 - (happy ? 0.05 : 0));
  ctx.lineCap = "round";
  ctx.strokeStyle = css(rgb(0x522f30));
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(4.5, -6.5);
  ctx.bezierCurveTo(11, -0.5, 27, -2.5, 24.5, -7.2);
  ctx.bezierCurveTo(23.5, -10, 19.5, -8.5, 21, -6.2);
  ctx.stroke();
  ctx.strokeStyle = css(rgb(0xf6a26c));
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ell(ctx, -3, -1, 2.3, 1.2);
  path(ctx, rgb(0xa95f38), rgb(0x522f30));
  ell(ctx, 3.5, -1, 2.3, 1.2);
  path(ctx, rgb(0xa95f38), rgb(0x522f30));
  ell(ctx, 0.5, -6.2, 6.2, 5.4);
  path(ctx, rgb(0xbd663b), rgb(0x522f30));
  ell(ctx, 0.8, -4.6, 3.9, 3.2);
  path(ctx, rgb(0xffe6bb));
  ctx.beginPath();
  ctx.roundRect(-5.8, -10.8, 12.2, 2.8, 1.2);
  path(ctx, rgb(0xeb5744), rgb(0x522f30));
  ctx.beginPath();
  ctx.moveTo(-4.8, -9.2);
  ctx.quadraticCurveTo(-8.4, -7.2, -9.2, -5.2);
  ctx.lineTo(-6.2, -5);
  ctx.quadraticCurveTo(-4.6, -7, -3.6, -8.8);
  ctx.closePath();
  path(ctx, rgb(0xed5e4e), rgb(0x522f30));
  for (const [ex, ey, r] of [[-5.2, -16.8, 3.4], [5.4, -17, 3.6]] as const) {
    ell(ctx, ex, ey, r, r);
    path(ctx, rgb(0xb96640), rgb(0x522f30));
    ell(ctx, ex, ey, r * 0.62, r * 0.62);
    path(ctx, rgb(0xfcaa8c));
  }
  ell(ctx, 0.4, -13.6, 7.2, 5.2);
  path(ctx, rgb(0xd98643), rgb(0x522f30));
  ell(ctx, 0.5, -11.6, 6.4, 3.1);
  path(ctx, rgb(0xffebca));
  if (happy) {
    ctx.strokeStyle = css(rgb(0x2b1e32));
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4, -13.2);
    ctx.quadraticCurveTo(-2.7, -15.2, -1.4, -13.2);
    ctx.moveTo(1.8, -13.2);
    ctx.quadraticCurveTo(3.1, -15.2, 4.4, -13.2);
    ctx.stroke();
  } else {
    for (const ex of [-2.8, 3.1]) {
      ell(ctx, ex, -13.6, 1.05, 1.45);
      path(ctx, rgb(0x2b1e32));
      ell(ctx, ex - 0.3, -14.2, 0.42, 0.42);
      path(ctx, [255, 255, 255]);
    }
  }
  blush(ctx, [[-4.8, -12], [5.2, -12]], 0.72);
  ell(ctx, 0.3, -12.6, 0.75, 0.55);
  path(ctx, rgb(0x5d333a));
  ctx.strokeStyle = css(rgb(0x5d333a));
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(-0.7, -11.4);
  ctx.quadraticCurveTo(0.3, -10.3, 1.3, -11.4);
  ctx.stroke();
  ctx.restore();
}

function drawCrumb(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, happy: boolean, liftY: number) {
  ctx.save();
  ctx.translate(x, y - liftY);
  ctx.scale(k, k);
  ctx.rotate(liftY > 0.2 ? -0.1 : 0);
  ctx.strokeStyle = css(rgb(0xaf592b));
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-1.8, -2.2);
  ctx.lineTo(-1.8, -0.4);
  ctx.lineTo(-0.6, -0.2);
  ctx.moveTo(1.6, -2.2);
  ctx.lineTo(1.6, -0.4);
  ctx.lineTo(2.8, -0.2);
  ctx.stroke();
  ell(ctx, 0.2, -6.2, 5.2, 4.8);
  path(ctx, rgb(0xffce4d), rgb(0x693b29));
  ell(ctx, 0.8, -4.4, 3.4, 2.4);
  path(ctx, rgb(0xfff2b5));
  ell(ctx, -0.8, -11.4, 1.3, 1.5, -0.3);
  path(ctx, rgb(0xffce4d), rgb(0x693b29));
  ell(ctx, 1.4, -11.4, 1.2, 1.4, 0.3);
  path(ctx, rgb(0xffce4d), rgb(0x693b29));
  ell(ctx, -4, -5.6, 2.2, 1.5, -0.35);
  path(ctx, rgb(0xf6ac35), rgb(0x693b29));
  ctx.beginPath();
  ctx.roundRect(-3.4, -3.5, 7.2, 1.9, 0.8);
  path(ctx, rgb(0x3ba888), rgb(0x265b55));
  ctx.beginPath();
  ctx.moveTo(-3, -2.5);
  ctx.lineTo(-5.2, -1.2);
  ctx.lineTo(-4.4, -0.2);
  ctx.lineTo(-2.2, -1.6);
  ctx.closePath();
  path(ctx, rgb(0x3ba888), rgb(0x265b55));
  if (happy) {
    ctx.strokeStyle = css(rgb(0x352234));
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-1.8, -7.2);
    ctx.quadraticCurveTo(-0.8, -8.8, 0.2, -7.2);
    ctx.moveTo(2.4, -7.2);
    ctx.quadraticCurveTo(3.4, -8.8, 4.4, -7.2);
    ctx.stroke();
  } else {
    for (const ex of [-0.8, 3.2]) {
      ell(ctx, ex, -7.4, 0.85, 1.15);
      path(ctx, rgb(0x352234));
      ell(ctx, ex - 0.25, -7.9, 0.32, 0.32);
      path(ctx, [255, 255, 255]);
    }
  }
  blush(ctx, [[-2.4, -6], [4.4, -6]], 0.58);
  ctx.beginPath();
  ctx.moveTo(0.4, -6.5);
  ctx.lineTo(1.6, -7.3);
  ctx.lineTo(2.9, -6.5);
  ctx.lineTo(1.6, -5.7);
  ctx.closePath();
  path(ctx, rgb(0xed7931), rgb(0x693b29));
  ctx.restore();
}

function drawLeafUmbrella(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.strokeStyle = css(rgb(0x183c48));
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(2, -11, -2.5, -18);
  ctx.stroke();
  ctx.strokeStyle = css(rgb(0xb8cd68));
  ctx.lineWidth = 0.75;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-18, -12.5);
  ctx.quadraticCurveTo(-12, -22, 1.5, -21);
  ctx.quadraticCurveTo(13, -22, 17, -13);
  ctx.quadraticCurveTo(9, -15, 0, -13);
  ctx.quadraticCurveTo(-9, -15, -18, -12.5);
  ctx.closePath();
  path(ctx, rgb(0x78c894), rgb(0x1d484b));
  ctx.strokeStyle = css(rgb(0xd0f7a0));
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-14, -14.5);
  ctx.quadraticCurveTo(-4, -20.5, 4, -19.5);
  ctx.stroke();
  ctx.restore();
}

/** Pick a clear stretch of the path scored across the full pair-and-prop width. */
function pickClearSpotFrac(st: Stage): number {
  const s = st.scene;
  const u = s.u;
  const minX = Math.min(s.W * 0.25, 32 * u);
  const maxX = Math.max(s.W * 0.65, s.W - 56 * u);
  const candidates = [0.22, 0.35, 0.48, 0.6, 0.72].map((f) => Math.max(minX, Math.min(maxX, s.W * f)));
  let best = candidates[2];
  let bestScore = -Infinity;
  for (const cx of candidates) {
    // Full span from Fig's left edge through Crumb and the side snow chick / umbrella.
    const left = cx - 12 * u;
    const right = cx + 38 * u;
    let score = 0;
    for (const w of st.walkers) {
      const dist = w.x < left ? left - w.x : w.x > right ? w.x - right : 0;
      if (w.speaking > 0 || w.state === "held" || w.state === "fall") {
        score -= dist < 30 * u ? (30 * u - dist) * 12 : 0;
      } else {
        score -= dist < 18 * u ? (18 * u - dist) * 2 : 0;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = cx;
    }
  }
  return best / Math.max(1, s.W);
}

function makeVisit(id: "fig-crumb-umbrella" | "fig-crumb-hat" | "fig-crumb-snow", line: string, fits: (s: Scene) => boolean): Surprise {
  return {
    id,
    line,
    fits,
    start(st) {
      let age = 0;
      const spotFrac = pickClearSpotFrac(st);
      const side = spotFrac < 0.5 ? -1 : 1;

      const metrics = () => {
        const s = st.scene;
        const u = s.u;
        const spotX = Math.max(24 * u, Math.min(s.W - 44 * u, spotFrac * s.W));
        const spotY = s.bandTop + (s.bandBottom - s.bandTop) * 0.62;
        const edgeX = side < 0 ? -36 * u : s.W + 36 * u;
        let figX = spotX;
        if (!st.prefersReducedMotion) {
          if (age < 1.2) figX = edgeX + (spotX - edgeX) * ease(age / 1.2);
          else if (age > VISIT_DUR - 1.4) figX = spotX + (edgeX - spotX) * ease((age - (VISIT_DUR - 1.4)) / 1.4);
        }
        const crumbX = figX + 16 * u;
        return { s, u, spotY, figX, crumbX };
      };

      return {
        update(dt) {
          if (!fits(st.scene)) return false;
          const prevAge = age;
          age += dt;
          if (prevAge < 2.5 && age >= 2.5) {
            const { figX, crumbX } = metrics();
            const cue = id === "fig-crumb-umbrella" ? "visit-umbrella" : id === "fig-crumb-hat" ? "visit-petal-hat" : "visit-snow-pat";
            st.sfx(cue, (figX + crumbX) * 0.5);
          }
          return age < VISIT_DUR;
        },
        draw(ctx, layer) {
          // Draw on ground so Fig and Crumb sit naturally on the path behind walkers and rain.
          if (layer !== "ground") return;
          const { s, u, spotY, figX, crumbX } = metrics();
          const actT = st.prefersReducedMotion ? 1 : Math.max(0, Math.min(1, (age - 1.2) / 3.0));
          const a = ease(actT / 0.45);
          const b = ease((actT - 0.38) / 0.36);
          const c = ease((actT - 0.72) / 0.22);
          const duck = Math.sin(a * Math.PI);
          const liftY = Math.sin(b * Math.PI) * 3.5 * u;
          const happy = c > 0.5;

          ctx.fillStyle = css([16, 20, 48], 0.22);
          ctx.beginPath();
          ctx.ellipse(figX, spotY - 0.4, 9 * u, 2 * u, 0, 0, TAU);
          ctx.ellipse(crumbX, spotY - 0.4, 5.5 * u, 1.5 * u, 0, 0, TAU);
          ctx.fill();

          drawFig(ctx, figX, spotY, u, happy, duck);
          drawCrumb(ctx, crumbX, spotY, u, happy, liftY);

          if (id === "fig-crumb-umbrella") {
            drawLeafUmbrella(ctx, figX + 6 * u, spotY - 6 * u, u, (duck - a) * 0.1);
            if (b > 0.02) {
              ctx.save();
              ctx.globalAlpha = b;
              drawLeafUmbrella(ctx, crumbX + 5.5 * u, spotY - 4 * u - liftY * 0.5, u * 0.52 * b, 0.22 + (1 - b) * 0.5);
              ctx.restore();
            }
          } else if (id === "fig-crumb-hat") {
            const leafScene = ["autumn", "ginkgo", "pear", "desert", "bamboo"].includes(s.kind);
            const bigColor: RGB = leafScene ? rgb(0xebb048) : rgb(0xffb5be);
            const smallColor: RGB = leafScene ? rgb(0xd87c38) : rgb(0xff9aa8);
            const rim: RGB = leafScene ? rgb(0x884c20) : rgb(0x93455b);
            const bx = figX + (-8 + 8 * a + 2 * duck) * u;
            const by = spotY + (-32 + 12.5 * a) * u;
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate((1 - a) * 0.35);
            ctx.scale(u, u);
            ell(ctx, 0, 0, 6.2, 2.5);
            path(ctx, bigColor, rim);
            ell(ctx, 0, -1.6, 3.2, 1.8);
            path(ctx, lighten(bigColor, 0.2));
            ctx.restore();
            if (b > 0.02) {
              const sx = figX + (4 + 12 * b) * u;
              const sy = spotY + (-20 + 8.5 * b - Math.sin(b * Math.PI) * 5) * u;
              ctx.save();
              ctx.globalAlpha = ease(b * 3);
              ctx.translate(sx, sy);
              ctx.rotate((1 - b) * 1.4);
              ctx.scale(u, u);
              ell(ctx, 0, 0, 3.6, 1.7);
              path(ctx, smallColor, rim);
              ctx.restore();
            }
          } else {
            const sx = crumbX + 15 * u;
            ctx.save();
            ctx.translate(sx + (1 - a) * 7 * u, spotY);
            ctx.scale(u, u);
            ell(ctx, 0, -0.5, 5.2, 1.3);
            path(ctx, rgb(0x35427a), undefined, 0.22);
            ell(ctx, 0, -3.8, 5, 3.6);
            path(ctx, rgb(0xd7efff), rgb(0x6b8ab0));
            if (b > 0.02) {
              ctx.save();
              ctx.globalAlpha = b;
              ctx.translate(0, (1 - b) * 4);
              ctx.scale(0.65 + 0.35 * b, 0.65 + 0.35 * b);
              ell(ctx, 0, -8.5, 3.8, 3.6);
              path(ctx, rgb(0xedfaff), rgb(0x6385ae));
              ctx.fillStyle = css(rgb(0x192842));
              ctx.beginPath();
              ctx.arc(-1.4, -9, 0.55, 0, TAU);
              ctx.arc(1.2, -9, 0.55, 0, TAU);
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(-0.3, -8.4);
              ctx.lineTo(-2.4, -7.6);
              ctx.lineTo(-0.2, -7.2);
              ctx.closePath();
              path(ctx, rgb(0xee822a));
              ctx.beginPath();
              ctx.roundRect(-3.4, -6.2, 6.8, 1.6, 0.7);
              path(ctx, rgb(0x309e88), rgb(0x265b55));
              ctx.restore();
            }
            ctx.restore();
          }

          if (c > 0.05) {
            ctx.save();
            ctx.globalAlpha = c;
            const hx = (figX + crumbX) * 0.5;
            const hy = spotY - 20 * u - c * 2.5 * u;
            ctx.beginPath();
            ctx.moveTo(hx, hy + 2.2 * u);
            ctx.bezierCurveTo(hx - 4 * u, hy - 0.5 * u, hx - 1.5 * u, hy - 3 * u, hx, hy - 1 * u);
            ctx.bezierCurveTo(hx + 1.5 * u, hy - 3 * u, hx + 4 * u, hy - 0.5 * u, hx, hy + 2.2 * u);
            path(ctx, rgb(0xff7375), rgb(0xfff1ca));
            sparkleShape(ctx, hx - 6 * u, hy - 2 * u, 1.8 * u);
            path(ctx, rgb(0xfff5b3));
            sparkleShape(ctx, hx + 6 * u, hy + 1 * u, 1.5 * u);
            path(ctx, rgb(0xfff5b3));
            ctx.restore();
          }
        },
        tap(x, y) {
          const { u, spotY, figX, crumbX } = metrics();
          const hitR = Math.max(22, 13 * u);
          if (Math.hypot(x - figX, y - (spotY - 10 * u)) <= hitR) {
            st.visitorSpark("Fig", id, figX, spotY - 18 * u);
            return true;
          }
          if (Math.hypot(x - crumbX, y - (spotY - 7 * u)) <= hitR) {
            st.visitorSpark("Crumb", id, crumbX, spotY - 14 * u);
            return true;
          }
          return false;
        },
      };
    },
  };
}

const figCrumbUmbrella = makeVisit(
  "fig-crumb-umbrella",
  "Fig and Crumb share a spare leaf umbrella",
  (s) => s.wx.precip === "rain" || s.wx.precip === "drizzle" || s.wx.precip === "storm",
);

const figCrumbHat = makeVisit(
  "fig-crumb-hat",
  "Fig and Crumb find a petal hat to grow into",
  (s) => s.wx.precip === "none",
);

const figCrumbSnow = makeVisit(
  "fig-crumb-snow",
  "Fig and Crumb build a tiny snow chick",
  (s) => s.wx.precip === "snow",
);

export const SURPRISES_D: readonly Surprise[] = [
  cloudSheep,
  tideBoat,
  glassBlooms,
  bookFlock,
  pearParade,
  moonFerry,
  figCrumbUmbrella,
  figCrumbHat,
  figCrumbSnow,
];
