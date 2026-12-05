// Six more surprises: glowing butterflies, a giant turtle far away, an airship,
// a fallen star that says hello, a flight of paper cranes, and an eclipse.

import { type RGB, TAU, css, darken, hsl, lighten, mix, rgb } from "./color";
import { type Walker, headOf, say, scaleOf } from "./crowd";
import type { BubbleKind } from "./figure-kit";
import { chance, pick, range, rand } from "./rng";
import { type Stage, type Surprise, calmWalker, calmWalkers, dry, ease } from "./stage";
import type { Scene } from "./world";

// --- small shared helpers ------------------------------------------------------------

const CALM = ["walk", "idle", "look", "sit", "react"];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** 0 to 1, eased, over the window that starts at `from` and lasts `span` seconds. */
const win = (age: number, from: number, span: number) => ease((age - from) / span);

const alive = (st: Stage, w: Walker | null | undefined): w is Walker => !!w && st.walkers.includes(w);

/** Who shares the idea: the one the surprise was about if still here, else someone calm, else anyone who lives here. */
function speaker(st: Stage, prefer?: Walker | null): Walker | null {
  if (alive(st, prefer) && !prefer.guest) return prefer;
  return calmWalker(st) ?? st.walkers.find((w) => !w.guest) ?? null;
}

/** As Stage.lookAt, but leaves alone the walkers the surprise is holding. */
function watch(st: Stage, x: number, kind: BubbleKind, skip: readonly (Walker | null)[] = []) {
  const u = st.scene.u;
  for (const w of st.walkers) {
    if (w.guest || skip.includes(w) || !CALM.includes(w.state)) continue;
    w.state = "react";
    w.timer = range(rand, 2.4, 3.6);
    w.dir = x >= w.x ? 1 : -1;
    say(w, kind, 2, range(rand, 0, 0.5));
    if (chance(rand, 0.35)) w.vz = 45 * u;
  }
}

/** Keeps a walker standing where it is for the surprise. */
function hold(w: Walker, dir?: 1 | -1) {
  w.state = "idle";
  w.timer = 99;
  w.goal = null;
  w.target = null;
  if (dir) w.dir = dir;
}

/** Still standing where the surprise holds it, not picked up or sent off by something else. */
const holding = (st: Stage, w: Walker | null): w is Walker => alive(st, w) && w.state === "idle";

/** Still here but doing something else now, and not in someone's hand. */
const strayed = (st: Stage, w: Walker | null): boolean => !!w && st.walkers.includes(w) && w.state !== "held";

/** Hands a walker the surprise moved back to its everyday life. */
function release(st: Stage, w: Walker | null, bubble?: BubbleKind) {
  if (!alive(st, w)) return;
  w.lift = 0;
  w.spin = 0;
  if (w.state === "idle" || w.state === "sit" || w.state === "goto" || w.state === "dance") {
    w.state = "idle";
    w.timer = range(rand, 0.6, 1.4);
    w.goal = null;
  }
  if (bubble) say(w, bubble, 1.8);
}

/** A guest walks off the nearest side. */
function sendOff(st: Stage, w: Walker | null) {
  if (!alive(st, w)) return;
  w.leaving = true;
  w.state = "walk";
  w.goal = null;
  w.lift = 0;
  w.spin = 0;
  w.dir = w.x < st.scene.W / 2 ? -1 : 1;
}

/** A scale for things in the sky, so a short wide sky is not crowded. */
const skyScale = (s: Scene) => s.u * Math.min(1, s.horizon / (75 * s.u));

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) {
  if (a <= 0 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A small four-pointed star. */
function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
}

// --- glowing butterflies ----------------------------------------------------------------

type Fly = {
  x: number;
  y: number;
  /** Where it was when it took off, for the leg of a move that eases from there. */
  fx: number;
  fy: number;
  wing: RGB;
  edge: RGB;
  hue: number;
  size: number;
  phase: number;
  rate: number;
  on: Walker | null;
  /** Which side of the head it sits on, or the shoulder for the second one. */
  slot: number;
  landed: number;
  ang: number;
};

function drawFly(ctx: CanvasRenderingContext2D, f: Fly, t: number, night: boolean, u: number, flapK: number) {
  const k = f.size * u;
  const beat = Math.sin(t * f.rate + f.phase);
  // Flying wings beat fast; a resting butterfly opens and closes them slowly.
  const open = flapK > 0.5 ? 0.22 + 0.78 * Math.abs(beat) : 0.55 + 0.45 * Math.sin(t * 1.6 + f.phase);
  ctx.save();
  ctx.translate(f.x, f.y);
  if (night) {
    ctx.globalCompositeOperation = "lighter";
    glow(ctx, 0, 0, 9 * k, f.edge, 0.42);
    ctx.globalCompositeOperation = "source-over";
  } else glow(ctx, 0, 0, 7 * k, lighten(f.edge, 0.5), 0.35);
  ctx.rotate(f.ang);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * open, 1);
    // Fore wing.
    ctx.beginPath();
    ctx.moveTo(0, -0.4 * k);
    ctx.bezierCurveTo(1.6 * k, -3.6 * k, 4.6 * k, -3.8 * k, 4.4 * k, -1.4 * k);
    ctx.bezierCurveTo(4.2 * k, 0.2 * k, 2 * k, 0.4 * k, 0, 0.3 * k);
    ctx.closePath();
    ctx.fillStyle = css(f.wing, 0.95);
    ctx.fill();
    // Hind wing.
    ctx.beginPath();
    ctx.moveTo(0, 0.2 * k);
    ctx.bezierCurveTo(2.4 * k, 0.4 * k, 3.6 * k, 2 * k, 2.6 * k, 3.2 * k);
    ctx.bezierCurveTo(1.6 * k, 3.8 * k, 0.4 * k, 2.4 * k, 0, 1 * k);
    ctx.closePath();
    ctx.fillStyle = css(f.edge, 0.95);
    ctx.fill();
    // A pale eye spot on the fore wing.
    ctx.beginPath();
    ctx.arc(3 * k, -1.8 * k, 0.6 * k, 0, TAU);
    ctx.fillStyle = css([255, 255, 255], 0.8);
    ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = css(darken(f.wing, 0.6));
  ctx.lineWidth = 0.8 * k;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -1 * k);
  ctx.lineTo(0, 1.8 * k);
  ctx.stroke();
  ctx.lineWidth = 0.35 * k;
  ctx.beginPath();
  ctx.moveTo(0, -1 * k);
  ctx.quadraticCurveTo(-0.6 * k, -2.4 * k, -1.3 * k, -2.8 * k);
  ctx.moveTo(0, -1 * k);
  ctx.quadraticCurveTo(0.6 * k, -2.4 * k, 1.3 * k, -2.8 * k);
  ctx.stroke();
  ctx.restore();
}

