// The first twelve surprises. The Stage they play on is in stage.ts.

import { type RGB, TAU, css, darken, hsl, lighten, mix, rgb } from "./color";
import { type Walker, drawWalker, makeWalker, say } from "./crowd";
import { drawSparkle, lookOf } from "./figure-kit";
import { chance, pick, range, rand } from "./rng";
import { speciesById } from "./cast";
import { type Surprise, anyScene as anyHour, calmWalker, dark, ease, lightSky } from "./stage";
import type { Scene } from "./world";

// --- a whale that swims through the sky --------------------------------------------

function drawWhale(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, dir: number, t: number, s: Scene) {
  const night = dark(s);
  const body: RGB = night ? rgb(0x7a9cf0) : rgb(0x6f9ee0);
  const belly: RGB = night ? rgb(0xdce8ff) : rgb(0xeef6ff);
  const h = len * 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  if (night) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, len * 0.8);
    g.addColorStop(0, css(body, 0.3));
    g.addColorStop(1, css(body, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-len, -len, len * 2, len * 2);
  }
  // Flukes, beating slowly.
  ctx.save();
  ctx.translate(-len * 0.48, -h * 0.02);
  ctx.rotate(Math.sin(t * 1.7) * 0.28);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-len * 0.06, -h * 0.55, -len * 0.2, -h * 0.72);
  ctx.quadraticCurveTo(-len * 0.12, -h * 0.12, 0, 0);
  ctx.quadraticCurveTo(-len * 0.12, h * 0.12, -len * 0.2, h * 0.66);
  ctx.quadraticCurveTo(-len * 0.06, h * 0.5, 0, 0);
  ctx.fillStyle = css(body, 0.92);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.bezierCurveTo(len * 0.5, -h * 0.95, len * 0.15, -h, -len * 0.1, -h * 0.72);
  ctx.bezierCurveTo(-len * 0.3, -h * 0.5, -len * 0.42, -h * 0.18, -len * 0.5, -h * 0.08);
  ctx.lineTo(-len * 0.5, h * 0.05);
  ctx.bezierCurveTo(-len * 0.34, h * 0.36, -len * 0.05, h * 0.78, len * 0.2, h * 0.62);
  ctx.bezierCurveTo(len * 0.42, h * 0.5, len * 0.5, h * 0.3, len * 0.5, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, css(lighten(body, 0.1), 0.94));
  g.addColorStop(0.55, css(body, 0.94));
  g.addColorStop(1, css(belly, 0.94));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = css(belly, 0.55);
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(len * 0.44 - i * 0.6, h * (0.18 + i * 0.09));
    ctx.quadraticCurveTo(len * 0.15, h * (0.42 + i * 0.08), -len * 0.12, h * (0.4 + i * 0.05));
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(len * 0.12, h * 0.42);
  ctx.rotate(0.6 + Math.sin(t * 2) * 0.2);
  ctx.beginPath();
  ctx.ellipse(-len * 0.06, 0, len * 0.12, h * 0.16, 0, 0, TAU);
  ctx.fillStyle = css(body, 0.94);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(len * 0.33, -h * 0.08, Math.max(1, len * 0.022), 0, TAU);
  ctx.fillStyle = css(darken(body, 0.7));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(len * 0.33 - 0.4, -h * 0.08 - 0.5, Math.max(0.4, len * 0.008), 0, TAU);
  ctx.fillStyle = css([255, 255, 255]);
  ctx.fill();
  if (night) {
    for (let i = 0; i < 6; i++) {
      const a = 0.5 + 0.5 * Math.sin(t * 3 + i);
      ctx.fillStyle = css(rgb(0xfff6c8), 0.5 * a);
      ctx.beginPath();
      ctx.arc(len * (0.25 - i * 0.11), -h * (0.62 - i * 0.04), 0.8, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

const skyWhale: Surprise = {
  id: "whale",
  line: "A sky whale is drifting over",
  fits: anyHour,
  start(st) {
    const s = st.scene;
    const dir = chance(rand, 0.5) ? 1 : -1;
    const len = 70 * s.u;
    let x = dir > 0 ? -len : s.W + len;
    const y0 = s.H * range(rand, 0.2, 0.3);
    const speed = (s.W + len * 2) / 24;
    let age = 0;
    let looked = false;
    let puff = 0;
    const bubbles: { x: number; y: number; r: number; age: number }[] = [];
    return {
      update(dt) {
        age += dt;
        x += dir * speed * dt;
        if (!looked && x > s.W * 0.2 && x < s.W * 0.8) {
          st.lookAt(x, "alert");
          st.sfx("whale-song", x);
          looked = true;
        }
        puff -= dt;
        if (puff <= 0) {
          puff = range(rand, 0.25, 0.5);
          bubbles.push({ x: x - dir * len * 0.5, y: y0 + range(rand, -4, 4) * s.u, r: range(rand, 0.8, 2) * s.u, age: 0 });
        }
        for (const b of bubbles) {
          b.age += dt;
          b.y -= 4 * s.u * dt;
        }
        while (bubbles.length && bubbles[0].age > 2.4) bubbles.shift();
        return dir > 0 ? x < s.W + len * 1.2 : x > -len * 1.2;
      },
      draw(ctx, layer) {
        if (layer !== "sky") return;
        ctx.strokeStyle = css([255, 255, 255], 0.6);
        ctx.lineWidth = 0.6;
        for (const b of bubbles) {
          ctx.globalAlpha = 1 - b.age / 2.4;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, TAU);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        drawWhale(ctx, x, y0 + Math.sin(age * 0.8) * 4 * s.u, len, dir, age, s);
      },
      tap(tx, ty) {
        const wy = y0 + Math.sin(age * 0.8) * 4 * s.u;
        if (Math.abs(tx - x) > len * 0.58 || Math.abs(ty - wy) > len * 0.28) return false;
        st.sfx("whale-song", x);
        st.burst(x, wy, 10, { kind: "sparkle", speed: 18 * s.u, life: 0.9, hue: 0.58, layer: "sky" });
        for (let i = 0; i < 5; i++) {
          bubbles.push({ x: x + range(rand, -len * 0.2, len * 0.2), y: wy + range(rand, -4, 4) * s.u, r: range(rand, 1.2, 2.6) * s.u, age: 0 });
        }
        return true;
      },
    };
  },
};

// --- shooting stars --------------------------------------------------------------

type Streak = { x: number; y: number; vx: number; vy: number; age: number; life: number };

export function drawStreak(ctx: CanvasRenderingContext2D, st: Streak) {
  const a = Math.sin((st.age / st.life) * Math.PI);
  const tx = st.x - st.vx * 0.14;
  const ty = st.y - st.vy * 0.14;
  const g = ctx.createLinearGradient(st.x, st.y, tx, ty);
  g.addColorStop(0, css([255, 255, 240], a));
  g.addColorStop(1, css([200, 220, 255], 0));
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(st.x, st.y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  const glow = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, 3);
  glow.addColorStop(0, css([255, 255, 255], a));
  glow.addColorStop(1, css([255, 255, 255], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(st.x - 3, st.y - 3, 6, 6);
}

export function newStreak(s: Scene, x?: number, y?: number): Streak {
  return {
    x: x ?? range(rand, s.W * 0.25, s.W * 1.1),
    y: y ?? range(rand, 0, s.horizon * 0.35),
    vx: -range(rand, 120, 180) * s.u,
    vy: range(rand, 45, 80) * s.u,
    age: 0,
    life: range(rand, 0.6, 0.9),
  };
}

const shootingStars: Surprise = {
  id: "stars",
  line: "Shooting stars are falling",
  fits: (s) => s.light.stars > 0.3,
  start(st) {
    const s = st.scene;
    const streaks: Streak[] = [];
    let age = 0;
    let next = 0;
    st.lookAt(s.W / 2, "sparkle");
    return {
      update(dt) {
        age += dt;
        next -= dt;
        if (age < 8 && next <= 0) {
          next = range(rand, 0.25, 0.8);
          const stK = newStreak(s);
          streaks.push(stK);
          if (chance(rand, 0.45)) st.sfx("star-chime", stK.x);
        }
        for (const k of streaks) {
          k.age += dt;
          k.x += k.vx * dt;
          k.y += k.vy * dt;
        }
        while (streaks.length && streaks[0].age > streaks[0].life) streaks.shift();
        return age < 8 || streaks.length > 0;
      },
      draw(ctx, layer) {
        if (layer === "sky") streaks.forEach((k) => drawStreak(ctx, k));
      },
      tap(tx, ty) {
        if (ty > s.horizon) return false;
        streaks.push(newStreak(s, tx, ty));
        st.burst(tx, ty, 10, { kind: "sparkle", speed: 20 * s.u, life: 0.9, hue: 0.14, layer: "sky" });
        st.sfx("star-chime", tx);
        return true;
      },
    };
  },
};

// --- a paper plane with a note ------------------------------------------------------

const paperPlane: Surprise = {
  id: "plane",
  line: "A paper plane is gliding in",
  fits: anyHour,
  start(st) {
    const s = st.scene;
    const target = calmWalker(st);
    const tx = target ? target.x : s.W * 0.5;
    const ty = target ? target.y - 3 * s.u : s.bandTop;
    const from = tx > s.W / 2 ? -10 : s.W + 10;
    const y0 = s.H * range(rand, 0.15, 0.3);
    let p = 0;
    let rest = 0;
    let x = from;
    let y = y0;
    let angle = 0;
    let landed = false;
    return {
      line: target ? `A paper plane is gliding to ${target.name}` : undefined,
      update(dt) {
        if (!landed) {
          p = Math.min(1, p + dt / 5.5);
          const nx = from + (tx - from) * p;
          const ny = y0 + (ty - y0) * (p * p) + Math.sin(p * TAU * 1.4) * 10 * s.u * (1 - p);
          angle = Math.atan2(ny - y, nx - x);
          x = nx;
          y = ny;
          if (p >= 1) {
            landed = true;
            if (target && st.walkers.includes(target)) {
              target.state = "react";
              target.timer = 3;
              target.dir = target.x < s.W / 2 ? 1 : -1;
              target.vz = 50 * s.u;
              target.happy = 1.4;
              say(target, "idea", 4);
              st.spark(target, `${target.name} found a note`);
            } else st.spark(null, "A note says");
          }
        } else rest += dt;
        return rest < 1.2;
      },
      draw(ctx, layer) {
        if (layer !== "front") return;
        ctx.save();
        ctx.globalAlpha = 1 - rest / 1.2;
        ctx.translate(x, y);
        ctx.rotate(landed ? (from < 0 ? 0 : Math.PI) : angle);
        ctx.scale(s.u, s.u * (Math.cos(landed ? (from < 0 ? 0 : Math.PI) : angle) < 0 ? -1 : 1));
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-4.5, -3);
        ctx.lineTo(-2.6, 0);
        ctx.closePath();
        ctx.fillStyle = css([255, 255, 255]);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-2.6, 0);
        ctx.lineTo(-4.2, 2.4);
        ctx.closePath();
        ctx.fillStyle = css([214, 222, 240]);
        ctx.fill();
        ctx.strokeStyle = css([120, 130, 160], 0.6);
        ctx.lineWidth = 0.4;
        ctx.stroke();
        ctx.restore();
      },
      tap(tx, ty) {
        if (Math.hypot(tx - x, ty - y) > 14 * s.u) return false;
        st.sfx("paper-flutter", x);
        st.burst(x, y, 8, { kind: "sparkle", speed: 16 * s.u, life: 0.75, hue: 0.14, layer: "front" });
        return true;
      },
    };
  },
};

// --- a rare shiny visitor -----------------------------------------------------------

const shinyVisitor: Surprise = {
  id: "shiny",
  line: "A rare shiny visitor wandered in",
  fits: anyHour,
  start(st) {
    const w = st.join({ shiny: true });
    let age = 0;
    let next = 0;
    return {
      line: `A rare shiny ${w.name} wandered in`,
      update(dt) {
        age += dt;
        next -= dt;
        if (next <= 0 && st.walkers.includes(w)) {
          next = 0.12;
          const k = st.scene.u;
          st.burst(w.x + range(rand, -8, 8) * k, w.y - range(rand, 2, 22) * k, 1, { kind: "sparkle", speed: 6 * k, life: 0.9, layer: "front" });
        }
        if (age > 2.5 && age - dt <= 2.5) st.lookAt(w.x, "sparkle");
        return age < 10;
      },
      draw() {},
    };
  },
};

// --- fireworks ---------------------------------------------------------------------

const fireworks: Surprise = {
  id: "fireworks",
  line: "Fireworks are lighting up the sky",
  fits: dark,
  start(st) {
    const s = st.scene;
    // A rocket climbs on a fuse: it slows as it rises and bursts at its top when the fuse
    // runs out, however tall the sky is, so none is left hanging unexploded.
    type Rocket = { x: number; y: number; top: number; age: number; fuse: number; hue: number };
    type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; c: RGB };
    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];
    let age = 0;
    let next = 0.2;
    st.lookAt(s.W / 2, "sparkle");
    const launch = (x: number, top: number, fuse: number) => {
      rockets.push({ x, y: s.groundTop, top, age: 0, fuse, hue: rand() });
      st.sfx("firework-launch", x);
    };
    const explode = (r: Rocket) => {
      st.sfx("firework-boom", r.x);
      const n = 34;
      const twin = chance(rand, 0.35);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + range(rand, -0.05, 0.05);
        const v = range(rand, 32, 46) * s.u;
        const c = hsl(twin && k % 2 ? r.hue + 0.5 : r.hue, 0.95, 0.68);
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: range(rand, 1.1, 1.6), c });
      }
    };
    return {
      update(dt) {
        age += dt;
        next -= dt;
        if (age < 9 && next <= 0) {
          next = range(rand, 0.6, 1.3);
          launch(range(rand, s.W * 0.12, s.W * 0.88), range(rand, s.H * 0.1, s.H * 0.34), range(rand, 1.1, 1.6));
        }
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.age += dt;
          const p = Math.min(1, r.age / r.fuse);
          r.y = s.groundTop - (s.groundTop - r.top) * (1 - (1 - p) * (1 - p));
          if (p >= 1) {
            rockets.splice(i, 1);
            explode(r);
          }
        }
        for (const p of sparks) {
          p.age += dt;
          p.vx *= 1 - dt * 1.4;
          p.vy = p.vy * (1 - dt * 1.4) + 24 * s.u * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
        return age < 9 || rockets.length > 0 || sparks.length > 0;
      },
      draw(ctx, layer) {
        if (layer !== "sky") return;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const r of rockets) {
          ctx.fillStyle = css([255, 230, 180], 0.9);
          ctx.fillRect(r.x - 0.6, r.y, 1.2, 4);
        }
        for (const p of sparks) {
          const a = 1 - p.age / p.life;
          ctx.fillStyle = css(p.c, a);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 0.9 + a * 0.5, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      },
      tap(tx, ty) {
        if (ty > s.groundTop - 4) return false;
        // A tap on a rising rocket bursts it where it is; anywhere else in the sky sends one up there.
        const hit = rockets.findIndex((r) => Math.abs(r.x - tx) < 9 * s.u && ty > r.y - 9 * s.u && ty < r.y + 13 * s.u);
        if (hit >= 0) {
          explode(rockets.splice(hit, 1)[0]);
          return true;
        }
        const top = Math.max(8 * s.u, Math.min(ty, s.horizon * 0.85));
        launch(tx, top, 0.6 + 0.5 * Math.min(1, (s.groundTop - top) / s.H));
        return true;
      },
    };
  },
};

// --- sky lanterns ------------------------------------------------------------------

const lanterns: Surprise = {
  id: "lanterns",
  line: "Sky lanterns are rising",
  fits: (s) => dark(s) || s.light.lamps || s.light.band > 0,
  start(st) {
    const s = st.scene;
    type Lantern = { x: number; y: number; vy: number; phase: number; age: number };
    const list: Lantern[] = [];
    let age = 0;
    let next = 0;
    let spawned = 0;
    st.lookAt(s.W / 2, "heart");
    return {
      update(dt, t) {
        age += dt;
        next -= dt;
        if (spawned < 16 && next <= 0) {
          next = range(rand, 0.25, 0.6);
          spawned++;
          list.push({ x: range(rand, s.W * 0.06, s.W * 0.94), y: range(rand, s.groundTop, s.bandBottom), vy: -range(rand, 9, 15) * s.u, phase: rand() * TAU, age: 0 });
        }
        for (const l of list) {
          l.age += dt;
          l.y += l.vy * dt;
          l.x += Math.sin(t * 0.8 + l.phase) * 2.5 * dt;
        }
        for (let i = list.length - 1; i >= 0; i--) if (list[i].y < -10) list.splice(i, 1);
        return spawned < 16 || list.length > 0;
      },
      draw(ctx, layer, t) {
        if (layer !== "ground") return;
        for (const l of list) {
          const k = (0.35 + 0.65 * Math.max(0, l.y / s.H)) * s.u;
          const flicker = 0.85 + 0.15 * Math.sin(t * 9 + l.phase);
          const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 10 * k);
          g.addColorStop(0, css(rgb(0xffb050), 0.55 * flicker));
          g.addColorStop(1, css(rgb(0xffb050), 0));
          ctx.fillStyle = g;
          ctx.fillRect(l.x - 10 * k, l.y - 10 * k, 20 * k, 20 * k);
          ctx.beginPath();
          ctx.roundRect(l.x - 2 * k, l.y - 2.8 * k, 4 * k, 5.4 * k, 1.4 * k);
          ctx.fillStyle = css(mix(rgb(0xff8a3a), rgb(0xffe0a0), flicker - 0.6));
          ctx.fill();
          ctx.fillStyle = css(rgb(0xfff2c8), 0.85);
          ctx.fillRect(l.x - 0.8 * k, l.y + 1.6 * k, 1.6 * k, 0.8 * k);
        }
      },
      tap(tx, ty) {
        const hit = list.find((l) => Math.hypot(l.x - tx, l.y - ty) < 12 * s.u);
        if (!hit) return false;
        hit.vy = Math.min(hit.vy - 6 * s.u, -22 * s.u);
        st.burst(hit.x, hit.y, 8, { kind: "sparkle", speed: 14 * s.u, life: 0.85, hue: 0.1, layer: "ground" });
        st.sfx("lantern-chime", hit.x);
        return true;
      },
    };
  },
};