const butterflies: Surprise = {
  id: "butterflies",
  line: "Glowing butterflies are gathering",
  fits: dry,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const night = s.light.dark || s.light.lamps;
    const n = 12;
    const cx = s.W / 2;
    const R = Math.min(s.W * 0.17, s.horizon * 0.36, 36 * u);
    const cy = clamp(s.horizon * 0.52, R * 1.1, s.horizon - R * 0.9);
    const hues = [0.52, 0.58, 0.8, 0.9, 0.13, 0.45, 0.68, 0.98];
    const flies: Fly[] = Array.from({ length: n }, (_, i) => {
      const hue = hues[i % hues.length] + range(rand, -0.03, 0.03);
      const fromLeft = i % 2 === 0;
      const x = fromLeft ? -10 * u - rand() * 30 * u : s.W + 10 * u + rand() * 30 * u;
      const y = range(rand, s.horizon * 0.2, s.groundTop);
      return {
        x,
        y,
        fx: x,
        fy: y,
        wing: s.tint(hsl(hue, 0.85, night ? 0.72 : 0.66), 0.2),
        edge: s.tint(hsl(hue + 0.06, 0.9, night ? 0.8 : 0.76), 0.2),
        hue,
        size: range(rand, 1.1, 1.35),
        phase: rand() * TAU,
        rate: range(rand, 15, 20),
        on: null,
        slot: 0,
        landed: 0,
        ang: 0,
      };
    });
    // Where each sits in the heart they make, spread evenly along its outline.
    const heart = (i: number) => {
      const a = (i / n) * TAU + 0.0001;
      const hx = 16 * Math.pow(Math.sin(a), 3);
      const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      return { x: cx + (hx / 16) * R, y: cy + (hy / 16) * R };
    };
    let hosts: Walker[] = [];
    let age = 0;
    let step = 0;
    let heartGlow = 0;
    return {
      update(dt, t) {
        age += dt;
        if (step === 0 && age > 1.2) {
          step = 1;
          st.lookAt(cx, "sparkle");
        }
        if (step === 1 && age > 5.2) {
          step = 2;
          watch(st, cx, "heart");
        }
        if (step === 2 && age > 8.2) {
          // Each picks someone to land on; two at most on anyone.
          step = 3;
          hosts = calmWalkers(st).slice(0, 5);
          for (const w of hosts) hold(w);
          flies.forEach((f, i) => {
            f.fx = f.x;
            f.fy = f.y;
            if (hosts.length && i < hosts.length * 2) {
              f.on = hosts[i % hosts.length];
              f.slot = i < hosts.length ? 0 : 1;
            }
          });
        }
        if (step === 3) {
          for (const w of hosts) if (holding(st, w)) w.timer = 99;
        }
        if (step === 3 && age > 13.6) {
          // They all lift off together.
          step = 4;
          for (const f of flies) {
            f.fx = f.x;
            f.fy = f.y;
          }
          for (const w of hosts) {
            if (!holding(st, w)) continue;
            w.vz = 55 * u;
            w.happy = 2.5;
            release(st, w, "sparkle");
          }
          watch(st, cx, "sparkle", hosts);
        }
        if (step === 4 && age > 14.6) {
          step = 5;
          st.spark(speaker(st, hosts[0]), undefined, "butterflies");
        }
        heartGlow = win(age, 5, 1.5) * (1 - win(age, 8, 1.2));
        flies.forEach((f, i) => {
          const wob = 1 - f.landed;
          const wx = Math.sin(t * 1.9 + f.phase) * 3.2 * u * wob;
          const wy = Math.cos(t * 2.6 + f.phase * 1.3) * 2.4 * u * wob;
          let gx: number;
          let gy: number;
          let pull = 2.2;
          if (step < 2 || age < 4.6) {
            const a = (i / n) * TAU + age * 1.2;
            gx = cx + Math.cos(a) * R * 1.15;
            gy = cy + Math.sin(a) * R * 0.6;
            pull = age < 3 ? 0.9 : 1.8;
          } else if (step < 3) {
            const h = heart(i);
            const pulse = 1 + Math.sin(age * 4) * 0.04 * heartGlow;
            gx = cx + (h.x - cx) * pulse;
            gy = cy + (h.y - cy) * pulse;
            pull = 2.6;
          } else if (step === 3) {
            const w = f.on;
            if (w && alive(st, w)) {
              const hd = headOf(w, s);
              const k = scaleOf(w, s);
              const top = w.y - w.z - w.lift - w.sp.height * k;
              const side = f.slot === 0 ? -w.dir : w.dir;
              gx = w.x + side * (f.slot === 0 ? 2.5 : 6.5) * k;
              gy = f.slot === 0 ? top - 0.5 * k : lerp(top, hd.y, -0.2) + w.sp.height * k * 0.35;
              const p = win(age, 8.2 + (i % 4) * 0.3, 2.6);
              // A swooping glide down to the perch.
              const sx = lerp(f.fx, gx, p);
              const sy = lerp(f.fy, gy, p) - Math.sin(p * Math.PI) * 14 * u;
              if (p >= 1 && f.landed < 1) {
                if (f.landed === 0 && holding(st, w) && f.slot === 0) {
                  say(w, chance(rand, 0.5) ? "flower" : "heart", 2.2);
                  w.happy = 3;
                }
                f.landed = Math.min(1, f.landed + dt * 3);
              }
              f.ang = lerp(Math.sin(t * 2 + f.phase) * 0.3, 0, f.landed);
              f.x = sx + wx;
              f.y = sy + wy;
              return;
            }
            // Nowhere to land: keep circling over the crowd.
            const a = (i / n) * TAU + age * 1.2;
            gx = cx + Math.cos(a) * R;
            gy = s.groundTop - 18 * u + Math.sin(a) * 6 * u;
          } else {
            // Up and away in a rising spiral.
            f.landed = Math.max(0, f.landed - dt * 4);
            const p = Math.max(0, age - 13.6 - (i % 4) * 0.12);
            const a = (i / n) * TAU + p * 2.2;
            const rise = p * p * 9 * u + p * 12 * u;
            gx = lerp(f.fx, cx + Math.cos(a) * R * 0.8, Math.min(1, p / 2.4));
            gy = f.fy - rise + Math.sin(a) * 4 * u;
            f.x += (gx - f.x) * Math.min(1, dt * 3.5);
            f.y = gy + wy;
            f.ang = Math.sin(t * 2 + f.phase) * 0.35;
            return;
          }
          f.x += (gx + wx - f.x) * Math.min(1, dt * pull);
          f.y += (gy + wy - f.y) * Math.min(1, dt * pull);
          f.ang = clamp((gx - f.x) * 0.04, -0.5, 0.5);
        });
        if (night && step < 4 && rand() < dt * 6) {
          const f = pick(rand, flies);
          st.burst(f.x, f.y, 1, { kind: "sparkle", hue: f.hue, speed: 3 * u, life: 0.8, size: 1.2, layer: "front" });
        }
        const over = age > 15 && flies.every((f) => f.y < -12 * u);
        if (over || age > 24) {
          for (const w of hosts) if (holding(st, w) && w.timer > 50) release(st, w);
          return false;
        }
        return true;
      },
      draw(ctx, layer, t) {
        if (layer === "sky" && heartGlow > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          glow(ctx, cx, cy, R * 1.5, s.tint(rgb(night ? 0xff8ac8 : 0xffb8dc), 0.2), (night ? 0.3 : 0.4) * heartGlow);
          ctx.restore();
        }
        if (layer !== "front") return;
        for (const f of flies) if (f.x > -20 * u && f.x < s.W + 20 * u && f.y > -20 * u) drawFly(ctx, f, t, night, u, 1 - f.landed);
      },
      tap(tx, ty) {
        const hit = flies.find((f) => Math.hypot(f.x - tx, f.y - ty) < 12 * u);
        if (!hit) return false;
        st.sfx("star-chime", hit.x);
        st.burst(hit.x, hit.y, 8, { kind: "sparkle", speed: 16 * u, life: 0.85, hue: hit.hue, layer: "front" });
        return true;
      },
    };
  },
};

// --- a giant turtle far away ------------------------------------------------------------

type TurtleInk = {
  shell: RGB;
  shellLit: RGB;
  scute: RGB;
  rim: RGB;
  skin: RGB;
  skinDark: RGB;
  leaf: RGB;
  leafDark: RGB;
  pine: RGB;
  trunk: RGB;
  wall: RGB;
  roof: RGB;
  gate: RGB;
  lamp: RGB;
  eye: RGB;
};

/** How high the shell's dome stands at x, in turtle units, with the feet at 0. */
const domeY = (x: number) => -10 - 28 * Math.sqrt(Math.max(0, 1 - (x / 35) ** 2));