// --- a train along the back of the scene --------------------------------------------

const train: Surprise = {
  id: "train",
  line: "A little train is passing by",
  fits: (s) => s.kind !== "isles",
  start(st) {
    const s = st.scene;
    const dir = chance(rand, 0.5) ? 1 : -1;
    const car = 38 * s.u;
    const cars = 4;
    const total = cars * (car + 1.6 * s.u);
    let x = dir > 0 ? -total : s.W + total;
    const speed = 115 * s.u;
    const y = s.groundTop - 0.5;
    const stripe = rgb(pick(rand, [0x3ab87a, 0xe8604a, 0x3a7ae8, 0xf2a83a]));
    let age = 0;
    let waved = false;
    return {
      update(dt) {
        age += dt;
        x += dir * speed * dt;
        if (!waved && age > 0.6) {
          waved = true;
          st.sfx("train-whistle", s.W / 2);
          for (const w of st.walkers) if (!w.guest && ["walk", "idle", "look", "sit"].includes(w.state)) w.happy = 2;
          st.lookAt(s.W / 2, "note");
        }
        return dir > 0 ? x < s.W + total + 10 : x > -total - 10;
      },
      draw(ctx, layer) {
        if (layer !== "ground") return;
        const fade = Math.min(1, age * 2);
        ctx.fillStyle = css(s.tint(rgb(0x5a5a64), 0.7), 0.7 * fade);
        ctx.fillRect(0, y, s.W, 1.2 * s.u);
        const body = s.tint(rgb(0xf6f2e8), 0.55);
        const band = s.tint(stripe, 0.5);
        const h = 10 * s.u;
        for (let i = 0; i < cars; i++) {
          const cx = x - dir * i * (car + 1.6 * s.u) - (dir > 0 ? car : 0);
          if (cx > s.W + 2 || cx + car < -2) continue;
          ctx.beginPath();
          const front = i === 0;
          ctx.roundRect(cx, y - h, car, h, front ? (dir > 0 ? [1.5, 5 * s.u, 2, 1.5] : [5 * s.u, 1.5, 1.5, 2]) : 1.5);
          ctx.fillStyle = css(body);
          ctx.fill();
          ctx.fillStyle = css(band);
          ctx.fillRect(cx, y - h * 0.32, car, h * 0.16);
          for (let k = 0; k < 6; k++) {
            const wx = cx + 3 * s.u + k * (car - 6 * s.u) / 6;
            ctx.fillStyle = s.light.lamps ? css(rgb(0xffe2a0), 0.95) : css(mix(s.light.mid, rgb(0xffffff), 0.5), 0.9);
            ctx.fillRect(wx, y - h * 0.8, 3.4 * s.u, h * 0.32);
          }
          ctx.fillStyle = css(darken(body, 0.45));
          ctx.fillRect(cx + 4 * s.u, y - 0.8, 3 * s.u, 1.4);
          ctx.fillRect(cx + car - 7 * s.u, y - 0.8, 3 * s.u, 1.4);
          if (front && s.light.lamps) {
            const hx = dir > 0 ? cx + car : cx;
            const g = ctx.createRadialGradient(hx, y - h * 0.4, 0, hx, y - h * 0.4, 14 * s.u);
            g.addColorStop(0, css(rgb(0xfff4c0), 0.7));
            g.addColorStop(1, css(rgb(0xfff4c0), 0));
            ctx.fillStyle = g;
            ctx.fillRect(hx - 14 * s.u, y - h * 0.4 - 14 * s.u, 28 * s.u, 28 * s.u);
          }
        }
      },
      tap(tx, ty) {
        if (ty < y - 14 * s.u || ty > y + 4 * s.u) return false;
        const minX = dir > 0 ? x - total : x;
        const maxX = dir > 0 ? x : x + total;
        if (tx < minX - 6 * s.u || tx > maxX + 6 * s.u) return false;
        st.sfx("train-whistle", tx);
        st.burst(tx, y - 12 * s.u, 8, { kind: "sparkle", speed: 16 * s.u, life: 0.8, hue: 0.14, layer: "front" });
        return true;
      },
    };
  },
};

// --- a parade ------------------------------------------------------------------------

const parade: Surprise = {
  id: "parade",
  line: "A parade is marching through",
  fits: anyHour,
  start(st) {
    const s = st.scene;
    const dir: 1 | -1 = chance(rand, 0.5) ? 1 : -1;
    const ids: string[] = ["mochi", "kit", "sprout", "puff", "bun", "pengu", "drake", "boo"];
    const marchers: Walker[] = [];
    const gap = 15 * s.u;
    for (let i = 0; i < 7; i++) {
      const w = makeWalker(s, { species: pick(rand, ids), dir, guest: true, x: dir > 0 ? -12 - i * gap : s.W + 12 + i * gap });
      w.size = 0.78;
      w.y = s.bandTop - 4 * s.u;
      w.laneY = w.y;
      w.speed = 17;
      w.state = "walk";
      marchers.push(w);
    }
    const flag = hsl(rand(), 0.85, 0.6);
    let age = 0;
    let notes = 0;
    st.lookAt(dir > 0 ? 0 : s.W, "note");
    return {
      update(dt) {
        age += dt;
        notes -= dt;
        for (const w of marchers) {
          w.x += w.dir * w.speed * s.u * dt;
          w.phase += ((w.speed * s.u * dt) / (12 * s.u)) * TAU;
          w.blinkIn -= dt;
          if (w.blinkIn <= 0) {
            w.blink = 0.12;
            w.blinkIn = range(rand, 2, 5);
          }
          w.blink -= dt;
          if (w.bubble) {
            w.bubble.age += dt;
            if (w.bubble.age > w.bubble.life) w.bubble = null;
          }
        }
        if (notes <= 0) {
          notes = 0.45;
          const w = pick(rand, marchers);
          if (w.x > 0 && w.x < s.W) {
            st.burst(w.x, w.y - 20 * s.u * w.size, 1, { kind: "note", speed: 4 * s.u, life: 1.6, layer: "front", up: 10 * s.u });
            if (chance(rand, 0.55)) st.sfx("parade-note", w.x);
          }
          if (chance(rand, 0.3)) say(pick(rand, marchers), "note", 1.4);
        }
        const last = marchers[marchers.length - 1];
        return dir > 0 ? last.x < s.W + 20 : last.x > -20;
      },
      draw(ctx, layer, t) {
        if (layer !== "ground") return;
        for (const w of marchers) if (w.x > -20 && w.x < s.W + 20) drawWalker(ctx, w, s, t);
        const lead = marchers[0];
        const k = s.u * lead.size;
        const fx = lead.x - lead.dir * 4 * k;
        const top = lead.y - 34 * k;
        ctx.strokeStyle = css(s.tint(rgb(0x8a6a4a), 0.4));
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(fx, lead.y - 10 * k);
        ctx.lineTo(fx, top);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(fx, top);
        ctx.quadraticCurveTo(fx - lead.dir * 5 * k, top + 2 * k + Math.sin(t * 6) * k, fx - lead.dir * 9 * k, top + 3 * k);
        ctx.lineTo(fx, top + 6 * k);
        ctx.closePath();
        ctx.fillStyle = css(s.tint(flag, 0.4));
        ctx.fill();
      },
      tap(tx, ty) {
        const hit = marchers.find((w) => Math.abs(tx - w.x) < 12 * s.u && ty >= w.y - 24 * s.u && ty <= w.y + 4 * s.u);
        if (!hit) return false;
        say(hit, "music", 1.6);
        st.burst(hit.x, hit.y - 18 * s.u, 5, { kind: "note", speed: 12 * s.u, life: 1.2, up: 12 * s.u, layer: "front" });
        st.sfx("parade-note", hit.x);
        return true;
      },
    };
  },
};