function drawTurtle(ctx: CanvasRenderingContext2D, x: number, y: number, K: number, dir: number, phase: number, t: number, ink: TurtleInk, lit: boolean, blink: boolean) {
  const leg = (lx: number, off: number, c: RGB) => {
    const sw = Math.sin(phase + off);
    const up = Math.max(0, sw) * 3.2;
    const fx = lx + Math.cos(phase + off) * 3.4;
    ctx.beginPath();
    ctx.moveTo(lx - 4.6, -13);
    ctx.quadraticCurveTo(lx - 5.4, -6, fx - 4.8, -up);
    ctx.lineTo(fx + 4.4, -up);
    ctx.quadraticCurveTo(lx + 5.2, -6, lx + 4.4, -13);
    ctx.closePath();
    ctx.fillStyle = css(c);
    ctx.fill();
    // Toes.
    ctx.fillStyle = css(darken(c, 0.25));
    for (let i = 0; i < 3; i++) ctx.fillRect(fx - 3.6 + i * 2.8, -up - 1, 1.6, 1);
  };
  const bob = -Math.abs(Math.sin(phase)) * 0.9;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(K * dir, K);
  // The far legs, in shadow.
  leg(-15, Math.PI, ink.skinDark);
  leg(25, 0, ink.skinDark);
  ctx.translate(0, bob);
  // Tail.
  ctx.beginPath();
  ctx.moveTo(-33, -15);
  ctx.quadraticCurveTo(-40, -12, -43, -9 + Math.sin(t * 1.5) * 0.8);
  ctx.quadraticCurveTo(-38, -10, -32, -10);
  ctx.closePath();
  ctx.fillStyle = css(ink.skin);
  ctx.fill();
  // Neck and head, nodding with each step.
  const nod = Math.sin(phase * 2) * 0.8;
  ctx.beginPath();
  ctx.moveTo(26, -22);
  ctx.quadraticCurveTo(36, -24 + nod, 41, -23 + nod);
  ctx.lineTo(42, -14 + nod);
  ctx.quadraticCurveTo(34, -12, 27, -11);
  ctx.closePath();
  ctx.fillStyle = css(ink.skin);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(45, -20 + nod, 8.4, 6.4, -0.12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = css(ink.eye);
  if (blink) ctx.fillRect(46, -22.6 + nod, 3, 0.7);
  else {
    ctx.beginPath();
    ctx.arc(47.6, -22.4 + nod, 1.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css([255, 255, 255], 0.85);
    ctx.beginPath();
    ctx.arc(48, -23, 0.55, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = css(ink.skinDark);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(48, -17.4 + nod);
  ctx.quadraticCurveTo(50.5, -16.6 + nod, 52.6, -18 + nod);
  ctx.stroke();
  // The shell.
  ctx.beginPath();
  ctx.moveTo(-36, -11);
  for (let i = 0; i <= 24; i++) {
    const sx = -35 + (70 * i) / 24;
    ctx.lineTo(sx, domeY(sx));
  }
  ctx.lineTo(36, -11);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -38, 0, -10);
  g.addColorStop(0, css(ink.shellLit));
  g.addColorStop(1, css(ink.shell));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = css(ink.scute);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const sx of [-22, -8, 8, 22]) {
    ctx.moveTo(sx, -11);
    ctx.lineTo(sx * 0.8, -22);
    ctx.lineTo(sx * 0.55, -40);
  }
  ctx.moveTo(-36, -22);
  ctx.quadraticCurveTo(0, -26, 36, -22);
  ctx.stroke();
  ctx.restore();
  // The rim.
  ctx.beginPath();
  ctx.ellipse(0, -11, 37, 3, 0, 0, TAU);
  ctx.fillStyle = css(ink.rim);
  ctx.fill();
  // The little world on its back: trees, a hut with a smoking chimney, a tiny gate.
  const tree = (tx: number, h: number, round: boolean, sway: number) => {
    const by = domeY(tx) + 1.5;
    ctx.fillStyle = css(ink.trunk);
    ctx.fillRect(tx - 0.7, by - h * 0.45, 1.4, h * 0.45);
    const lean = Math.sin(t * 1.3 + sway) * 0.6;
    if (round) {
      ctx.fillStyle = css(ink.leafDark);
      ctx.beginPath();
      ctx.arc(tx + lean, by - h * 0.62, h * 0.36, 0, TAU);
      ctx.fill();
      ctx.fillStyle = css(ink.leaf);
      ctx.beginPath();
      ctx.arc(tx - h * 0.08 + lean, by - h * 0.7, h * 0.27, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = css(ink.pine);
      for (let i = 0; i < 3; i++) {
        const ty = by - h * (0.3 + i * 0.24);
        const w = h * (0.34 - i * 0.08);
        ctx.beginPath();
        ctx.moveTo(tx - w + lean * i * 0.4, ty);
        ctx.lineTo(tx + lean * (i + 1) * 0.4, ty - h * 0.36);
        ctx.lineTo(tx + w + lean * i * 0.4, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
  };
  tree(-21, 13, false, 0);
  tree(-12, 15, true, 1);
  tree(17, 12, true, 2);
  tree(-28, 9, false, 3);
  // The gate.
  const gx = 25;
  const gy = domeY(gx) + 1;
  ctx.fillStyle = css(ink.gate);
  ctx.fillRect(gx - 2.4, gy - 6, 0.9, 6);
  ctx.fillRect(gx + 1.5, gy - 6, 0.9, 6);
  ctx.fillRect(gx - 3.4, gy - 6.8, 6.8, 1);
  ctx.fillRect(gx - 2.8, gy - 5, 5.6, 0.7);
  // The hut.
  const hx = 3;
  const hy = domeY(hx) + 1.2;
  ctx.fillStyle = css(ink.wall);
  ctx.fillRect(hx - 6, hy - 7, 12, 7);
  ctx.fillStyle = css(ink.roof);
  ctx.beginPath();
  ctx.moveTo(hx - 8.5, hy - 6.5);
  ctx.lineTo(hx, hy - 13.5);
  ctx.lineTo(hx + 8.5, hy - 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(hx + 3, hy - 14, 2, 4.5);
  ctx.fillStyle = css(ink.lamp, lit ? 1 : 0.55);
  ctx.fillRect(hx - 3.6, hy - 5.2, 3, 2.8);
  ctx.fillStyle = css(darken(ink.wall, 0.45));
  ctx.fillRect(hx + 1.6, hy - 4.6, 2.4, 4.6);
  ctx.restore();
}

const turtle: Surprise = {
  id: "turtle",
  line: "A giant turtle is walking by far away",
  fits: (s) => s.wx.fog < 0.5,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const K = skyScale(s) * 1.12;
    const dir: 1 | -1 = chance(rand, 0.5) ? 1 : -1;
    const half = 56 * K;
    const total = s.W + half * 2;
    const secs = 22;
    const speed = total / secs;
    let x = dir > 0 ? -half : s.W + half;
    // Its feet sink a little below the horizon, so nearer hills hide them as it walks.
    const y = s.horizon + (s.groundTop - s.horizon) * 0.28;
    const far = (hex: number, k = 0.3) => s.tint(mix(rgb(hex), s.haze, k), 0.8);
    const ink: TurtleInk = {
      shell: far(0x557a52),
      shellLit: far(0x86a86a),
      scute: far(0x3e5c3c, 0.25),
      rim: far(0xc8b47a),
      skin: far(0x9ab27a),
      skinDark: far(0x6a8456),
      leaf: far(0x7ac86a),
      leafDark: far(0x4a9a52),
      pine: far(0x3a8060),
      trunk: far(0x7a5a3a),
      wall: far(0xf0dcb0),
      roof: far(0xb05a3a),
      gate: far(0xe0503a, 0.2),
      lamp: s.light.windows ? rgb(0xffd890) : far(0x5a4a3a),
      eye: far(0x2a2a2a, 0.15),
    };
    const lit = s.light.windows;
    const puffs: { x: number; y: number; r: number; age: number }[] = [];
    const birds: { x: number; y: number; vx: number; vy: number; ph: number }[] = [];
    let age = 0;
    let phase = 0;
    let lastSin = 0;
    let puffIn = 0;
    let blinkIn = 2;
    let blink = 0;
    let step = 0;
    let sitter: Walker | null = null;
    const across = () => (dir > 0 ? x / s.W : 1 - x / s.W);
    return {
      update(dt) {
        age += dt;
        x += dir * speed * dt;
        phase += (dt * TAU) / 2.8;
        // Each footfall: a gentle shake, and sometimes someone wobbles.
        const sn = Math.sin(phase);
        if ((lastSin > 0 && sn <= 0) || (lastSin < 0 && sn >= 0)) {
          if (x > -half * 0.6 && x < s.W + half * 0.6) {
            st.shake(0.45);
            st.sfx("turtle-step", x);
            if (step >= 1 && chance(rand, 0.35)) {
              const w = calmWalker(st);
              if (w && w !== sitter && w.z === 0) {
                w.vz = 32 * u;
                if (!w.bubble) say(w, pick(rand, ["sweat", "question", "note"] as const), 1.2);
              }
            }
          }
        }
        lastSin = sn;
        blinkIn -= dt;
        if (blinkIn <= 0) {
          blink = 0.18;
          blinkIn = range(rand, 2.5, 5);
        }
        blink -= dt;
        if (step === 0 && across() > 0.12) {
          step = 1;
          st.lookAt(x, "alert");
        }
        if (step === 1 && across() > 0.4) {
          // Birds lift off the little forest on its back.
          step = 2;
          for (let i = 0; i < 5; i++) {
            birds.push({ x: x - dir * 16 * K + range(rand, -6, 6) * K, y: y - 40 * K + range(rand, -3, 3) * K, vx: dir * range(rand, 6, 14) * u + range(rand, -8, 8) * u, vy: -range(rand, 7, 12) * u, ph: rand() * TAU });
          }
          sitter = calmWalker(st);
          if (sitter) {
            hold(sitter, x >= sitter.x ? 1 : -1);
            sitter.state = "sit";
            say(sitter, "heart", 2.2);
          }
          watch(st, x, "sparkle", [sitter]);
        }
        if (sitter && alive(st, sitter) && sitter.state === "sit") sitter.timer = 99;
        if (step === 2 && across() > 0.68) {
          step = 3;
          st.spark(speaker(st, sitter), undefined, "turtle");
        }
        if (step === 3 && across() > 0.86) {
          step = 4;
          if (alive(st, sitter) && sitter.state === "sit") release(st, sitter, "note");
          sitter = null;
        }
        puffIn -= dt;
        if (puffIn <= 0) {
          puffIn = 0.7;
          const bob = -Math.abs(Math.sin(phase)) * 0.9;
          puffs.push({ x: x + dir * 7 * K, y: y + (domeY(3) - 13 + bob) * K, r: 1.6 * K, age: 0 });
        }
        for (const p of puffs) {
          p.age += dt;
          p.y -= 4 * u * dt;
          p.x += (s.wind * 0.4 - dir * 2) * dt;
          p.r += 1.2 * K * dt;
        }
        while (puffs.length && puffs[0].age > 3) puffs.shift();
        for (const b of birds) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy *= 1 - dt * 0.3;
        }
        const gone = dir > 0 ? x > s.W + half * 1.05 : x < -half * 1.05;
        if (gone) {
          if (alive(st, sitter) && sitter.state === "sit") release(st, sitter);
          return false;
        }
        return true;
      },
      draw(ctx, layer, t) {
        if (layer !== "far") return;
        ctx.fillStyle = css(darken(s.haze, 0.45), 0.28);
        ctx.beginPath();
        ctx.ellipse(x + dir * 4 * K, y, 46 * K, 3.2 * K, 0, 0, TAU);
        ctx.fill();
        drawTurtle(ctx, x, y, K, dir, phase, t, ink, lit, blink > 0);
        for (const p of puffs) {
          ctx.fillStyle = css(far(0xf4f4f4, 0.2), 0.32 * (1 - p.age / 3));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, TAU);
          ctx.fill();
        }
        ctx.strokeStyle = css(far(0x3a3a4a, 0.3));
        ctx.lineWidth = 0.7;
        for (const b of birds) {
          const f = Math.sin(t * 12 + b.ph) * 1.2 * u;
          ctx.beginPath();
          ctx.moveTo(b.x - 2 * u, b.y - f);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(b.x + 2 * u, b.y - f);
          ctx.stroke();
        }
      },
      tap(tx, ty) {
        if (Math.abs(tx - x) > half * 0.9 || ty < y - 48 * K || ty > y + 4 * K) return false;
        st.shake(0.5);
        st.sfx("turtle-step", x);
        st.burst(tx, ty, 8, { kind: "sparkle", speed: 12 * u, life: 0.85, hue: 0.32, layer: "far" });
        return true;
      },
    };
  },
};

// --- an airship ---------------------------------------------------------------------------

type ShipInk = { cloth: RGB; clothLit: RGB; clothDark: RGB; stripe: RGB; wood: RGB; woodDark: RGB; cabin: RGB; brass: RGB; rope: RGB; flag: RGB; window: RGB; skin: RGB; coats: RGB[] };

function drawAirship(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, dir: number, t: number, ink: ShipInk, lit: boolean, wave: number) {
  const L = 32;
  const H = 10.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * dir, k);
  // Ropes from the envelope down to the gondola.
  ctx.strokeStyle = css(ink.rope);
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  for (const [ax, gx] of [
    [-14, -11],
    [-4, -4],
    [6, 4],
    [15, 11],
  ]) {
    ctx.moveTo(ax, H * 0.78);
    ctx.lineTo(gx, H + 6);
  }
  ctx.stroke();
  // Tail fins behind the envelope.
  const fin = (sy: number) => {
    ctx.beginPath();
    ctx.moveTo(-L + 7, sy * 2);
    ctx.lineTo(-L - 3, sy * 10.5);
    ctx.lineTo(-L - 5.5, sy * 10);
    ctx.lineTo(-L + 1, sy * 1);
    ctx.closePath();
    ctx.fillStyle = css(ink.stripe);
    ctx.fill();
  };
  fin(-1);
  fin(1);
  // The envelope.
  ctx.beginPath();
  ctx.moveTo(L, 0);
  ctx.bezierCurveTo(L, -H * 1.05, L * 0.2, -H, -L * 0.45, -H * 0.78);
  ctx.quadraticCurveTo(-L * 1.02, -H * 0.5, -L, 0);
  ctx.quadraticCurveTo(-L * 1.02, H * 0.5, -L * 0.45, H * 0.78);
  ctx.bezierCurveTo(L * 0.2, H, L, H * 1.05, L, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -H, 0, H);
  g.addColorStop(0, css(ink.clothLit));
  g.addColorStop(0.55, css(ink.cloth));
  g.addColorStop(1, css(ink.clothDark));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Gores: curved seams, with two bold stripes.
  ctx.strokeStyle = css(ink.clothDark, 0.5);
  ctx.lineWidth = 0.4;
  for (let i = -3; i <= 3; i++) {
    const sx = i * 8;
    ctx.beginPath();
    ctx.moveTo(sx + 3, -H);
    ctx.quadraticCurveTo(sx - 1, 0, sx + 3, H);
    ctx.stroke();
  }
  ctx.fillStyle = css(ink.stripe);
  for (const sx of [-14, 12]) {
    ctx.beginPath();
    ctx.moveTo(sx + 2, -H);
    ctx.quadraticCurveTo(sx - 2, 0, sx + 2, H);
    ctx.lineTo(sx + 6, H);
    ctx.quadraticCurveTo(sx + 2, 0, sx + 6, -H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = css([255, 255, 255], 0.35);
  ctx.beginPath();
  ctx.ellipse(6, -H * 0.55, L * 0.5, H * 0.16, -0.03, 0, TAU);
  ctx.fill();
  ctx.restore();
  // A brass cap on the nose.
  ctx.fillStyle = css(ink.brass);
  ctx.beginPath();
  ctx.arc(L - 0.6, 0, 1.6, 0, TAU);
  ctx.fill();
  // A side engine pod with its propeller.
  const prop = (px: number, py: number, r: number) => {
    const spin = Math.abs(Math.cos(t * 31));
    ctx.fillStyle = css(ink.brass, 0.25);
    ctx.beginPath();
    ctx.ellipse(px, py, 0.9, r, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = css(ink.woodDark);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(px, py - r * spin);
    ctx.lineTo(px, py + r * spin);
    ctx.stroke();
  };
  ctx.fillStyle = css(ink.brass);
  ctx.beginPath();
  ctx.ellipse(-6, H * 0.9, 4, 1.6, 0, 0, TAU);
  ctx.fill();
  prop(-10.4, H * 0.9, 3);
  // The gondola: a little wooden boat with a cabin.
  const gy = H + 6;
  ctx.fillStyle = css(ink.cabin);
  ctx.fillRect(-8, gy - 4.5, 15, 4.5);
  ctx.fillStyle = css(ink.woodDark);
  ctx.fillRect(-8.6, gy - 5.2, 16.2, 0.9);
  for (let i = 0; i < 4; i++) {
    const wx = -6.6 + i * 3.6;
    if (lit) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      glow(ctx, wx + 0.9, gy - 2.4, 3.6, ink.window, 0.35);
      ctx.restore();
    }
    ctx.fillStyle = css(ink.window);
    ctx.fillRect(wx, gy - 3.4, 1.9, 2);
  }
  // Crew on the open deck at the front, one waving.
  ink.coats.forEach((coat, i) => {
    const cx = 9 + i * 3.2;
    const cy = gy - 1;
    ctx.fillStyle = css(coat);
    ctx.fillRect(cx - 1, cy - 3, 2, 3);
    ctx.fillStyle = css(ink.skin);
    ctx.beginPath();
    ctx.arc(cx, cy - 4.1, 1.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(i === 0 ? ink.woodDark : ink.stripe);
    ctx.fillRect(cx - 1.3, cy - 5.4, 2.6, 0.8);
    const a = i === 0 ? -1.2 - Math.abs(Math.sin(t * 7)) * 0.9 * wave - (1 - wave) * 0.2 : -0.3 - (i === 1 ? Math.max(0, Math.sin(t * 6 + 1)) * 1.2 * wave : 0);
    ctx.strokeStyle = css(coat);
    ctx.lineWidth = 0.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx + 0.6, cy - 2.6);
    ctx.lineTo(cx + 0.6 + Math.cos(a) * 2.4, cy - 2.6 + Math.sin(a) * 2.4);
    ctx.stroke();
  });
  // The hull.
  ctx.beginPath();
  ctx.moveTo(-12, gy);
  ctx.lineTo(17, gy);
  ctx.quadraticCurveTo(16, gy + 3.6, 11, gy + 4);
  ctx.lineTo(-8, gy + 4);
  ctx.quadraticCurveTo(-11.5, gy + 3, -12, gy);
  ctx.closePath();
  ctx.fillStyle = css(ink.wood);
  ctx.fill();
  ctx.fillStyle = css(ink.woodDark);
  ctx.fillRect(-12, gy, 29, 0.8);
  ctx.fillRect(-9, gy + 2, 22, 0.4);
  prop(-13.4, gy + 1.6, 2.6);
  // A pennant streaming from the tail.
  ctx.strokeStyle = css(ink.woodDark);
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-L - 4.5, -9.5);
  ctx.lineTo(-L - 4.5, -14);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-L - 4.5, -14);
  ctx.quadraticCurveTo(-L - 8, -13 + Math.sin(t * 5) * 0.8, -L - 12, -12.6 + Math.sin(t * 5 + 1) * 1);
  ctx.lineTo(-L - 4.5, -11.4);
  ctx.closePath();
  ctx.fillStyle = css(ink.flag);
  ctx.fill();
  if (lit) {
    // Running lights at nose and tail.
    const on = Math.sin(t * 4) > 0;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    glow(ctx, L + 0.6, 0, 3.4, rgb(0x7aff9a), on ? 0.7 : 0.25);
    glow(ctx, -L - 5, 10, 3.4, rgb(0xff6a5a), on ? 0.25 : 0.7);
    ctx.restore();
  }
  ctx.restore();
}

const airship: Surprise = {
  id: "airship",
  line: "An airship is passing overhead",
  fits: (s) => !s.light.dark && s.wx.precip === "none" && s.wx.fog < 0.5,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const k = skyScale(s) * 1.05;
    const dir: 1 | -1 = s.wind > 0 ? 1 : s.wind < 0 ? -1 : chance(rand, 0.5) ? 1 : -1;
    const half = 48 * k;
    const secs = 19;
    const speed = (s.W + half * 2) / secs;
    let x = dir > 0 ? -half : s.W + half;
    const base = clamp(s.horizon * 0.34, 16 * k, s.horizon - 28 * k);
    let y = base;
    const lit = s.light.lamps || s.light.windows;
    const tint = (hex: number, a = 0.3) => s.tint(rgb(hex), a);
    const palette = pick(rand, [
      [0xf6ecd8, 0xd8443a, 0xd8443a],
      [0xf2f0ea, 0x2f8ab8, 0xffc83a],
      [0xffe8d0, 0x3aa87a, 0xe8604a],
    ] as const);
    const cloth = tint(palette[0]);
    const ink: ShipInk = {
      cloth,
      clothLit: lighten(cloth, 0.35),
      clothDark: darken(cloth, 0.22),
      stripe: tint(palette[1]),
      wood: tint(0x9a6a40),
      woodDark: tint(0x5a3a24),
      cabin: tint(0xe8d2a8),
      brass: tint(0xd8a84a),
      rope: tint(0x6a5a4a),
      flag: tint(palette[2]),
      window: lit ? rgb(0xffd890) : tint(0x9ac8e8),
      skin: tint(0xffdcc4),
      coats: [tint(0x3a5a9a), tint(0xd8604a), tint(0x5aa86a)],
    };
    let age = 0;
    let step = 0;
    let wave = 0;
    const wavers: Walker[] = [];
    const across = () => (dir > 0 ? x / s.W : 1 - x / s.W);
    return {
      update(dt, t) {
        age += dt;
        x += dir * speed * dt;
        y = base + Math.sin(t * 0.9) * 1.6 * k;
        if (step === 0 && across() > 0.18) {
          step = 1;
          st.lookAt(x, "alert");
        }
        if (step === 1 && across() > 0.38) {
          // The crew waves, and a few wave back.
          step = 2;
          for (const w of calmWalkers(st).slice(0, 3)) {
            wavers.push(w);
            hold(w, x >= w.x ? 1 : -1);
            w.happy = 4;
            w.vz = 40 * u;
            say(w, pick(rand, ["heart", "note", "sparkle"] as const), 2.2, range(rand, 0, 0.4));
          }
        }
        if (step === 2 && across() > 0.5) {
          // Paper streamers from the deck.
          step = 3;
          st.sfx("airship-horn", x);
          st.burst(x + dir * 10 * k, y + 16 * k, 26, { kind: "confetti", speed: 22 * u, life: 2.6, gravity: 22 * u, up: 6 * u, layer: "front" });
          const d = wavers.find((w) => holding(st, w));
          if (d) st.dance(d, 3);
        }
        if (step === 3 && across() > 0.68) {
          step = 4;
          for (const w of wavers) if (holding(st, w)) release(st, w);
          st.spark(speaker(st, wavers[0]), undefined, "airship");
        }
        for (const w of wavers) if (holding(st, w) && step < 4) w.timer = 99;
        wave = clamp(wave + (step >= 1 && step < 4 ? dt : -dt) * 1.5, 0, 1);
        const gone = dir > 0 ? x > s.W + half : x < -half;
        if (gone) {
          for (const w of wavers) if (holding(st, w) && w.timer > 50) release(st, w);
          return false;
        }
        return true;
      },
      draw(ctx, layer, t) {
        if (layer === "ground" && !s.light.lamps) {
          // Its soft shadow sliding over the ground.
          const gy = (s.groundTop + s.bandBottom) / 2;
          ctx.fillStyle = css([10, 20, 40], 0.06);
          ctx.beginPath();
          ctx.ellipse(x - dir * 12 * u, gy, 30 * k, 3.4 * u, 0, 0, TAU);
          ctx.fill();
        }
        if (layer === "sky") drawAirship(ctx, x, y, k, dir, t, ink, lit, wave);
      },
      tap(tx, ty) {
        if (Math.abs(tx - x) > 36 * k || Math.abs(ty - y) > 20 * k) return false;
        wave = 1;
        st.sfx("airship-horn", x);
        st.burst(x + dir * 10 * k, y + 14 * k, 14, { kind: "confetti", speed: 18 * u, life: 2, gravity: 18 * u, up: 4 * u, layer: "front" });
        return true;
      },
    };
  },
};

// --- a star that falls and says hello -------------------------------------------------------

/** A plump five-pointed star with a soft glow, centered at x, y. */
function drawStar5(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number, body: RGB, a: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, x, y, r * 4.2, body, 0.55 * a);
  ctx.restore();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = spin - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.5 : r;
    const px = x + Math.cos(ang) * rr;
    const py = y + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = css(body, a);
  ctx.lineJoin = "round";
  ctx.strokeStyle = css(body, a);
  ctx.lineWidth = r * 0.3;
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = css([255, 255, 255], 0.8 * a);
  ctx.beginPath();
  ctx.arc(x - r * 0.18, y - r * 0.2, r * 0.22, 0, TAU);
  ctx.fill();
}

const starfall: Surprise = {
  id: "starfall",
  line: "A star fell and came to say hello",
  fits: (s) => s.light.dark && s.light.stars > 0.3 && s.wx.veil < 0.35,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const lx = s.W * range(rand, 0.3, 0.7);
    const ly = (s.bandTop + s.bandBottom) / 2;
    const side = lx < s.W / 2 ? 1 : -1;
    const sx = clamp(lx + side * s.W * 0.32, s.W * 0.08, s.W * 0.92);
    const sy = Math.max(8 * u, s.horizon * 0.22);
    const body = rgb(0xffe27a);
    const trail: { x: number; y: number }[] = [];
    let px = sx;
    let py = sy;
    let guest: Walker | null = null;
    let crowd: Walker[] = [];
    let ring = -1;
    let age = 0;
    let step = 0;
    let hopIn = 0;
    // After it lets go of the walkers' world: the light that rises home.
    let home: { x0: number; y0: number; x1: number; y1: number; t0: number } | null = null;
    const ground = () => (guest ? guest.y : ly);
    return {
      update(dt, t) {
        age += dt;
        if (step === 0 && age > 0.6) {
          step = 1;
          st.lookAt(sx, "star");
        }
        if (age > 1 && age < 2.9) {
          // The fall: across first, then down, faster and faster.
          const q = Math.pow((age - 1) / 1.9, 1.5);
          const a = 1 - q;
          px = a * a * sx + 2 * a * q * lx + q * q * lx;
          py = a * a * sy + 2 * a * q * sy + q * q * (ly - 6 * u);
          trail.unshift({ x: px, y: py });
          if (trail.length > 16) trail.pop();
          if (rand() < dt * 18) st.burst(px, py, 1, { kind: "sparkle", hue: 0.13, speed: 6 * u, life: 0.7, size: 1.4, layer: "front" });
        } else if (trail.length) trail.pop();
        if (step === 1 && age >= 2.9) {
          // It lands, and a twinkle stands up where it fell.
          step = 2;
          ring = 0;
          trail.length = 0;
          st.shake(0.6);
          st.sfx("star-chime", lx);
          st.burst(lx, ly - 6 * u, 26, { kind: "sparkle", hue: 0.13, speed: 30 * u, life: 1.1, layer: "front" });
          guest = st.join({ species: "twinkle", guest: true, x: lx });
          guest.y = ly;
          guest.laneY = ly;
          hold(guest, lx < s.W / 2 ? 1 : -1);
          guest.flash = 1.2;
          guest.happy = 2;
          say(guest, "star", 2.2, 0.6);
          st.lookAt(lx, "alert");
        }
        if (ring >= 0) ring += dt;
        if (step === 2 && age > 4.6) {
          step = 3;
          crowd = st.gather(lx, 6.5, 24);
        }
        if (step === 3 && age > 7) {
          step = 4;
          crowd.forEach((w, i) => say(w, i % 2 ? "heart" : "question", 2, 0.5 + i * 0.35));
          if (holding(st, guest)) say(guest, "heart", 2.4);
        }
        if (step >= 2 && step < 6 && guest) {
          if (holding(st, guest)) {
            // It waves with both arms and bounces with joy.
            guest.timer = 99;
            guest.happy = 1;
            hopIn -= dt;
            if (hopIn <= 0 && step < 5) {
              hopIn = range(rand, 1.2, 1.9);
              guest.vz = 42 * u;
              guest.dir = guest.dir > 0 ? -1 : 1;
            }
          } else if (strayed(st, guest)) {
            // Something else took it over: it walks off instead.
            sendOff(st, guest);
            guest = null;
            step = 7;
          }
        }
        if (step === 4 && age > 10.4) {
          step = 5;
          st.spark(speaker(st, crowd[0]), undefined, "starfall");
          if (holding(st, guest)) say(guest, "sparkle", 2.4);
        }
        if (step === 5 && age > 11.6) {
          step = 6;
          watch(st, lx, "sparkle", [guest]);
        }
        if (step === 6 && guest) {
          if (holding(st, guest)) {
            guest.timer = 99;
            guest.happy = 1;
            const p = win(age, 11.6, 3.4);
            const k = scaleOf(guest, s);
            guest.lift = p * Math.max(0, guest.y - s.horizon * 0.55);
            guest.spin = Math.sin(t * 2) * 0.15 * p;
            if (rand() < dt * 10) st.burst(guest.x, guest.y - guest.lift - guest.sp.height * k * 0.3, 1, { kind: "sparkle", hue: 0.13, speed: 5 * u, life: 0.8, size: 1.3, layer: "front" });
            if (p >= 1) {
              // High enough: it turns back into a star and goes home.
              const cy = guest.y - guest.lift - guest.sp.height * k * 0.5;
              home = { x0: guest.x, y0: cy, x1: clamp(guest.x + side * 10 * u, 8 * u, s.W - 8 * u), y1: sy, t0: age };
              st.burst(guest.x, cy, 18, { kind: "sparkle", hue: 0.13, speed: 18 * u, life: 1, layer: "front" });
              const i = st.walkers.indexOf(guest);
              if (i >= 0) st.walkers.splice(i, 1);
              guest = null;
              step = 7;
            }
          } else if (strayed(st, guest)) {
            sendOff(st, guest);
            guest = null;
            step = 7;
          }
        }
        if (home) {
          const p = ease((age - home.t0) / 2.2);
          px = lerp(home.x0, home.x1, p);
          py = lerp(home.y0, home.y1, p) - Math.sin(p * Math.PI) * 6 * u;
        }
        const done = step === 7 && (!home || age - home.t0 > 3.6) && !trail.length;
        if (done || age > 26) {
          if (alive(st, guest)) sendOff(st, guest);
          return false;
        }
        return true;
      },
      draw(ctx, layer, t) {
        if (layer === "sky") {
          // The star before it falls, brightening.
          if (age < 1.1) {
            const a = win(age, 0, 0.8);
            drawStar5(ctx, sx, sy, (0.8 + a * 1.6) * u, t * 0.6, body, 0.4 + 0.6 * a);
          }
          if (home) {
            const p = clamp((age - home.t0) / 2.2, 0, 1);
            const settle = clamp((age - home.t0 - 2.2) / 1.4, 0, 1);
            const r = lerp(3.4 * u, 1.1 * u, p) * (1 - settle * 0.4);
            drawStar5(ctx, px, py, r, t * 2 * (1 - p), body, 1 - settle * 0.55);
          }
          return;
        }
        if (layer === "ground" && ring >= 0 && ring < 1.4) {
          const a = 1 - ring / 1.4;
          ctx.strokeStyle = css(rgb(0xfff0a0), 0.7 * a);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(lx, ground(), (4 + ring * 26) * u, (1.2 + ring * 6) * u, 0, 0, TAU);
          ctx.stroke();
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          glow(ctx, lx, ground() - 4 * u, 22 * u, rgb(0xffe08a), 0.45 * a);
          ctx.restore();
        }
        if (layer !== "front" || trail.length < 2) return;
        ctx.lineCap = "round";
        for (let i = 1; i < trail.length; i++) {
          const a = 1 - i / trail.length;
          ctx.strokeStyle = css(rgb(0xfff2b0), 0.8 * a);
          ctx.lineWidth = (0.6 + 2.4 * a) * u;
          ctx.beginPath();
          ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
          ctx.lineTo(trail[i].x, trail[i].y);
          ctx.stroke();
        }
        drawStar5(ctx, trail[0].x, trail[0].y, 3 * u, t * 9, body, 1);
      },
      tap(tx, ty) {
        const hitTrail = trail.length > 0 && Math.hypot(tx - trail[0].x, ty - trail[0].y) < 16 * u;
        const hitHome = !!home && Math.hypot(tx - px, ty - py) < 16 * u;
        if (!hitTrail && !hitHome) return false;
        st.sfx("star-chime", tx);
        st.burst(tx, ty, 12, { kind: "sparkle", hue: 0.13, speed: 20 * u, life: 0.9, layer: "front" });
        return true;
      },
    };
  },
};