// --- a sun shower and a rainbow -------------------------------------------------------

const rainbow: Surprise = {
  id: "rainbow",
  line: "A sun shower, then a rainbow",
  fits: lightSky,
  start(st) {
    const s = st.scene;
    const drops: { x: number; y: number; vy: number }[] = [];
    const across = range(rand, 0.3, 0.7);
    // The engine reshapes this scene in place while the surprise runs. Measured from its start size, the arc
    // would sit in a corner after the scene grows, and past about 9.6 times wider its inner band's radius goes negative.
    const arc = () => ({ cx: s.W * across, cy: s.horizon + 26 * s.u, radius: s.W * 0.46 });
    let age = 0;
    let looked = false;
    const colors = [0xff5a5a, 0xffa84a, 0xffe25a, 0x6ad86a, 0x5ab8ff, 0x6a6ae8, 0xb86ae8].map(rgb);
    for (const w of st.walkers) if (!w.guest && ["walk", "idle", "look", "sit"].includes(w.state)) say(w, "alert", 1.6);
    return {
      update(dt) {
        age += dt;
        if (age < 4.5) {
          for (let i = 0; i < 3; i++) drops.push({ x: rand() * (s.W + 30) - 10, y: -4, vy: range(rand, 130, 170) * s.u });
          if (chance(rand, dt * 3)) st.grow(rand() * s.W, range(rand, s.groundTop + 3, s.H - 2));
        }
        for (const d of drops) {
          d.y += d.vy * dt;
          d.x -= d.vy * 0.15 * dt;
        }
        for (let i = drops.length - 1; i >= 0; i--) if (drops[i].y > s.H) drops.splice(i, 1);
        if (!looked && age > 5) {
          looked = true;
          const { cx } = arc();
          st.lookAt(cx, "heart");
          st.sfx("rainbow-harp", cx);
        }
        return age < 17;
      },
      draw(ctx, layer) {
        if (layer === "front") {
          ctx.strokeStyle = css(rgb(0xd8ecff), 0.55);
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          for (const d of drops) {
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x + 0.8, d.y - 4);
          }
          ctx.stroke();
        }
        if (layer === "sky" && age > 3) {
          const a = age < 6.5 ? (age - 3) / 3.5 : age > 14 ? Math.max(0, (17 - age) / 3) : 1;
          const { cx, cy, radius } = arc();
          ctx.save();
          ctx.globalAlpha = 0.42 * a;
          ctx.lineWidth = 2.3 * s.u;
          colors.forEach((c, i) => {
            ctx.strokeStyle = css(c);
            ctx.beginPath();
            ctx.arc(cx, cy, radius - i * 2.2 * s.u, Math.PI, TAU);
            ctx.stroke();
          });
          ctx.restore();
        }
      },
      tap(tx, ty) {
        if (age <= 3 || ty > s.horizon) return false;
        const { cx, cy, radius } = arc();
        const d = Math.hypot(tx - cx, ty - cy);
        if (Math.abs(d - (radius - 7 * s.u)) > 14 * s.u) return false;
        st.sfx("rainbow-harp", tx);
        st.burst(tx, ty, 14, { kind: "sparkle", speed: 20 * s.u, life: 1, layer: "sky" });
        return true;
      },
    };
  },
};

// --- a flying saucer that borrows someone ----------------------------------------------

const saucer: Surprise = {
  id: "saucer",
  line: "A flying saucer is visiting",
  fits: anyHour,
  start(st) {
    const s = st.scene;
    const target = calmWalker(st);
    const tx = target ? target.x : s.W / 2;
    const hover = s.H * 0.26;
    const fromX = tx + (tx > s.W / 2 ? -1 : 1) * s.W * 0.7;
    let x = fromX;
    let y = -14 * s.u;
    let age = 0;
    let beam = 0;
    let lift = 0;
    const k = s.u;
    const liftMax = target ? target.y - hover - (target.sp.height * 0.6 + 6) * k : 0;
    let released = false;
    return {
      line: target ? `A flying saucer is visiting ${target.name}` : undefined,
      update(dt, t) {
        age += dt;
        if (age < 2.4) {
          const p = ease(age / 2.4);
          x = fromX + (tx - fromX) * p;
          y = -14 * k + (hover + 14 * k) * p;
        } else if (age < 10) {
          x = tx + Math.sin(t * 2) * 1.2;
          y = hover + Math.sin(t * 2.6) * 1.5;
          beam = Math.min(1, beam + dt * 2.5);
          const alive = target && st.walkers.includes(target);
          if (alive && target) {
            if (age < 2.9 && target.state !== "beamed") {
              target.state = "beamed";
              target.target = null;
              say(target, "alert", 1.4);
              st.sfx("saucer-beam", x);
            }
            if (age < 5.4) lift = Math.min(liftMax, lift + liftMax * (dt / 2.4));
            else if (age > 6.6) lift = Math.max(0, lift - liftMax * (dt / 2.2));
            target.lift = lift;
            target.spin = Math.sin(t * 3) * 0.5 * (lift / Math.max(1, liftMax));
            target.x += (tx - target.x) * Math.min(1, dt * 3);
          }
          if (age > 9 && !released) {
            released = true;
            if (alive && target) {
              target.lift = 0;
              target.spin = 0;
              target.state = "idle";
              target.timer = 2;
              say(target, "question", 2.4);
            }
          }
        } else {
          beam = Math.max(0, beam - dt * 4);
          const p = ease((age - 10) / 1.4);
          x = tx + p * s.W * 0.8 * (tx > s.W / 2 ? 1 : -1);
          y = hover - p * (hover + 20 * k);
        }
        return age < 11.6;
      },
      draw(ctx, layer, t) {
        if (layer !== "front") return;
        if (beam > 0 && target) {
          const g = ctx.createLinearGradient(0, y, 0, target.y);
          g.addColorStop(0, css(rgb(0xc8fff0), 0.45 * beam));
          g.addColorStop(1, css(rgb(0xc8fff0), 0.08 * beam));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x - 4 * k, y + 3 * k);
          ctx.lineTo(x + 4 * k, y + 3 * k);
          ctx.lineTo(x + 13 * k, target.y + 2);
          ctx.lineTo(x - 13 * k, target.y + 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(k, k);
        ctx.beginPath();
        ctx.ellipse(0, -2.4, 5.4, 4.4, 0, Math.PI, TAU);
        ctx.fillStyle = css(rgb(0xbfeaff), 0.85);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-1.6, -4, 1.6, 1, -0.4, 0, TAU);
        ctx.fillStyle = css([255, 255, 255], 0.8);
        ctx.fill();
        const hull = ctx.createLinearGradient(0, -3, 0, 3);
        hull.addColorStop(0, css(rgb(0xe8ecf4)));
        hull.addColorStop(1, css(rgb(0x7a8296)));
        ctx.beginPath();
        ctx.ellipse(0, 0, 13, 3.4, 0, 0, TAU);
        ctx.fillStyle = hull;
        ctx.fill();
        for (let i = 0; i < 6; i++) {
          const on = Math.floor(t * 6 + i) % 3 === 0;
          ctx.beginPath();
          ctx.arc(-9 + i * 3.6, 0.6, 0.9, 0, TAU);
          ctx.fillStyle = css(on ? hsl(i / 6, 0.9, 0.65) : rgb(0x5a6070));
          ctx.fill();
        }
        ctx.restore();
      },
      tap(tx, ty) {
        if (Math.hypot(tx - x, ty - y) > 18 * k) return false;
        st.sfx("saucer-warble", x);
        st.burst(x, y, 12, { kind: "sparkle", speed: 20 * k, life: 0.9, hue: 0.48, layer: "front" });
        return true;
      },
    };
  },
};