// --- paper cranes ----------------------------------------------------------------------------

type Crane = { dx: number; dy: number; ph: number; rate: number; paper: RGB; x: number; y: number; ang: number; layer: "sky" | "front"; size: number; grow: number; face: 1 | -1; done: boolean };

function poly(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], c: RGB) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = css(c);
  ctx.fill();
}

/** A folded paper crane in flight, facing +x, its wings at `f` (1 up, -1 down). */
function drawCrane(ctx: CanvasRenderingContext2D, c: Crane, k: number, dir: number, f: number) {
  const lit = lighten(c.paper, 0.22);
  const shade = darken(c.paper, 0.18);
  const deep = darken(c.paper, 0.32);
  const m = k * c.size * c.grow;
  const d = dir * c.face;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(m * d, m);
  ctx.rotate(c.ang * d);
  // The far wing, in shade.
  poly(ctx, [[-1.6, -0.5], [1.2, -0.5], [-1.8 + f * 0.6, -0.8 - 6.4 * f]], deep);
  // Tail and neck, each a thin fold rising from the body.
  poly(ctx, [[-1.2, 0.5], [-2.6, 0.1], [-6.6, -3.4]], shade);
  poly(ctx, [[1.2, 0.5], [2.6, 0.1], [6, -3.4]], shade);
  poly(ctx, [[6, -3.4], [7.6, -2.6], [6.4, -2.7]], deep);
  // The body: two facets of a diamond.
  poly(ctx, [[-2.6, 0.1], [0, -0.9], [0, 1.7]], c.paper);
  poly(ctx, [[0, -0.9], [2.6, 0.1], [0, 1.7]], shade);
  // The near wing, catching the light, with its crease.
  const tip: [number, number] = [-1.2 + f * 0.4, -1 - 7.4 * f];
  poly(ctx, [[-1.8, -0.4], [1.6, -0.4], tip], f > 0 ? lit : shade);
  ctx.strokeStyle = css(deep, 0.5);
  ctx.lineWidth = 0.25;
  ctx.beginPath();
  ctx.moveTo(0, -0.4);
  ctx.lineTo(tip[0], tip[1]);
  ctx.stroke();
  ctx.restore();
}