// --- a long dragon through the sky ----------------------------------------------------

const dragon: Surprise = {
  id: "dragon",
  line: "A cloud dragon is flying past",
  fits: anyHour,
  start(st) {
    const s = st.scene;
    const dir = chance(rand, 0.5) ? 1 : -1;
    const jade = chance(rand, 0.5);
    const body = s.tint(rgb(jade ? 0x3ab88a : 0xd8442a), 0.3);
    const belly = s.tint(rgb(0xffe6a0), 0.3);
    const gold = s.tint(rgb(0xffc83a), 0.25);
    const base = s.H * range(rand, 0.2, 0.3);
    const speed = s.W / 9;
    const trail: { x: number; y: number }[] = [];
    const segs = 30;
    const spacing = 3;
    let x = dir > 0 ? -20 : s.W + 20;
    let age = 0;
    let looked = false;
    return {
      update(dt) {
        age += dt;
        x += dir * speed * dt;
        const y = base + Math.sin(x * 0.05 + age * 1.2) * 11 * s.u;
        trail.unshift({ x, y });
        if (trail.length > segs * spacing + 2) trail.pop();
        if (!looked && x > s.W * 0.3 && x < s.W * 0.7) {
          looked = true;
          st.lookAt(x, "alert");
          st.sfx("dragon-chime", x);
        }
        const tail = trail[trail.length - 1];
        return dir > 0 ? tail.x < s.W + 30 : tail.x > -30;
      },
      draw(ctx, layer, t) {
        if (layer !== "sky" || trail.length < 2) return;
        const k = s.u;
        for (let i = Math.min(segs, Math.floor(trail.length / spacing)) - 1; i >= 0; i--) {
          const p = trail[i * spacing];
          const r = (4.4 - (i / segs) * 2.8) * k;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, TAU);
          ctx.fillStyle = css(i % 2 ? body : darken(body, 0.08));
          ctx.fill();
          ctx.beginPath();
          ctx.arc(p.x, p.y + r * 0.35, r * 0.6, 0, Math.PI);
          ctx.fillStyle = css(belly, 0.9);
          ctx.fill();
          if (i % 3 === 1) {
            ctx.beginPath();
            ctx.moveTo(p.x - r * 0.5, p.y - r * 0.8);
            ctx.lineTo(p.x, p.y - r * 1.7);
            ctx.lineTo(p.x + r * 0.5, p.y - r * 0.8);
            ctx.fillStyle = css(gold);
            ctx.fill();
          }
        }
        const tail = trail[Math.min(trail.length - 1, (segs - 1) * spacing)];
        drawSparkle(ctx, tail.x, tail.y, 3 * k, 0.12, 0.8);
        const head = trail[0];
        const next = trail[Math.min(trail.length - 1, 3)];
        const angle = Math.atan2(head.y - next.y, head.x - next.x);
        ctx.save();
        ctx.translate(head.x, head.y);
        ctx.rotate(angle);
        ctx.scale(k, k * (Math.cos(angle) < 0 ? -1 : 1));
        ctx.strokeStyle = css(gold);
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(7, 1);
        ctx.quadraticCurveTo(12, 4 + Math.sin(t * 5) * 2, 16, 2);
        ctx.moveTo(7, 2);
        ctx.quadraticCurveTo(11, 7 + Math.sin(t * 5 + 1) * 2, 13, 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(1, 0, 6, 4.8, 0, 0, TAU);
        ctx.fillStyle = css(body);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(6, 1, 4, 2.6, 0, 0, TAU);
        ctx.fill();
        for (const dx of [-2, 1]) {
          ctx.beginPath();
          ctx.moveTo(dx, -3.6);
          ctx.quadraticCurveTo(dx - 4, -7, dx - 6, -9);
          ctx.quadraticCurveTo(dx - 2, -6.5, dx + 1.4, -4);
          ctx.fillStyle = css(gold);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(3, -1.2, 1.1, 0, TAU);
        ctx.fillStyle = css(rgb(0x1a1a1a));
        ctx.fill();
        ctx.beginPath();
        ctx.arc(2.7, -1.6, 0.4, 0, TAU);
        ctx.fillStyle = css([255, 255, 255]);
        ctx.fill();
        ctx.restore();
      },
      tap(tx, ty) {
        const hit = trail.find((p) => Math.hypot(p.x - tx, p.y - ty) < 12 * s.u);
        if (!hit) return false;
        st.sfx("dragon-chime", hit.x);
        st.burst(hit.x, hit.y, 12, { kind: "sparkle", speed: 20 * s.u, life: 0.9, hue: 0.13, layer: "sky" });
        return true;
      },
    };
  },
};

// --- a witch on a broom ----------------------------------------------------------------

const witch: Surprise = {
  id: "witch",
  line: "Someone just flew past on a broom",
  fits: anyHour,
  start(st) {
    const s = st.scene;
    const girl = speciesById("girl");
    const raw = { ...girl.look(rand), top: 0x3a2a5a, collar: 0, bottom: 0x3a2a5a, ribbon: 0xffc83a };
    const look = lookOf(raw, s.tint);
    const hat = s.tint(rgb(0x2a1f44), 0.4);
    const band = s.tint(rgb(0xffc83a), 0.3);
    const dir = chance(rand, 0.5) ? 1 : -1;
    const base = s.H * range(rand, 0.18, 0.32);
    let x = dir > 0 ? -20 : s.W + 20;
    let y = base;
    let age = 0;
    let trail = 0;
    let looked = false;
    const name = pick(rand, ["Kiki", "Luna", "Momo", "Nana"]);
    return {
      line: `${name} just flew past on a broom`,
      update(dt, t) {
        age += dt;
        x += dir * (s.W / 5.5) * dt;
        y = base + Math.sin(t * 2.4) * 5 * s.u;
        trail -= dt;
        if (trail <= 0) {
          trail = 0.06;
          st.burst(x - dir * 12 * s.u, y + 2 * s.u, 1, { kind: "sparkle", speed: 4 * s.u, life: 1, layer: "sky", hue: rand() });
        }
        if (!looked && x > s.W * 0.25 && x < s.W * 0.75) {
          looked = true;
          st.lookAt(x, "sparkle");
          st.sfx("witch-sparkle", x);
        }
        return dir > 0 ? x < s.W + 24 : x > -24;
      },
      draw(ctx, layer, t) {
        if (layer !== "sky") return;
        const k = s.u * 0.95;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(k * dir, k);
        ctx.rotate(-0.08);
        ctx.strokeStyle = css(s.tint(rgb(0x8a5a30), 0.4));
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-12, 1);
        ctx.lineTo(12, -1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-11, 1);
        ctx.lineTo(-18, -2.5);
        ctx.lineTo(-19, 1);
        ctx.lineTo(-18, 4.5);
        ctx.closePath();
        ctx.fillStyle = css(s.tint(rgb(0xd8a85a), 0.4));
        ctx.fill();
        ctx.translate(0, 2);
        girl.draw(ctx, look, { phase: 0, moving: false, blink: false, happy: true, held: false, sit: true, dance: false, sleep: false, t });
        ctx.beginPath();
        ctx.moveTo(-8.5, -26);
        ctx.lineTo(9.5, -27.5);
        ctx.lineTo(1, -28.6);
        ctx.closePath();
        ctx.fillStyle = css(hat);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-4.5, -27.8);
        ctx.lineTo(-7 - Math.sin(t * 6) * 1.2, -38);
        ctx.lineTo(5.5, -28.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = css(band);
        ctx.fillRect(-4.6, -29.6, 10, 1.4);
        ctx.restore();
      },
      tap(tx, ty) {
        if (Math.hypot(tx - x, ty - (y - 10 * s.u)) > 20 * s.u) return false;
        st.sfx("witch-sparkle", x);
        st.burst(x, y - 6 * s.u, 14, { kind: "sparkle", speed: 22 * s.u, life: 1, layer: "sky" });
        return true;
      },
    };
  },
};

export const BASE_SURPRISES: readonly Surprise[] = [skyWhale, shootingStars, paperPlane, shinyVisitor, fireworks, lanterns, train, parade, rainbow, saucer, dragon, witch];