const PAPERS = [0xf25a6a, 0xffb0c8, 0xffc83a, 0x3ab8b0, 0x9a8af0, 0xfafafa, 0xf28a3a, 0x5a9ae8, 0x7ad070];

const cranes: Surprise = {
  id: "cranes",
  line: "Paper cranes are flying over",
  fits: (s) => s.wx.precip !== "rain" && s.wx.precip !== "storm",
  start(st) {
    const s = st.scene;
    const u = s.u;
    const k = skyScale(s) * 1.45;
    const dir: 1 | -1 = s.wind > 0 ? 1 : s.wind < 0 ? -1 : chance(rand, 0.5) ? 1 : -1;
    const n = 9;
    const papers = [...PAPERS].sort(() => rand() - 0.5);
    const flock: Crane[] = Array.from({ length: n }, (_, i) => {
      const row = Math.ceil(i / 2);
      const side = i % 2 ? 1 : -1;
      return {
        dx: -row * 11 * k + range(rand, -2, 2) * k,
        dy: side * row * 3.8 * k + range(rand, -1.5, 1.5) * k,
        ph: rand() * TAU,
        rate: range(rand, 4.2, 5.4),
        paper: s.tint(rgb(papers[i % papers.length]), 0.3),
        x: 0,
        y: 0,
        ang: 0,
        layer: "sky",
        size: i === 0 ? 1.1 : range(rand, 0.85, 1),
        grow: 1,
        face: 1,
        done: false,
      };
    });
    const tailLen = Math.ceil((n - 1) / 2) * 11 * k + 12 * k;
    const speed = (s.W + tailLen + 24 * k) / 15;
    // Low enough that the top of the V keeps its wings in the frame in a short wide sky.
    const base = clamp(s.horizon * 0.4, 27 * k, s.horizon - 20 * k);
    let lead = dir > 0 ? -10 * k : s.W + 10 * k;
    // The last crane peels off to loop around someone.
    const diver = flock[n - 1];
    let friend: Walker | null = null;
    let dive: { t0: number; x0: number; y0: number } | null = null;
    let diveAt = 0;
    let age = 0;
    let step = 0;
    const across = () => (dir > 0 ? lead / s.W : 1 - lead / s.W);
    return {
      update(dt, t) {
        age += dt;
        lead += dir * speed * dt;
        for (const c of flock) {
          if (c === diver && (dive || c.done)) continue;
          const nx = lead + dir * c.dx + Math.sin(t * 0.7 + c.ph) * 2 * k;
          const ny = base + c.dy + Math.sin(t * 1.4 + c.ph) * 1.6 * k + Math.sin(lead * 0.02) * 4 * k;
          c.ang = clamp(Math.atan2(ny - c.y, Math.abs(nx - c.x) + 0.001) * 0.6, -0.4, 0.4);
          c.x = nx;
          c.y = ny;
          c.layer = "sky";
        }
        if (step === 0 && across() > 0.2) {
          step = 1;
          st.lookAt(lead, "sparkle");
        }
        if (step === 1 && across() > 0.42) {
          step = 2;
          friend = calmWalker(st);
          if (friend) {
            hold(friend, diver.x >= friend.x ? 1 : -1);
            say(friend, "alert", 1.6);
            dive = { t0: age, x0: diver.x, y0: diver.y };
            diveAt = age;
          }
        }
        if (dive) {
          const p = (age - dive.t0) / 6;
          const hx = alive(st, friend) ? friend.x : s.W / 2;
          const hk = alive(st, friend) ? scaleOf(friend, s) : u;
          const hy = alive(st, friend) ? friend.y - friend.sp.height * hk - 9 * u : s.bandTop - 20 * u;
          let nx: number;
          let ny: number;
          if (p < 0.35) {
            // Down in a long glide.
            const q = ease(p / 0.35);
            nx = lerp(dive.x0, hx - dir * 14 * u, q);
            ny = lerp(dive.y0, hy, q) - Math.sin(q * Math.PI) * 6 * u;
          } else if (p < 0.72) {
            // Once around their head.
            const q = (p - 0.35) / 0.37;
            const a = Math.PI + dir * q * TAU;
            nx = hx + Math.cos(a) * 14 * u;
            ny = hy + Math.sin(a) * 4 * u;
          } else {
            // And back up after the others.
            const q = (p - 0.72) / 0.28;
            nx = hx - dir * 14 * u + dir * q * q * s.W * 0.9;
            ny = lerp(hy, base - 6 * k, ease(Math.min(1, q * 1.4)));
          }
          const vx = nx - diver.x;
          diver.ang = clamp(Math.atan2(ny - diver.y, Math.abs(vx) + 0.001) * 0.8, -0.6, 0.6);
          // Heading the other way while it loops back, and bigger as it comes near.
          if (Math.abs(vx) > 0.01) diver.face = vx * dir < 0 ? -1 : 1;
          diver.grow = 1 + 0.7 * clamp((ny - base) / Math.max(1, hy - base), 0, 1);
          diver.x = nx;
          diver.y = ny;
          diver.layer = ny > s.horizon - 6 * u ? "front" : "sky";
          if (step === 2 && p > 0.4) {
            step = 3;
            if (holding(st, friend)) {
              st.dance(friend, 3.4);
              say(friend, "heart", 2.2);
            }
          }
          if (p > 1.3) {
            dive = null;
            diver.done = true;
          }
        }
        if (step === 2 && friend && holding(st, friend)) friend.timer = 99;
        if (step === 3 && age - diveAt > 5.4) {
          step = 4;
          st.spark(speaker(st, friend), undefined, "cranes");
        }
        if (step < 2 && across() > 0.75) {
          // Nobody to visit: someone still has the idea.
          step = 4;
          st.spark(speaker(st, null), undefined, "cranes");
        }
        const margin = 14 * k;
        const out = (c: Crane) => c.done || (dir > 0 ? c.x > s.W + margin : c.x < -margin);
        if (flock.every(out) && !dive) {
          if (holding(st, friend) && friend.timer > 50) release(st, friend);
          return false;
        }
        return age < 30;
      },
      draw(ctx, layer, t) {
        if (layer !== "sky" && layer !== "front") return;
        for (const c of flock) {
          if (c.layer !== layer) continue;
          const f = Math.sin(t * c.rate + c.ph);
          const flap = f > 0 ? f : f * 0.55;
          drawCrane(ctx, c, k, dir, flap);
        }
      },
      tap(tx, ty) {
        const hit = flock.find((c) => !c.done && Math.hypot(c.x - tx, c.y - ty) < 12 * k);
        if (!hit) return false;
        st.sfx("paper-flutter", hit.x);
        st.burst(hit.x, hit.y, 8, { kind: "sparkle", speed: 15 * u, life: 0.8, hue: 0.12, layer: "front" });
        return true;
      },
    };
  },
};

// --- an eclipse ------------------------------------------------------------------------------

/** The sky's own color at a point of the painted sky, so the moon can hide against it. */
function skyAt(s: Scene, x: number, y: number): RGB {
  try {
    const c = s.layers.sky;
    const ctx = c.getContext("2d");
    if (ctx) {
      const d = ctx.getImageData(Math.round(clamp(x, 0, s.W - 1) * (c.width / s.W)), Math.round(clamp(y, 0, s.H - 1) * (c.height / s.H)), 1, 1).data;
      return [d[0], d[1], d[2]];
    }
  } catch {
    // A tainted or missing canvas: fall back to the hour's sky.
  }
  return s.light.mid;
}

const eclipse: Surprise = {
  id: "eclipse",
  line: "An eclipse is dimming the sun",
  fits: (s) => !s.light.dark && s.celestial.kind === "sun" && s.light.height > 0.15 && s.wx.veil < 0.3,
  start(st) {
    const s = st.scene;
    const u = s.u;
    const sun = s.celestial;
    const r = sun.r;
    const R = r * 1.04;
    const behind = skyAt(s, sun.x + r * 1.3, sun.y);
    const moonDark: RGB = [16, 18, 36];
    const stars = Array.from({ length: 18 }, () => {
      let x = 0;
      let y = 0;
      for (let i = 0; i < 6; i++) {
        x = range(rand, 4, s.W - 4);
        y = range(rand, 4, s.horizon * 0.85);
        if (Math.hypot(x - sun.x, y - sun.y) > r * 4.5) break;
      }
      return { x, y, r: range(rand, 0.5, 1.2) * u, ph: rand() * TAU, big: chance(rand, 0.25) };
    });
    const rays = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + range(rand, -0.2, 0.2), len: range(rand, 2.2, 3.6), w: range(rand, 0.18, 0.32) }));
    let age = 0;
    let step = 0;
    let q = -1;
    let cover = 0;
    let dim = 0;
    let sitters: Walker[] = [];
    return {
      update(dt) {
        age += dt;
        q = age < 10.5 ? -1 + ease((age - 1) / 5.5) : ease((age - 10.5) / 5.5);
        cover = clamp(1 - (Math.abs(q) * 2.35 * r) / (2.04 * r), 0, 1);
        dim = 0.12 * cover + 0.88 * Math.pow(clamp((cover - 0.6) / 0.4, 0, 1), 1.6);
        if (dim > 0.01) st.shade(0.42 * dim, [6, 8, 30]);
        if (step === 0 && age > 1.8) {
          step = 1;
          st.lookAt(sun.x, "question");
        }
        if (step === 1 && age > 6.4) {
          // A couple sit down to watch the dark come.
          step = 2;
          sitters = calmWalkers(st).slice(0, 2);
          sitters.forEach((w, i) => {
            hold(w, sun.x >= w.x ? 1 : -1);
            w.state = "sit";
            say(w, i ? "star" : "moon", 2.4, i * 0.5);
          });
          watch(st, sun.x, "dots", sitters);
        }
        for (const w of sitters) if (alive(st, w) && w.state === "sit" && step < 3) w.timer = 99;
        if (step === 2 && age > 11) {
          // The light comes back: delight.
          step = 3;
          for (const w of sitters) {
            if (!alive(st, w) || w.state !== "sit") continue;
            w.happy = 3;
            w.vz = 45 * u;
            release(st, w, "sparkle");
          }
          watch(st, sun.x, "sparkle", sitters);
          st.sfx("rainbow-harp", sun.x);
          st.burst(sun.x + r * 0.9, sun.y - r * 0.4, 10, { kind: "sparkle", hue: 0.12, speed: 14 * u, life: 0.9, layer: "sky" });
        }
        if (step === 3 && age > 12.6) {
          step = 4;
          st.spark(speaker(st, sitters[0]), undefined, "eclipse");
        }
        if (age > 17.2) {
          for (const w of sitters) if (alive(st, w) && w.state === "sit" && w.timer > 50) release(st, w);
          return false;
        }
        return true;
      },
      draw(ctx, layer, t) {
        if (layer !== "sky") return;
        const mx = sun.x + q * 2.3 * r;
        const my = sun.y + q * 0.5 * r;
        if (dim > 0.005) {
          // The sky darkens far more than the land, with a sunset glow all around the horizon.
          const g = ctx.createLinearGradient(0, 0, 0, s.groundTop);
          g.addColorStop(0, css([8, 12, 40], 0.66 * dim));
          g.addColorStop(0.7, css([18, 22, 58], 0.5 * dim));
          g.addColorStop(1, css([120, 70, 80], 0.2 * dim));
          ctx.fillStyle = g;
          ctx.fillRect(-12, 0, s.W + 24, s.groundTop);
          for (const p of stars) {
            const a = dim * (0.6 + 0.4 * Math.sin(t * 3 + p.ph));
            if (a < 0.02) continue;
            ctx.fillStyle = css([255, 252, 236], a);
            if (p.big) {
              star4(ctx, p.x, p.y, p.r * 2.4);
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r, 0, TAU);
              ctx.fill();
            }
          }
        }
        const total = Math.pow(clamp((cover - 0.85) / 0.15, 0, 1), 2);
        if (total > 0) {
          // The corona: a pearly glow with soft streamers.
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          glow(ctx, sun.x, sun.y, r * 3.4, [210, 225, 255], 0.55 * total);
          for (const ray of rays) {
            const a = ray.a + t * 0.05;
            ctx.save();
            ctx.translate(sun.x, sun.y);
            ctx.rotate(a);
            const gr = ctx.createLinearGradient(r, 0, r * ray.len, 0);
            gr.addColorStop(0, css([235, 240, 255], 0.5 * total));
            gr.addColorStop(1, css([235, 240, 255], 0));
            ctx.fillStyle = gr;
            ctx.beginPath();
            ctx.moveTo(r * 0.9, -r * ray.w * 1.6);
            ctx.quadraticCurveTo(r * ray.len * 0.6, -r * ray.w * 0.5, r * ray.len, 0);
            ctx.quadraticCurveTo(r * ray.len * 0.6, r * ray.w * 0.5, r * 0.9, r * ray.w * 1.6);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }
        // The moon: invisible against the bright sky, a black disc once the sky goes dark.
        ctx.save();
        ctx.beginPath();
        ctx.arc(sun.x, sun.y, r * 1.12, 0, TAU);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(mx, my, R, 0, TAU);
        ctx.fillStyle = css(mix(behind, moonDark, Math.min(1, dim * 1.4)));
        ctx.fill();
        ctx.restore();
        if (dim > 0.4) {
          ctx.beginPath();
          ctx.arc(mx, my, R, 0, TAU);
          ctx.fillStyle = css(moonDark, (dim - 0.4) / 0.6);
          ctx.fill();
        }
        if (total > 0) {
          ctx.strokeStyle = css([255, 250, 235], 0.75 * total);
          ctx.lineWidth = Math.max(0.6, r * 0.08);
          ctx.beginPath();
          ctx.arc(sun.x, sun.y, R * 1.01, 0, TAU);
          ctx.stroke();
        }
        // The diamond ring, as the last light slips away and as it returns.
        const ring = Math.max(1 - Math.abs(age - 6.6) / 0.7, 1 - Math.abs(age - 10.6) / 0.7, 0);
        if (ring > 0) {
          const side = age < 8.6 ? 1 : -1;
          const dx = sun.x + side * r * 0.92;
          const dy = sun.y + side * r * 0.22;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          glow(ctx, dx, dy, r * 2.2, [255, 250, 230], 0.9 * ring);
          ctx.restore();
          ctx.fillStyle = css([255, 255, 255], ring);
          star4(ctx, dx, dy, r * 1.4 * ring);
          ctx.fill();
        }
      },
      tap(tx, ty) {
        if (Math.hypot(tx - sun.x, ty - sun.y) > r * 2.4) return false;
        st.sfx("portal-pulse", sun.x);
        st.burst(sun.x, sun.y, 14, { kind: "sparkle", hue: 0.13, speed: 18 * u, life: 0.95, layer: "sky" });
        return true;
      },
    };
  },
};

export const SURPRISES_B: readonly Surprise[] = [butterflies, turtle, airship, starfall, cranes, eclipse];
